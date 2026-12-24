import { SEED_VERSION, STORAGE_KEYS } from '../constants/storage';
import type {
  ActivityLog,
  Category,
  Course,
  Exam,
  Notification,
  Question,
  Submission,
  SystemSettings,
  User,
} from '../types/domain.types';
import { getRuntimeSeedHash, getRuntimeSeedPayload } from './gasRuntime';
import { removeStorageKey, writeStorageJson } from './storage';

export interface PersistedDomainState {
  categories: Category[];
  courses: Course[];
  questions: Question[];
  exams: Exam[];
  submissions: Submission[];
  notifications: Notification[];
  activityLogs: ActivityLog[];
  settings: SystemSettings;
}

export function getInitialUsersSeed(): User[] {
  const seed = getRuntimeSeedPayload();
  return (seed.users ?? []) as User[];
}

export function getInitialDomainSeed(): PersistedDomainState {
  const seed = getRuntimeSeedPayload();
  return {
    categories: (seed.categories ?? []) as Category[],
    courses: (seed.courses ?? []) as Course[],
    questions: (seed.questions ?? []) as Question[],
    exams: (seed.exams ?? []) as Exam[],
    submissions: (seed.submissions ?? []) as Submission[],
    notifications: (seed.notifications ?? []) as Notification[],
    activityLogs: (seed.activityLogs ?? []) as ActivityLog[],
    settings: seed.settings as SystemSettings,
  };
}

let reconciled = false;

export function reconcileSeedVersion(): void {
  if (reconciled) return;
  reconciled = true;

  const seedHash = getRuntimeSeedHash();
  const effectiveSeedVersion = seedHash ? `${SEED_VERSION}:${seedHash}` : SEED_VERSION;

  let storedVersion: string | null = null;
  try {
    storedVersion = window.localStorage.getItem(STORAGE_KEYS.SEED_VERSION);
  } catch {
    storedVersion = null;
  }
  if (!storedVersion) {
    try {
      storedVersion = window.sessionStorage.getItem(STORAGE_KEYS.SEED_VERSION);
    } catch {
      storedVersion = null;
    }
  }

  if (storedVersion === effectiveSeedVersion) {
    return;
  }

  // Write SEED_VERSION first independently before touching domain/seed keys
  try {
    window.localStorage.setItem(STORAGE_KEYS.SEED_VERSION, effectiveSeedVersion);
  } catch {
    // Ignore localStorage failure and ensure sessionStorage has it
  }
  try {
    window.sessionStorage.setItem(STORAGE_KEYS.SEED_VERSION, effectiveSeedVersion);
  } catch {
    // Continue in-memory
  }

  // Clear ONLY domain/seed keys; NEVER delete AUTH_STATE
  removeStorageKey(STORAGE_KEYS.USERS_STATE);
  removeStorageKey(STORAGE_KEYS.APP_STATE);
  removeStorageKey(STORAGE_KEYS.UI_STATE);

  const protectedKeys = [STORAGE_KEYS.AUTH_STATE, STORAGE_KEYS.SEED_VERSION] as const;
  writeStorageJson(STORAGE_KEYS.USERS_STATE, getInitialUsersSeed(), protectedKeys);
  writeStorageJson(STORAGE_KEYS.APP_STATE, getInitialDomainSeed(), protectedKeys);
}
