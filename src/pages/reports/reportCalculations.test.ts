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
        status: 'partially_paid',
        operatorId: 1,
        totalAmount: 90,
        payments: [{ id: 1, amount: 30, method: 'cash', paidAt: '2026-12-03T11:00:00.000Z' }]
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
    expect(result.invoices).toHaveLength(2);
    expect(result.invoices[0].totalAmount).toBe(125);
    expect(result.invoices[1].status).toBe('partially_paid');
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
      { operatorId: 1, totalAmount: 100, status: 'paid', date: '2026-12-01T00:00:00.000Z' },
      { operatorId: 2, totalAmount: 250, status: 'paid', date: '2026-12-02T00:00:00.000Z' }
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

  it('reports partial payments as received revenue rather than the full invoice value', () => {
    const operators = [{ id: 1, name: 'Dr. One' }] as Operator[];
    const invoices = [
      {
        operatorId: 1,
        date: '2026-12-09T00:00:00.000Z',
        totalAmount: 500,
        status: 'partially_paid',
        payments: [{ id: 1, amount: 125, method: 'cash', paidAt: '2026-12-10T10:00:00.000Z' }],
        refunds: [{
          id: 1,
          amount: 25,
          method: 'cash',
          refundedAt: '2026-12-10T11:00:00.000Z',
          reason: 'Duplicate charge'
        }]
      },
      { operatorId: 1, totalAmount: 200, status: 'unpaid' }
    ] as Invoice[];

    const result = aggregateOperatorReports([], invoices, operators, []);

    expect(result[0].invoiceCount).toBe(1);
    expect(result[0].revenue).toBe(100);
  });

  it('filters and reports revenue by payment and refund transaction month', () => {
    const operators = [{ id: 1, name: 'Dr. One' }] as Operator[];
    const invoices = [
      {
        operatorId: 1,
        date: '2026-11-28T10:00:00.000Z',
        totalAmount: 200,
        status: 'paid',
        payments: [
          { id: 1, amount: 150, method: 'cash', paidAt: '2026-11-30T10:00:00.000Z' },
          { id: 2, amount: 50, method: 'card', paidAt: '2026-12-05T10:00:00.000Z' }
        ],
        refunds: [{
          id: 1,
          amount: 25,
          method: 'cash',
          refundedAt: '2026-12-12T10:00:00.000Z',
          reason: 'Duplicate charge'
        }]
      }
    ] as Invoice[];

    const december = filterReportCollections([], invoices, {
      year: '2026',
      month: '12',
      operators: []
    });
    expect(december.invoices).toHaveLength(1);
    const decemberReport = aggregateOperatorReports(
      [],
      december.invoices,
      operators,
      [],
      { year: '2026', month: '12' }
    );
    expect(decemberReport[0]).toMatchObject({ invoiceCount: 1, revenue: 25 });

    const november = filterReportCollections([], invoices, {
      year: '2026',
      month: '11',
      operators: []
    });
    const novemberReport = aggregateOperatorReports(
      [],
      november.invoices,
      operators,
      [],
      { year: '2026', month: '11' }
    );
    expect(novemberReport[0]).toMatchObject({ invoiceCount: 1, revenue: 150 });
  });

  it('indexes all characters so substring searches return complete matches', () => {
    const patients = [
      { id: 1, name: 'Alice Smith', record_number: 'PT20260001' },
      { id: 2, name: 'Bob Jones', record_number: 'PT20260002' }
    ] as Patient[];
    const index = buildPatientSearchIndex(patients);

    expect(searchIndexedPatients('alice', index)).toEqual([patients[0]]);
    expect(searchIndexedPatients('smith', index)).toEqual([patients[0]]);
    expect(searchIndexedPatients('PT20260002', index)).toEqual([patients[1]]);
    expect(searchIndexedPatients('jones', index)).toEqual([patients[1]]);
    expect(searchIndexedPatients('', index)).toEqual([]);
  });
});
