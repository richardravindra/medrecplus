import { Patient, Appointment, Operator, Treatment, CustomExamination } from '../types';
import SimpleDataService from './SimpleDataService';
import { SecurityService } from './SecurityService';
import { memoryManager } from '../utils/SimpleMemoryManager';

export interface PaginationOptions {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface FilterOptions {
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  patientId?: number;
  [key: string]: unknown;
}

export interface DashboardStats {
  totalPatients: number;
  totalAppointments: number;
  todayAppointments: number;
  upcomingAppointments: number;
  treatmentStats: Record<string, number>;
  lastUpdated: string;
}

/**
 * Compatibility facade for screens that still use the original MedRec service
 * contract. All reads and writes now flow through SimpleDataService.
 */
export class SimpleMedRecDataService {
  private async withErrorHandling<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      SecurityService.logSecurityEvent('data_service_error', {
        operation,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: Date.now()
      });
      throw error;
    }
  }

  private toQueryOptions(
    options: PaginationOptions & { filter?: FilterOptions }
  ) {
    const { filter, page, pageSize, sortBy, sortOrder } = options;
    return {
      page,
      limit: pageSize,
      sortBy,
      sortOrder,
      search: filter?.search,
      filters: filter?.patientId !== undefined ? { patientId: filter.patientId } : undefined
    };
  }

  private toLegacyPage<T>(
    result: {
      data: T[];
      totalCount: number;
      currentPage: number;
      totalPages: number;
      hasNext: boolean;
      hasPrevious: boolean;
    },
    pageSize: number
  ): PaginatedResult<T> {
    return {
      data: result.data,
      total: result.totalCount,
      page: result.currentPage,
      pageSize,
      totalPages: result.totalPages,
      hasNext: result.hasNext,
      hasPrev: result.hasPrevious
    };
  }

  async getPatients(
    options: PaginationOptions & { filter?: FilterOptions } = { page: 1, pageSize: 20 }
  ): Promise<PaginatedResult<Patient>> {
    return this.withErrorHandling('get patients', async () => {
      const result = await SimpleDataService.getPatients(this.toQueryOptions(options));
      return this.toLegacyPage(result, options.pageSize);
    });
  }

  async getPatientById(id: number): Promise<Patient | null> {
    return this.withErrorHandling(`get patient ${id}`, () => SimpleDataService.getPatientById(id));
  }

  async createPatient(patientData: Omit<Patient, 'id' | 'created_at'>): Promise<Patient> {
    return this.withErrorHandling('create patient', () => SimpleDataService.savePatient(patientData));
  }

  async updatePatient(id: number, updates: Partial<Patient>): Promise<Patient> {
    return this.withErrorHandling(`update patient ${id}`, async () => {
      const patient = await SimpleDataService.updatePatient(id, updates);
      if (!patient) throw new Error('Patient not found');
      return patient;
    });
  }

  async deletePatient(id: number): Promise<void> {
    return this.withErrorHandling(`delete patient ${id}`, async () => {
      const appointments = await SimpleDataService.getAllAppointments();
      if (appointments.some(appointment => appointment.patientId === id)) {
        throw new Error('Cannot delete patient with existing appointments');
      }
      const deleted = await SimpleDataService.deletePatient(id);
      if (!deleted) throw new Error('Patient not found');
    });
  }

  async searchPatients(query: string, limit: number = 10): Promise<Patient[]> {
    return this.withErrorHandling('search patients', async () => {
      const result = await SimpleDataService.getPatients({
        page: 1,
        limit,
        search: query
      });
      return result.data;
    });
  }

  async getAppointments(
    options: PaginationOptions & { filter?: FilterOptions } = { page: 1, pageSize: 20 }
  ): Promise<PaginatedResult<Appointment>> {
    return this.withErrorHandling('get appointments', async () => {
      const result = await SimpleDataService.getAppointments(this.toQueryOptions(options));
      return this.toLegacyPage(result, options.pageSize);
    });
  }

  async createAppointment(
    appointment: Omit<Appointment, 'id' | 'created_at'> & Partial<Pick<Appointment, 'created_at'>>
  ): Promise<Appointment> {
    return this.withErrorHandling('create appointment', () =>
      SimpleDataService.createAppointment(appointment)
    );
  }

  async getAppointmentById(id: number): Promise<Appointment | null> {
    return this.withErrorHandling(`get appointment ${id}`, () =>
      SimpleDataService.getAppointmentById(id)
    );
  }

  async getOperators(): Promise<Operator[]> {
    return this.withErrorHandling('get operators', () => SimpleDataService.getOperators());
  }

  async getTreatments(): Promise<Treatment[]> {
    return this.withErrorHandling('get treatments', () => SimpleDataService.getTreatments());
  }

  async getCustomExaminations(): Promise<CustomExamination[]> {
    return this.withErrorHandling('get custom examinations', () =>
      SimpleDataService.getCustomExaminations()
    );
  }

  async getDashboardStats(): Promise<DashboardStats> {
    return this.withErrorHandling('get dashboard stats', async () => {
      const [patients, appointments] = await Promise.all([
        SimpleDataService.getAllPatients(),
        SimpleDataService.getAllAppointments()
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const todayAppointments = appointments.filter(item => item.date.slice(0, 10) === today);
      const upcomingAppointments = appointments.filter(item => item.date.slice(0, 10) >= today);
      const treatmentStats: Record<string, number> = {};

      for (const appointment of appointments) {
        for (const treatment of appointment.treatments || []) {
          treatmentStats[treatment.name] = (treatmentStats[treatment.name] || 0) + 1;
        }
      }

      return {
        totalPatients: patients.length,
        totalAppointments: appointments.length,
        todayAppointments: todayAppointments.length,
        upcomingAppointments: upcomingAppointments.length,
        treatmentStats,
        lastUpdated: new Date().toISOString()
      };
    });
  }

  async clearCache(): Promise<void> {
    SimpleDataService.clearAllCaches();
  }

  async getStorageStats() {
    return this.withErrorHandling('get storage stats', async () => {
      const [patients, appointments, operators] = await Promise.all([
        SimpleDataService.getAllPatients(),
        SimpleDataService.getAllAppointments(),
        SimpleDataService.getOperators()
      ]);
      return {
        totalEntities: 3,
        totalRecords: patients.length + appointments.length + operators.length,
        storageSize: 0,
        entityCounts: {
          patients: patients.length,
          appointments: appointments.length,
          operators: operators.length
        }
      };
    });
  }

  getCacheStats() {
    return memoryManager.getStats();
  }

  async healthCheck() {
    try {
      const stats = await this.getStorageStats();
      return {
        status: 'healthy' as const,
        details: {
          storage: stats,
          cache: this.getCacheStats(),
          timestamp: new Date().toISOString()
        }
      };
    } catch (error) {
      return {
        status: 'unhealthy' as const,
        details: {
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        }
      };
    }
  }
}

export const dataService = new SimpleMedRecDataService();
