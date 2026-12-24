export function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const rawLocal = window.localStorage.getItem(key);
    if (rawLocal !== null) {
      return JSON.parse(rawLocal) as T;
    }
  } catch {
    // Fallback to sessionStorage
  }

  try {
    const rawSession = window.sessionStorage.getItem(key);
    if (rawSession !== null) {
      return JSON.parse(rawSession) as T;
    }
  } catch {
    // Fallback to in-memory default
  }

  return fallback;
}

export function writeStorageJson<T>(
  key: string,
  value: T,
  protectedKeys: readonly string[] = [],
): void {
  const serialized = JSON.stringify(value);
  try {
    window.localStorage.setItem(key, serialized);
    // Clean up redundant sessionStorage mirror when localStorage succeeds
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
    return;
  } catch {
    // QuotaExceededError or localStorage blocked: remove only this non-protected key from localStorage
    if (!protectedKeys.includes(key)) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    }
  }

  try {
    window.sessionStorage.setItem(key, serialized);
  } catch {
    // In-memory store state remains intact
  }
}

export function removeStorageKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
