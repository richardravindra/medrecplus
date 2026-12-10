import type { Invoice, InvoicePayment, InvoiceStatus } from '../types';

export interface InvoicePaymentSummary {
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatus;
}

const MONEY_PRECISION = 100;
const PAYMENT_TOLERANCE = 1 / MONEY_PRECISION;

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * MONEY_PRECISION) / MONEY_PRECISION;
}

function sumValidPayments(payments: readonly InvoicePayment[] = []): number {
  return roundMoney(
    payments.reduce((total, payment) => {
      return total + (Number.isFinite(payment.amount) && payment.amount > 0 ? payment.amount : 0);
    }, 0)
  );
}

/** Legacy invoices marked paid remain settled even without historical payment entries. */
export function getInvoicePaymentSummary(invoice: Invoice): InvoicePaymentSummary {
  const totalAmount = roundMoney(
    Number.isFinite(invoice.totalAmount) ? Math.max(0, invoice.totalAmount) : 0
  );
  const hasPaymentHistory = Boolean(invoice.payments && invoice.payments.length > 0);
  const recordedAmount = hasPaymentHistory
    ? sumValidPayments(invoice.payments)
    : invoice.status === 'paid'
      ? totalAmount
      : 0;
  const amountPaid = roundMoney(Math.min(totalAmount, recordedAmount));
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

  return { totalAmount, amountPaid, balanceDue, status };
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
