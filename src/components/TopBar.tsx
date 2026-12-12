import React, {useEffect, useRef, useState} from 'react';
import {
  BarChart3,
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import {Link, useLocation} from 'react-router-dom';
import {PROFILE_STORAGE_KEY, PROFILE_UPDATED_EVENT, loadPlayerProfile} from '../chess';
import {ChessiumLogoIcon} from './Icons';
import {getRouteMeta} from './layout';
import {Avatar, Input} from './ui';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  hasUnreadNotifications: boolean;
  onNotificationsClick: () => void;
  onProfileClick: () => void;
  onNavigate?: (path: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  searchQuery,
  onSearchChange,
  hasUnreadNotifications,
  onNotificationsClick,
  onProfileClick,
  onNavigate,
}) => {
  const {pathname} = useLocation();
  const isProfileRoute = pathname === '/profile' || pathname.startsWith('/profile/');
  const routeMeta = isProfileRoute
    ? {path: '/profile', title: 'Профиль игрока', group: 'Аккаунт'}
    : getRouteMeta(pathname);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [profile, setProfile] = useState(() => loadPlayerProfile());
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setProfile(loadPlayerProfile());
    const handleStorage = (e: StorageEvent) => {
      if (e.key === PROFILE_STORAGE_KEY || e.key === null) sync();
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, sync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PROFILE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    setAccountMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  const handleNavigate = (path: string) => {
    setAccountMenuOpen(false);
    if (onNavigate) {
      onNavigate(path);
    } else {
      onProfileClick();
    }
  };

  return (
    <header className="sticky top-0 z-30 h-[60px] bg-canvas/95 backdrop-blur-sm border-b border-border-divider px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2.5 sm:gap-4">
      {/* Left: Mobile Brand Mark + Desktop/Tablet Section Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0 sm:shrink">
        <Link
          to="/"
          aria-label="Chessium — Главная"
          className="md:hidden w-9 h-9 rounded-control flex items-center justify-center hover:bg-elevated transition-colors shrink-0 focus-ring"
        >
          <ChessiumLogoIcon className="w-[24px] h-[24px]" />
        </Link>

        <div className="hidden md:flex items-center gap-1.5 text-[13px] min-w-0">
          {routeMeta.path === '/' ? (
            <span className="font-semibold text-text-primary truncate">{routeMeta.title}</span>
          ) : (
            <>
              <span className="text-text-muted truncate hidden lg:inline">{routeMeta.group}</span>
              <ChevronRight
                className="w-3.5 h-3.5 text-text-muted/70 shrink-0 hidden lg:block"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="font-semibold text-text-primary truncate">{routeMeta.title}</span>
            </>
          )}
        </div>
      </div>

      {/* Right: Global Player Search + Notifications + Account Menu */}
      <div className="flex items-center gap-2 sm:gap-2.5 flex-1 md:flex-initial justify-end min-w-0">
        <div className="flex-1 md:flex-initial min-w-0 max-w-[260px] md:w-[240px] lg:w-[290px] xl:w-[320px]">
          <Input
            id="player-search-input"
            type="text"
            label="Поиск игроков"
            hideLabel
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Поиск игроков..."
            leftIcon={<Search className="w-[15px] h-[15px]" strokeWidth={1.75} />}
            rightAction={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Очистить поиск"
                  className="w-6 h-6 rounded-sm flex items-center justify-center text-text-muted hover:text-text-primary cursor-pointer focus-ring"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              ) : undefined
            }
          />
        </div>

        <button
          type="button"
          onClick={onNotificationsClick}
          aria-label="Уведомления"
          aria-pressed={hasUnreadNotifications}
          className="relative w-9 h-9 rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer shrink-0 focus-ring touch-target"
        >
          <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} />
          {hasUnreadNotifications && (
            <span
              aria-hidden="true"
              className="absolute top-[7px] right-[7px] w-[6px] h-[6px] rounded-full bg-danger ring-2 ring-canvas"
            />
          )}
        </button>

        {/* Account Trigger & Menu */}
        <div ref={menuContainerRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
            aria-label={`Меню аккаунта ${profile.displayName}`}
            aria-expanded={accountMenuOpen}
            aria-haspopup="menu"
            className="h-9 flex items-center gap-2 rounded-control py-1 px-1.5 sm:px-2 hover:bg-elevated transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-ring touch-target"
          >
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName}
              size="sm"
              isOnline
            />
            <span className="hidden sm:inline text-[13px] font-medium text-text-primary max-w-[140px] truncate">
              {profile.displayName}
            </span>
            <ChevronDown
              className={`hidden sm:block w-3.5 h-3.5 text-text-muted transition-transform duration-150 ${
                accountMenuOpen ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
            />
          </button>

          {accountMenuOpen && (
            <div
              role="menu"
              aria-label="Аккаунт"
              className="absolute right-0 mt-1.5 w-[212px] rounded-card bg-surface border border-border-subtle shadow-xl py-1.5 z-50"
            >
              <div className="px-3 py-2 border-b border-border-divider">
                <div className="text-[13px] font-semibold text-text-primary truncate">
                  {profile.displayName}
                </div>
                <div className="text-[11.5px] text-text-muted font-mono truncate">
                  @{profile.username}
                </div>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('/profile')}
                  className="w-full px-3 py-2 text-left text-[13px] text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                >
                  <User className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} />
                  <span>Мой профиль</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('/settings')}
                  className="w-full px-3 py-2 text-left text-[13px] text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                >
                  <Settings className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} />
                  <span>Настройки</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('/rating')}
                  className="w-full px-3 py-2 text-left text-[13px] text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                >
                  <BarChart3 className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} />
                  <span>Мой рейтинг</span>
                </button>
              </div>

              <div className="pt-1 border-t border-border-divider">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('/settings')}
                  className="w-full px-3 py-2 text-left text-[13px] text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                >
                  <LogOut className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} />
                  <span>Выход</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
