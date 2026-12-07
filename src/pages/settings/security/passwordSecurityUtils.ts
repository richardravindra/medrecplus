export type PasswordStrengthColor = 'danger' | 'warning' | 'success';

export interface PasswordStrength {
  score: number;
  feedback: string[];
  color: PasswordStrengthColor;
}

export interface TimeoutOption {
  value: number;
  label: string;
  description: string;
}

export const TIMEOUT_OPTIONS: TimeoutOption[] = [
  { value: 5, label: '5 minutes', description: 'Very secure' },
  { value: 15, label: '15 minutes', description: 'Secure' },
  { value: 30, label: '30 minutes', description: 'Balanced' },
  { value: 60, label: '1 hour', description: 'Convenient' },
  { value: 120, label: '2 hours', description: 'Less secure' },
  { value: 180, label: '3 hours', description: 'Least secure' },
  { value: 0, label: 'Never', description: 'Not recommended' }
];

export function calculatePasswordStrength(password: string): PasswordStrength {
  const feedback: string[] = [];
  let score = 0;

  if (password.length >= 8) score += 20;
  else feedback.push('At least 8 characters');

  if (password.length >= 12) score += 20;
  else feedback.push('12+ characters for stronger security');

  if (/[A-Z]/.test(password)) score += 15;
  else feedback.push('One uppercase letter');

  if (/[a-z]/.test(password)) score += 15;
  else feedback.push('One lowercase letter');

  if (/[0-9]/.test(password)) score += 15;
  else feedback.push('One number');

  if (/[^A-Za-z0-9]/.test(password)) score += 15;
  else feedback.push('One special character');

  const color: PasswordStrengthColor =
    score < 40 ? 'danger' : score < 70 ? 'warning' : 'success';

  return { score, feedback, color };
}

export function getNewPasswordError(password: string, currentPassword: string): string {
  if (!password) return '';
  if (password.length < 8) return 'Must be at least 8 characters';
  if (!/[0-9]/.test(password)) return 'Must contain at least one number';
  if (!/[a-zA-Z]/.test(password)) return 'Must contain at least one letter';
  if (currentPassword === password) return 'Must be different from current password';
  return '';
}

export function getPasswordConfirmationError(
  confirmPassword: string,
  newPassword: string
): string {
  if (!confirmPassword || !newPassword) return '';
  return confirmPassword === newPassword ? '' : 'Passwords do not match';
}

export function getSetupPasswordError(password: string): string {
  if (!password) return '';
  if (password.length < 8) return 'Must be at least 8 characters';
  if (!/[A-Z]/.test(password)) return 'Must contain at least one uppercase letter';
  if (!/[a-z]/.test(password)) return 'Must contain at least one lowercase letter';
  if (!/[0-9]/.test(password)) return 'Must contain at least one number';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Must contain at least one special character';
  return '';
}

export function getTimeoutColor(minutes: number): 'danger' | 'success' | 'warning' {
  if (minutes === 0) return 'danger';
  if (minutes <= 15) return 'success';
  if (minutes <= 30) return 'warning';
  return 'danger';
}

export function getTimeoutSecurityLevel(minutes: number): string {
  if (minutes === 0) return '⚠️ Not Secure';
  if (minutes <= 15) return '🔒 Very Secure';
  if (minutes <= 30) return '🔐 Secure';
  return '🔓 Less Secure';
}
