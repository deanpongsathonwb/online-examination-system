/**
 * Universal field normalization helpers for consistent canonical storage
 * and backward-compatible lookups across frontend stores and forms.
 * Secrets/passwords are intentionally excluded and must stay verbatim.
 */

export function normalizeIdentifier(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export function normalizeCode(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

export function normalizePhone(value: unknown): string {
  return String(value ?? '').replace(/[\s-]/g, '');
}

export function normalizeText(value: unknown): string {
  return String(value ?? '').trim();
}

export function normalizeId(value: unknown): string {
  return String(value ?? '').trim();
}
