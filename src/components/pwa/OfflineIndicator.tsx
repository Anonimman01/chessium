import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] md:bottom-4 left-1/2 -translate-x-1/2 md:left-4 md:translate-x-0 z-50 px-3 py-1.5 rounded-control bg-[#2b2112] border border-warning/45 text-[#f3d892] text-[12px] font-medium shadow-xl inline-flex items-center gap-2 whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>Нет сети — доступен офлайн-режим</span>
    </div>
  );
};
