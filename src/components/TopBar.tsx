import React from 'react';
import {Bell, ChevronDown, Search} from 'lucide-react';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  hasUnreadNotifications: boolean;
  onNotificationsClick: () => void;
  onProfileClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  searchQuery,
  onSearchChange,
  hasUnreadNotifications,
  onNotificationsClick,
  onProfileClick,
}) => {
  return (
    <header className="h-[60px] px-3 sm:px-6 flex items-center justify-between gap-2.5 sm:gap-6">
      {/* Left Player Search */}
      <div className="relative flex-1 min-w-0 max-w-[380px]">
        <label htmlFor="player-search-input" className="sr-only">
          Поиск игроков
        </label>
        <Search
          className="w-[15px] h-[15px] text-[#787f8c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.75}
        />
        <input
          id="player-search-input"
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Поиск игроков..."
          className="w-full h-[36px] rounded-lg bg-[#14161b] border border-[#22252e] pl-9 pr-3 text-[13px] text-[#f1f3f5] placeholder-[#787f8c] focus:outline-none focus:border-[#4e9f45] transition-colors"
        />
      </div>

      {/* Right Notifications & User Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onNotificationsClick}
          aria-label="Уведомления"
          className="relative w-9 h-9 rounded-lg flex items-center justify-center text-[#9ca3af] hover:text-[#f1f3f5] hover:bg-[#171a20] transition-colors cursor-pointer shrink-0"
        >
          <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} />
          {hasUnreadNotifications && (
            <span
              aria-hidden="true"
              className="absolute top-[7px] right-[7px] w-[6px] h-[6px] rounded-full bg-[#dc4c4c] ring-2 ring-[#0c0d10]"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onProfileClick}
          aria-label="Профиль ChessPlayer"
          className="h-9 flex items-center gap-2 rounded-lg py-1 px-1.5 sm:px-2 hover:bg-[#171a20] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <div className="relative w-[28px] h-[28px] shrink-0">
            <img
              src="/assets/chessium/avatar-player.png"
              alt="ChessPlayer"
              referrerPolicy="no-referrer"
              className="w-full h-full rounded-full object-cover border border-[#2c303a]"
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 w-[8px] h-[8px] rounded-full bg-[#4e9f45] border-[1.5px] border-[#0c0d10]"
            />
          </div>
          <span className="hidden sm:inline text-[13px] font-medium text-[#e5e7eb]">
            ChessPlayer
          </span>
          <ChevronDown
            className="hidden sm:block w-3.5 h-3.5 text-[#7d8491]"
            strokeWidth={1.75}
          />
        </button>
      </div>
    </header>
  );
};
