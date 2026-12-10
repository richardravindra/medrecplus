import { describe, expect, it } from 'vitest';
import {
  findAppointmentConflicts,
  toDateTimeLocalInput,
  type AppointmentSlot
} from './appointmentScheduling';
import type { Appointment } from '../types';

const baseTime = '2026-12-10T09:00:00.000Z';

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 1,
    patientName: 'Alex Patient',
    patientId: 10,
    operatorName: 'Dr. One',
    operatorId: 2,
    date: baseTime,
    vitalSigns: {
      bloodPressure: '',
      respirationRate: 0,
      heartRate: 0,
      borgScale: 0
    },
    treatments: [],
    totalPrice: 0,
    created_at: baseTime,
    ...overrides
  };
}

const candidate: AppointmentSlot = {
  patientId: 11,
  operatorId: 2,
  date: baseTime,
  durationMinutes: 30
};

describe('findAppointmentConflicts', () => {
  it('detects an overlapping appointment for the same operator', () => {
    const conflict = makeAppointment({ patientId: 99 });

    expect(findAppointmentConflicts(candidate, [conflict])).toEqual([
      {
        appointment: conflict,
        patientConflict: false,
        operatorConflict: true
      }
    ]);
  });

  it('detects an overlapping appointment for the same patient with another operator', () => {
    const conflict = makeAppointment({ operatorId: 8 });

    expect(findAppointmentConflicts({ ...candidate, patientId: 10 }, [conflict])).toEqual([
      {
        appointment: conflict,
        patientConflict: true,
        operatorConflict: false
      }
    ]);
  });

  it('allows back-to-back appointments', () => {
    const adjacent = makeAppointment({
      date: '2026-12-10T09:30:00.000Z',
      patientId: 11
    });

    expect(findAppointmentConflicts(candidate, [adjacent])).toHaveLength(0);
  });

  it('allows overlapping appointments for different patients and operators', () => {
    const unrelated = makeAppointment({ patientId: 99, operatorId: 8 });

    expect(findAppointmentConflicts(candidate, [unrelated])).toHaveLength(0);
  });

  it('does not block a slot with a cancelled appointment', () => {
    const cancelled = makeAppointment({
      patientId: 99,
      status: 'cancelled'
    });

    expect(findAppointmentConflicts(candidate, [cancelled])).toHaveLength(0);
  });

  it('uses a 30-minute duration for legacy appointments without duration metadata', () => {
    const legacy = makeAppointment({
      date: '2026-12-10T09:20:00.000Z',
      patientId: 99
    });

    expect(findAppointmentConflicts(candidate, [legacy])).toHaveLength(1);
  });

  it('ignores appointments with invalid dates and excludes the edited appointment id', () => {
    const invalid = makeAppointment({ date: 'not-a-date' });
    const sameAppointment = makeAppointment({ id: 7 });
    const updatedCandidate = { ...candidate, id: 7 };

    expect(findAppointmentConflicts(updatedCandidate, [invalid, sameAppointment])).toHaveLength(0);
  });

  it('formats a date for the local datetime input without shifting the displayed clock time', () => {
    const date = new Date(2026, 11, 10, 9, 5);

    expect(toDateTimeLocalInput(date)).toBe('2026-12-10T09:05');
  });
});
