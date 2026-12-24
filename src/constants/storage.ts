export const STORAGE_PREFIX = import.meta.env.VITE_STORAGE_PREFIX || 'oes_th_';

export const SEED_VERSION = '2026.12.22.5';

export const STORAGE_KEYS = {
  SEED_VERSION: `${STORAGE_PREFIX}seed_version`,
  AUTH_STATE: `${STORAGE_PREFIX}auth_state`,
  USERS_STATE: `${STORAGE_PREFIX}users_state`,
  APP_STATE: `${STORAGE_PREFIX}app_state`,
  UI_STATE: `${STORAGE_PREFIX}ui_state`,
} as const;
