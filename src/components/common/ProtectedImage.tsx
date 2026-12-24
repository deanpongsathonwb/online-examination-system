import { useEffect, useState } from 'react';
import { UI } from '../../constants';
import { useProtectedMediaUrl } from '../../hooks/useProtectedMediaUrl';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { AppIcon } from './AppIcon';

interface ProtectedImageProps {
  mediaId: string | null | undefined;
  fallbackUrl: string | null | undefined;
  alt: string;
  className?: string;
  previewable?: boolean;
}

export function ProtectedImage({
  mediaId,
  fallbackUrl,
  alt,
  className,
  previewable = false,
}: ProtectedImageProps) {
  const src = useProtectedMediaUrl(mediaId, fallbackUrl);
  const [failed, setFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) return null;

  if (!previewable) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
        loading="lazy"
      />
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setLightboxOpen(true)}
        aria-label={`${UI.common.previewImage}: ${alt}`}
        className="group relative block w-full text-left cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-xl overflow-hidden"
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={className}
          loading="lazy"
        />
        <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2.5 py-1 text-xs font-medium text-white opacity-90 group-hover:opacity-100 transition-opacity">
          <AppIcon name="eye" className="w-3.5 h-3.5" />
          <span>{UI.common.previewImage}</span>
        </span>
      </button>

      <Modal
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        title={alt || UI.common.previewImage}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-center rounded-xl bg-slate-100 border border-slate-200 p-2 overflow-hidden">
            <img
              src={src}
              alt={alt}
              referrerPolicy="no-referrer"
              className="max-h-[70vh] w-auto object-contain rounded-lg"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <a href={src} download={mediaId || 'image'} target="_blank" rel="noopener noreferrer">
              <Button type="button" variant="outline" size="sm">
                <AppIcon name="download" className="w-4 h-4" />
                <span>{UI.common.downloadFile}</span>
              </Button>
            </a>
            <Button type="button" variant="primary" size="sm" onClick={() => setLightboxOpen(false)}>
              {UI.common.close}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
