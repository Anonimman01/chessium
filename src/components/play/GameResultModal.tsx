import React, {useId, useRef} from 'react';
import {Microscope, Plus, Scale, Trophy, X} from 'lucide-react';
import {ChessGameState, formatGameResultText, formatScoreBadge} from '../../chess';
import {useDialogAccessibility} from '../../hooks';
import {Badge, Button} from '../ui';

export interface GameResultModalProps {
  open: boolean;
  game: ChessGameState;
  onNewGame: () => void;
  onRematch?: () => void;
  rematchWaiting?: boolean;
  rematchOpponentRequested?: boolean;
  onAnalyzeGame?: () => void;
  onClose: () => void;
}

export const GameResultModal: React.FC<GameResultModalProps> = ({
  open,
  game,
  onNewGame,
  onRematch,
  rematchWaiting = false,
  rematchOpponentRequested = false,
  onAnalyzeGame,
  onClose,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useDialogAccessibility({
    open,
    onClose,
    dialogRef,
    initialFocusRef: closeButtonRef,
  });

  if (!open) return null;

  const isDraw = game.winner === 'draw';
  const resultText = formatGameResultText(game);
  const score = formatScoreBadge(game);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/75 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[400px] rounded-card bg-surface border border-border-strong p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className={`w-9 h-9 rounded-subcard border flex items-center justify-center shrink-0 ${
                isDraw
                  ? 'bg-elevated border-border-strong text-gold'
                  : 'bg-success-surface border-border-success text-success-text'
              }`}
            >
              {isDraw ? (
                <Scale className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Trophy className="w-4 h-4" strokeWidth={1.75} />
              )}
            </div>
            <div>
              <h2 id={titleId} className="text-[16px] font-semibold text-text-primary">
                Партия завершена
              </h2>
              <p className="text-[12.5px] text-text-muted tabular-nums">
                Контроль {game.timeControl.displayTime} · Ходов: {game.moves.length}
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно результата"
            className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0 focus-ring touch-target"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-subcard bg-elevated border border-border-subtle px-4 py-3.5 flex items-center justify-between gap-3">
          <span className="text-[14px] font-semibold text-text-primary">{resultText}</span>
          <Badge variant={isDraw ? 'warning' : 'success'} size="md">
            {score}
          </Badge>
        </div>

        {rematchOpponentRequested && !rematchWaiting && (
          <div className="rounded-subcard bg-accent-surface border border-border-accent px-3 py-2 text-[12.5px] font-medium text-accent-text">
            Соперник предлагает реванш со сменой цвета.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="secondary" size="md" onClick={onClose}>
            Доска
          </Button>
          {onAnalyzeGame && game.moves.length > 0 && (
            <Button
              variant="subtle"
              size="md"
              onClick={onAnalyzeGame}
              leftIcon={<Microscope className="w-4 h-4" strokeWidth={1.75} />}
            >
              Разобрать
            </Button>
          )}
          {onRematch && (
            <Button
              variant="primary"
              size="md"
              disabled={rematchWaiting}
              onClick={onRematch}
            >
              {rematchWaiting
                ? 'Ожидание реванша...'
                : rematchOpponentRequested
                  ? 'Принять реванш'
                  : 'Реванш'}
            </Button>
          )}
          <Button
            variant={onRematch ? 'secondary' : 'primary'}
            size="md"
            onClick={onNewGame}
            leftIcon={<Plus className="w-4 h-4" strokeWidth={1.75} />}
          >
            Новая партия
          </Button>
        </div>
      </div>
    </div>
  );
};
