import { UI } from '../constants';
import { getActiveSessionIdForMedia } from './gasSync';

export interface PreparedMediaAssets {
  previewDataUrl: string;
  base64: string;
  thumbnailBase64: string;
  mimeType: string;
  originalFileName: string;
}

export interface MediaSyncPayload {
  deletedFileIds?: string[];
  restoredFileIds?: string[];
  activeFiles?: Array<{
    fileId: string;
    imageId: string;
    userId: string;
    hasDriveFile: boolean;
    updatedAt: string;
  }>;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
const AVATAR_SIZE = 256;
const THUMB_SIZE = 96;
const CHUNK_SIZE = 48 * 1024;

const blobUrlCache = new Map<string, string>();
const deletedMediaIds = new Set<string>();
const inFlightFetches = new Map<string, Promise<string | null>>();
const listeners = new Set<() => void>();

function notifyMediaListeners(): void {
  listeners.forEach((fn) => fn());
}

export function subscribeMediaUpdates(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function isMediaDeleted(id: string | null | undefined): boolean {
  if (!id) return false;
  return deletedMediaIds.has(id);
}

export function getCachedMediaUrl(id: string | null | undefined): string | undefined {
  if (!id || deletedMediaIds.has(id)) return undefined;
  return blobUrlCache.get(id);
}

export function applyMediaSyncReconciliation(mediaSync?: MediaSyncPayload | null): void {
  if (!mediaSync) return;
  let changed = false;

  for (const id of mediaSync.deletedFileIds ?? []) {
    if (!id) continue;
    if (!deletedMediaIds.has(id)) {
      deletedMediaIds.add(id);
      changed = true;
    }
    const existing = blobUrlCache.get(id);
    if (existing) {
      if (existing.startsWith('blob:')) URL.revokeObjectURL(existing);
      blobUrlCache.delete(id);
      changed = true;
    }
  }

  for (const id of mediaSync.restoredFileIds ?? []) {
    if (!id) continue;
    if (deletedMediaIds.has(id)) {
      deletedMediaIds.delete(id);
      changed = true;
    }
    const existing = blobUrlCache.get(id);
    if (existing) {
      if (existing.startsWith('blob:')) URL.revokeObjectURL(existing);
      blobUrlCache.delete(id);
      changed = true;
    }
  }

  if (changed) {
    notifyMediaListeners();
  }
}

export function fetchProtectedMediaUrl(id: string): Promise<string | null> {
  if (!id || deletedMediaIds.has(id)) {
    return Promise.resolve(null);
  }
  const cached = blobUrlCache.get(id);
  if (cached) return Promise.resolve(cached);

  const pending = inFlightFetches.get(id);
  if (pending) return pending;

  const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
  if (!runner) {
    return Promise.resolve(null);
  }

  const activeSid = getActiveSessionIdForMedia();

  const promise = new Promise<string | null>((resolve) => {
    runner
      .withSuccessHandler((rawRes) => {
        inFlightFetches.delete(id);
        const res = rawRes as {
          ok?: boolean;
          deleted?: boolean;
          base64?: string;
          mimeType?: string;
          legacyUrl?: string;
        } | null;

        if (!res || res.deleted) {
          deletedMediaIds.add(id);
          const stale = blobUrlCache.get(id);
          if (stale && stale.startsWith('blob:')) URL.revokeObjectURL(stale);
          blobUrlCache.delete(id);
          notifyMediaListeners();
          resolve(null);
          return;
        }

        if (res.ok && res.base64) {
          try {
            const bin = atob(res.base64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i += 1) {
              bytes[i] = bin.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: res.mimeType || 'image/jpeg' });
            const objUrl = URL.createObjectURL(blob);
            blobUrlCache.set(id, objUrl);
            notifyMediaListeners();
            resolve(objUrl);
            return;
          } catch {
            resolve(null);
            return;
          }
        }

        if (res.ok && res.legacyUrl) {
          blobUrlCache.set(id, res.legacyUrl);
          notifyMediaListeners();
          resolve(res.legacyUrl);
          return;
        }

        resolve(null);
      })
      .withFailureHandler(() => {
        inFlightFetches.delete(id);
        resolve(null);
      })
      .getMediaContent(id, activeSid || undefined);
  });

  inFlightFetches.set(id, promise);
  return promise;
}

function renderCanvasDataUrl(
  img: HTMLImageElement,
  targetSize: number,
  mimeType: string,
  quality: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(UI.profile.avatarUploadError);
  }
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);
  const out = canvas.toDataURL(mimeType, quality);
  if (out.startsWith('data:image/')) return out;
  return canvas.toDataURL('image/jpeg', quality);
}

export async function prepareCompressedUploadAssets(file: File): Promise<PreparedMediaAssets> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error(UI.profile.avatarInvalidType);
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error(UI.profile.avatarTooLarge);
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const previewDataUrl = renderCanvasDataUrl(img, AVATAR_SIZE, 'image/webp', 0.85);
        const thumbDataUrl = renderCanvasDataUrl(img, THUMB_SIZE, 'image/webp', 0.75);
        URL.revokeObjectURL(objectUrl);

        const mimeMatch = previewDataUrl.match(/^data:([^;]+);base64,(.+)$/);
        const thumbMatch = thumbDataUrl.match(/^data:[^;]+;base64,(.+)$/);
        if (!mimeMatch || !thumbMatch) {
          reject(new Error(UI.profile.avatarUploadError));
          return;
        }

        resolve({
          previewDataUrl,
          base64: mimeMatch[2],
          thumbnailBase64: thumbMatch[1],
          mimeType: mimeMatch[1],
          originalFileName: file.name || 'avatar.webp',
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error(UI.profile.avatarUploadError));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(UI.profile.avatarUploadError));
    };
    img.src = objectUrl;
  });
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function withTimeoutGuard<T>(promise: Promise<T>, timeoutMs = 45000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(UI.profile.avatarUploadError));
    }, timeoutMs);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function preloadMediaImage(url: string, timeoutMs = 5000): Promise<void> {
  if (!url) return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(resolve, timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.src = url;
  });
}

export async function uploadMediaToServer(
  assets: PreparedMediaAssets,
  options: {
    category: 'avatar' | 'question';
    userId?: string;
    onProgress?: (percent: number) => void;
  },
): Promise<{ ok: boolean; fileId?: string; previewDataUrl: string }> {
  const runner = typeof window !== 'undefined' ? window.google?.script?.run : undefined;
  if (!runner) {
    options.onProgress?.(100);
    return { ok: true, previewDataUrl: assets.previewDataUrl };
  }

  const uploadId = `upl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const totalChunks = Math.max(1, Math.ceil(assets.base64.length / CHUNK_SIZE));

  for (let idx = 0; idx < totalChunks; idx += 1) {
    const chunk = assets.base64.slice(idx * CHUNK_SIZE, (idx + 1) * CHUNK_SIZE);
    await runWithRetry(
      () =>
        withTimeoutGuard(
          new Promise<void>((resolve, reject) => {
            runner
              .withSuccessHandler((rawRes) => {
                const res = rawRes as { ok?: boolean; error?: string } | null;
                if (res?.ok) resolve();
                else reject(new Error(res?.error || UI.profile.avatarUploadError));
              })
              .withFailureHandler(() => reject(new Error(UI.profile.avatarUploadError)))
              .uploadMediaChunk(uploadId, idx, totalChunks, chunk);
          }),
        ),
    );
    options.onProgress?.(Math.round(((idx + 1) / (totalChunks + 1)) * 100));
  }

  const commitRes = await runWithRetry(
    () =>
      withTimeoutGuard(
        new Promise<{ ok: boolean; fileId?: string; error?: string }>((resolve, reject) => {
          runner
            .withSuccessHandler((rawRes) => {
              const res = rawRes as { ok: boolean; fileId?: string; error?: string } | null;
              if (res?.ok) resolve(res);
              else reject(new Error(res?.error || UI.profile.avatarUploadError));
            })
            .withFailureHandler(() => reject(new Error(UI.profile.avatarUploadError)))
            .commitMediaUpload({
              uploadId,
              totalChunks,
              mimeType: assets.mimeType,
              originalFileName: assets.originalFileName,
              thumbnailBase64: assets.thumbnailBase64,
              category: options.category,
              userId: options.userId || '',
            });
        }),
      ),
  );

  options.onProgress?.(100);
  if (commitRes.fileId) {
    deletedMediaIds.delete(commitRes.fileId);
    blobUrlCache.set(commitRes.fileId, assets.previewDataUrl);
    notifyMediaListeners();
  }

  return {
    ok: true,
    fileId: commitRes.fileId,
    previewDataUrl: assets.previewDataUrl,
  };
}
