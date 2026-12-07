import { invoke } from '@tauri-apps/api/core';

/**
 * Stores collection JSON in the native SQLite database exposed by Tauri.
 * Browser builds use the IndexedDB/localStorage implementations in UnifiedStorage.
 */
export class TauriSqliteStorageAdapter {
  get(key: string): Promise<string | null> {
    return invoke<string | null>('storage_get', { key });
  }

  async set(key: string, value: string): Promise<void> {
    await invoke('storage_set', { key, value });
  }

  async delete(key: string): Promise<void> {
    await invoke('storage_delete', { key });
  }

  async clear(): Promise<void> {
    await invoke('storage_clear');
  }
}
