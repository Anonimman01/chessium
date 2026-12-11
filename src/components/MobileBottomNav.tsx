import React from 'react';
import {Home, Menu, Play, Puzzle, Search} from 'lucide-react';
import {NavLink} from 'react-router-dom';

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

const MOBILE_ITEMS = [
  {to: '/', label: 'Главная', Icon: Home, end: true},
  {to: '/play', label: 'Играть', Icon: Play, end: false},
  {to: '/puzzles', label: 'Задачи', Icon: Puzzle, end: false},
  {to: '/analysis', label: 'Анализ', Icon: Search, end: false},
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({onOpenMenu}) => {
  return (
    <nav
      aria-label="Мобильная навигация"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-[56px] bg-[#101216]/95 backdrop-blur border-t border-[#1e2128] grid grid-cols-5 items-center px-1"
    >
      {MOBILE_ITEMS.map(({to, label, Icon, end}) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({isActive}) =>
            `h-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors ${
              isActive ? 'text-[#5cb352]' : 'text-[#878e99] hover:text-[#e5e7eb]'
            }`
          }
        >
          <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
          <span>{label}</span>
        </NavLink>
      ))}

      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Все разделы"
        className="h-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-[#878e99] hover:text-[#e5e7eb] transition-colors cursor-pointer"
      >
        <Menu className="w-[18px] h-[18px]" strokeWidth={1.75} />
        <span>Ещё</span>
      </button>
    </nav>
  );
};
