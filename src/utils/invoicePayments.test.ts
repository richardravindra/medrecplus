import { describe, expect, it } from 'vitest';
import type { Invoice, InvoicePayment, InvoiceRefund } from '../types';
import {
  getInvoicePaymentSummary,
  getInvoiceStatusColor,
  getInvoiceStatusLabel,
  recordInvoicePayment,
  recordInvoiceRefund
} from './invoicePayments';

const baseInvoice: Invoice = {
  id: 12,
  invoiceNumber: 'INV-202612-0012',
  appointmentId: 20,
  patientName: 'Alex Patient',
  patientId: 10,
  operatorName: 'Dr. One',
  operatorId: 2,
  date: '2026-12-10T09:00:00.000Z',
  appointmentDate: '2026-12-10T09:00:00.000Z',
  vitalSigns: {
    bloodPressure: '',
    respirationRate: 0,
    heartRate: 0,
    borgScale: 0
  },
  treatments: [],
  totalAmount: 250000,
  status: 'unpaid',
  created_at: '2026-12-10T09:00:00.000Z'
};

function payment(overrides: Partial<InvoicePayment> = {}): InvoicePayment {
  return {
    id: 1,
    amount: 100000,
    method: 'cash',
    paidAt: '2026-12-10T09:30:00.000Z',
    ...overrides
  };
}

function refund(overrides: Partial<InvoiceRefund> = {}): InvoiceRefund {
  return {
    id: 1,
    amount: 50000,
    method: 'cash',
    refundedAt: '2026-12-10T10:00:00.000Z',
    reason: 'Duplicate charge',
    ...overrides
  };
}

describe('invoice payment and refund helpers', () => {
  it('returns the full balance for an unpaid invoice', () => {
    expect(getInvoicePaymentSummary(baseInvoice)).toEqual({
      totalAmount: 250000,
      amountPaid: 0,
      amountRefunded: 0,
      balanceDue: 250000,
      status: 'unpaid'
    });
  });

  it('calculates partial payments and outstanding balances', () => {
    const invoice = { ...baseInvoice, status: 'partially_paid' as const, payments: [payment()] };
    expect(getInvoicePaymentSummary(invoice)).toEqual({
      totalAmount: 250000,
      amountPaid: 100000,
      amountRefunded: 0,
      balanceDue: 150000,
      status: 'partially_paid'
    });
    expect(getInvoiceStatusLabel('partially_paid')).toBe('Partially paid');
    expect(getInvoiceStatusColor('partially_paid')).toBe('primary');
  });

  it('recognizes legacy paid invoices without a payment ledger as settled', () => {
    expect(getInvoicePaymentSummary({ ...baseInvoice, status: 'paid' })).toEqual({
      totalAmount: 250000,
      amountPaid: 250000,
      amountRefunded: 0,
      balanceDue: 0,
      status: 'paid'
    });
  });

  it('keeps void invoices void and prevents payments or refunds against them', () => {
    const invoice = {
      ...baseInvoice,
      status: 'void' as const,
      payments: [payment({ amount: 100000 })]
    };
    expect(getInvoicePaymentSummary(invoice).status).toBe('void');
    expect(() => recordInvoicePayment(invoice, payment())).toThrow(/void invoice/i);
    expect(() => recordInvoiceRefund(invoice, refund())).toThrow(/void invoice/i);
  });

  it('appends a partial payment and then marks the invoice paid when settled', () => {
    const partial = recordInvoicePayment(baseInvoice, payment({ id: 2, amount: 100000 }));
    const afterPartial = { ...baseInvoice, ...partial };
    expect(partial.status).toBe('partially_paid');
    expect(getInvoicePaymentSummary(afterPartial).balanceDue).toBe(150000);

    const final = recordInvoicePayment(
      afterPartial,
      payment({ id: 3, amount: 150000, method: 'bank_transfer' })
    );
    expect(final.status).toBe('paid');
    expect(final.payments).toHaveLength(2);
    expect(getInvoicePaymentSummary({ ...afterPartial, ...final }).balanceDue).toBe(0);
  });

  it('rejects zero, negative, non-finite, and over-balance payments', () => {
    expect(() => recordInvoicePayment(baseInvoice, payment({ amount: 0 }))).toThrow(/greater than zero/i);
    expect(() => recordInvoicePayment(baseInvoice, payment({ amount: -1 }))).toThrow(/greater than zero/i);
    expect(() => recordInvoicePayment(baseInvoice, payment({ amount: Number.NaN }))).toThrow(/greater than zero/i);
    expect(() => recordInvoicePayment(baseInvoice, payment({ amount: 250001 }))).toThrow(/outstanding balance/i);
  });

  it('rejects additional payments once the invoice is fully paid', () => {
    const paid = { ...baseInvoice, status: 'paid' as const, payments: [payment({ amount: 250000 })] };
    expect(() => recordInvoicePayment(paid, payment())).toThrow(/fully paid/i);
  });

  it('records partial refunds and reopens the outstanding balance', () => {
    const paid = {
      ...baseInvoice,
      status: 'paid' as const,
      payments: [payment({ amount: 250000 })]
    };
    const updates = recordInvoiceRefund(paid, refund());
    const updated = { ...paid, ...updates };

    expect(updates.status).toBe('partially_paid');
    expect(getInvoicePaymentSummary(updated)).toEqual({
      totalAmount: 250000,
      amountPaid: 200000,
      amountRefunded: 50000,
      balanceDue: 50000,
      status: 'partially_paid'
    });
  });

  it('supports multiple refunds but prevents cumulative refunds above net payments', () => {
    const paid = {
      ...baseInvoice,
      status: 'paid' as const,
      payments: [payment({ amount: 250000 })]
    };
    const first = recordInvoiceRefund(paid, refund({ amount: 100000 }));
    const afterFirst = { ...paid, ...first };
    const second = recordInvoiceRefund(afterFirst, refund({ id: 2, amount: 150000 }));
    const afterSecond = { ...afterFirst, ...second };

    expect(getInvoicePaymentSummary(afterSecond)).toMatchObject({
      amountPaid: 0,
      amountRefunded: 250000,
      balanceDue: 250000,
      status: 'unpaid'
    });
    expect(() => recordInvoiceRefund(afterSecond, refund({ amount: 1 }))).toThrow(/no remaining paid amount/i);
  });

  it('accepts a repayment after a refund reopens the balance', () => {
    const paid = {
      ...baseInvoice,
      status: 'paid' as const,
      payments: [payment({ amount: 250000 })]
    };
    const refunded = recordInvoiceRefund(paid, refund({ amount: 50000 }));
    const afterRefund = { ...paid, ...refunded };

    const repayment = recordInvoicePayment(afterRefund, payment({ id: 2, amount: 50000 }));
    const afterRepayment = { ...afterRefund, ...repayment };

    expect(getInvoicePaymentSummary(afterRepayment)).toMatchObject({
      totalAmount: 250000,
      amountPaid: 250000,
      amountRefunded: 50000,
      balanceDue: 0,
      status: 'paid'
    });
  });

  it('rejects refunds without payment history, a reason, a valid date, or a valid amount', () => {
    const legacyPaid = { ...baseInvoice, status: 'paid' as const };
    expect(() => recordInvoiceRefund(legacyPaid, refund())).toThrow(/legacy invoice/i);

    const paid = {
      ...baseInvoice,
      status: 'paid' as const,
      payments: [payment({ amount: 250000 })]
    };
    expect(() => recordInvoiceRefund(paid, refund({ amount: 0 }))).toThrow(/greater than zero/i);
    expect(() => recordInvoiceRefund(paid, refund({ amount: -1 }))).toThrow(/greater than zero/i);
    expect(() => recordInvoiceRefund(paid, refund({ amount: 250001 }))).toThrow(/net amount paid/i);
    expect(() => recordInvoiceRefund(paid, refund({ reason: '  ' }))).toThrow(/reason is required/i);
    expect(() => recordInvoiceRefund(paid, refund({ refundedAt: 'not-a-date' }))).toThrow(/date is invalid/i);
  });
});
