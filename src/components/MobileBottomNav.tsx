import React from 'react';
import {LayoutGrid} from 'lucide-react';
import {NavLink, useLocation} from 'react-router-dom';
import {MOBILE_PRIMARY_NAV_ITEMS, NavIcon, isMoreMenuRoute} from './layout';

interface MobileBottomNavProps {
  isMoreOpen: boolean;
  onOpenMore: () => void;
  moreButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  isMoreOpen,
  onOpenMore,
  moreButtonRef,
}) => {
  const {pathname} = useLocation();
  const isMoreRouteActive = isMoreMenuRoute(pathname);
  const moreHighlighted = isMoreOpen || isMoreRouteActive;

  return (
    <nav
      aria-label="Мобильная навигация"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-sidebar/95 backdrop-blur border-t border-border-subtle pb-[env(safe-area-inset-bottom)]"
    >
      <div className="h-[58px] grid grid-cols-5 items-center px-1 gap-0.5">
        {MOBILE_PRIMARY_NAV_ITEMS.map(({id, path, label, icon, exact}) => (
          <NavLink
            key={id}
            to={path}
            end={exact}
            className={({isActive}) =>
              `relative min-h-[44px] h-full px-1 rounded-control flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-medium transition-colors focus-ring ${
                isActive ? 'text-accent-text' : 'text-text-muted hover:text-text-primary'
              }`
            }
          >
            {({isActive}) => (
              <>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-accent"
                  />
                )}
                <NavIcon
                  name={icon}
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-accent-text' : 'text-current'
                  }`}
                />
                <span className="truncate max-w-full">{label}</span>
              </>
            )}
          </NavLink>
        ))}

        <button
          ref={moreButtonRef}
          type="button"
          onClick={onOpenMore}
          aria-expanded={isMoreOpen}
          aria-controls="mobile-more-menu"
          aria-haspopup="dialog"
          aria-label="Ещё: дополнительные разделы"
          className={`relative min-h-[44px] h-full px-1 rounded-control flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-medium transition-colors cursor-pointer focus-ring ${
            moreHighlighted ? 'text-accent-text' : 'text-text-muted hover:text-text-primary'
          }`}
        >
          {moreHighlighted && (
            <span
              aria-hidden="true"
              className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-accent"
            />
          )}
          <LayoutGrid className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate max-w-full">Ещё</span>
        </button>
      </div>
    </nav>
  );
};
