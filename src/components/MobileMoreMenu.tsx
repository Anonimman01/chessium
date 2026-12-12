import React, {useEffect, useRef} from 'react';
import {ChevronRight, LogOut, X} from 'lucide-react';
import {NavLink} from 'react-router-dom';
import {MOBILE_MORE_NAV_ITEMS, NavIcon} from './layout';
import {Avatar} from './ui';
import {usePlayerProfile} from '../hooks';

interface MobileMoreMenuProps {
  open: boolean;
  onClose: () => void;
  onLogoutClick?: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
}

export const MobileMoreMenu: React.FC<MobileMoreMenuProps> = ({
  open,
  onClose,
  onLogoutClick,
  returnFocusRef,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const profile = usePlayerProfile();

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const focusTimer = window.setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 0);

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
          return;
        }

        if (event.key === 'Tab' && sheetRef.current) {
          const focusable = Array.from(
            sheetRef.current.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          );
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];

          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.clearTimeout(focusTimer);
        window.removeEventListener('keydown', handleKeyDown);
        document.body.style.overflow = previousOverflow;
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      window.requestAnimationFrame(() => {
        returnFocusRef?.current?.focus();
      });
    }
  }, [open, onClose, returnFocusRef]);

  if (!open) return null;

  return (
    <div
      id="mobile-more-menu"
      className="fixed inset-0 z-50 md:hidden flex flex-col justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-more-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Bottom Sheet */}
      <div
        ref={sheetRef}
        className="relative z-10 rounded-t-[16px] bg-surface border-t border-border-subtle px-4 pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] shadow-2xl max-h-[82vh] overflow-y-auto"
      >
        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-border-divider">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName || profile.username}
              size="sm"
              isOnline
            />
            <div className="min-w-0">
              <h2
                id="mobile-more-title"
                className="text-[14.5px] font-semibold text-text-primary truncate"
              >
                Все разделы
              </h2>
              <p className="text-[11.5px] text-text-muted truncate">
                {profile.displayName} · @{profile.username}
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Закрыть меню"
            className="w-11 h-11 -mr-1.5 rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer shrink-0 focus-ring"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Дополнительные разделы" className="mt-2.5 space-y-1">
          {MOBILE_MORE_NAV_ITEMS.map(({id, path, label, icon}) => (
            <NavLink
              key={id}
              to={path}
              onClick={onClose}
              className={({isActive}) =>
                `min-h-[44px] px-3 rounded-subcard flex items-center justify-between gap-3 text-[14px] font-medium transition-colors border focus-ring ${
                  isActive
                    ? 'bg-accent-surface text-text-primary border-border-accent'
                    : 'bg-transparent text-text-secondary hover:text-text-primary hover:bg-elevated border-transparent'
                }`
              }
            >
              {({isActive}) => (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <NavIcon
                      name={icon}
                      className={`w-[18px] h-[18px] shrink-0 ${
                        isActive ? 'text-accent-text' : 'text-text-muted'
                      }`}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-accent-text' : 'text-text-muted/60'
                    }`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Secondary Account Action */}
        <div className="mt-3 pt-2.5 border-t border-border-divider space-y-1">
          <NavLink
            to="/profile"
            onClick={onClose}
            className={({isActive}) =>
              `min-h-[44px] px-3 rounded-subcard flex items-center justify-between gap-3 text-[14px] font-medium transition-colors border focus-ring ${
                isActive
                  ? 'bg-accent-surface text-text-primary border-border-accent'
                  : 'bg-transparent text-text-secondary hover:text-text-primary hover:bg-elevated border-transparent'
              }`
            }
          >
            <span className="truncate">Мой профиль</span>
            <ChevronRight className="w-4 h-4 text-text-muted/60 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </NavLink>
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogoutClick?.();
            }}
            className="w-full min-h-[44px] px-3 rounded-subcard flex items-center gap-3 text-[14px] font-medium text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer focus-ring"
          >
            <LogOut className="w-[18px] h-[18px] text-text-muted shrink-0" strokeWidth={1.75} />
            <span>Управление сессией</span>
          </button>
        </div>
      </div>
    </div>
  );
};
