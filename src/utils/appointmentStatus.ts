import type { AppointmentStatus } from '../types';

export type AppointmentStatusColor = 'neutral' | 'primary' | 'success' | 'danger' | 'warning';

const STATUS_METADATA: Record<
  AppointmentStatus,
  { label: string; color: AppointmentStatusColor }
> = {
  scheduled: { label: 'Scheduled', color: 'neutral' },
  confirmed: { label: 'Confirmed', color: 'primary' },
  completed: { label: 'Completed', color: 'success' },
  cancelled: { label: 'Cancelled', color: 'danger' },
  no_show: { label: 'No-show', color: 'warning' }
};

const STATUS_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  scheduled: ['confirmed', 'completed', 'cancelled', 'no_show'],
  confirmed: ['scheduled', 'completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: ['scheduled'],
  no_show: ['scheduled']
};

export function getAppointmentStatus(status?: AppointmentStatus | null): AppointmentStatus {
  return status && Object.prototype.hasOwnProperty.call(STATUS_METADATA, status)
    ? status
    : 'scheduled';
}

export function getAppointmentStatusLabel(status?: AppointmentStatus | null): string {
  return STATUS_METADATA[getAppointmentStatus(status)].label;
}

export function getAppointmentStatusColor(
  status?: AppointmentStatus | null
): AppointmentStatusColor {
  return STATUS_METADATA[getAppointmentStatus(status)].color;
}

export function getAvailableAppointmentStatusTransitions(
  status?: AppointmentStatus | null
): readonly AppointmentStatus[] {
  return STATUS_TRANSITIONS[getAppointmentStatus(status)];
}

export function getAppointmentStatusActionLabel(status: AppointmentStatus): string {
  switch (status) {
    case 'scheduled':
      return 'Reopen';
    case 'confirmed':
      return 'Confirm';
    case 'completed':
      return 'Mark completed';
    case 'cancelled':
      return 'Cancel';
    case 'no_show':
      return 'Mark no-show';
  }
}

 
export function matchesAppointmentStatus(
  status: AppointmentStatus | null | undefined,
  filter: AppointmentStatus | 'all'
): boolean {
  return filter === 'all' || getAppointmentStatus(status) === filter;
}
