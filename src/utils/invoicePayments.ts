import type { Invoice, InvoicePayment, InvoiceRefund, InvoiceStatus } from '../types';

export interface InvoicePaymentSummary {
  totalAmount: number;
  /** Payments received, less refunds already issued. */
  amountPaid: number;
  amountRefunded: number;
  balanceDue: number;
  status: InvoiceStatus;
}

const MONEY_PRECISION = 100;
const PAYMENT_TOLERANCE = 1 / MONEY_PRECISION;

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * MONEY_PRECISION) / MONEY_PRECISION;
}

function sumValidAmounts(items: readonly { amount: number }[] = []): number {
  return roundMoney(
    items.reduce((total, item) => {
      return total + (Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0);
    }, 0)
  );
}

/** Legacy paid invoices remain settled even when no historical payment entries exist. */
export function getInvoicePaymentSummary(invoice: Invoice): InvoicePaymentSummary {
  const totalAmount = roundMoney(
    Number.isFinite(invoice.totalAmount) ? Math.max(0, invoice.totalAmount) : 0
  );
  const hasPaymentHistory = Boolean(invoice.payments && invoice.payments.length > 0);
  const grossAmountPaid = hasPaymentHistory
    ? sumValidAmounts(invoice.payments)
    : invoice.status === 'paid'
      ? totalAmount
      : 0;
  const amountRefunded = roundMoney(
    Math.min(grossAmountPaid, sumValidAmounts(invoice.refunds))
  );
  // A later repayment can make cumulative gross payments exceed the invoice total.
  // Cap the net settlement, not the gross ledger, so repayments after refunds remain visible.
  const amountPaid = roundMoney(Math.min(totalAmount, Math.max(0, grossAmountPaid - amountRefunded)));
  const balanceDue = roundMoney(Math.max(0, totalAmount - amountPaid));

  let status: InvoiceStatus;
  if (invoice.status === 'void') {
    status = 'void';
  } else if (balanceDue <= PAYMENT_TOLERANCE) {
    status = 'paid';
  } else if (amountPaid > 0) {
    status = 'partially_paid';
  } else {
    status = 'unpaid';
  }

  return { totalAmount, amountPaid, amountRefunded, balanceDue, status };
}

export function getInvoiceStatusLabel(status: InvoiceStatus): string {
  switch (status) {
    case 'partially_paid':
      return 'Partially paid';
    case 'pending':
      return 'Pending';
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

export function getInvoiceStatusColor(
  status: InvoiceStatus
): 'success' | 'primary' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'paid':
      return 'success';
    case 'partially_paid':
      return 'primary';
    case 'unpaid':
    case 'pending':
      return 'warning';
    case 'void':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function recordInvoicePayment(
  invoice: Invoice,
  payment: InvoicePayment
): Pick<Invoice, 'payments' | 'status'> {
  const summary = getInvoicePaymentSummary(invoice);
  const amount = roundMoney(payment.amount);

  if (summary.status === 'void') throw new Error('A void invoice cannot accept payments.');
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  if (summary.balanceDue <= PAYMENT_TOLERANCE) {
    throw new Error('This invoice is already fully paid.');
  }
  if (amount - summary.balanceDue > PAYMENT_TOLERANCE) {
    throw new Error('Payment amount cannot exceed the outstanding balance.');
  }
  if (!Number.isFinite(Date.parse(payment.paidAt))) {
    throw new Error('Payment date is invalid.');
  }

  const payments = [...(invoice.payments || []), { ...payment, amount }];
  const newBalance = roundMoney(summary.balanceDue - amount);

  return {
    payments,
    status: newBalance <= PAYMENT_TOLERANCE ? 'paid' : 'partially_paid'
  };
}

export function recordInvoiceRefund(
  invoice: Invoice,
  refund: InvoiceRefund
): Pick<Invoice, 'refunds' | 'status'> {
  const summary = getInvoicePaymentSummary(invoice);
  const amount = roundMoney(refund.amount);

  if (summary.status === 'void') throw new Error('A void invoice cannot be refunded.');
  if (!invoice.payments || invoice.payments.length === 0) {
    throw new Error('This legacy invoice has no payment history to refund.');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Refund amount must be greater than zero.');
  }
  if (summary.amountPaid <= PAYMENT_TOLERANCE) {
    throw new Error('There is no remaining paid amount to refund.');
  }
  if (amount - summary.amountPaid > PAYMENT_TOLERANCE) {
    throw new Error('Refund amount cannot exceed the net amount paid.');
  }
  if (!Number.isFinite(Date.parse(refund.refundedAt))) {
    throw new Error('Refund date is invalid.');
  }
  if (!refund.reason.trim()) {
    throw new Error('A refund reason is required.');
  }

  const refunds = [
    ...(invoice.refunds || []),
    { ...refund, amount, reason: refund.reason.trim() }
  ];
  const newAmountPaid = roundMoney(summary.amountPaid - amount);
  const newBalance = roundMoney(summary.totalAmount - newAmountPaid);
  const status: InvoiceStatus =
    newBalance <= PAYMENT_TOLERANCE
      ? 'paid'
      : newAmountPaid > PAYMENT_TOLERANCE
        ? 'partially_paid'
        : 'unpaid';

  return { refunds, status };
}
