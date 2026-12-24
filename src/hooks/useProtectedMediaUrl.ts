import { useEffect, useState } from 'react';
import {
  fetchProtectedMediaUrl,
  getCachedMediaUrl,
  isMediaDeleted,
  subscribeMediaUpdates,
} from '../utils/storageClient';

export function useProtectedMediaUrl(
  fileIdOrImageId: string | null | undefined,
  fallbackUrl: string | null | undefined,
): string | null {
  const [, setTick] = useState(0);

  useEffect(() => {
    return subscribeMediaUpdates(() => {
      setTick((t) => t + 1);
    });
  }, []);

  useEffect(() => {
    if (!fileIdOrImageId) return;
    if (typeof window === 'undefined' || !window.google?.script?.run) return;
    if (!getCachedMediaUrl(fileIdOrImageId) && !isMediaDeleted(fileIdOrImageId)) {
      void fetchProtectedMediaUrl(fileIdOrImageId);
    }
  }, [fileIdOrImageId]);

  if (fileIdOrImageId && isMediaDeleted(fileIdOrImageId)) {
    return null;
  }

  if (fileIdOrImageId) {
    const cached = getCachedMediaUrl(fileIdOrImageId);
    if (cached) return cached;
  }

  return fallbackUrl ?? null;
}
