import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storage, type DataEntity } from '../../services/UnifiedStorage';

interface TestableStorage {
  initialization: Promise<void>;
  config: { preferredStorage: 'indexeddb' | 'localstorage' };
  isIndexedDBAvailable: boolean;
  retrieveFromIndexedDB(key: string): Promise<{ found: boolean; data: DataEntity[] }>;
  retrieveFromLocalStorage(key: string): DataEntity[];
}

const testStorage = storage as unknown as TestableStorage;

describe('UnifiedStorage.retrieve', () => {
  beforeEach(async () => {
    await testStorage.initialization;
    testStorage.config.preferredStorage = 'indexeddb';
    testStorage.isIndexedDBAvailable = true;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not resurrect stale localStorage data when IndexedDB contains an empty record', async () => {
    vi.spyOn(testStorage, 'retrieveFromIndexedDB').mockResolvedValue({
      found: true,
      data: []
    });
    const localStorageRead = vi
      .spyOn(testStorage, 'retrieveFromLocalStorage')
      .mockReturnValue([{ id: 1, name: 'stale patient' }]);

    await expect(storage.retrieve('patients')).resolves.toEqual([]);
    expect(localStorageRead).not.toHaveBeenCalled();
  });

  it('falls back to localStorage when the IndexedDB key is missing', async () => {
    const legacyPatients = [{ id: 1, name: 'legacy patient' }];

    vi.spyOn(testStorage, 'retrieveFromIndexedDB').mockResolvedValue({
      found: false,
      data: []
    });
    vi.spyOn(testStorage, 'retrieveFromLocalStorage').mockReturnValue(legacyPatients);

    await expect(storage.retrieve('patients')).resolves.toEqual(legacyPatients);
  });
});
