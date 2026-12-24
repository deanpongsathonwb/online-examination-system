import { UI } from '../constants';
import type { ImageRecord, ImagesSeed } from '../types/domain.types';
import { getRuntimeSeedPayload } from './gasRuntime';

let cachedCatalog: ImagesSeed | null = null;
let cachedImageMap: Map<string, ImageRecord> | null = null;

function getCatalog(): ImagesSeed {
  if (cachedCatalog) return cachedCatalog;
  const seed = getRuntimeSeedPayload();
  const images = (seed.images ?? { avatars: [], questions: [] }) as ImagesSeed;
  cachedCatalog = images;
  const allImages: ImageRecord[] = [...(images.avatars ?? []), ...(images.questions ?? [])];
  cachedImageMap = new Map<string, ImageRecord>(allImages.map((img) => [img.id, img]));
  return cachedCatalog;
}

const ALLOWED_AVATAR_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
const AVATAR_TARGET_SIZE = 256;

export function getImageById(imageId: string | null | undefined): ImageRecord | null {
  if (!imageId) return null;
  getCatalog();
  return cachedImageMap?.get(imageId) ?? null;
}

export function getAvatarCatalog(): ImageRecord[] {
  return getCatalog().avatars;
}

export function getQuestionImageCatalog(): ImageRecord[] {
  return getCatalog().questions;
}

export async function resizeAvatarImageFile(file: File): Promise<string> {
  if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
    throw new Error(UI.profile.avatarInvalidType);
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error(UI.profile.avatarTooLarge);
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = AVATAR_TARGET_SIZE;
        canvas.height = AVATAR_TARGET_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error(UI.profile.avatarUploadError));
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, AVATAR_TARGET_SIZE, AVATAR_TARGET_SIZE);

        let dataUrl = canvas.toDataURL('image/webp', 0.85);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch {
        URL.revokeObjectURL(objectUrl);
        reject(new Error(UI.profile.avatarUploadError));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(UI.profile.avatarUploadError));
    };
    img.src = objectUrl;
  });
}
