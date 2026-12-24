import { create } from 'zustand';
import { UI } from '../constants';
import { STORAGE_KEYS } from '../constants/storage';
import type { User } from '../types/domain.types';
import {
  authenticateServerUser,
  changeServerUserPassword,
  createServerSession,
  hasGasEnvironment,
  registerServerUser,
  registerSessionLifecycleHandlers,
  revokeServerSession,
} from '../utils/gasSync';
import { reconcileSeedVersion } from '../utils/seedReconciler';
import { removeStorageKey, writeStorageJson } from '../utils/storage';
import { useAppStore } from './app.store';
import { useUiStore } from './ui.store';

reconcileSeedVersion();

const REMEMBER_ME_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_ONLY_TTL_MS = 24 * 60 * 60 * 1000;

interface PersistedAuthState {
  currentUserId: string | null;
  sessionId: string | null;
  rememberMe: boolean;
  expiresAt: string | null;
}

interface AuthResult {
  ok: boolean;
  errorMessage?: string;
}

interface AuthStore {
  currentUserId: string | null;
  sessionId: string | null;
  expiresAt: string | null;
  getCurrentUser: () => User | null;
  login: (identifier: string, password: string, rememberMe?: boolean) => Promise<AuthResult>;
  logout: () => void;
  register: (payload: {
    fullName: string;
    username: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<AuthResult>;
  updateProfile: (patch: {
    fullName: string;
    email: string;
    phone: string;
    avatarId: string;
    avatarDataUrl?: string | null;
  }) => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthResult>;
}

function readStoredAuthState(): PersistedAuthState {
  const empty: PersistedAuthState = {
    currentUserId: null,
    sessionId: null,
    rememberMe: false,
    expiresAt: null,
  };

  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(STORAGE_KEYS.AUTH_STATE);
  } catch {
    raw = null;
  }
  if (!raw) {
    try {
      raw = window.localStorage.getItem(STORAGE_KEYS.AUTH_STATE);
    } catch {
      raw = null;
    }
  }
  if (!raw) return empty;

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedAuthState>;
    if (!parsed.currentUserId) return empty;
    if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
      removeStorageKey(STORAGE_KEYS.AUTH_STATE);
      return empty;
    }
    return {
      currentUserId: parsed.currentUserId,
      sessionId: parsed.sessionId ?? null,
      rememberMe: Boolean(parsed.rememberMe),
      expiresAt: parsed.expiresAt ?? null,
    };
  } catch {
    return empty;
  }
}

const storedAuth = readStoredAuthState();

function persistAuth(state: PersistedAuthState | null): void {
  if (!state || !state.currentUserId) {
    removeStorageKey(STORAGE_KEYS.AUTH_STATE);
    return;
  }

  if (state.rememberMe) {
    writeStorageJson<PersistedAuthState>(
      STORAGE_KEYS.AUTH_STATE,
      state,
      [STORAGE_KEYS.AUTH_STATE, STORAGE_KEYS.SEED_VERSION],
    );
    return;
  }

  // rememberMe === false: clear localStorage and persist strictly in sessionStorage
  try {
    window.localStorage.removeItem(STORAGE_KEYS.AUTH_STATE);
  } catch {
    // Ignore localStorage restrictions
  }
  try {
    window.sessionStorage.setItem(STORAGE_KEYS.AUTH_STATE, JSON.stringify(state));
  } catch {
    // Safe fallback if sessionStorage is restricted
  }
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  currentUserId: storedAuth.currentUserId,
  sessionId: storedAuth.sessionId,
  expiresAt: storedAuth.expiresAt,

  getCurrentUser: () => {
    const { currentUserId, expiresAt } = get();
    if (!currentUserId) return null;
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      persistAuth(null);
      set({ currentUserId: null, sessionId: null, expiresAt: null });
      return null;
    }
    const users = useAppStore.getState().users;
    const user = users.find((u) => u.id === currentUserId) ?? null;
    if (user && (user.status === 'suspended' || (user.status as string) === 'inactive')) {
      persistAuth(null);
      set({ currentUserId: null, sessionId: null, expiresAt: null });
      return null;
    }
    return user;
  },

  login: async (identifier, password, rememberMe = false) => {
    const appStore = useAppStore.getState();

    if (hasGasEnvironment()) {
      const serverRes = await authenticateServerUser(identifier, password, rememberMe);
      if (!serverRes.ok || !serverRes.user) {
        const msg =
          serverRes.errorCode === 'ACCOUNT_SUSPENDED'
            ? UI.auth.loginErrorSuspended
            : serverRes.errorCode === 'RATE_LIMITED'
              ? UI.auth.loginErrorRateLimited
              : serverRes.errorCode === 'PASSWORD_RESET_REQUIRED'
                ? UI.auth.loginErrorResetPending
                : UI.auth.loginErrorInvalid;
        return { ok: false, errorMessage: msg };
      }

      appStore.hydrateFromServer({ users: [serverRes.user] });
      const expiresAt =
        serverRes.expiresAt ??
        new Date(Date.now() + (rememberMe ? REMEMBER_ME_TTL_MS : SESSION_ONLY_TTL_MS)).toISOString();
      const sessionId = serverRes.sessionId ?? `ses-${Date.now()}`;

      persistAuth({
        currentUserId: serverRes.user.id,
        sessionId,
        rememberMe,
        expiresAt,
      });
      set({ currentUserId: serverRes.user.id, sessionId, expiresAt });
      appStore.addActivityLog(
        serverRes.user.id,
        UI.auth.loginButton,
        'auth',
        serverRes.user.id,
        serverRes.user.username,
      );
      return { ok: true };
    }

    // Local non-GAS seed fallback
    const normalized = identifier.trim().toLowerCase();
    const matched = appStore.users.find(
      (u) =>
        (u.username.toLowerCase() === normalized || u.email.toLowerCase() === normalized) &&
        u.password === password,
    );

    if (!matched) {
      return { ok: false, errorMessage: UI.auth.loginErrorInvalid };
    }

    if (matched.status === 'suspended') {
      return { ok: false, errorMessage: UI.auth.loginErrorSuspended };
    }

    const ttlMs = rememberMe ? REMEMBER_ME_TTL_MS : SESSION_ONLY_TTL_MS;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    const sessionId = `ses-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    persistAuth({
      currentUserId: matched.id,
      sessionId,
      rememberMe,
      expiresAt,
    });
    set({ currentUserId: matched.id, sessionId, expiresAt });
    createServerSession(matched.id, sessionId, expiresAt);
    appStore.addActivityLog(matched.id, UI.auth.loginButton, 'auth', matched.id, matched.username);
    return { ok: true };
  },

  logout: () => {
    const { currentUserId: uid, sessionId } = get();
    if (uid) {
      useAppStore.getState().addActivityLog(uid, UI.navigation.logout, 'auth', uid, uid);
      revokeServerSession(sessionId ?? '', uid);
    }
    persistAuth(null);
    useUiStore.getState().setSidebarOpen(false);
    set({ currentUserId: null, sessionId: null, expiresAt: null });
  },

  register: async (payload) => {
    const appStore = useAppStore.getState();

    if (hasGasEnvironment()) {
      const serverRes = await registerServerUser(payload);
      if (!serverRes.ok || !serverRes.user) {
        const msg =
          serverRes.errorCode === 'DUPLICATE_USERNAME'
            ? UI.auth.registerDuplicateUsername
            : serverRes.errorCode === 'DUPLICATE_EMAIL'
              ? UI.auth.registerDuplicateEmail
              : serverRes.errorCode === 'WEAK_PASSWORD'
                ? UI.auth.setup.passwordPolicyHint
                : UI.common.errorGeneric;
        return { ok: false, errorMessage: msg };
      }
      appStore.hydrateFromServer({ users: [serverRes.user] });
      appStore.addActivityLog(
        serverRes.user.id,
        UI.auth.registerButton,
        'user',
        serverRes.user.id,
        serverRes.user.username,
      );
      return { ok: true };
    }

    // Local non-GAS seed fallback
    const usernameExists = appStore.users.some(
      (u) => u.username.toLowerCase() === payload.username.trim().toLowerCase(),
    );
    if (usernameExists) {
      return { ok: false, errorMessage: UI.auth.registerDuplicateUsername };
    }

    const emailExists = appStore.users.some(
      (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase(),
    );
    if (emailExists) {
      return { ok: false, errorMessage: UI.auth.registerDuplicateEmail };
    }

    const created = appStore.addUser({
      fullName: payload.fullName.trim(),
      username: payload.username.trim().toLowerCase(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.replace(/[\s-]/g, ''),
      password: payload.password,
      role: 'student',
      status: 'active',
      avatarId: 'avatar-01',
      mustChangePassword: false,
    });

    appStore.addActivityLog(
      created.id,
      UI.auth.registerButton,
      'user',
      created.id,
      created.username,
    );
    return { ok: true };
  },

  updateProfile: (patch) => {
    const uid = get().currentUserId;
    if (!uid) return;
    useAppStore.getState().updateUser(uid, patch);
  },

  changePassword: async (currentPassword, newPassword) => {
    const user = get().getCurrentUser();
    if (!user) return { ok: false, errorMessage: UI.common.errorGeneric };

    if (hasGasEnvironment()) {
      const activeSid = get().sessionId ?? undefined;
      const serverRes = await changeServerUserPassword(
        user.id,
        currentPassword,
        newPassword,
        activeSid,
      );
      if (!serverRes.ok) {
        const msg =
          serverRes.errorCode === 'WRONG_CURRENT_PASSWORD'
            ? UI.profile.wrongCurrentPassword
            : serverRes.errorCode === 'WEAK_PASSWORD'
              ? UI.auth.setup.passwordPolicyHint
              : UI.common.errorGeneric;
        return { ok: false, errorMessage: msg };
      }
      useAppStore.getState().updateUser(user.id, { mustChangePassword: false });
      return { ok: true };
    }

    if (user.password !== currentPassword) {
      return { ok: false, errorMessage: UI.profile.wrongCurrentPassword };
    }
    useAppStore.getState().updateUser(user.id, { password: newPassword });
    return { ok: true };
  },
}));

registerSessionLifecycleHandlers(
  () => useAuthStore.getState().sessionId,
  () => {
    persistAuth(null);
    useUiStore.getState().setSidebarOpen(false);
    useAuthStore.setState({ currentUserId: null, sessionId: null, expiresAt: null });
  },
  () => useAuthStore.getState().currentUserId,
);
