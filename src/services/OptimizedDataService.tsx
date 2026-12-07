import {
  Appointment,
  CustomExamination,
  Invoice,
  Operator,
  Patient,
  Treatment
} from '../types';
import SimpleDataService, { QueryOptions as ServiceQueryOptions } from './SimpleDataService';
import { memoryManager } from '../utils/SimpleMemoryManager';

export interface PaginationOptions {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface QueryOptions {
  search?: string;
  filters?: Record<string, string | number | boolean>;
  pagination?: PaginationOptions;
}

/**
 * Backwards-compatible API for older optimized screens and data mocks.
 * Querying, persistence and invalidation are delegated to SimpleDataService.
 */
export class OptimizedDataService {
  private static toCanonicalOptions(options: QueryOptions = {}): ServiceQueryOptions {
    return {
      search: options.search,
      filters: options.filters,
      page: options.pagination?.page,
      limit: options.pagination?.limit,
      sortBy: options.pagination?.sortBy,
      sortOrder: options.pagination?.sortOrder
    };
  }

  static async getPatients(options: QueryOptions = {}): Promise<Patient[]> {
    return (await SimpleDataService.getPatients(this.toCanonicalOptions(options))).data;
  }

  static async getPatientsPaginated(
    page: number = 1,
    limit: number = 10,
    search?: string
  ): Promise<{ patients: Patient[]; total: number; hasMore: boolean }> {
    const result = await SimpleDataService.getPatients({
      search,
      page,
      limit
    });
    return {
      patients: result.data,
      total: result.totalCount,
      hasMore: result.hasNext
    };
  }

  static async getAppointments(options: QueryOptions = {}): Promise<Appointment[]> {
    return (await SimpleDataService.getAppointments(this.toCanonicalOptions(options))).data;
  }

  static async getAppointmentsByPatientId(patientId: number): Promise<Appointment[]> {
    return (
      await SimpleDataService.getAppointments({
        filters: { patientId },
        limit: 10000
      })
    ).data;
  }

  static async getInvoices(options: QueryOptions = {}): Promise<Invoice[]> {
    return (await SimpleDataService.getInvoices(this.toCanonicalOptions(options))).data;
  }

  static async getInvoicesByPatientId(patientId: number): Promise<Invoice[]> {
    return (
      await SimpleDataService.getInvoices({
        filters: { patientId },
        limit: 10000
      })
    ).data;
  }

  static async getOperators(options: QueryOptions = {}): Promise<Operator[]> {
    let operators = await SimpleDataService.getOperators();
    const filters = options.filters || {};
    operators = operators.filter(operator =>
      Object.entries(filters).every(([key, value]) =>
        (operator as unknown as Record<string, unknown>)[key] === value
      )
    );
    if (options.search) {
      const search = options.search.toLowerCase();
      operators = operators.filter(operator =>
        operator.name.toLowerCase().includes(search) ||
        operator.role.toLowerCase().includes(search)
      );
    }
    return operators;
  }

  static async getCustomExaminations(_options: QueryOptions = {}): Promise<CustomExamination[]> {
    return SimpleDataService.getCustomExaminations();
  }

  static async getTreatments(_options: QueryOptions = {}): Promise<Treatment[]> {
    return SimpleDataService.getTreatments();
  }

  static clearCache(_pattern?: string): void {
    SimpleDataService.clearAllCaches();
  }

  static getCacheStats(): { size: number; keys: string[] } {
    const stats = memoryManager.getStats();
    return {
      size: Object.values(stats).reduce((total, entry) => total + entry.size, 0),
      keys: Object.keys(stats)
    };
  }

  static async preloadCommonData(): Promise<void> {
    await Promise.all([
      this.getPatientsPaginated(1, 10),
      SimpleDataService.getOperators(),
      SimpleDataService.getTreatments()
    ]);
  }

  static cleanup(): void {
    SimpleDataService.clearAllCaches();
  }
}

export default OptimizedDataService;
