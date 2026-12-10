use argon2::password_hash::{rand_core::OsRng, SaltString};
use argon2::{Argon2, PasswordHasher};
use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use zeroize::Zeroize;

#[derive(Debug, Serialize, Deserialize)]
pub struct EncryptionConfig {
    pub salt: String,
    pub is_encrypted: bool,
}

pub struct EncryptionManager {
    salt: String,
}

impl EncryptionManager {
    pub fn new() -> Self {
        let salt = SaltString::generate(&mut OsRng);
        Self {
            salt: salt.to_string(),
        }
    }

    pub fn with_salt(salt: String) -> Self {
        Self { salt }
    }

    pub fn derive_key(&self, password: &str) -> Result<Vec<u8>, String> {
        let argon2 = Argon2::default();
        let parsed_salt =
            SaltString::from_b64(&self.salt).map_err(|e| format!("Invalid salt: {}", e))?;

        let password_hash = argon2
            .hash_password(password.as_bytes(), &parsed_salt)
            .map_err(|e| format!("Failed to hash password: {}", e))?;

        // Extract the hash bytes as our encryption key
        let hash = password_hash.hash.unwrap();
        Ok(hash.as_bytes().to_vec())
    }

    pub fn get_salt(&self) -> &str {
        &self.salt
    }

    pub fn save_config(&self, config_path: &Path) -> Result<()> {
        let config = EncryptionConfig {
            salt: self.salt.clone(),
            is_encrypted: true,
        };

        let config_json = serde_json::to_string(&config).map_err(|_e| {
            rusqlite::Error::InvalidColumnType(0, "config".to_string(), rusqlite::types::Type::Text)
        })?;

        fs::write(config_path, config_json).map_err(|_e| {
            rusqlite::Error::InvalidPath(config_path.to_string_lossy().to_string().into())
        })?;

        Ok(())
    }

    pub fn load_config(config_path: &Path) -> Result<Option<EncryptionConfig>> {
        if !config_path.exists() {
            return Ok(None);
        }

        let config_content = fs::read_to_string(config_path).map_err(|_e| {
            rusqlite::Error::InvalidPath(config_path.to_string_lossy().to_string().into())
        })?;

        let config: EncryptionConfig = serde_json::from_str(&config_content).map_err(|_e| {
            rusqlite::Error::InvalidColumnType(0, "config".to_string(), rusqlite::types::Type::Text)
        })?;

        Ok(Some(config))
    }
}

pub fn setup_encrypted_connection(conn: &Connection, key: &[u8]) -> Result<()> {
    let key_hex = hex::encode(key);

    // Set the encryption key for SQLCipher
    conn.pragma_update(None, "key", &key_hex)?;

    // Test the encryption by attempting to read a table
    let _ = conn.prepare("SELECT count(*) FROM sqlite_master")?;

    // Set additional security settings
    conn.pragma_update(None, "cipher_page_size", 4096)?;
    conn.pragma_update(None, "kdf_iter", 256000)?;
    conn.pragma_update(None, "cipher_hmac_algorithm", "HMAC_SHA512")?;
    conn.pragma_update(None, "cipher_kdf_algorithm", "PBKDF2_HMAC_SHA512")?;

    Ok(())
}

// pub fn verify_database_encrypted(conn: &Connection) -> bool {
//     // Try to read the encrypted database without a key
//     // If it fails, the database is likely encrypted
//     match conn.prepare("SELECT count(*) FROM sqlite_master") {
//         Ok(_) => false, // Can read without key, not encrypted
//         Err(_) => true, // Cannot read, likely encrypted
//     }
// }

pub fn migrate_to_encrypted(
    unencrypted_conn: &Connection,
    encrypted_path: &str,
    key: &[u8],
) -> Result<Connection> {
    let encrypted_conn = Connection::open(encrypted_path)?;
    setup_encrypted_connection(&encrypted_conn, key)?;

    encrypted_conn.execute_batch(
        "BEGIN IMMEDIATE;

        CREATE TABLE IF NOT EXISTS patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_number TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            age INTEGER NOT NULL,
            address TEXT,
            phone_number TEXT NOT NULL,
            initial_diagnosis TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS app_storage (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );",
    )?;

    {
        let mut statement = unencrypted_conn.prepare(
            "SELECT id, record_number, name, age, address, phone_number, initial_diagnosis, created_at
             FROM patients"
        )?;
        let rows = statement.query_map([], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, Option<String>>(6)?,
                row.get::<_, Option<String>>(7)?,
            ))
        })?;

        for row in rows {
            let (
                id,
                record_number,
                name,
                age,
                address,
                phone_number,
                initial_diagnosis,
                created_at,
            ) = row?;
            encrypted_conn.execute(
                "INSERT INTO patients
                 (id, record_number, name, age, address, phone_number, initial_diagnosis, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![id, record_number, name, age, address, phone_number, initial_diagnosis, created_at],
            )?;
        }
    }

    let has_app_storage: bool = unencrypted_conn.query_row(
        "SELECT EXISTS(
            SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'app_storage'
         )",
        [],
        |row| row.get(0),
    )?;

    if has_app_storage {
        let mut statement =
            unencrypted_conn.prepare("SELECT key, value, updated_at FROM app_storage")?;
        let rows = statement.query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?;

        for row in rows {
            let (key, value, updated_at) = row?;
            encrypted_conn.execute(
                "INSERT INTO app_storage (key, value, updated_at) VALUES (?1, ?2, ?3)",
                params![key, value, updated_at],
            )?;
        }
    }

    let has_patient_collection: bool = encrypted_conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM app_storage WHERE key = 'patient_management_data')",
        [],
        |row| row.get(0),
    )?;

    if !has_patient_collection {
        let patients = {
            let mut statement = encrypted_conn.prepare(
                "SELECT id, record_number, name, age, address, phone_number, initial_diagnosis, created_at
                 FROM patients ORDER BY id DESC"
            )?;
            let rows = statement.query_map([], |row| {
                Ok(serde_json::json!({
                    "id": row.get::<_, i64>(0)?,
                    "record_number": row.get::<_, String>(1)?,
                    "name": row.get::<_, String>(2)?,
                    "age": row.get::<_, i64>(3)?,
                    "address": row.get::<_, Option<String>>(4)?,
                    "phone_number": row.get::<_, String>(5)?,
                    "initial_diagnosis": row.get::<_, Option<String>>(6)?,
                    "created_at": row.get::<_, Option<String>>(7)?
                }))
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        let serialized = serde_json::to_string(&patients)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;
        encrypted_conn.execute(
            "INSERT INTO app_storage (key, value) VALUES ('patient_management_data', ?1)",
            params![serialized],
        )?;
    }

    encrypted_conn.execute_batch("COMMIT;")?;
    Ok(encrypted_conn)
}

// Secure string handling utilities (commented out as currently unused)
// pub struct SecureString {
//     data: Vec<u8>,
// }

// impl SecureString {
//     pub fn from_string(s: String) -> Self {
//         Self {
//             data: s.into_bytes(),
//         }
//     }

//     pub fn as_str(&self) -> &str {
//         std::str::from_utf8(&self.data).unwrap_or("")
//     }
// }

// impl Drop for SecureString {
//     fn drop(&mut self) {
//         self.data.zeroize();
//     }
// }

// impl Clone for SecureString {
//     fn clone(&self) -> Self {
//         Self {
//             data: self.data.clone(),
//         }
//     }
// }
