import React, {useEffect, useRef} from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface UseDialogAccessibilityOptions {
  open: boolean;
  onClose: () => void;
  dialogRef: React.RefObject<HTMLElement | null>;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  lockScroll?: boolean;
}

export function useDialogAccessibility({
  open,
  onClose,
  dialogRef,
  initialFocusRef,
  lockScroll = true,
}: UseDialogAccessibilityOptions): void {
  const previousActiveRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) {
      if (!wasOpenRef.current) {
        previousActiveRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }
      wasOpenRef.current = true;

      const previousOverflow = lockScroll ? document.body.style.overflow : '';
      if (lockScroll) {
        document.body.style.overflow = 'hidden';
      }

      const focusTimer = window.setTimeout(() => {
        if (initialFocusRef?.current) {
          initialFocusRef.current.focus();
          return;
        }
        const container = dialogRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        focusables[0]?.focus();
      }, 0);

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
          return;
        }

        if (event.key === 'Tab' && dialogRef.current) {
          const focusables = Array.from(
            dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
          ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1);

          if (focusables.length === 0) {
            event.preventDefault();
            return;
          }

          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          const active = document.activeElement;

          if (event.shiftKey) {
            if (active === first || !dialogRef.current.contains(active)) {
              event.preventDefault();
              last.focus();
            }
          } else if (active === last || !dialogRef.current.contains(active)) {
            event.preventDefault();
            first.focus();
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown, true);
      return () => {
        window.clearTimeout(focusTimer);
        window.removeEventListener('keydown', handleKeyDown, true);
        if (lockScroll) {
          document.body.style.overflow = previousOverflow;
        }
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const toRestore = previousActiveRef.current;
      previousActiveRef.current = null;
      if (toRestore && typeof toRestore.focus === 'function') {
        window.requestAnimationFrame(() => {
          if (document.contains(toRestore)) {
            toRestore.focus();
          }
        });
      }
    }
  }, [open, dialogRef, initialFocusRef, lockScroll]);
}
