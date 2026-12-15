import React, {useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  LogIn,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from 'lucide-react';
import {Link, NavLink} from 'react-router-dom';
import {useAuth} from '../contexts/AuthContext';
import {useAdminAccess, usePlayerProfile} from '../hooks';
import {ChessiumLogoIcon} from './Icons';
import {SidebarCustomIcon} from './SidebarIcons';
import {NavItemConfig} from './layout';
import {Avatar} from './ui';

interface SidebarProps {
  compact?: boolean;
  onToggleCompact?: () => void;
  onNavigate?: () => void;
  onLogoutClick?: () => void;
  onSearchShortcut?: () => void;
}

const TOP_NAV_ITEMS: NavItemConfig[] = [
  {id: 'home', path: '/', label: 'Главная', icon: 'home', exact: true},
  {id: 'play', path: '/play', label: 'Играть', icon: 'play'},
  {id: 'learn', path: '/learn', label: 'Обучение', icon: 'learn'},
  {id: 'puzzles', path: '/puzzles', label: 'Задачи', icon: 'puzzles'},
  {id: 'tournaments', path: '/tournaments', label: 'Турниры', icon: 'tournaments'},
  {id: 'analysis', path: '/analysis', label: 'Анализ', icon: 'analysis'},
];

const MORE_NAV_ITEMS: NavItemConfig[] = [
  {id: 'rating', path: '/rating', label: 'Рейтинг', icon: 'rating'},
  {id: 'friends', path: '/friends', label: 'Друзья', icon: 'friends'},
  {id: 'messages', path: '/messages', label: 'Сообщения', icon: 'messages'},
  {id: 'settings', path: '/settings', label: 'Настройки', icon: 'settings'},
];

export const Sidebar: React.FC<SidebarProps> = ({
  compact = false,
  onToggleCompact,
  onNavigate,
  onLogoutClick,
  onSearchShortcut,
}) => {
  const [moreExpanded, setMoreExpanded] = useState(true);
  const profile = usePlayerProfile();
  const {authStatus} = useAuth();
  const {isAdmin} = useAdminAccess();
  const isAuthenticated = authStatus === 'authenticated';

  const renderNavItem = ({id, path, label, icon, exact}: NavItemConfig) => (
    <NavLink
      key={id}
      to={path}
      end={exact}
      onClick={onNavigate}
      title={compact ? label : undefined}
      className={({isActive}) =>
        `h-[40px] rounded-control flex items-center transition-colors whitespace-nowrap focus-ring ${
          compact ? 'justify-center px-0' : 'px-3 gap-3'
        } text-[14px] font-semibold tracking-[-0.01em] ${
          isActive
            ? 'bg-white/[0.08] text-white'
            : 'text-[#d4d8df] hover:text-white hover:bg-white/[0.05]'
        }`
      }
    >
      <SidebarCustomIcon name={icon} className="w-[22px] h-[22px] shrink-0" />
      <span className={compact ? 'sr-only' : 'truncate'}>{label}</span>
    </NavLink>
  );

  return (
    <aside
      aria-label="Боковая навигация"
      className={`${
        compact ? 'w-[72px]' : 'w-[198px] xl:w-[212px]'
      } shrink-0 bg-[#14161a] border-r border-border-subtle flex flex-col justify-between min-h-screen h-full overflow-y-auto select-none transition-[width] duration-150`}
    >
      {/* Top Section: Brand + Primary Navigation */}
      <div>
        {/* Brand Lockup */}
        <div
          className={`h-[60px] flex items-center bg-white/[0.02] border-b border-border-divider ${
            compact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Link
            to="/"
            onClick={onNavigate}
            aria-label="Chessium — На главную"
            title="Chessium"
            className="flex items-center gap-2.5 focus-ring rounded-control min-w-0"
          >
            <ChessiumLogoIcon className="w-[28px] h-[28px] shrink-0" />
            {!compact && (
              <span className="text-[19px] font-bold tracking-[-0.025em] text-white whitespace-nowrap">
                Chessium
              </span>
            )}
          </Link>

          {onToggleCompact && !compact && (
            <button
              type="button"
              onClick={onToggleCompact}
              aria-label="Свернуть боковую панель"
              aria-expanded={true}
              title="Свернуть боковую панель"
              className="lg:hidden w-8 h-8 rounded-control flex items-center justify-center text-text-muted hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0 focus-ring"
            >
              <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Tablet Compact Expand Button */}
        {onToggleCompact && compact && (
          <div className="px-2 pt-2.5 flex justify-center">
            <button
              type="button"
              onClick={onToggleCompact}
              aria-label="Развернуть боковую панель"
              aria-expanded={false}
              title="Развернуть боковую панель"
              className="lg:hidden w-10 h-9 rounded-control flex items-center justify-center text-text-muted hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer focus-ring"
            >
              <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Main Navigation Stack */}
        <nav
          aria-label="Основное меню"
          className={`${compact ? 'px-2 pt-2.5' : 'px-2.5 pt-2.5'} space-y-0.5`}
        >
          {TOP_NAV_ITEMS.map(renderNavItem)}

          {/* Collapsible Secondary Toggle (expanded by default) */}
          {!compact && (
            <button
              type="button"
              onClick={() => setMoreExpanded((prev) => !prev)}
              aria-expanded={moreExpanded}
              aria-controls="sidebar-secondary-nav"
              className="w-full h-[38px] px-3 rounded-control flex items-center gap-3 text-[13.5px] font-medium text-text-muted hover:text-text-primary hover:bg-white/[0.04] transition-colors cursor-pointer whitespace-nowrap focus-ring"
            >
              {moreExpanded ? (
                <ChevronUp className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              )}
              <span>{moreExpanded ? 'Меньше' : 'Ещё'}</span>
            </button>
          )}

          {(moreExpanded || compact) && (
            <div id="sidebar-secondary-nav" className="space-y-0.5">
              {MORE_NAV_ITEMS.map(renderNavItem)}
              {isAdmin &&
                renderNavItem({
                  id: 'admin-crm',
                  path: '/admin' as NavItemConfig['path'],
                  label: 'CRM',
                  icon: 'admin',
                })}
            </div>
          )}

        </nav>
      </div>

      {/* Bottom Utility Zone */}
      <div className={`${compact ? 'px-2 pb-3 pt-2' : 'px-2.5 pb-3 pt-2'} space-y-1 border-t border-border-divider`}>
        {onSearchShortcut && (
          <button
            type="button"
            onClick={() => {
              onSearchShortcut();
              onNavigate?.();
            }}
            title={compact ? 'Поиск' : undefined}
            aria-label={compact ? 'Поиск' : undefined}
            className={`w-full h-[36px] rounded-control flex items-center text-[13.5px] font-medium text-text-muted hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer whitespace-nowrap focus-ring ${
              compact ? 'justify-center px-0' : 'px-3 gap-3'
            }`}
          >
            <Search className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className={compact ? 'sr-only' : 'truncate'}>Поиск</span>
          </button>
        )}

        {isAuthenticated ? (
          <>
            <NavLink
              to="/profile"
              onClick={onNavigate}
              title={compact ? (profile?.displayName ?? 'Профиль') : undefined}
              aria-label={compact ? `Профиль: ${profile?.displayName ?? 'Аккаунт'}` : undefined}
              className={({isActive}) =>
                `h-[38px] rounded-control flex items-center text-[13.5px] font-semibold transition-colors whitespace-nowrap focus-ring ${
                  compact ? 'justify-center px-0' : 'px-3 gap-2.5'
                } ${
                  isActive
                    ? 'bg-white/[0.08] text-white'
                    : 'text-[#e5e7eb] hover:text-white hover:bg-white/[0.05]'
                }`
              }
            >
              <Avatar
                src={profile?.avatarUrl}
                name={profile?.displayName ?? 'Профиль'}
                size="xs"
                isOnline={true}
                decorative
              />
              <span className={compact ? 'sr-only' : 'truncate'}>
                {profile?.displayName ?? 'Профиль'}
              </span>
            </NavLink>

            <button
              type="button"
              onClick={() => {
                onLogoutClick?.();
                onNavigate?.();
              }}
              title={compact ? 'Выйти' : undefined}
              aria-label={compact ? 'Выйти' : undefined}
              className={`w-full h-[36px] rounded-control flex items-center text-[13px] font-medium text-text-muted hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer whitespace-nowrap focus-ring ${
                compact ? 'justify-center px-0' : 'px-3 gap-3'
              }`}
            >
              <LogOut className="w-[17px] h-[17px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className={compact ? 'sr-only' : 'truncate'}>Выйти</span>
            </button>
          </>
        ) : authStatus !== 'loading' ? (
          <Link
            to="/register"
            onClick={onNavigate}
            title={compact ? 'Войти в аккаунт' : undefined}
            aria-label={compact ? 'Войти в аккаунт' : undefined}
            className={`w-full h-[38px] rounded-control flex items-center text-[13px] font-semibold bg-accent hover:bg-accent-hover text-[#0C0D10] transition-colors whitespace-nowrap focus-ring ${
              compact ? 'justify-center px-0' : 'justify-center px-3 gap-2'
            }`}
          >
            <LogIn className="w-[17px] h-[17px] shrink-0" strokeWidth={2} aria-hidden="true" />
            <span className={compact ? 'sr-only' : 'truncate'}>Войти в аккаунт</span>
          </Link>
        ) : null}
      </div>
    </aside>
  );
};
