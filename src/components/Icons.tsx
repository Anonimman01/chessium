import React from 'react';

export function ChessiumLogoIcon({className = 'w-7 h-7'}: {className?: string}) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path
        d="M25.5 29.5H10.5C9.95 29.5 9.5 29.05 9.5 28.5V26.2C9.5 25.35 10.05 24.6 10.85 24.35L12.6 23.8C13.3 21.1 14.3 18.6 16.5 16.9C15.1 16.9 13.7 17.5 12.6 18.5C12.1 18.95 11.3 18.85 10.95 18.25L9.45 15.7C9.15 15.2 9.25 14.55 9.7 14.15L14.2 10.15L13.5 7.4C13.35 6.8 13.85 6.25 14.45 6.35L17.4 6.85C18.5 5.85 20.1 5.3 21.75 5.45C25.3 5.75 27.6 8.85 27.6 12.7C27.6 15.7 26.25 18.3 24.95 20.6C24.3 21.75 24.25 22.85 24.45 23.85L25.65 24.3C26.15 24.5 26.5 25 26.5 25.55V28.5C26.5 29.05 26.05 29.5 25.5 29.5Z"
        fill="#53ab49"
      />
      <rect x="8.5" y="30" width="19" height="2.2" rx="1.1" fill="#438e3a" />
    </svg>
  );
}

export function KnightSilhouetteIcon({className = 'w-8 h-8'}: {className?: string}) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path
        d="M25.2 28.5H10.8C10.25 28.5 9.8 28.05 9.8 27.5V25.5C9.8 24.85 10.2 24.3 10.8 24.05L12.7 23.3C13.3 20.7 14.4 18.45 16.5 16.9C15.1 16.9 13.7 17.5 12.6 18.4C12.1 18.8 11.4 18.7 11.05 18.15L9.7 16C9.4 15.5 9.5 14.85 9.95 14.45L14.2 10.7L13.6 8.1C13.45 7.5 13.95 6.95 14.55 7.05L17.3 7.55C18.4 6.6 19.95 6.1 21.55 6.25C24.95 6.55 27.1 9.45 27.1 13.1C27.1 15.95 25.85 18.45 24.6 20.65C24 21.75 23.95 22.8 24.15 23.75L25.3 24.2C25.8 24.4 26.2 24.9 26.2 25.45V27.5C26.2 28.05 25.75 28.5 25.2 28.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function KnightAvatar({className = 'w-[30px] h-[30px]'}: {className?: string}) {
  return (
    <span
      aria-hidden="true"
      className={`${className} rounded-full bg-gradient-to-b from-[#5d6370] via-[#373b44] to-[#20232a] border border-[#3e434f] flex items-center justify-center shrink-0 overflow-hidden`}
    >
      <KnightSilhouetteIcon className="w-[74%] h-[74%] text-[#101216] translate-y-[1px]" />
    </span>
  );
}
