import { describe, expect, it } from 'vitest';
import { Appointment, Invoice, Operator, Patient } from '../../types';
import {
  aggregateOperatorReports,
  buildPatientSearchIndex,
  filterReportCollections,
  searchIndexedPatients
} from './reportCalculations';

describe('reportCalculations', () => {
  it('filters appointments and paid invoices by month, year, and operator', () => {
    const appointments = [
      { date: '2026-12-03T10:00:00.000Z', operatorId: 1 },
      { date: '2026-11-03T10:00:00.000Z', operatorId: 1 },
      { date: '2026-12-03T10:00:00.000Z', operatorId: 2 }
    ] as Appointment[];
    const invoices = [
      {
        date: '2026-12-03T10:00:00.000Z',
        status: 'paid',
        operatorId: 1,
        totalAmount: 125
      },
      {
        date: '2026-12-03T10:00:00.000Z',
        status: 'unpaid',
        operatorId: 1,
        totalAmount: 90
      },
      {
        date: '2026-11-03T10:00:00.000Z',
        status: 'paid',
        operatorId: 1,
        totalAmount: 60
      }
    ] as Invoice[];

    const result = filterReportCollections(appointments, invoices, {
      year: '2026',
      month: '12',
      operators: [1]
    });

    expect(result.appointments).toHaveLength(1);
    expect(result.invoices).toHaveLength(1);
    expect(result.invoices[0].totalAmount).toBe(125);
    expect(result.totalAppointments).toBe(3);
    expect(result.totalInvoices).toBe(3);
  });

  it('aggregates operator appointment counts and paid invoice revenue', () => {
    const operators = [
      { id: 1, name: 'Dr. One' },
      { id: 2, name: 'Dr. Two' }
    ] as Operator[];
    const appointments = [
      { operatorId: 1 },
      { operatorId: 1 },
      { operatorId: 2 }
    ] as Appointment[];
    const invoices = [
      { operatorId: 1, totalAmount: 100 },
      { operatorId: 2, totalAmount: 250 }
    ] as Invoice[];

    const result = aggregateOperatorReports(appointments, invoices, operators, []);

    expect(result[0]).toMatchObject({
      operatorId: 2,
      appointmentCount: 1,
      invoiceCount: 1,
      revenue: 250
    });
    expect(result[1]).toMatchObject({
      operatorId: 1,
      appointmentCount: 2,
      invoiceCount: 1,
      revenue: 100
    });
  });

  it('indexes all characters so substring searches return complete matches', () => {
    const patients = [
      { id: 1, name: 'Alice Smith', record_number: 'PT20260001' },
      { id: 2, name: 'Bob Jones', record_number: 'PT20260002' }
    ] as Patient[];
    const index = buildPatientSearchIndex(patients);

    expect(searchIndexedPatients('alice', patients, index)).toEqual([patients[0]]);
    expect(searchIndexedPatients('smith', patients, index)).toEqual([patients[0]]);
    expect(searchIndexedPatients('PT20260002', patients, index)).toEqual([patients[1]]);
    expect(searchIndexedPatients('jones', patients, index)).toEqual([patients[1]]);
    expect(searchIndexedPatients('', patients, index)).toEqual([]);
  });
});
