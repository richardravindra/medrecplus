import { memoryManager } from './SimpleMemoryManager';

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
  hits: number;
}

export interface CacheStats {
  totalEntries: number;
  totalHits: number;
  averageHits: number;
  memoryUsage: number;
}

let nextCacheId = 0;

/**
 * Backwards-compatible scoped cache API. The actual entries and expiry logic
 * are owned by SimpleMemoryManager so the application has one cache engine.
 */
export class CacheManager {
  private readonly cacheName: string;
  private readonly defaultTTL: number;
  private readonly maxEntries: number;
  private hits = new Map<string, number>();

  constructor(defaultTTL: number = 5 * 60 * 1000, maxEntries: number = 1000) {
    this.defaultTTL = defaultTTL;
    this.maxEntries = maxEntries;
    this.cacheName = `compat-cache-${nextCacheId++}`;
    this.configure(this.defaultTTL);
  }

  private configure(ttl: number): void {
    memoryManager.configureCache(this.cacheName, {
      ttl,
      maxSize: this.maxEntries
    });
  }

  set<T>(key: string, data: T, customTTL?: number): void {
    this.configure(customTTL ?? this.defaultTTL);
    memoryManager.set(this.cacheName, key, data);
    this.hits.set(key, this.hits.get(key) || 0);
  }

  get<T>(key: string): T | null {
    const value = memoryManager.get<T>(this.cacheName, key);
    if (value !== null) {
      this.hits.set(key, (this.hits.get(key) || 0) + 1);
    }
    return value;
  }

  has(key: string): boolean {
    return this.get(key) !== null;
  }

  invalidate(key: string): boolean {
    this.hits.delete(key);
    return memoryManager.delete(this.cacheName, key);
  }

  invalidatePattern(pattern: string): number {
    const removed = memoryManager.invalidatePattern(this.cacheName, pattern);
    for (const key of this.hits.keys()) {
      if (new RegExp(pattern.replace('*', '.*')).test(key)) {
        this.hits.delete(key);
      }
    }
    return removed;
  }

  clear(): void {
    memoryManager.clearCache(this.cacheName);
    this.hits.clear();
  }

  private cleanup(): void {
    memoryManager.cleanup();
  }

  getStats(): CacheStats {
    const entries = memoryManager.dump(this.cacheName);
    const totalHits = entries.reduce((sum, item) => sum + (this.hits.get(item.key) || 0), 0);
    const memoryUsage = entries.reduce(
      (sum, item) => sum + item.key.length * 2 + JSON.stringify(item.entry.data).length * 2 + 64,
      0
    );
    return {
      totalEntries: entries.length,
      totalHits,
      averageHits: entries.length > 0 ? totalHits / entries.length : 0,
      memoryUsage
    };
  }

  getOrSet<T>(key: string, factory: () => T | Promise<T>, customTTL?: number): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== null) return Promise.resolve(cached);

    return Promise.resolve(factory()).then(value => {
      this.set(key, value, customTTL);
      return value;
    });
  }

  getMultiple<T>(keys: string[]): Map<string, T | null> {
    return new Map(keys.map(key => [key, this.get<T>(key)]));
  }

  setMultiple<T>(entries: Map<string, T>, customTTL?: number): void {
    entries.forEach((value, key) => this.set(key, value, customTTL));
  }

  invalidateMultiple(keys: string[]): number {
    return keys.reduce((deleted, key) => deleted + (this.invalidate(key) ? 1 : 0), 0);
  }

  async warm<T>(entries: Map<string, () => T | Promise<T>>, customTTL?: number): Promise<void> {
    await Promise.allSettled(
      Array.from(entries, async ([key, factory]) => {
        const data = await factory();
        this.set(key, data, customTTL);
      })
    );
  }

  memoize<T extends (...args: unknown[]) => unknown>(
    fn: T,
    keyGenerator?: (...args: Parameters<T>) => string,
    ttl?: number
  ): T {
    return ((...args: Parameters<T>) => {
      const key = keyGenerator ? keyGenerator(...args) : JSON.stringify(args);
      return this.getOrSet(key, () => fn(...args), ttl);
    }) as T;
  }

  dump(): Array<{ key: string; entry: CacheEntry<unknown> }> {
    return memoryManager.dump(this.cacheName).map(({ key, entry }) => ({
      key,
      entry: {
        data: entry.data,
        timestamp: entry.timestamp,
        ttl: entry.ttl,
        hits: this.hits.get(key) || 0
      }
    }));
  }

  getExpiredEntries(): string[] {
    return memoryManager.getExpiredEntries(this.cacheName);
  }

  destroy(): void {
    this.clear();
  }
}

export const defaultCache = new CacheManager();
export const shortTermCache = new CacheManager(30 * 1000, 500);
export const longTermCache = new CacheManager(30 * 60 * 1000, 200);

export const createCache = (ttl: number = 5 * 60 * 1000, maxEntries: number = 1000) =>
  new CacheManager(ttl, maxEntries);
