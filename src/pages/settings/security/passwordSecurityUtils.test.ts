import { describe, expect, it } from 'vitest';
import {
  calculatePasswordStrength,
  getNewPasswordError,
  getPasswordConfirmationError,
  getSetupPasswordError,
  getTimeoutColor,
  getTimeoutSecurityLevel
} from './passwordSecurityUtils';

describe('passwordSecurityUtils', () => {
  it('scores passwords and returns actionable feedback', () => {
    expect(calculatePasswordStrength('Str0ng!Passphrase').score).toBe(100);
    expect(calculatePasswordStrength('weak').feedback).toContain('At least 8 characters');
  });

  it('validates a changed password without requiring setup-only special characters', () => {
    expect(getNewPasswordError('NewPass123', 'OldPass123')).toBe('');
    expect(getNewPasswordError('OldPass123', 'OldPass123')).toContain('different');
    expect(getNewPasswordError('short', 'OldPass123')).toContain('8 characters');
  });

  it('requires stronger complexity when setting up encryption', () => {
    expect(getSetupPasswordError('StrongPass123!')).toBe('');
    expect(getSetupPasswordError('StrongPass123')).toContain('special character');
  });

  it('checks confirmation fields', () => {
    expect(getPasswordConfirmationError('abc', 'abc')).toBe('');
    expect(getPasswordConfirmationError('abc', 'def')).toBe('Passwords do not match');
    expect(getPasswordConfirmationError('', 'def')).toBe('');
  });

  it('maps session timeouts to security levels', () => {
    expect(getTimeoutColor(5)).toBe('success');
    expect(getTimeoutColor(30)).toBe('warning');
    expect(getTimeoutColor(0)).toBe('danger');
    expect(getTimeoutSecurityLevel(15)).toContain('Very Secure');
  });
});
