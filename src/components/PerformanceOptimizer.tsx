import React, { useCallback } from 'react';
import { SimplePerformanceOptimizer } from './SimplePerformanceOptimizer';

interface OptimizationConfig {
  enableMemoryMonitoring: boolean;
  enableDatabaseOptimization: boolean;
  enableLazyLoading: boolean;
  memoryLimitMB: number;
  cleanupIntervalMs: number;
}

interface OptimizationStatus {
  memoryOptimized: boolean;
  databaseOptimized: boolean;
  cachesConfigured: boolean;
  monitoringActive: boolean;
  lastOptimization: number;
}

/**
 * Legacy component API retained for older routes. Actual cache lifecycle is
 * delegated to the same SimplePerformanceOptimizer used by App.
 */
export const PerformanceOptimizer: React.FC<{
  config?: Partial<OptimizationConfig>;
  onOptimizationComplete?: (status: OptimizationStatus) => void;
  children?: React.ReactNode;
}> = ({ config = {}, onOptimizationComplete, children }) => {
  const handleComplete = useCallback(
    (status: {
      cachesConfigured: boolean;
      cleanupActive: boolean;
      totalCacheEntries: number;
      estimatedMemoryUsage: number;
    }) => {
      onOptimizationComplete?.({
        memoryOptimized: status.cleanupActive,
        databaseOptimized: true,
        cachesConfigured: status.cachesConfigured,
        monitoringActive: status.cleanupActive,
        lastOptimization: Date.now()
      });
    },
    [onOptimizationComplete]
  );

  return (
    <SimplePerformanceOptimizer
      config={{
        enableCaching: true,
        enableCleanup: config.enableMemoryMonitoring ?? true,
        cleanupIntervalMs: config.cleanupIntervalMs ?? 5 * 60 * 1000
      }}
      onOptimizationComplete={handleComplete}
    >
      {children}
    </SimplePerformanceOptimizer>
  );
};

export default PerformanceOptimizer;
