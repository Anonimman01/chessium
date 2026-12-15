import React from 'react';
import {NavIconName} from './layout';

interface SidebarIconProps {
  name: NavIconName | 'premium';
  className?: string;
}

export const SidebarCustomIcon: React.FC<SidebarIconProps> = ({
  name,
  className = 'w-[22px] h-[22px]',
}) => {
  switch (name) {
    case 'home':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="4" fill="#2a2f36" />
          <path d="M3 7a4 4 0 0 1 4-4h5v9H3V7Z" fill="#5bb34f" />
          <path d="M12 3h5a4 4 0 0 1 4 4v5h-9V3Z" fill="#e6e4dc" />
          <path d="M3 12h9v9H7a4 4 0 0 1-4-4v-5Z" fill="#e6e4dc" />
          <path d="M12 12h9v5a4 4 0 0 1-4 4h-5v-9Z" fill="#46963c" />
        </svg>
      );

    case 'play':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          {/* Base shadow */}
          <rect x="5" y="18.5" width="14" height="2.5" rx="1.25" fill="#3a404a" />
          {/* Pawn body */}
          <path
            d="M8.5 18.5c.3-2.6 1.2-4.6 2-5.9h3c.8 1.3 1.7 3.3 2 5.9h-7Z"
            fill="#d9d6cc"
          />
          <rect x="9.2" y="11.2" width="5.6" height="1.8" rx="0.9" fill="#eceae2" />
          {/* Pawn head */}
          <circle cx="12" cy="8.2" r="3" fill="#f3f1ea" />
          {/* Play badge */}
          <circle cx="17.5" cy="16.5" r="4.5" fill="#53ab49" stroke="#14161b" strokeWidth="1.5" />
          <path d="M16.3 14.7l3 1.8-3 1.8v-3.6Z" fill="#ffffff" />
        </svg>
      );

    case 'learn':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 4L2.5 8.8 12 13.6l9.5-4.8L12 4Z" fill="#5bb34f" />
          <path
            d="M6.2 11.4v4.4c0 1.8 2.6 3.4 5.8 3.4s5.8-1.6 5.8-3.4v-4.4L12 14.3l-5.8-2.9Z"
            fill="#46963c"
          />
          <path d="M20 9.6v5.2" stroke="#e3b94f" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="20" cy="15.8" r="1.2" fill="#e3b94f" />
        </svg>
      );

    case 'puzzles':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M10.2 3.5a2.1 2.1 0 0 1 3.6 0 1.4 1.4 0 0 0 1.2.7h2.5A1.5 1.5 0 0 1 19 5.7v2.5c0 .5.3 1 .7 1.2a2.1 2.1 0 0 1 0 3.6c-.4.2-.7.7-.7 1.2v2.5a1.5 1.5 0 0 1-1.5 1.5H15c-.5 0-1 .3-1.2.7a2.1 2.1 0 0 1-3.6 0c-.2-.4-.7-.7-1.2-.7H6.5A1.5 1.5 0 0 1 5 16.7v-2.5c0-.5-.3-1-.7-1.2a2.1 2.1 0 0 1 0-3.6c.4-.2.7-.7.7-1.2V5.7A1.5 1.5 0 0 1 6.5 4.2H9c.5 0 1-.3 1.2-.7Z"
            fill="#e47c38"
          />
          <path
            d="M12 4.5v13.5"
            stroke="#c76121"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.35"
          />
        </svg>
      );

    case 'tournaments':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M7 4h10v5.5a5 5 0 0 1-10 0V4Z"
            fill="#e3b94f"
          />
          <path
            d="M7 5.5H4.5A1.5 1.5 0 0 0 3 7v1.2A3.3 3.3 0 0 0 6.3 11.5H7"
            stroke="#c99e36"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M17 5.5h2.5A1.5 1.5 0 0 1 21 7v1.2a3.3 3.3 0 0 1-3.3 3.3H17"
            stroke="#c99e36"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <rect x="10.7" y="14" width="2.6" height="4" fill="#c99e36" />
          <rect x="7.5" y="18" width="9" height="2.5" rx="1" fill="#e3b94f" />
        </svg>
      );

    case 'analysis':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="4" width="14" height="14" rx="3" fill="#2c333f" />
          <rect x="5" y="6" width="5" height="5" rx="1" fill="#5bb34f" />
          <rect x="10" y="11" width="5" height="5" rx="1" fill="#8b95a5" />
          <circle cx="15.5" cy="15.5" r="4.2" fill="#181c23" stroke="#62a8ea" strokeWidth="2" />
          <path d="M18.7 18.7l2.5 2.5" stroke="#62a8ea" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'rating':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="13" width="4" height="7" rx="1.2" fill="#596374" />
          <rect x="10" y="9" width="4" height="11" rx="1.2" fill="#5bb34f" />
          <rect x="16" y="4.5" width="4" height="15.5" rx="1.2" fill="#e3b94f" />
        </svg>
      );

    case 'friends':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="9.2" cy="8.5" r="3.2" fill="#62a8ea" />
          <path
            d="M3.5 18.5c0-2.9 2.5-4.8 5.7-4.8s5.7 1.9 5.7 4.8v.8H3.5v-.8Z"
            fill="#4884c4"
          />
          <circle cx="16.3" cy="9.5" r="2.6" fill="#d9d6cc" />
          <path
            d="M14.2 14.3c.6-.2 1.3-.3 2.1-.3 2.6 0 4.5 1.5 4.5 4v1.3h-5.3"
            fill="#9fa6b2"
          />
        </svg>
      );

    case 'messages':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8A2.5 2.5 0 0 1 17.5 17H9l-4.2 3.2A.5.5 0 0 1 4 19.8V6.5Z"
            fill="#4c8ed6"
          />
          <rect x="7.5" y="8.2" width="9" height="1.8" rx="0.9" fill="#e6f0fa" />
          <rect x="7.5" y="11.6" width="6" height="1.8" rx="0.9" fill="#b7d5f4" />
        </svg>
      );

    case 'settings':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M10.4 3.2a1.6 1.6 0 0 1 3.2 0l.3 1.5a6.8 6.8 0 0 1 1.7.7l1.3-.9a1.6 1.6 0 0 1 2.3 2.3l-.9 1.3c.3.5.5 1.1.7 1.7l1.5.3a1.6 1.6 0 0 1 0 3.2l-1.5.3a6.8 6.8 0 0 1-.7 1.7l.9 1.3a1.6 1.6 0 0 1-2.3 2.3l-1.3-.9a6.8 6.8 0 0 1-1.7.7l-.3 1.5a1.6 1.6 0 0 1-3.2 0l-.3-1.5a6.8 6.8 0 0 1-1.7-.7l-1.3.9a1.6 1.6 0 0 1-2.3-2.3l.9-1.3a6.8 6.8 0 0 1-.7-1.7l-1.5-.3a1.6 1.6 0 0 1 0-3.2l1.5-.3c.2-.6.4-1.2.7-1.7l-.9-1.3a1.6 1.6 0 0 1 2.3-2.3l1.3.9c.5-.3 1.1-.5 1.7-.7l.3-1.5Z"
            fill="#8b94a3"
          />
          <circle cx="12" cy="12" r="3.2" fill="#181b21" />
        </svg>
      );

    case 'admin':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L4.5 6.2v5.4c0 4.6 3.2 8.7 7.5 9.9 4.3-1.2 7.5-5.3 7.5-9.9V6.2L12 3Z"
            fill="#5bb34f"
          />
          <path
            d="M9.5 12.2l1.8 1.8 3.6-3.8"
            stroke="#0e1216"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'premium':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7.5 4.5h9l4 5.2-8.5 10.3L3.5 9.7l4-5.2Z" fill="#4cb3df" />
          <path d="M7.5 4.5h9l1.5 5.2H6l1.5-5.2Z" fill="#82d4f5" />
          <path d="M6 9.7h12L12 20 6 9.7Z" fill="#3294c4" />
        </svg>
      );
  }
};
