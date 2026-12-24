import { useEffect, useState } from 'react';
import { useProtectedMediaUrl } from '../../hooks/useProtectedMediaUrl';
import { getImageById } from '../../utils/images';
import { AppIcon } from './AppIcon';

interface AvatarProps {
  avatarId: string | null | undefined;
  avatarDataUrl?: string | null;
  fullName: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-16 h-16 text-lg',
};

function extractInitials(name: string): string {
  const cleaned = name.replace(/^(ดร\.|อ\.|ผศ\.|รศ\.|ศ\.)\s*/g, '').trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`;
  }
  return cleaned.slice(0, 2);
}

export function Avatar({ avatarId, avatarDataUrl, fullName, size = 'md' }: AvatarProps) {
  const image = getImageById(avatarId);
  const src = useProtectedMediaUrl(avatarId, avatarDataUrl || image?.url || null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const sizeClass = SIZE_CLASSES[size];

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={fullName}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 shrink-0`}
        loading="lazy"
      />
    );
  }

  const initials = extractInitials(fullName);

  return (
    <div
      className={`${sizeClass} rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 select-none`}
      aria-label={fullName}
    >
      {initials ? <span>{initials}</span> : <AppIcon name="user" className="w-4 h-4" />}
    </div>
  );
}
