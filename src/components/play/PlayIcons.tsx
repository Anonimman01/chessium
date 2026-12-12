import React, {useId} from 'react';
import {TimeControlCategory} from '../../chess';

interface IconProps {
  className?: string;
}

/** Rich glossy green tile with white plus — "Новая игра" tab */
export const NewGameTabIcon: React.FC<IconProps> = ({className = 'w-6 h-6'}) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#85d459" />
          <stop offset="100%" stopColor="#4c9d34" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill={`url(#${gradId})`} />
      <rect
        x="3.2"
        y="3.2"
        width="17.6"
        height="17.6"
        rx="4.3"
        stroke="white"
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      <path d="M12 7v10M7 12h10" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
};

/** Crisp 2x2 chessboard emblem — "Партия" tab */
export const GameBoardTabIcon: React.FC<IconProps> = ({className = 'w-6 h-6'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="#2c3340" stroke="#475166" strokeWidth="1" />
    <path d="M3.5 7a3.5 3.5 0 0 1 3.5-3.5h5v8.5h-8.5V7Z" fill="#f0efe6" />
    <path d="M12 3.5h5A3.5 3.5 0 0 1 20.5 7v5H12V3.5Z" fill="#6cc04a" />
    <path d="M3.5 12H12v8.5H7A3.5 3.5 0 0 1 3.5 17v-5Z" fill="#59ab3a" />
    <path d="M12 12h8.5v5a3.5 3.5 0 0 1-3.5 3.5h-5V12Z" fill="#e5e3d8" />
    <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" stroke="white" strokeOpacity="0.18" strokeWidth="0.8" />
  </svg>
);

/** Rich metallic steel-blue gear — "Настройки" tab & utility rail */
export const SettingsGearIcon: React.FC<IconProps> = ({className = 'w-6 h-6'}) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c5d0e3" />
          <stop offset="50%" stopColor="#8fa0bc" />
          <stop offset="100%" stopColor="#5d6b82" />
        </linearGradient>
      </defs>
      <path
        d="M10.3 2.7a1.7 1.7 0 0 1 3.4 0l.25 1.55a7.1 7.1 0 0 1 1.75.73l1.3-.92a1.7 1.7 0 0 1 2.4 2.4l-.92 1.3c.32.55.56 1.14.73 1.75l1.55.25a1.7 1.7 0 0 1 0 3.4l-1.55.25a7.1 7.1 0 0 1-.73 1.75l.92 1.3a1.7 1.7 0 0 1-2.4 2.4l-1.3-.92a7.1 7.1 0 0 1-1.75.73l-.25 1.55a1.7 1.7 0 0 1-3.4 0l-.25-1.55a7.1 7.1 0 0 1-1.75-.73l-1.3.92a1.7 1.7 0 0 1-2.4-2.4l.92-1.3a7.1 7.1 0 0 1-.73-1.75l-1.55-.25a1.7 1.7 0 0 1 0-3.4l1.55-.25c.17-.61.41-1.2.73-1.75l-.92-1.3a1.7 1.7 0 0 1 2.4-2.4l1.3.92a7.1 7.1 0 0 1 1.75-.73l.25-1.55Z"
        fill={`url(#${gradId})`}
      />
      <circle cx="12" cy="12" r="4.6" fill="#1d222b" />
      <circle cx="12" cy="12" r="2.7" fill="#6aaef0" />
      <circle cx="11.2" cy="11.2" r="0.9" fill="#d7ebff" />
    </svg>
  );
};

/** Vibrant golden lightning bolt — Bullet time control */
export const BulletBoltIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe56e" />
          <stop offset="55%" stopColor="#f5b82e" />
          <stop offset="100%" stopColor="#d98314" />
        </linearGradient>
      </defs>
      <path
        d="M13.8 2.2 5 13h5.4l-1.2 8.8L19 10.6h-5.6l1.4-8.4Z"
        fill={`url(#${gradId})`}
        stroke="#9e5a07"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path d="M13 4.8 7.5 11.7h3.2" stroke="#fff7c2" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
};

/** Layered warm orange-coral flame — Blitz time control */
export const BlitzFlameIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => {
  const outerGradId = useId();
  const innerGradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={outerGradId} x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffaa45" />
          <stop offset="55%" stopColor="#f06e2b" />
          <stop offset="100%" stopColor="#c73d1e" />
        </linearGradient>
        <linearGradient id={innerGradId} x1="12" y1="10" x2="12" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff18a" />
          <stop offset="100%" stopColor="#ffaa33" />
        </linearGradient>
      </defs>
      <path
        d="M12.6 2.3c.4 3.1-1.1 5-2.6 6.7-1.7 1.9-3.6 3.7-3.6 6.5a5.6 5.6 0 0 0 11.2 0c0-2.5-1.1-4.8-2.5-6.6.1 1.5-.4 2.4-1.3 2.9.6-2.8.5-6.4-1.2-9.5Z"
        fill={`url(#${outerGradId})`}
      />
      <path
        d="M12.2 11.6c.2 1.5-.6 2.4-1.4 3.2-.8.8-1.4 1.6-1.4 2.7a2.6 2.6 0 0 0 5.2 0c0-1.3-.7-2.6-1.6-3.7-.1.8-.4 1.1-.8 1.3.2-1 .2-2.2 0-3.5Z"
        fill={`url(#${innerGradId})`}
      />
    </svg>
  );
};

/** Emerald stopwatch — Rapid time control */
export const RapidClockIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="4" x2="24" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8ce063" />
          <stop offset="100%" stopColor="#46962f" />
        </linearGradient>
      </defs>
      <rect x="9.2" y="2.2" width="5.6" height="2.4" rx="1.2" fill="#8ce063" />
      <rect x="11" y="4.2" width="2" height="2.2" fill="#46962f" />
      <path d="M17.5 5.4l1.9 1.9" stroke="#6cc44b" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="13.5" r="7.8" fill={`url(#${gradId})`} />
      <circle cx="12" cy="13.5" r="5.6" fill="#1b221e" />
      <circle cx="12" cy="13.5" r="4.8" fill="#232c26" />
      <path d="M12 13.5V9.8M12 13.5l2.7 1.6" stroke="#b9f59d" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="13.5" r="1.2" fill="#ffffff" />
    </svg>
  );
};

/** Royal golden crown — Classical / Long Rapid time control */
export const ClassicalCrownIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="4" y1="5" x2="20" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe77a" />
          <stop offset="55%" stopColor="#ebae2d" />
          <stop offset="100%" stopColor="#c47f12" />
        </linearGradient>
      </defs>
      <path
        d="M3.5 17.5 2.5 8.5l5 3.6L12 5.5l4.5 6.6 5-3.6-1 9H3.5Z"
        fill={`url(#${gradId})`}
        stroke="#96610c"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <rect x="4" y="17.8" width="16" height="2.8" rx="1.2" fill="#d9961c" />
      <circle cx="12" cy="14" r="1.3" fill="#fff4bd" />
      <circle cx="7.4" cy="15.2" r="0.95" fill="#fff4bd" opacity="0.85" />
      <circle cx="16.6" cy="15.2" r="0.95" fill="#fff4bd" opacity="0.85" />
    </svg>
  );
};

/** Mini chessboard with steel-blue gear badge — Custom time control */
export const CustomBoardGearIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="3" width="15" height="15" rx="3" fill="#2d3442" stroke="#465066" strokeWidth="1" />
    <path d="M3.5 5.8a2 2 0 0 1 2-2H10V10H3.5V5.8Z" fill="#f0efe5" />
    <path d="M10 3.8h4.5a2 2 0 0 1 2 2V10H10V3.8Z" fill="#c79557" />
    <path d="M3.5 10H10v7H5.5a2 2 0 0 1-2-2v-5Z" fill="#b37f43" />
    <path d="M10 10h6.5v5a2 2 0 0 1-2 2H10v-7Z" fill="#e5e1d4" />
    <circle cx="17.2" cy="17" r="4.8" fill="#1e222a" />
    <circle cx="17.2" cy="17" r="3.6" fill="#69aaf0" />
    <circle cx="17.2" cy="17" r="1.5" fill="#1e222a" />
  </svg>
);

/** Colorful analysis board with blue magnifier — "Анализ позиции" */
export const AnalysisMagnifierIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="3" width="14.5" height="14.5" rx="3" fill="#2a333f" />
    <rect x="4" y="4.5" width="5.5" height="5.5" rx="1" fill="#70c954" />
    <rect x="10" y="4.5" width="5.5" height="5.5" rx="1" fill="#e8eadf" />
    <rect x="4" y="10.5" width="5.5" height="5.5" rx="1" fill="#d9dfd0" />
    <rect x="10" y="10.5" width="5.5" height="5.5" rx="1" fill="#529e3b" />
    <circle cx="15.8" cy="15.8" r="4.4" fill="#1c2736" stroke="#64b3ff" strokeWidth="2.1" />
    <path d="M14.2 14.3a2.4 2.4 0 0 1 2.2-.8" stroke="#cce7ff" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M19.1 19.1l2.7 2.7" stroke="#64b3ff" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
);

/** Glossy gold championship trophy — "Турниры" */
export const TrophyCupIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="6" y1="3" x2="18" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffea7d" />
          <stop offset="50%" stopColor="#f2b830" />
          <stop offset="100%" stopColor="#c47e14" />
        </linearGradient>
      </defs>
      <path
        d="M6.8 5.2H4.5a1.6 1.6 0 0 0-1.6 1.6v1.1a3.6 3.6 0 0 0 3.6 3.6h.8"
        stroke="#e0a324"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M17.2 5.2h2.3a1.6 1.6 0 0 1 1.6 1.6v1.1a3.6 3.6 0 0 1-3.6 3.6h-.8"
        stroke="#e0a324"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M7 3.5h10v6a5 5 0 0 1-10 0v-6Z" fill={`url(#${gradId})`} />
      <path d="M9.5 5.2v3.6" stroke="#fff7c9" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      <rect x="10.4" y="14.2" width="3.2" height="3.8" fill="#d9941c" />
      <rect x="7.2" y="17.8" width="9.6" height="3" rx="1.2" fill={`url(#${gradId})`} />
    </svg>
  );
};

/** Crisp filled Staunton pawn silhouette avatar tile — warm ivory & walnut palette */
export const ChessPawnAvatar: React.FC<{
  color: 'w' | 'b';
  className?: string;
}> = ({color, className = 'w-6 h-6'}) => {
  const isWhite = color === 'w';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle
        cx="12"
        cy="7.5"
        r="3.4"
        fill={isWhite ? '#fffdf5' : '#857b6c'}
        stroke={isWhite ? '#4a4336' : '#26221c'}
        strokeWidth="1.15"
      />
      <rect
        x="8.2"
        y="10.6"
        width="7.6"
        height="2.1"
        rx="1.05"
        fill={isWhite ? '#f5eed6' : '#736a5c'}
        stroke={isWhite ? '#4a4336' : '#26221c'}
        strokeWidth="1.05"
      />
      <path
        d="M8.8 12.7h6.4c.7 2.2 1.8 4.1 2.2 5.9H6.6c.4-1.8 1.5-3.7 2.2-5.9Z"
        fill={isWhite ? '#faf5e3' : '#635b4f'}
        stroke={isWhite ? '#4a4336' : '#26221c'}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <rect
        x="5"
        y="18.2"
        width="14"
        height="2.9"
        rx="1.45"
        fill={isWhite ? '#e5dcb9' : '#4e473e'}
        stroke={isWhite ? '#4a4336' : '#26221c'}
        strokeWidth="1.15"
      />
      <circle
        cx="10.9"
        cy="6.5"
        r="1"
        fill={isWhite ? '#ffffff' : '#b8ae9c'}
        opacity={isWhite ? '0.95' : '0.45'}
      />
    </svg>
  );
};

/** Thematic chess knight crest avatar tile with warm emerald-olive (White) and amber-mahogany (Black) scenes */
export const PlayerThemeAvatar: React.FC<{
  color: 'w' | 'b';
  className?: string;
}> = ({color, className = 'w-full h-full'}) => {
  const uid = useId();
  const isWhite = color === 'w';
  const clipId = `${uid}-clip`;
  const bgId = `${uid}-bg`;
  const glowId = `${uid}-glow`;
  const pieceId = `${uid}-piece`;
  const baseId = `${uid}-base`;
  const shadowId = `${uid}-shadow`;

  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <rect x="0.5" y="0.5" width="39" height="39" rx="8.5" />
        </clipPath>
        <linearGradient id={bgId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#72b04d" />
              <stop offset="52%" stopColor="#4c8034" />
              <stop offset="100%" stopColor="#2e5222" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#a46539" />
              <stop offset="55%" stopColor="#6b3d22" />
              <stop offset="100%" stopColor="#3a2115" />
            </>
          )}
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="44%" r="52%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#fbf5cf" stopOpacity="0.46" />
              <stop offset="65%" stopColor="#a8dd72" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#2e5222" stopOpacity="0" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#ffd08a" stopOpacity="0.38" />
              <stop offset="65%" stopColor="#c47a3f" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#3a2115" stopOpacity="0" />
            </>
          )}
        </radialGradient>
        <linearGradient id={pieceId} x1="12" y1="7" x2="29" y2="30" gradientUnits="userSpaceOnUse">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#fffef8" />
              <stop offset="55%" stopColor="#f6eed4" />
              <stop offset="100%" stopColor="#ddd0a6" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#63584b" />
              <stop offset="48%" stopColor="#383028" />
              <stop offset="100%" stopColor="#1e1914" />
            </>
          )}
        </linearGradient>
        <linearGradient id={baseId} x1="10" y1="28" x2="30" y2="35" gradientUnits="userSpaceOnUse">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#f5cf6b" />
              <stop offset="100%" stopColor="#c99326" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#d9a156" />
              <stop offset="100%" stopColor="#8d5a20" />
            </>
          )}
        </linearGradient>
        <radialGradient id={shadowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#120d08" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#120d08" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* Warm thematic backdrop */}
        <rect width="40" height="40" fill={`url(#${bgId})`} />

        {/* Subtle chess-square motif in background */}
        <g opacity={isWhite ? '0.11' : '0.1'}>
          <rect x="0" y="0" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
          <rect x="20" y="0" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
          <rect x="10" y="10" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
          <rect x="30" y="10" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
          <rect x="0" y="20" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
          <rect x="20" y="20" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
          <rect x="10" y="30" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
          <rect x="30" y="30" width="10" height="10" fill={isWhite ? '#fff8d6' : '#ffd8a8'} />
        </g>

        {/* Sunlit / amber atmospheric glow */}
        <rect width="40" height="40" fill={`url(#${glowId})`} />

        {/* Soft diagonal highlight sheen across top corner */}
        <path
          d="M-4 14L18 -4h14L-4 28V14Z"
          fill={isWhite ? '#ffffff' : '#ffe1b5'}
          opacity={isWhite ? '0.12' : '0.09'}
        />

        {/* Ground contact shadow */}
        <ellipse cx="20" cy="35.6" rx="11.5" ry="2.2" fill={`url(#${shadowId})`} />

        {/* Sculpted Staunton Knight — White faces right, Black faces left */}
        <g transform={isWhite ? undefined : 'translate(40 0) scale(-1 1)'}>
          {/* Pedestal collar & base */}
          <rect
            x="11.3"
            y="28.1"
            width="17.4"
            height="2.9"
            rx="1.45"
            fill={`url(#${baseId})`}
            stroke={isWhite ? '#382f1f' : '#18120c'}
            strokeWidth="1.15"
          />
          <rect
            x="9.3"
            y="30.6"
            width="21.4"
            height="4.1"
            rx="2.05"
            fill={`url(#${pieceId})`}
            stroke={isWhite ? '#382f1f' : '#18120c'}
            strokeWidth="1.2"
          />
          <path
            d="M11.6 32.1h16.8"
            stroke={isWhite ? '#ffffff' : '#b89668'}
            strokeOpacity={isWhite ? '0.75' : '0.38'}
            strokeWidth="0.9"
            strokeLinecap="round"
          />

          {/* Knight head & arched neck */}
          <path
            d="M12.5 28.4C11.3 23.0 11.4 16.0 13.5 10.6L15.1 6.3C16.7 6.7 17.9 7.8 18.7 9.1L21.1 6.7C22.0 8.1 22.4 9.5 22.3 10.6C25.1 11.8 28.1 14.5 29.9 18.0C30.5 19.3 29.9 20.8 28.4 21.1C26.9 21.4 25.4 20.8 24.3 19.9C22.5 19.6 20.9 19.5 19.9 19.9C22.3 21.6 25.9 24.2 27.1 28.4Z"
            fill={`url(#${pieceId})`}
            stroke={isWhite ? '#382f1f' : '#18120c'}
            strokeWidth="1.25"
            strokeLinejoin="round"
          />

          {/* Sculpted mane accent line */}
          <path
            d="M15.1 10.7C13.6 15.2 13.4 20.9 14.5 26.5"
            stroke={isWhite ? '#d6a438' : '#d69d5a'}
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity={isWhite ? '0.88' : '0.82'}
          />
          <path
            d="M17.2 11.5C15.9 15.6 15.8 20.7 16.7 25.4"
            stroke={isWhite ? '#ffffff' : '#857766'}
            strokeWidth="0.9"
            strokeLinecap="round"
            opacity={isWhite ? '0.78' : '0.45'}
          />

          {/* Front rim highlight along brow & chest */}
          <path
            d="M22.8 11.8C25.1 13.0 27.2 15.0 28.6 17.5"
            stroke={isWhite ? '#ffffff' : '#e3b276'}
            strokeWidth="1"
            strokeLinecap="round"
            opacity={isWhite ? '0.7' : '0.6'}
          />

          {/* Eye, nostril & subtle muzzle line */}
          <circle
            cx="21.9"
            cy="13.9"
            r="1.35"
            fill={isWhite ? '#2c2519' : '#f2be72'}
          />
          <circle
            cx="22.3"
            cy="13.5"
            r="0.45"
            fill={isWhite ? '#ffffff' : '#fff7de'}
          />
          <circle
            cx="27.8"
            cy="18.6"
            r="0.82"
            fill={isWhite ? '#5a4e39' : '#140f0a'}
          />
          <path
            d="M25.0 19.7Q26.5 20.2 27.8 19.7"
            stroke={isWhite ? '#5a4e39' : '#140f0a'}
            strokeWidth="0.9"
            strokeLinecap="round"
          />
        </g>

        {/* Crisp inner border bevel */}
        <rect
          x="0.9"
          y="0.9"
          width="38.2"
          height="38.2"
          rx="8.1"
          stroke={isWhite ? '#b5e88c' : '#e8ac70'}
          strokeOpacity={isWhite ? '0.52' : '0.45'}
          strokeWidth="1.2"
        />
      </g>
    </svg>
  );
};

/** Helper to render the right rich SVG icon for any TimeControlCategory */
export function renderTimeControlIcon(
  category: TimeControlCategory,
  className = 'w-5 h-5'
): React.ReactNode {
  switch (category) {
    case 'bullet':
      return <BulletBoltIcon className={className} />;
    case 'blitz':
      return <BlitzFlameIcon className={className} />;
    case 'rapid':
      return <RapidClockIcon className={className} />;
    case 'classical':
      return <ClassicalCrownIcon className={className} />;
    case 'custom':
      return <CustomBoardGearIcon className={className} />;
  }
}

/** Duotone Flip Board icon for utility rail */
export const FlipBoardIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M7.5 19V6.5m0 0-3 3m3-3 3 3" stroke="#76cf62" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M16.5 5v12.5m0 0-3-3m3 3 3-3" stroke="#a6b2c6" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Duotone Sound ON icon */
export const SoundOnIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 9.2h3.3l4.6-4v13.6l-4.6-4H4.5a1.5 1.5 0 0 1-1.5-1.5v-2.6a1.5 1.5 0 0 1 1.5-1.5Z"
      fill="#8ab8f0"
    />
    <path
      d="M15.8 9a4.5 4.5 0 0 1 0 6M18.6 6.4a8.2 8.2 0 0 1 0 11.2"
      stroke="#76cf62"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

/** Duotone Sound OFF icon */
export const SoundOffIcon: React.FC<IconProps> = ({className = 'w-5 h-5'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 9.2h3.3l4.6-4v13.6l-4.6-4H4.5a1.5 1.5 0 0 1-1.5-1.5v-2.6a1.5 1.5 0 0 1 1.5-1.5Z"
      fill="#6b7485"
    />
    <path
      d="M15.5 9.5l5 5m0-5-5 5"
      stroke="#e56b6b"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

/** Rich filled handshake icon — "Ничья" */
export const DrawHandshakeIcon: React.FC<IconProps> = ({className = 'w-4 h-4'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="6.5" width="7" height="10" rx="2" transform="rotate(-15 2.5 6.5)" fill="#76b8f5" />
    <rect x="14.5" y="5.2" width="7" height="10" rx="2" transform="rotate(15 14.5 5.2)" fill="#e8ba54" />
    <path d="M7.5 13.5l4.2 3.2c1 .8 2.4.7 3.2-.2l2.3-2.5-4.3-3.5-5.4 3Z" fill="#f3dfc0" />
  </svg>
);

/** Crisp filled coral flag — "Сдаться" */
export const ResignFlagIcon: React.FC<IconProps> = ({className = 'w-4 h-4'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="3" width="2.4" height="18" rx="1.2" fill="#cbd3e0" />
    <path
      d="M7.4 4.2h10.8a1 1 0 0 1 .8 1.6l-2.3 3 2.3 3a1 1 0 0 1-.8 1.6H7.4V4.2Z"
      fill="#eb6767"
    />
    <path d="M9.2 6h5.5" stroke="#ffb3b3" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
  </svg>
);

/** Rich restart icon — "Перезапуск" */
export const RestartIcon: React.FC<IconProps> = ({className = 'w-4 h-4'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5.4 10.5a7 7 0 1 1 .8 6.8"
      stroke="#78b7f5"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path d="M4.2 6.2v4.9h4.9" stroke="#78b7f5" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Crisp Pause icon */
export const PauseBadgeIcon: React.FC<IconProps> = ({className = 'w-4 h-4'}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="6" y="4.5" width="4.4" height="15" rx="1.8" fill="#f0c45d" />
    <rect x="13.6" y="4.5" width="4.4" height="15" rx="1.8" fill="#f0c45d" />
  </svg>
);
