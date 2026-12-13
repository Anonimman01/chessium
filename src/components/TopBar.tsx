import React, {useEffect, useRef, useState} from 'react';
import {
  BarChart3,
  Bell,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  LogIn,
  LogOut,
  Puzzle,
  Search,
  Settings,
  Trophy,
  User,
  X,
} from 'lucide-react';
import {Link, useLocation} from 'react-router-dom';
import {useAuth} from '../contexts/AuthContext';
import {usePlayerProfile} from '../hooks';
import {ChessiumLogoIcon} from './Icons';
import {resolveTopBarRouteMeta} from './layout';
import {Avatar, Button, Input} from './ui';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  hasUnreadNotifications: boolean;
  onMarkNotificationsRead: () => void;
  onProfileClick: () => void;
  onNavigate?: (path: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  searchQuery,
  onSearchChange,
  hasUnreadNotifications,
  onMarkNotificationsRead,
  onProfileClick,
  onNavigate,
}) => {
  const {pathname} = useLocation();
  const routeMeta = resolveTopBarRouteMeta(pathname);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const profile = usePlayerProfile();
  const {authStatus, user, isConfigured, signOut} = useAuth();
  const isAuthenticated = authStatus === 'authenticated';

  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuItemsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const notificationsContainerRef = useRef<HTMLDivElement>(null);
  const notificationsTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title =
      routeMeta.path === '/'
        ? 'Chessium — Играйте. Учитесь. Развивайтесь.'
        : `${routeMeta.title} — Chessium`;
  }, [routeMeta.path, routeMeta.title]);

  useEffect(() => {
    setAccountMenuOpen(false);
    setNotificationsOpen(false);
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
        event.preventDefault();
        setAccountMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!notificationsOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        notificationsContainerRef.current &&
        !notificationsContainerRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setNotificationsOpen(false);
        notificationsTriggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [notificationsOpen]);

  const handleNavigate = (path: string) => {
    setAccountMenuOpen(false);
    setNotificationsOpen(false);
    if (onNavigate) {
      onNavigate(path);
    } else {
      onProfileClick();
    }
  };

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!searchQuery.trim()) return;
    if (pathname !== '/' && pathname !== '/friends') {
      handleNavigate('/friends');
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = menuItemsRef.current.filter((item): item is HTMLButtonElement => Boolean(item));
    if (items.length === 0) return;

    const currentIndex = items.findIndex((el) => el === document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = currentIndex >= 0 ? (currentIndex + 1) % items.length : 0;
      items[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = currentIndex >= 0 ? (currentIndex - 1 + items.length) % items.length : items.length - 1;
      items[prev]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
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
        <form
          role="search"
          onSubmit={handleSearchSubmit}
          className="flex-1 md:flex-initial min-w-0 max-w-[260px] md:w-[240px] lg:w-[290px] xl:w-[320px]"
        >
          <Input
            ref={searchInputRef}
            id="player-search-input"
            type="text"
            label="Поиск игроков"
            hideLabel
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                onSearchChange('');
              }
            }}
            placeholder="Поиск игроков..."
            leftIcon={<Search className="w-[15px] h-[15px]" strokeWidth={1.75} />}
            rightAction={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Очистить поиск"
                  className="w-6 h-6 rounded-sm flex items-center justify-center text-text-muted hover:text-text-primary cursor-pointer focus-ring touch-target"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : undefined
            }
          />
        </form>

        {/* Notifications Popover */}
        <div ref={notificationsContainerRef} className="relative shrink-0">
          <button
            ref={notificationsTriggerRef}
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              setNotificationsOpen((prev) => !prev);
            }}
            aria-label={
              hasUnreadNotifications
                ? 'Уведомления (есть непрочитанное)'
                : 'Уведомления'
            }
            aria-expanded={notificationsOpen}
            aria-controls="topbar-notifications-popover"
            aria-haspopup="dialog"
            className="relative w-9 h-9 rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer shrink-0 focus-ring touch-target"
          >
            <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            {hasUnreadNotifications && (
              <span
                aria-hidden="true"
                className="absolute top-[7px] right-[7px] w-[6px] h-[6px] rounded-full bg-danger ring-2 ring-canvas"
              />
            )}
          </button>

          {notificationsOpen && (
            <div
              id="topbar-notifications-popover"
              role="dialog"
              aria-label="Уведомления"
              className="absolute right-0 mt-1.5 w-[290px] sm:w-[320px] rounded-card bg-surface border border-border-subtle shadow-xl p-3.5 space-y-3 z-50"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-divider">
                <span className="text-[13.5px] font-semibold text-text-primary">
                  Уведомления
                </span>
                {hasUnreadNotifications ? (
                  <button
                    type="button"
                    onClick={onMarkNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-text hover:underline cursor-pointer rounded-sm focus-ring touch-target"
                  >
                    <CheckCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Отметить прочитанным</span>
                  </button>
                ) : (
                  <span className="text-[11.5px] text-text-muted">Прочитано</span>
                )}
              </div>

              <div className="rounded-subcard bg-elevated border border-border-subtle p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-text-primary">
                    {isAuthenticated ? 'Синхронизация аккаунта' : 'Гостевой режим'}
                  </span>
                  {hasUnreadNotifications && (
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-accent shrink-0"
                    />
                  )}
                </div>
                <p className="text-[12px] text-text-muted leading-relaxed">
                  {isAuthenticated
                    ? 'Профиль, настройки, задачи и сохранённые анализы синхронизируются с вашим аккаунтом. Онлайн-уведомления появятся после подключения матчмейкинга.'
                    : 'Войдите в аккаунт, чтобы сохранять задачи, профиль, настройки и сохранённые анализы на своих устройствах.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleNavigate('/puzzles')}
                  leftIcon={<Puzzle className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.75} />}
                >
                  Задачи
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleNavigate('/tournaments')}
                  leftIcon={<Trophy className="w-3.5 h-3.5 text-gold" strokeWidth={1.75} />}
                >
                  Турниры
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Quick Sign-In when unauthenticated and configured */}
        {!isAuthenticated && isConfigured && (
          <Link
            to="/login"
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-control text-[12.5px] font-medium text-accent-text bg-accent-surface hover:bg-accent-surface-hover border border-border-accent transition-colors shrink-0 focus-ring"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Войти</span>
          </Link>
        )}

        {/* Account Trigger & Menu */}
        <div ref={menuContainerRef} className="relative shrink-0">
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={() => {
              setNotificationsOpen(false);
              setAccountMenuOpen((prev) => !prev);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && !accountMenuOpen) {
                e.preventDefault();
                setNotificationsOpen(false);
                setAccountMenuOpen(true);
                window.setTimeout(() => menuItemsRef.current[0]?.focus(), 0);
              }
            }}
            aria-label={`Меню аккаунта ${profile.displayName}`}
            aria-expanded={accountMenuOpen}
            aria-controls="topbar-account-menu"
            aria-haspopup="menu"
            className="h-9 flex items-center gap-2 rounded-control py-1 px-1.5 sm:px-2 hover:bg-elevated transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-ring touch-target"
          >
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName}
              size="sm"
              isOnline={isAuthenticated}
            />
            <span className="hidden sm:inline text-[13px] font-medium text-text-primary max-w-[140px] truncate">
              {profile.displayName}
            </span>
            <ChevronDown
              className={`hidden sm:block w-3.5 h-3.5 text-text-muted transition-transform duration-150 ${
                accountMenuOpen ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {accountMenuOpen && (
            <div
              id="topbar-account-menu"
              role="menu"
              aria-label="Аккаунт"
              onKeyDown={handleMenuKeyDown}
              className="absolute right-0 mt-1.5 w-[224px] rounded-card bg-surface border border-border-subtle shadow-xl py-1.5 z-50"
            >
              <div className="px-3 py-2 border-b border-border-divider space-y-0.5">
                <div className="text-[13px] font-semibold text-text-primary truncate">
                  {profile.displayName}
                </div>
                <div className="text-[11.5px] text-text-muted font-mono truncate">
                  @{profile.username}
                </div>
                <div className="text-[11px] text-text-muted truncate">
                  {isAuthenticated
                    ? user?.email ?? 'Аккаунт Chessium'
                    : 'Гостевой профиль'}
                </div>
              </div>

              <div className="py-1">
                <button
                  ref={(el) => {
                    menuItemsRef.current[0] = el;
                  }}
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('/profile')}
                  className="w-full px-3 py-2 text-left text-[13px] text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                >
                  <User className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Мой профиль</span>
                </button>
                <button
                  ref={(el) => {
                    menuItemsRef.current[1] = el;
                  }}
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('/settings')}
                  className="w-full px-3 py-2 text-left text-[13px] text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                >
                  <Settings className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Настройки</span>
                </button>
                <button
                  ref={(el) => {
                    menuItemsRef.current[2] = el;
                  }}
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate('/rating')}
                  className="w-full px-3 py-2 text-left text-[13px] text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                >
                  <BarChart3 className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Мой рейтинг</span>
                </button>
              </div>

              <div className="pt-1 border-t border-border-divider">
                {isAuthenticated ? (
                  <button
                    ref={(el) => {
                      menuItemsRef.current[3] = el;
                    }}
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setAccountMenuOpen(false);
                      await signOut();
                    }}
                    className="w-full px-3 py-2 text-left text-[13px] text-[#f08b8b] hover:bg-danger/10 flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                  >
                    <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Выйти</span>
                  </button>
                ) : (
                  <button
                    ref={(el) => {
                      menuItemsRef.current[3] = el;
                    }}
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate('/login')}
                    className="w-full px-3 py-2 text-left text-[13px] text-accent-text hover:bg-elevated flex items-center gap-2.5 transition-colors cursor-pointer focus-ring"
                  >
                    <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Войти в аккаунт</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
