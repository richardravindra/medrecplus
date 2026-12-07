import { memoryManager } from './SimpleMemoryManager';

interface MemoryUsage {
  used: number;
  total: number;
  percentage: number;
}

interface MemoryStats {
  caches: Record<string, { size: number; items: number; lastCleanup: number }>;
  memoryUsage: MemoryUsage;
  totalCachesSize: number;
}

/**
 * Compatibility facade for the former byte-budget MemoryManager.
 * All entries now live in SimpleMemoryManager; this class owns no cache maps
 * or cleanup timers of its own.
 */
export class MemoryManager {
  private static readonly ESTIMATED_TOTAL_BYTES = 100 * 1024 * 1024;

  static configureCache(
    cacheName: string,
    options: {
      ttl?: number;
      maxSize?: number;
      maxItems?: number;
      cleanupInterval?: number;
    } = {}
  ): void {
    memoryManager.configureCache(cacheName, {
      ttl: options.ttl ?? 5 * 60 * 1000,
      // The canonical manager bounds entry counts, not serialized byte sizes.
      maxSize: options.maxItems ?? 1000
    });
  }

  static set<T>(
    cacheName: string,
    key: string,
    data: T,
    _options: { ttl?: number; priority?: 'low' | 'medium' | 'high' } = {}
  ): void {
    memoryManager.set(cacheName, key, data);
  }

  static get<T>(cacheName: string, key: string): T | null {
    return memoryManager.get<T>(cacheName, key);
  }

  static delete(cacheName: string, key: string): boolean {
    return memoryManager.delete(cacheName, key);
  }

  static clearCache(cacheName: string): void {
    memoryManager.clearCache(cacheName);
  }

  static clearAllCaches(): void {
    memoryManager.clearAll();
  }

  static getMemoryStats(): MemoryStats {
    const stats = memoryManager.getStats();
    const usage = memoryManager.getMemoryUsage();
    const used = usage.estimatedSizeBytes;

    return {
      caches: Object.fromEntries(
        Object.entries(stats).map(([name, value]) => [
          name,
          {
            size: value.size * 200,
            items: value.size,
            lastCleanup: Date.now()
          }
        ])
      ),
      memoryUsage: {
        used,
        total: this.ESTIMATED_TOTAL_BYTES,
        percentage: Math.min(100, (used / this.ESTIMATED_TOTAL_BYTES) * 100)
      },
      totalCachesSize: used
    };
  }

  static forceCleanup(): void {
    memoryManager.cleanup();
  }

  static optimizeMemory(): void {
    memoryManager.cleanup();
  }

  static cleanup(): void {
    // Cleanup expired entries without stopping the shared manager's timer.
    memoryManager.cleanup();
  }

  static startMemoryMonitoring(_intervalMs: number = 30000): void {
    // Periodic cleanup is already owned by SimpleMemoryManager.
    // Monitoring consumers sample getMemoryStats() independently.
  }
}
