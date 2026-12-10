import type { Invoice } from '../types';

export interface CashFlowPeriod {
  year?: string;
  month?: string;
}

export interface InvoiceCashFlowEvent {
  type: 'payment' | 'refund';
  date: string;
  /** Positive for cash received; negative for cash returned. */
  amount: number;
  legacy?: boolean;
}

export interface InvoiceCashFlowSummary {
  cashReceived: number;
  amountRefunded: number;
  netCashFlow: number;
  eventCount: number;
}

const MONEY_PRECISION = 100;

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * MONEY_PRECISION) / MONEY_PRECISION;
}

function isValidDate(value: string | undefined): value is string {
  return Boolean(value && Number.isFinite(Date.parse(value)));
}

/**
 * Converts payment and refund ledger entries into dated cash-flow events.
 * Legacy invoices marked paid are represented by one synthetic receipt on the
 * invoice date because their original payment timestamp was never stored.
 */
export function getInvoiceCashFlowEvents(invoice: Invoice): InvoiceCashFlowEvent[] {
  if (invoice.status === 'void') return [];

  const events: InvoiceCashFlowEvent[] = [];

  (invoice.payments || []).forEach(payment => {
    if (
      Number.isFinite(payment.amount) &&
      payment.amount > 0 &&
      isValidDate(payment.paidAt)
    ) {
      events.push({
        type: 'payment',
        date: payment.paidAt,
        amount: roundMoney(payment.amount)
      });
    }
  });

  if ((!invoice.payments || invoice.payments.length === 0) && invoice.status === 'paid') {
    const legacyDate = [invoice.date, invoice.created_at].find(isValidDate);
    if (legacyDate && Number.isFinite(invoice.totalAmount) && invoice.totalAmount > 0) {
      events.push({
        type: 'payment',
        date: legacyDate,
        amount: roundMoney(invoice.totalAmount),
        legacy: true
      });
    }
  }

  (invoice.refunds || []).forEach(refund => {
    if (
      Number.isFinite(refund.amount) &&
      refund.amount > 0 &&
      isValidDate(refund.refundedAt)
    ) {
      events.push({
        type: 'refund',
        date: refund.refundedAt,
        amount: -roundMoney(refund.amount)
      });
    }
  });

  return events.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

export function matchesCashFlowPeriod(
  event: InvoiceCashFlowEvent,
  period: CashFlowPeriod = {}
): boolean {
  const date = new Date(event.date);
  if (Number.isNaN(date.getTime())) return false;

  const eventMonth = String(date.getMonth() + 1).padStart(2, '0');
  const eventYear = String(date.getFullYear());

  return (
    (!period.year || eventYear === period.year) &&
    (!period.month || eventMonth === period.month)
  );
}

export function getInvoiceCashFlowSummary(
  invoice: Invoice,
  period: CashFlowPeriod = {}
): InvoiceCashFlowSummary {
  let cashReceived = 0;
  let amountRefunded = 0;
  let eventCount = 0;

  getInvoiceCashFlowEvents(invoice)
    .filter(event => matchesCashFlowPeriod(event, period))
    .forEach(event => {
      eventCount += 1;
      if (event.type === 'payment') {
        cashReceived += event.amount;
      } else {
        amountRefunded += Math.abs(event.amount);
      }
    });

  cashReceived = roundMoney(cashReceived);
  amountRefunded = roundMoney(amountRefunded);

  return {
    cashReceived,
    amountRefunded,
    netCashFlow: roundMoney(cashReceived - amountRefunded),
    eventCount
  };
}
