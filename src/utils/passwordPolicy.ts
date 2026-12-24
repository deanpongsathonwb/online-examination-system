export type PasswordStrengthLevel = 'weak' | 'medium' | 'strong';

export function evaluatePasswordStrength(password: string): {
  level: PasswordStrengthLevel;
  valid: boolean;
} {
  const hasMinLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecialOrUpper = /[A-Z]/.test(password) && /[^A-Za-z0-9]/.test(password);

  if (!hasMinLen || !hasLetter || !hasDigit) {
    return { level: 'weak', valid: false };
  }
  if (password.length >= 10 && hasSpecialOrUpper) {
    return { level: 'strong', valid: true };
  }
  return { level: 'medium', valid: true };
}
