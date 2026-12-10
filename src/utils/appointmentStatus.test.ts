import { describe, expect, it } from 'vitest';
import {
  getAppointmentStatus,
  getAppointmentStatusColor,
  getAppointmentStatusLabel,
  getAvailableAppointmentStatusTransitions,
  matchesAppointmentStatus
} from './appointmentStatus';

describe('appointment status helpers', () => {
  it('defaults missing and unknown legacy values to scheduled', () => {
    expect(getAppointmentStatus()).toBe('scheduled');
    expect(getAppointmentStatus(null)).toBe('scheduled');
    expect(getAppointmentStatus('unknown' as never)).toBe('scheduled');
    expect(getAppointmentStatusLabel()).toBe('Scheduled');
  });

  it('provides a label and visual color for each lifecycle state', () => {
    expect(getAppointmentStatusLabel('confirmed')).toBe('Confirmed');
    expect(getAppointmentStatusColor('completed')).toBe('success');
    expect(getAppointmentStatusColor('cancelled')).toBe('danger');
    expect(getAppointmentStatusLabel('no_show')).toBe('No-show');
  });

  it('filters legacy records as scheduled and supports every explicit status', () => {
    expect(matchesAppointmentStatus(undefined, 'scheduled')).toBe(true);
    expect(matchesAppointmentStatus(null, 'scheduled')).toBe(true);
    expect(matchesAppointmentStatus('confirmed', 'scheduled')).toBe(false);
    expect(matchesAppointmentStatus('confirmed', 'confirmed')).toBe(true);
    expect(matchesAppointmentStatus('cancelled', 'cancelled')).toBe(true);
    expect(matchesAppointmentStatus('completed', 'all')).toBe(true);
  });

  it('allows active appointments to move through operational states', () => {
    expect(getAvailableAppointmentStatusTransitions('scheduled')).toEqual([
      'confirmed',
      'completed',
      'cancelled',
      'no_show'
    ]);
    expect(getAvailableAppointmentStatusTransitions('confirmed')).toContain('completed');
  });

  it('keeps completed appointments terminal and allows cancelled or no-show records to reopen', () => {
    expect(getAvailableAppointmentStatusTransitions('completed')).toEqual([]);
    expect(getAvailableAppointmentStatusTransitions('cancelled')).toEqual(['scheduled']);
    expect(getAvailableAppointmentStatusTransitions('no_show')).toEqual(['scheduled']);
  });
});
