import { getLocalFallbackConstants, getLocalFallbackSeed } from './localFallbackData';

let cachedConstants: unknown = null;
let cachedSeed: Record<string, unknown> | null = null;
let cachedSeedHash: string | null = null;

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function getRuntimeConstants<T>(): T {
  if (cachedConstants !== null) {
    return cachedConstants as T;
  }

  if (typeof document !== 'undefined') {
    const el = document.getElementById('gas-constants');
    const raw = el?.textContent?.trim();
    if (raw) {
      cachedConstants = JSON.parse(raw);
      return cachedConstants as T;
    }
  }

  const fallback = getLocalFallbackConstants();
  if (fallback !== null) {
    cachedConstants = fallback;
    return cachedConstants as T;
  }

  throw new Error('Runtime constants (#gas-constants) are missing.');
}

export function getRuntimeSeedPayload(): Record<string, unknown> {
  if (cachedSeed !== null) {
    return cachedSeed;
  }

  if (typeof document !== 'undefined') {
    const el = document.getElementById('gas-seed');
    const raw = el?.textContent?.trim();
    if (raw) {
      cachedSeedHash = fnv1aHash(raw);
      cachedSeed = JSON.parse(raw) as Record<string, unknown>;
      return cachedSeed;
    }
  }

  const fallback = getLocalFallbackSeed();
  if (fallback !== null) {
    cachedSeed = fallback;
    return cachedSeed;
  }

  throw new Error('Runtime seed data (#gas-seed) is missing.');
}

export function getRuntimeSetupStatus(): {
  needsSetup: boolean;
  primaryBootstrapLocked: boolean;
} {
  if (typeof document !== 'undefined') {
    const el = document.getElementById('gas-setup-status');
    const raw = el?.textContent?.trim();
    if (raw) {
      try {
        return JSON.parse(raw) as { needsSetup: boolean; primaryBootstrapLocked: boolean };
      } catch {
        // Fallback below
      }
    }
  }
  return { needsSetup: false, primaryBootstrapLocked: true };
}

export function getRuntimeSeedHash(): string | null {
  if (cachedSeedHash !== null) {
    return cachedSeedHash;
  }

  if (typeof document !== 'undefined') {
    const el = document.getElementById('gas-seed');
    const raw = el?.textContent?.trim();
    if (raw) {
      cachedSeedHash = fnv1aHash(raw);
      return cachedSeedHash;
    }
  }

  return null;
}
