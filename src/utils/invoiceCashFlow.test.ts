import { describe, expect, it } from 'vitest';
import type { Invoice } from '../types';
import {
  getInvoiceCashFlowEvents,
  getInvoiceCashFlowSummary
} from './invoiceCashFlow';

const baseInvoice: Invoice = {
  id: 1,
  invoiceNumber: 'INV-2026-0001',
  appointmentId: 1,
  patientName: 'Alex Patient',
  patientId: 1,
  operatorName: 'Dr. One',
  operatorId: 10,
  date: '2026-11-28T10:00:00.000Z',
  appointmentDate: '2026-11-28T10:00:00.000Z',
  vitalSigns: {
    bloodPressure: '',
    respirationRate: 0,
    heartRate: 0,
    borgScale: 0
  },
  treatments: [],
  totalAmount: 200,
  status: 'paid',
  created_at: '2026-11-28T10:00:00.000Z'
};

describe('invoice cash-flow helpers', () => {
  it('dates cash received and refunds by their own transaction timestamps', () => {
    const invoice: Invoice = {
      ...baseInvoice,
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
    };

    expect(getInvoiceCashFlowSummary(invoice, { year: '2026', month: '11' })).toEqual({
      cashReceived: 150,
      amountRefunded: 0,
      netCashFlow: 150,
      eventCount: 1
    });
    expect(getInvoiceCashFlowSummary(invoice, { year: '2026', month: '12' })).toEqual({
      cashReceived: 50,
      amountRefunded: 25,
      netCashFlow: 25,
      eventCount: 2
    });
    expect(getInvoiceCashFlowSummary(invoice)).toEqual({
      cashReceived: 200,
      amountRefunded: 25,
      netCashFlow: 175,
      eventCount: 3
    });
  });

  it('uses the invoice date for legacy paid invoices without payment history', () => {
    expect(getInvoiceCashFlowEvents(baseInvoice)).toEqual([
      {
        type: 'payment',
        date: baseInvoice.date,
        amount: 200,
        legacy: true
      }
    ]);
    expect(getInvoiceCashFlowSummary(baseInvoice, { year: '2026', month: '11' }).netCashFlow).toBe(200);
    expect(getInvoiceCashFlowSummary(baseInvoice, { year: '2026', month: '12' }).eventCount).toBe(0);
  });

  it('ignores invalid ledger entries and excludes void invoices', () => {
    const invoice: Invoice = {
      ...baseInvoice,
      payments: [
        { id: 1, amount: -10, method: 'cash', paidAt: '2026-12-01T00:00:00.000Z' },
        { id: 2, amount: 20, method: 'cash', paidAt: 'invalid-date' }
      ],
      refunds: [{
        id: 1,
        amount: 10,
        method: 'cash',
        refundedAt: '2026-12-01T00:00:00.000Z',
        reason: 'Test'
      }]
    };

    expect(getInvoiceCashFlowEvents(invoice)).toHaveLength(1);
    expect(getInvoiceCashFlowSummary(invoice, { year: '2026', month: '12' })).toMatchObject({
      cashReceived: 0,
      amountRefunded: 10,
      netCashFlow: -10,
      eventCount: 1
    });
    expect(getInvoiceCashFlowEvents({ ...invoice, status: 'void' })).toEqual([]);
  });
});
