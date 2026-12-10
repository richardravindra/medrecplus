import type { Appointment } from '../types';

export interface AppointmentSlot {
  id?: number;
  patientId: number;
  operatorId: number;
  date: string;
  durationMinutes?: number;
}

export interface AppointmentConflict {
  appointment: AppointmentSlot;
  patientConflict: boolean;
  operatorConflict: boolean;
}

const DEFAULT_APPOINTMENT_DURATION_MINUTES = 30;

function getDurationMinutes(duration?: number): number {
  return Number.isFinite(duration) && duration !== undefined && duration > 0
    ? duration
    : DEFAULT_APPOINTMENT_DURATION_MINUTES;
}

/**
 * Finds appointments that overlap with a proposed slot for the same patient
 * or operator. Intervals are half-open, so a visit ending at 10:30 does not
 * conflict with another visit starting at 10:30.
 *
 * Older appointment records without a duration are treated as 30-minute slots.
 */
export function findAppointmentConflicts(
  candidate: AppointmentSlot,
  appointments: readonly Appointment[]
): AppointmentConflict[] {
  const candidateStart = Date.parse(candidate.date);
  const candidateDuration = getDurationMinutes(candidate.durationMinutes);

  if (!Number.isFinite(candidateStart)) {
    return [];
  }

  const candidateEnd = candidateStart + candidateDuration * 60_000;

  return appointments.flatMap(appointment => {
    if (appointment.status === 'cancelled') {
      return [];
    }

    if (candidate.id !== undefined && appointment.id === candidate.id) {
      return [];
    }

    const existingStart = Date.parse(appointment.date);
    if (!Number.isFinite(existingStart)) {
      return [];
    }

    const existingEnd =
      existingStart + getDurationMinutes(appointment.durationMinutes) * 60_000;
    const overlaps = candidateStart < existingEnd && candidateEnd > existingStart;

    if (!overlaps) {
      return [];
    }

    const patientConflict =
      candidate.patientId > 0 && appointment.patientId === candidate.patientId;
    const operatorConflict =
      candidate.operatorId > 0 && appointment.operatorId === candidate.operatorId;

    return patientConflict || operatorConflict
      ? [{ appointment, patientConflict, operatorConflict }]
      : [];
  });
}

/** Formats a Date for a native datetime-local input in the user's local time zone. */
export function toDateTimeLocalInput(date: Date): string {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}
