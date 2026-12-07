// Shared in-memory cache for all medical data and legacy cache facades.
import { Patient, Appointment, Invoice, Operator, Treatment, CustomExamination } from '../types';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

interface SimpleCacheConfig {
  ttl: number;
  maxSize: number;
}

class SimpleMemoryManager {
  private static instance: SimpleMemoryManager;
  private caches = new Map<string, Map<string, CacheEntry<unknown>>>();
  private configs = new Map<string, SimpleCacheConfig>();
  private cleanupInterval: number | null = null;

  private constructor() {
    this.startCleanup();
  }

  static getInstance(): SimpleMemoryManager {
    if (!SimpleMemoryManager.instance) {
      SimpleMemoryManager.instance = new SimpleMemoryManager();
    }
    return SimpleMemoryManager.instance;
  }

  configureCache(name: string, config: SimpleCacheConfig): void {
    this.configs.set(name, config);
    if (!this.caches.has(name)) {
      this.caches.set(name, new Map());
    }
  }

  set<T>(cacheName: string, key: string, data: T): void {
    const cache = this.caches.get(cacheName);
    const config = this.configs.get(cacheName);
    if (!cache || !config) return;

    if (cache.has(key)) cache.delete(key);
    while (cache.size >= config.maxSize && cache.size > 0) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }

    cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: config.ttl
    });
  }

  get<T>(cacheName: string, key: string): T | null {
    const cache = this.caches.get(cacheName);
    const entry = cache?.get(key);
    if (!cache || !entry) return null;

    if (Date.now() - entry.timestamp > entry.ttl) {
      cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  has(cacheName: string, key: string): boolean {
    return this.get(cacheName, key) !== null;
  }

  delete(cacheName: string, key: string): boolean {
    return this.caches.get(cacheName)?.delete(key) ?? false;
  }

  invalidatePattern(cacheName: string, pattern: string): number {
    const cache = this.caches.get(cacheName);
    if (!cache) return 0;

    const expression = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    let deleted = 0;
    for (const key of cache.keys()) {
      if (expression.test(key)) {
        cache.delete(key);
        deleted += 1;
      }
    }
    return deleted;
  }

  dump(cacheName: string): Array<{
    key: string;
    entry: { data: unknown; timestamp: number; ttl: number };
  }> {
    const cache = this.caches.get(cacheName);
    if (!cache) return [];
    return Array.from(cache.entries()).map(([key, entry]) => ({
      key,
      entry: { ...entry }
    }));
  }

  getExpiredEntries(cacheName: string): string[] {
    const now = Date.now();
    return this.dump(cacheName)
      .filter(({ entry }) => now - entry.timestamp > entry.ttl)
      .map(({ key }) => key);
  }

  clearCache(cacheName: string): void {
    this.caches.get(cacheName)?.clear();
  }

  clearAll(): void {
    for (const cache of this.caches.values()) {
      cache.clear();
    }
  }

  getStats(): { [cacheName: string]: { size: number; maxSize: number } } {
    const stats: { [cacheName: string]: { size: number; maxSize: number } } = {};
    for (const [name, cache] of this.caches.entries()) {
      stats[name] = {
        size: cache.size,
        maxSize: this.configs.get(name)?.maxSize || 0
      };
    }
    return stats;
  }

  cleanup(): void {
    const now = Date.now();
    for (const cache of this.caches.values()) {
      for (const [key, entry] of cache.entries()) {
        if (now - entry.timestamp > entry.ttl) cache.delete(key);
      }
    }
  }

  private startCleanup(): void {
    if (this.cleanupInterval !== null) {
      window.clearInterval(this.cleanupInterval);
    }
    this.cleanupInterval = window.setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  stopCleanup(): void {
    if (this.cleanupInterval !== null) {
      window.clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  getMemoryUsage(): { totalEntries: number; estimatedSizeBytes: number } {
    let totalEntries = 0;
    let estimatedSizeBytes = 0;
    for (const cache of this.caches.values()) {
      totalEntries += cache.size;
      estimatedSizeBytes += cache.size * 200;
    }
    return { totalEntries, estimatedSizeBytes };
  }
}

export const memoryManager = SimpleMemoryManager.getInstance();

export const medicalCache = {
  setPatient: (id: string, patient: Patient) => memoryManager.set('patients', id, patient),
  getPatient: (id: string) => memoryManager.get('patients', id),
  delete: (cacheName: string, key: string) => memoryManager.delete(cacheName, key),

  setAppointment: (id: string, appointment: Appointment) =>
    memoryManager.set('appointments', id, appointment),
  getAppointment: (id: string) => memoryManager.get('appointments', id),

  setInvoice: (id: string, invoice: Invoice) => memoryManager.set('invoices', id, invoice),
  getInvoice: (id: string) => memoryManager.get('invoices', id),

  setOperators: (operators: Operator[]) => memoryManager.set('static', 'operators', operators),
  getOperators: () => memoryManager.get('static', 'operators'),

  setTreatments: (treatments: Treatment[]) => memoryManager.set('static', 'treatments', treatments),
  getTreatments: () => memoryManager.get('static', 'treatments'),

  setCustomExaminations: (examinations: CustomExamination[]) =>
    memoryManager.set('static', 'customExaminations', examinations),
  getCustomExaminations: () => memoryManager.get('static', 'customExaminations'),
  clearCustomExaminations: () => memoryManager.clearCache('static'),

  setSearchResults: (query: string, results: unknown[]) =>
    memoryManager.set('search', query, results),
  getSearchResults: (query: string) => memoryManager.get('search', query),

  clearCache: (cacheName: string) => memoryManager.clearCache(cacheName)
};

export const initializeMedicalCaches = (): void => {
  memoryManager.configureCache('patients', { ttl: 15 * 60 * 1000, maxSize: 100 });
  memoryManager.configureCache('appointments', { ttl: 5 * 60 * 1000, maxSize: 200 });
  memoryManager.configureCache('invoices', { ttl: 20 * 60 * 1000, maxSize: 150 });
  memoryManager.configureCache('static', { ttl: 60 * 60 * 1000, maxSize: 50 });
  memoryManager.configureCache('search', { ttl: 2 * 60 * 1000, maxSize: 30 });
};

export default memoryManager;
