import React, {useId, useRef} from 'react';
import {Loader2, Microscope, Plus, Scale, TrendingUp, Trophy, X} from 'lucide-react';
import {
  ChessGameState,
  formatGameResultText,
  formatScoreBadge,
  getRatingPoolLabel,
} from '../../chess';
import {useDialogAccessibility} from '../../hooks';
import type {OnlineMatchRatingOutcome} from '../../hooks/useOnlineChessGame';
import {Badge, Button} from '../ui';

export interface GameResultModalProps {
  open: boolean;
  game: ChessGameState;
  ratingOutcome?: OnlineMatchRatingOutcome;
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
  ratingOutcome,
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

        {ratingOutcome && ratingOutcome.status === 'pending' && (
          <div className="rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 flex items-center gap-2 text-[12.5px] text-text-secondary">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-text shrink-0" />
            <span>Обновление онлайн-рейтинга {getRatingPoolLabel(ratingOutcome.pool)}...</span>
          </div>
        )}

        {ratingOutcome && ratingOutcome.status === 'recorded' && (
          <div className="rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px]">
            <span className="inline-flex items-center gap-1.5 text-text-secondary">
              <TrendingUp className="w-4 h-4 text-accent-text shrink-0" aria-hidden="true" />
              <span>Рейтинг {getRatingPoolLabel(ratingOutcome.pool)}</span>
            </span>
            <span className="font-mono font-semibold tabular-nums text-text-primary">
              {ratingOutcome.ratingBefore} → {ratingOutcome.ratingAfter}{' '}
              <span
                className={
                  ratingOutcome.delta > 0
                    ? 'text-success-text'
                    : ratingOutcome.delta < 0
                      ? 'text-[#f08b8b]'
                      : 'text-text-muted'
                }
              >
                ({ratingOutcome.delta > 0 ? `+${ratingOutcome.delta}` : ratingOutcome.delta})
              </span>
            </span>
          </div>
        )}

        {ratingOutcome && ratingOutcome.status === 'unrated' && (
          <div className="rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2 text-[12px] text-text-muted">
            {ratingOutcome.message}
          </div>
        )}

        {ratingOutcome && ratingOutcome.status === 'error' && (
          <div className="rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2 text-[12px] text-[#f08b8b]">
            {ratingOutcome.queued
              ? 'Рейтинг поставлен в очередь и синхронизируется автоматически.'
              : ratingOutcome.message}
          </div>
        )}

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
