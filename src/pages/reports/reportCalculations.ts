import { Appointment, Invoice, Operator, Patient } from '../../types';
import { getInvoicePaymentSummary } from '../../utils/invoicePayments';

export interface ReportFilters {
  year: string;
  month: string;
  operators: number[];
  limit?: number;
  offset?: number;
}

export interface ReportData {
  operatorId: number;
  operatorName: string;
  appointmentCount: number;
  invoiceCount: number;
  revenue: number;
}

export interface CachedReportData {
  appointments: Appointment[];
  invoices: Invoice[];
  totalAppointments: number;
  totalInvoices: number;
}

export function filterReportCollections(
  appointments: Appointment[],
  invoices: Invoice[],
  filters: ReportFilters
): CachedReportData {
  const filteredAppointments = appointments.filter(appointment => {
    const appointmentDate = new Date(appointment.date);
    if (Number.isNaN(appointmentDate.getTime())) return false;

    const appointmentMonth = String(appointmentDate.getMonth() + 1).padStart(2, '0');
    const appointmentYear = String(appointmentDate.getFullYear());

    return (
      (!filters.year || appointmentYear === filters.year) &&
      (!filters.month || appointmentMonth === filters.month) &&
      (filters.operators.length === 0 || filters.operators.includes(appointment.operatorId))
    );
  });

  const filteredInvoices = invoices.filter(invoice => {
    const paymentSummary = getInvoicePaymentSummary(invoice);
    if (paymentSummary.status === 'void' || paymentSummary.amountPaid <= 0) return false;

    const dateToCheck = invoice.appointmentDate || invoice.date || invoice.created_at;
    const invoiceDate = new Date(dateToCheck);
    if (Number.isNaN(invoiceDate.getTime())) return false;

    const invoiceMonth = String(invoiceDate.getMonth() + 1).padStart(2, '0');
    const invoiceYear = String(invoiceDate.getFullYear());

    return (
      (!filters.year || invoiceYear === filters.year) &&
      (!filters.month || invoiceMonth === filters.month) &&
      (filters.operators.length === 0 || filters.operators.includes(invoice.operatorId))
    );
  });

  return {
    appointments: filteredAppointments,
    invoices: filteredInvoices,
    totalAppointments: appointments.length,
    totalInvoices: invoices.length
  };
}

export function aggregateOperatorReports(
  appointments: Appointment[],
  invoices: Invoice[],
  operators: Operator[],
  selectedOperatorIds: number[]
): ReportData[] {
  const relevantOperators =
    selectedOperatorIds.length > 0
      ? operators.filter(operator => selectedOperatorIds.includes(operator.id))
      : operators;

  const operatorMap = new Map<
    number,
    { name: string; appointmentCount: number; invoiceCount: number; revenue: number }
  >();

  relevantOperators.forEach(operator => {
    operatorMap.set(operator.id, {
      name: operator.name,
      appointmentCount: 0,
      invoiceCount: 0,
      revenue: 0
    });
  });

  appointments.forEach(appointment => {
    const current = operatorMap.get(appointment.operatorId);
    if (current) current.appointmentCount += 1;
  });

  invoices.forEach(invoice => {
    const current = operatorMap.get(invoice.operatorId);
    if (current) {
      const paymentSummary = getInvoicePaymentSummary(invoice);
      if (paymentSummary.status !== 'void' && paymentSummary.amountPaid > 0) {
        current.invoiceCount += 1;
        current.revenue += paymentSummary.amountPaid;
      }
    }
  });

  return Array.from(operatorMap.entries())
    .map(([operatorId, data]) => ({
      operatorId,
      operatorName: data.name,
      appointmentCount: data.appointmentCount,
      invoiceCount: data.invoiceCount,
      revenue: data.revenue
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

export function buildPatientSearchIndex(patients: Patient[]): Map<string, Patient[]> {
  const index = new Map<string, Patient[]>();

  const add = (key: string, patient: Patient) => {
    if (!key) return;
    const bucket = index.get(key) || [];
    bucket.push(patient);
    index.set(key, bucket);
  };

  patients.forEach(patient => {
    // Index every searchable character so substring searches such as "smith"
    // still find "Alice Smith" without scanning the full patient list.
    const searchableText = `${patient.name || ''} ${patient.record_number || ''}`.toLowerCase();
    const uniqueCharacters = new Set(searchableText.replace(/\s/g, '').split(''));
    uniqueCharacters.forEach(character => add(character, patient));
  });

  return index;
}

export function searchIndexedPatients(
  searchTerm: string,
  patientIndex: Map<string, Patient[]>,
  limit = 50
): Patient[] {
  const normalized = searchTerm.trim().toLowerCase();
  if (!normalized) return [];

  const matches = (patient: Patient) =>
    patient.name?.toLowerCase().includes(normalized) ||
    patient.record_number?.toLowerCase().includes(normalized);

  const results = (patientIndex.get(normalized.charAt(0)) || []).filter(matches);

  results.sort((a, b) => {
    const aNameExact = a.name?.toLowerCase() === normalized;
    const bNameExact = b.name?.toLowerCase() === normalized;
    const aRecordExact = a.record_number?.toLowerCase() === normalized;
    const bRecordExact = b.record_number?.toLowerCase() === normalized;

    if (aNameExact && !bNameExact) return -1;
    if (!aNameExact && bNameExact) return 1;
    if (aRecordExact && !bRecordExact) return -1;
    if (!aRecordExact && bRecordExact) return 1;
    return a.name.localeCompare(b.name);
  });

  return results.slice(0, limit);
}
