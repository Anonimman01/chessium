import React, {useEffect} from 'react';
import {Plus, Scale, Trophy, X} from 'lucide-react';
import {ChessGameState, formatGameResultText, formatScoreBadge} from '../../chess';
import {Badge, Button} from '../ui';

export interface GameResultModalProps {
  open: boolean;
  game: ChessGameState;
  onNewGame: () => void;
  onClose: () => void;
}

export const GameResultModal: React.FC<GameResultModalProps> = ({
  open,
  game,
  onNewGame,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isDraw = game.winner === 'draw';
  const resultText = formatGameResultText(game);
  const score = formatScoreBadge(game);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Результат партии"
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/75 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-[380px] rounded-card bg-surface border border-border-strong p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-subcard border flex items-center justify-center ${
                isDraw
                  ? 'bg-elevated border-border-strong text-gold'
                  : 'bg-accent-surface border-border-accent text-accent-text'
              }`}
            >
              {isDraw ? (
                <Scale className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Trophy className="w-4 h-4" strokeWidth={1.75} />
              )}
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-text-primary">Партия завершена</h2>
              <p className="text-[12.5px] text-text-muted tabular-nums">
                Контроль {game.timeControl.displayTime} · Ходов: {game.moves.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно результата"
            className="w-7 h-7 rounded-control bg-elevated border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer focus-ring"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="rounded-subcard bg-elevated border border-border-subtle px-4 py-3.5 flex items-center justify-between gap-3">
          <span className="text-[14px] font-semibold text-text-primary">{resultText}</span>
          <Badge variant={isDraw ? 'warning' : 'success'} size="md">
            {score}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="secondary" size="md" onClick={onClose}>
            Посмотреть доску
          </Button>
          <Button
            variant="primary"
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
