import React, {useEffect} from 'react';
import {AlertTriangle, X} from 'lucide-react';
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
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Подтверждение новой партии"
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/75 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-[380px] rounded-card bg-surface border border-border-strong p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-subcard bg-warning/10 border border-warning/30 flex items-center justify-center text-gold shrink-0">
              <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-[15.5px] font-semibold text-text-primary">
                Начать новую партию?
              </h2>
              <p className="text-[12.5px] text-text-muted">
                Текущая партия ещё не завершена. Позиция, история и часы будут сброшены.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Закрыть подтверждение"
            className="w-7 h-7 rounded-control bg-elevated border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer focus-ring"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="secondary" size="md" onClick={onCancel}>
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
