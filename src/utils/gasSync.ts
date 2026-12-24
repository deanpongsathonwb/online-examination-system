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
import { applyMediaSyncReconciliation, type MediaSyncPayload } from './storageClient';

export interface GasServerPayload {
  users?: User[];
  categories?: Category[];
  courses?: Course[];
  questions?: Question[];
  exams?: Exam[];
  submissions?: Submission[];
  notifications?: Notification[];
  activityLogs?: ActivityLog[];
  settings?: SystemSettings | null;
}

interface GetInitialDataResponse {
  ok: boolean;
  hasData: boolean;
  sessionValid?: boolean;
  fingerprint?: string;
  dataRevision?: string;
  syncedAt: string;
  mediaSync?: MediaSyncPayload | null;
  data?: GasServerPayload | null;
}

interface GetSyncStatusResponse {
  ok: boolean;
  hasData?: boolean;
  changed: boolean;
  fingerprint?: string;
  dataRevision?: string;
  sessionValid?: boolean;
}

interface GoogleScriptRun {
  withSuccessHandler: (cb: (res: unknown) => void) => GoogleScriptRun;
  withFailureHandler: (cb: (err: unknown) => void) => GoogleScriptRun;
  getInitialData: (activeSessionId?: string) => void;
  getSyncStatus: (activeSessionId?: string, clientFingerprint?: string) => void;
  getReportingData: () => void;
  saveAppStatePatch: (patch: Record<string, unknown>) => void;
  createAuthSession: (userId: string, sessionId: string, expiresAt: string) => void;
  revokeAuthSession: (sessionId: string, userId: string) => void;
  authenticateUser: (identifier: string, password: string, rememberMe: boolean) => void;
  registerUser: (payload: Record<string, unknown>) => void;
  changeUserPassword: (
    userId: string,
    currentPassword: string,
    newPassword: string,
    currentSessionId?: string,
  ) => void;
  completePrimaryBootstrap: (payload: Record<string, unknown>) => void;
  transferPrimaryOwnership: (fromUserId: string, currentPassword: string, toUserId: string) => void;
  requestPasswordReset: (identifier: string) => void;
  issueAdminOneTimeLink: (actorUserId: string, targetUserId: string, purpose: string) => void;
  verifyAuthTokenStatus: (rawToken: string) => void;
  verifyAndConsumeAuthToken: (rawToken: string, newPassword: string) => void;
  batchUpdateNotifications: (
    userId: string,
    action: 'mark_read' | 'mark_unread' | 'mark_all_read' | 'dismiss' | 'clear_all',
    targetIds: string[],
  ) => void;
  uploadMediaChunk: (
    uploadId: string,
    chunkIndex: number,
    totalChunks: number,
    base64Chunk: string,
  ) => void;
  commitMediaUpload: (payload: Record<string, unknown>) => void;
  getMediaContent: (fileIdOrImageId: string, activeSessionId?: string) => void;
  softDeleteMedia: (fileId: string, activeSessionId?: string) => void;
  searchRecordsFallback: (query: string) => void;
  startSystemBackup: (actorUserId: string, retentionCount?: number) => void;
  continueSystemBackup: (actorUserId: string, backupId: string, cursor: number) => void;
  exportMyPersonalData: (userId: string, activeSessionId?: string) => void;
  requestAccountAnonymization: (
    userId: string,
    currentPassword: string,
    activeSessionId?: string,
  ) => void;
}

declare global {
  interface Window {
    google?: {
      script?: {
        run?: GoogleScriptRun;
        url?: {
          getLocation: (cb: (location: { hash?: string; parameter?: Record<string, string> }) => void) => void;
        };
        history?: {
          replace: (state: unknown, params: Record<string, string>, hash: string) => void;
        };
      };
    };
  }
}

const FOCUS_SYNC_THROTTLE_MS = 3000;
const VISIBLE_POLL_INTERVAL_MS = 12000;
const MUTATION_GUARD_MS = 5000;

let lastSyncAttemptAt = 0;
let lastServerSyncIso = '';
let lastServerFingerprint = '';
let lastDataRevision = '';
let lastLocalMutationAt = 0;
let pendingWriteCount = 0;
let saveInFlight = false;
let syncInFlight = false;
let saveDebounceTimer: number | null = null;
let queuedPatch: Record<string, unknown> = {};
let hydrateHandler:
  | ((data: GasServerPayload, serverSyncedAt?: string, isAuthoritativeSnapshot?: boolean) => void)
  | null = null;
let activeSessionIdGetter: (() => string | null) | null = null;
let activeUserIdGetter: (() => string | null) | null = null;
let sessionInvalidatedHandler: (() => void) | null = null;

export function getActiveSessionIdForMedia(): string {
  return activeSessionIdGetter?.() ?? '';
}

export function registerSessionLifecycleHandlers(
  getSessionId: () => string | null,
  onInvalidated: () => void,
  getUserId?: () => string | null,
): void {
  activeSessionIdGetter = getSessionId;
  sessionInvalidatedHandler = onInvalidated;
  activeUserIdGetter = getUserId ?? null;
}

function hasGasRunner(): boolean {
  return Boolean(typeof window !== 'undefined' && window.google?.script?.run);
}

function hasActiveSessionOrForm(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (window.location.hash.includes('/take')) return true;
  if (document.querySelector('[role="dialog"]') !== null) return true;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
    return true;
  }
  return false;
}

export function getLastServerSyncIso(): string {
  return lastServerSyncIso;
}

export function hasPendingWrites(): boolean {
  return pendingWriteCount > 0 || saveDebounceTimer !== null || Object.keys(queuedPatch).length > 0;
}

export function registerHydrateHandler(
  handler: (
    data: GasServerPayload,
    serverSyncedAt?: string,
    isAuthoritativeSnapshot?: boolean,
  ) => void,
): void {
  hydrateHandler = handler;
}

function dispatchQueuedPatch(): void {
  if (saveInFlight) return;
  const runner = window.google?.script?.run;
  if (!runner || Object.keys(queuedPatch).length === 0) return;

  const activeSid = activeSessionIdGetter?.() ?? '';
  const payloadToSend = {
    ...queuedPatch,
    ...(activeSid ? { activeSessionId: activeSid } : {}),
    ...(lastDataRevision ? { expectedRevision: lastDataRevision } : {}),
  };
  queuedPatch = {};
  saveInFlight = true;
  pendingWriteCount += 1;

  runner
    .withSuccessHandler((rawRes) => {
      const res = rawRes as { ok?: boolean; errorCode?: string; dataRevision?: string } | null;
      saveInFlight = false;
      pendingWriteCount = Math.max(0, pendingWriteCount - 1);
      lastLocalMutationAt = Date.now();
      if (res?.dataRevision) {
        lastDataRevision = res.dataRevision;
      }
      if (res && res.ok === false && res.errorCode === 'CONFLICT') {
        lastServerFingerprint = '';
        fetchServerInitialData(false);
        return;
      }
      if (Object.keys(queuedPatch).length > 0) {
        dispatchQueuedPatch();
      }
    })
    .withFailureHandler(() => {
      saveInFlight = false;
      pendingWriteCount = Math.max(0, pendingWriteCount - 1);
      if (Object.keys(queuedPatch).length > 0) {
        dispatchQueuedPatch();
      }
    })
    .saveAppStatePatch(payloadToSend);
}

export function queueServerStateSync(patch: Record<string, unknown>): void {
  lastLocalMutationAt = Date.now();
  if (!hasGasRunner()) return;

  queuedPatch = { ...queuedPatch, ...patch };
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
  }

  saveDebounceTimer = window.setTimeout(() => {
    saveDebounceTimer = null;
    dispatchQueuedPatch();
  }, 400);
}

export function flushServerStateSync(): Promise<boolean> {
  if (!hasGasRunner()) return Promise.resolve(true);

  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }

  const payloadToSend = queuedPatch;
  queuedPatch = {};
  const runner = window.google?.script?.run;
  if (!runner || Object.keys(payloadToSend).length === 0) {
    return Promise.resolve(true);
  }

  pendingWriteCount += 1;
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((rawRes) => {
        pendingWriteCount = Math.max(0, pendingWriteCount - 1);
        lastLocalMutationAt = Date.now();
        const res = rawRes as { ok?: boolean } | null;
        resolve(Boolean(res?.ok ?? true));
      })
      .withFailureHandler(() => {
        pendingWriteCount = Math.max(0, pendingWriteCount - 1);
        resolve(false);
      })
      .saveAppStatePatch(payloadToSend);
  });
}

export function hasGasEnvironment(): boolean {
  return hasGasRunner();
}

export function authenticateServerUser(
  identifier: string,
  password: string,
  rememberMe: boolean,
): Promise<{
  ok: boolean;
  errorCode?: string;
  sessionId?: string;
  expiresAt?: string;
  user?: User;
}> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .authenticateUser(identifier, password, rememberMe);
  });
}

export function registerServerUser(payload: {
  fullName: string;
  username: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ ok: boolean; errorCode?: string; user?: User }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .registerUser(payload);
  });
}

export function changeServerUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentSessionId?: string,
): Promise<{ ok: boolean; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .changeUserPassword(userId, currentPassword, newPassword, currentSessionId);
  });
}

export function requestServerPasswordReset(
  identifier: string,
): Promise<{ ok: boolean; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: true }))
      .requestPasswordReset(identifier);
  });
}

export function issueServerOneTimeLink(
  actorUserId: string,
  targetUserId: string,
  purpose: 'activation' | 'password_reset',
): Promise<{ ok: boolean; oneTimeUrl?: string; expiresAt?: string; mailSent?: boolean; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .issueAdminOneTimeLink(actorUserId, targetUserId, purpose);
  });
}

export function verifyServerAuthTokenStatus(
  rawToken: string,
): Promise<{ ok: boolean; purpose?: string; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .verifyAuthTokenStatus(rawToken);
  });
}

export function verifyServerAuthToken(
  rawToken: string,
  newPassword: string,
): Promise<{ ok: boolean; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .verifyAndConsumeAuthToken(rawToken, newPassword);
  });
}

export function completeServerPrimaryBootstrap(payload: {
  username: string;
  email: string;
  fullName: string;
  phone: string;
  password: string;
}): Promise<{ ok: boolean; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .completePrimaryBootstrap(payload);
  });
}

export function transferServerPrimaryOwnership(
  fromUserId: string,
  currentPassword: string,
  toUserId: string,
): Promise<{ ok: boolean; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .transferPrimaryOwnership(fromUserId, currentPassword, toUserId);
  });
}

export interface SystemBackupStepResult {
  ok: boolean;
  status?: 'in_progress' | 'verified' | 'partial';
  backupId?: string;
  copiedCount?: number;
  totalCount?: number;
  cursor?: number;
  snapshotFolderId?: string;
  createdAt?: string;
  errorCode?: string;
}

export function startServerSystemBackup(
  actorUserId: string,
  retentionCount = 5,
): Promise<SystemBackupStepResult> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as SystemBackupStepResult))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .startSystemBackup(actorUserId, retentionCount);
  });
}

export function continueServerSystemBackup(
  actorUserId: string,
  backupId: string,
  cursor: number,
): Promise<SystemBackupStepResult> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as SystemBackupStepResult))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .continueSystemBackup(actorUserId, backupId, cursor);
  });
}

export function exportServerPersonalData(
  userId: string,
): Promise<{ ok: boolean; payload?: Record<string, unknown>; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  const activeSid = activeSessionIdGetter?.() ?? '';
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .exportMyPersonalData(userId, activeSid || undefined);
  });
}

export function anonymizeServerAccount(
  userId: string,
  currentPassword: string,
): Promise<{ ok: boolean; errorCode?: string }> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.resolve({ ok: false, errorCode: 'UNAVAILABLE' });
  const activeSid = activeSessionIdGetter?.() ?? '';
  return new Promise((resolve) => {
    runner
      .withSuccessHandler((res) => resolve(res as never))
      .withFailureHandler(() => resolve({ ok: false, errorCode: 'NETWORK' }))
      .requestAccountAnonymization(userId, currentPassword, activeSid || undefined);
  });
}

export function createServerSession(userId: string, sessionId: string, expiresAt: string): void {
  const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
  if (!runner) return;
  runner
    .withSuccessHandler(() => {})
    .withFailureHandler(() => {})
    .createAuthSession(userId, sessionId, expiresAt);
}

export function revokeServerSession(sessionId: string, userId: string): void {
  const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
  if (!runner) return;
  runner
    .withSuccessHandler(() => {})
    .withFailureHandler(() => {})
    .revokeAuthSession(sessionId, userId);
}

export function callBatchNotificationsEndpoint(
  userId: string,
  action: 'mark_read' | 'mark_unread' | 'mark_all_read' | 'dismiss' | 'clear_all',
  targetIds: string[],
): void {
  lastLocalMutationAt = Date.now();
  const runner = window.google?.script?.run;
  if (!runner) return;

  pendingWriteCount += 1;
  runner
    .withSuccessHandler(() => {
      pendingWriteCount = Math.max(0, pendingWriteCount - 1);
      lastLocalMutationAt = Date.now();
    })
    .withFailureHandler(() => {
      pendingWriteCount = Math.max(0, pendingWriteCount - 1);
    })
    .batchUpdateNotifications(userId, action, targetIds);
}

export function fetchServerInitialData(isBackgroundSync = false): void {
  const runner = window.google?.script?.run;
  if (!runner || syncInFlight) return;

  const now = Date.now();
  if (isBackgroundSync) {
    if (now - lastSyncAttemptAt < FOCUS_SYNC_THROTTLE_MS) return;
    if (hasPendingWrites() || now - lastLocalMutationAt < MUTATION_GUARD_MS) return;
    if (hasActiveSessionOrForm()) return;
  }

  lastSyncAttemptAt = now;
  syncInFlight = true;
  const requestStartedAt = now;
  const activeSid = activeSessionIdGetter?.() ?? '';

  const runFullFetch = () => {
    runner
      .withSuccessHandler((rawRes) => {
        syncInFlight = false;
        const res = rawRes as GetInitialDataResponse | null;
        if (!res?.ok) return;

        if (res.fingerprint) lastServerFingerprint = res.fingerprint;
        if (res.dataRevision) lastDataRevision = res.dataRevision;

        if (activeSid && res.sessionValid === false) {
          sessionInvalidatedHandler?.();
          return;
        }

        const activeUid = activeUserIdGetter?.() ?? '';
        if (activeUid && res.data?.users) {
          const exists = res.data.users.some((u) => u.id === activeUid && u.status === 'active');
          if (!exists) {
            sessionInvalidatedHandler?.();
          }
        }

        applyMediaSyncReconciliation(res.mediaSync);

        if (!res.hasData || !res.data) {
          hydrateHandler?.(
            {
              users: [],
              categories: [],
              courses: [],
              questions: [],
              exams: [],
              submissions: [],
              notifications: [],
              activityLogs: [],
            },
            res.syncedAt,
            true,
          );
          if (activeUid) {
            sessionInvalidatedHandler?.();
          }
          return;
        }

        // Guard against overwriting newer local mutations or pending writes
        if (hasPendingWrites() || lastLocalMutationAt > requestStartedAt) return;
        if (isBackgroundSync && Date.now() - lastLocalMutationAt < MUTATION_GUARD_MS) return;
        if (isBackgroundSync && hasActiveSessionOrForm()) return;

        if (res.syncedAt) {
          lastServerSyncIso = res.syncedAt;
        }
        hydrateHandler?.(res.data, res.syncedAt, true);
      })
      .withFailureHandler(() => {
        syncInFlight = false;
      })
      .getInitialData(activeSid || undefined);
  };

  if (isBackgroundSync && lastServerFingerprint) {
    runner
      .withSuccessHandler((rawStatus) => {
        const statusRes = rawStatus as GetSyncStatusResponse | null;
        if (!statusRes?.ok) {
          syncInFlight = false;
          return;
        }
        if (activeSid && statusRes.sessionValid === false) {
          syncInFlight = false;
          sessionInvalidatedHandler?.();
          return;
        }
        if (!statusRes.changed) {
          syncInFlight = false;
          return;
        }
        runFullFetch();
      })
      .withFailureHandler(() => {
        syncInFlight = false;
      })
      .getSyncStatus(activeSid || undefined, lastServerFingerprint);
    return;
  }

  runFullFetch();
}

export function initGasSync(): () => void {
  fetchServerInitialData(false);

  const onFocus = () => {
    fetchServerInitialData(true);
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      fetchServerInitialData(true);
    }
  };

  const pollTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible' && !hasPendingWrites()) {
      fetchServerInitialData(true);
    }
  }, VISIBLE_POLL_INTERVAL_MS);

  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    window.clearInterval(pollTimer);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

export function fetchReportingFreshness(): Promise<string | null> {
  const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
  if (!runner) return Promise.resolve(null);

  return new Promise((resolve) => {
    runner
      .withSuccessHandler((rawRes) => {
        const res = rawRes as { ok?: boolean; lastSyncAt?: string; syncedAt?: string } | null;
        resolve(res?.ok ? (res.lastSyncAt || res.syncedAt || null) : null);
      })
      .withFailureHandler(() => resolve(null))
      .getReportingData();
  });
}

let latestSearchToken = 0;

export function searchRecordsBackendFallback(query: string): Promise<void> {
  const trimmed = query.trim();
  const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
  if (!trimmed || !runner) return Promise.resolve();

  latestSearchToken += 1;
  const requestToken = latestSearchToken;

  return new Promise((resolve) => {
    runner
      .withSuccessHandler((rawRes) => {
        if (requestToken !== latestSearchToken) {
          resolve();
          return;
        }
        const res = rawRes as (GasServerPayload & { ok?: boolean }) | null;
        if (res?.ok) {
          hydrateHandler?.(res);
        }
        resolve();
      })
      .withFailureHandler(() => resolve())
      .searchRecordsFallback(trimmed);
  });
}
