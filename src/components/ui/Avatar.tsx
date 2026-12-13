import React, {useEffect, useState} from 'react';
import {KnightSilhouetteIcon} from '../Icons';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps {
  src?: string | null;
  name: string;
  size?: AvatarSize;
  isOnline?: boolean;
  decorative?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-[26px] h-[26px] text-[11px]',
  md: 'w-8 h-8 text-[12px]',
  lg: 'w-9 h-9 text-[13px]',
  xl: 'w-[54px] h-[54px] text-[18px]',
};

const DOT_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-1.5 h-1.5 border',
  sm: 'w-[7px] h-[7px] border-[1.5px]',
  md: 'w-2 h-2 border-[1.5px]',
  lg: 'w-2 h-2 border-[1.5px]',
  xl: 'w-3 h-3 border-2',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  isOnline,
  decorative = false,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const isKnightEmblem = src === 'knight-emblem';
  const showImage = Boolean(src) && !isKnightEmblem && !imgError;

  return (
    <span
      aria-hidden={decorative ? 'true' : undefined}
      className={`relative inline-flex shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      {isKnightEmblem ? (
        <span
          role={decorative ? undefined : 'img'}
          aria-label={decorative ? undefined : name}
          className="w-full h-full rounded-full bg-gradient-to-b from-[#5d6370] via-[#373b44] to-[#20232a] border border-[#3e434f] flex items-center justify-center overflow-hidden"
        >
          <KnightSilhouetteIcon className="w-[74%] h-[74%] text-[#101216] translate-y-[1px]" />
        </span>
      ) : showImage ? (
        <img
          src={src!}
          alt={decorative ? '' : name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full rounded-full object-cover border border-border-strong bg-elevated"
        />
      ) : (
        <span
          role={decorative ? undefined : 'img'}
          aria-label={decorative ? undefined : name}
          className="w-full h-full rounded-full bg-elevated border border-border-strong text-text-secondary font-semibold flex items-center justify-center select-none"
        >
          {getInitials(name)}
        </span>
      )}

      {isOnline && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 rounded-full bg-accent border-canvas ${DOT_CLASSES[size]}`}
        />
      )}
    </span>
  );
};
