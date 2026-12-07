import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SimpleMedRecDataService } from '../../services/SimpleMedRecDataService';
import SimpleDataService from '../../services/SimpleDataService';

vi.mock('../../services/SimpleDataService', () => ({
  default: {
    getPatients: vi.fn(),
    getPatientById: vi.fn(),
    savePatient: vi.fn(),
    updatePatient: vi.fn(),
    deletePatient: vi.fn(),
    getAllAppointments: vi.fn(),
    getAppointments: vi.fn(),
    createAppointment: vi.fn(),
    getAppointmentById: vi.fn(),
    getAllPatients: vi.fn(),
    getOperators: vi.fn(),
    getStatistics: vi.fn(),
    getAllInvoices: vi.fn(),
    getTreatments: vi.fn(),
    clearAllCaches: vi.fn()
  }
}));

vi.mock('../../services/SecurityService', () => ({
  SecurityService: { logSecurityEvent: vi.fn() }
}));

describe('SimpleMedRecDataService compatibility facade', () => {
  let service: SimpleMedRecDataService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SimpleMedRecDataService();
  });

  it('maps legacy patient pagination and search to the canonical service', async () => {
    const patient = {
      id: 1,
      record_number: 'PT2026000001',
      name: 'Jane Doe',
      age: 32,
      phone_number: '555-0100',
      created_at: '2026-01-01T00:00:00.000Z'
    };
    vi.mocked(SimpleDataService.getPatients).mockResolvedValue({
      data: [patient],
      totalCount: 41,
      currentPage: 2,
      totalPages: 5,
      hasNext: true,
      hasPrevious: true
    });

    const result = await service.getPatients({
      page: 2,
      pageSize: 10,
      sortBy: 'name',
      sortOrder: 'asc',
      filter: { search: 'Jane' }
    });

    expect(SimpleDataService.getPatients).toHaveBeenCalledWith({
      page: 2,
      limit: 10,
      sortBy: 'name',
      sortOrder: 'asc',
      search: 'Jane',
      filters: undefined
    });
    expect(result).toEqual({
      data: [patient],
      total: 41,
      page: 2,
      pageSize: 10,
      totalPages: 5,
      hasNext: true,
      hasPrev: true
    });
  });

  it('delegates appointment creation to the canonical service', async () => {
    const appointment = {
      id: 7,
      patientName: 'Jane Doe',
      patientId: 4,
      operatorName: 'Dr. Smith',
      operatorId: 2,
      date: '2026-01-01T10:00:00.000Z',
      vitalSigns: {
        bloodPressure: '120/80',
        respirationRate: 16,
        heartRate: 70,
        borgScale: 1
      },
      treatments: [],
      totalPrice: 0,
      created_at: '2026-01-01T10:00:00.000Z'
    };
    vi.mocked(SimpleDataService.createAppointment).mockResolvedValue(appointment);

    await expect(
      service.createAppointment({
        patientName: appointment.patientName,
        patientId: appointment.patientId,
        operatorName: appointment.operatorName,
        operatorId: appointment.operatorId,
        date: appointment.date,
        vitalSigns: appointment.vitalSigns,
        treatments: appointment.treatments,
        totalPrice: appointment.totalPrice
      })
    ).resolves.toEqual(appointment);

    expect(SimpleDataService.createAppointment).toHaveBeenCalledTimes(1);
  });
});
