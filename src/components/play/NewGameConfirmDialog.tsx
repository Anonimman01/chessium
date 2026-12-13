import React, {useId, useRef} from 'react';
import {AlertTriangle, X} from 'lucide-react';
import {useDialogAccessibility} from '../../hooks';
import {Button} from '../ui';

export interface NewGameConfirmDialogProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const NewGameConfirmDialog: React.FC<NewGameConfirmDialogProps> = ({
  open,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useDialogAccessibility({
    open,
    onClose: onCancel,
    dialogRef,
    initialFocusRef: cancelButtonRef,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/75 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[380px] rounded-card bg-surface border border-border-strong p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-subcard bg-warning/10 border border-warning/30 flex items-center justify-center text-gold shrink-0"
            >
              <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 id={titleId} className="text-[16px] font-semibold text-text-primary">
                Начать новую партию?
              </h2>
              <p className="text-[12.5px] text-text-muted mt-0.5">
                Текущая партия ещё не завершена. Позиция, история и часы будут сброшены.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Закрыть подтверждение"
            className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0 focus-ring touch-target"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button ref={cancelButtonRef} variant="secondary" size="md" onClick={onCancel}>
            Продолжить игру
          </Button>
          <Button variant="primary" size="md" onClick={onConfirm}>
            Да, новая партия
          </Button>
        </div>
      </div>
    </div>
  );
};
