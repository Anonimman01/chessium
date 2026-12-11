import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Crown,
  Home,
  LogOut,
  MessageSquare,
  Play,
  Puzzle,
  Search,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import {Link, NavLink} from 'react-router-dom';
import {NAV_PATH_MAP, NavKey} from '../utils/dashboardLogic';
import {ChessiumLogoIcon} from './Icons';

interface SidebarProps {
  onNavigate?: () => void;
  onLogoutClick?: () => void;
}

const PRIMARY_NAV: Array<{
  key: Exclude<NavKey, 'settings' | 'logout'>;
  path: string;
  label: string;
  Icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
}> = [
  {key: 'home', path: NAV_PATH_MAP.home, label: 'Главная', Icon: Home},
  {key: 'play', path: NAV_PATH_MAP.play, label: 'Играть', Icon: Play},
  {key: 'puzzles', path: NAV_PATH_MAP.puzzles, label: 'Задачи', Icon: Puzzle},
  {key: 'tournaments', path: NAV_PATH_MAP.tournaments, label: 'Турниры', Icon: Trophy},
  {key: 'rating', path: NAV_PATH_MAP.rating, label: 'Рейтинг', Icon: BarChart3},
  {key: 'analysis', path: NAV_PATH_MAP.analysis, label: 'Анализ', Icon: Search},
  {key: 'friends', path: NAV_PATH_MAP.friends, label: 'Друзья', Icon: Users},
  {key: 'messages', path: NAV_PATH_MAP.messages, label: 'Сообщения', Icon: MessageSquare},
];

export const Sidebar: React.FC<SidebarProps> = ({onNavigate, onLogoutClick}) => {
  return (
    <aside
      aria-label="Боковая навигация"
      className="w-[208px] lg:w-[234px] shrink-0 bg-[#101216] border-r border-[#1e2128] flex flex-col justify-between min-h-screen h-full overflow-y-auto select-none"
    >
      <div>
        {/* Brand Header */}
        <div className="h-[60px] px-5 flex items-center border-b border-[#1a1d24]">
          <Link
            to="/"
            onClick={onNavigate}
            className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e9f45] rounded-lg"
          >
            <ChessiumLogoIcon className="w-[26px] h-[26px] shrink-0" />
            <span className="text-[18px] font-semibold tracking-[-0.02em] text-[#f3f4f6] whitespace-nowrap">
              Chessium
            </span>
          </Link>
        </div>

        {/* Primary Menu */}
        <nav aria-label="Основное меню" className="px-3 pt-3 space-y-0.5">
          {PRIMARY_NAV.map(({key, path, label, Icon}) => (
            <NavLink
              key={key}
              to={path}
              end={path === '/'}
              onClick={onNavigate}
              className={({isActive}) =>
                `w-full h-[36px] px-3 rounded-lg flex items-center gap-3 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#18221a] text-[#f3f4f6] border border-[#273d2b]'
                    : 'text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-[#171a20] border border-transparent'
                }`
              }
            >
              {({isActive}) => (
                <>
                  <Icon
                    className={`w-[16px] h-[16px] shrink-0 ${
                      isActive ? 'text-[#5cb352]' : 'text-[#7d8491]'
                    }`}
                    strokeWidth={1.75}
                  />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Secondary Utility Menu */}
        <div className="px-3 mt-4 pt-3 border-t border-[#1a1d24] space-y-0.5">
          <NavLink
            to={NAV_PATH_MAP.settings}
            onClick={onNavigate}
            className={({isActive}) =>
              `w-full h-[36px] px-3 rounded-lg flex items-center gap-3 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#181b21] text-[#f3f4f6] border border-[#2a2e38]'
                  : 'text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-[#171a20] border border-transparent'
              }`
            }
          >
            <Settings className="w-[16px] h-[16px] shrink-0 text-[#7d8491]" strokeWidth={1.75} />
            <span>Настройки</span>
          </NavLink>

          <button
            type="button"
            onClick={() => {
              onLogoutClick?.();
              onNavigate?.();
            }}
            className="w-full h-[36px] px-3 rounded-lg flex items-center gap-3 text-[13.5px] font-medium transition-colors cursor-pointer whitespace-nowrap text-[#9ca3af] hover:text-[#f3f4f6] hover:bg-[#171a20] border border-transparent"
          >
            <LogOut className="w-[16px] h-[16px] shrink-0 text-[#7d8491]" strokeWidth={1.75} />
            <span>Выход</span>
          </button>
        </div>
      </div>

      {/* Compact Premium Box */}
      <div className="px-3 pb-4 pt-3">
        <div className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-3.5 text-center">
          <div className="flex items-center justify-center gap-1.5 text-[#d8b454]">
            <Crown className="w-4 h-4" strokeWidth={1.75} />
            <span className="text-[13.5px] font-semibold">Премиум</span>
          </div>
          <p className="mt-1 text-[11.5px] leading-[1.35] text-[#878e99]">
            Расширенный анализ и турниры
          </p>
          <Link
            to="/settings"
            onClick={onNavigate}
            className="mt-2.5 w-full h-[34px] rounded-lg bg-[#4e9f45] hover:bg-[#58af4e] text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>Улучшить</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
          </Link>
        </div>
      </div>
    </aside>
  );
};
