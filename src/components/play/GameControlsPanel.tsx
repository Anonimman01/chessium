import React, {useState} from 'react';
import {Play, Plus} from 'lucide-react';
import {ChessGameState, PieceColor} from '../../chess';
import {Button} from '../ui';
import {
  DrawHandshakeIcon,
  PauseBadgeIcon,
  ResignFlagIcon,
  RestartIcon,
} from './PlayIcons';

export interface GameControlsPanelProps {
  game: ChessGameState;
  isGameOver: boolean;
  drawOfferBy: PieceColor | null;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onStartMatch: () => void;
  onPauseMatch: () => void;
  onResumeMatch: () => void;
  onRestartMatch: () => void;
  onRequestNewGame: () => void;
  onResign: (color: PieceColor) => void;
  onOfferDraw: (color: PieceColor) => void;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
}

export const GameControlsPanel: React.FC<GameControlsPanelProps> = ({
  game,
  isGameOver,
  drawOfferBy,
  onStartMatch,
  onPauseMatch,
  onResumeMatch,
  onRestartMatch,
  onRequestNewGame,
  onResign,
  onOfferDraw,
  onAcceptDraw,
  onDeclineDraw,
}) => {
  const [confirmResignOpen, setConfirmResignOpen] = useState(false);

  const activeSideLabel = game.turn === 'w' ? 'Белые' : 'Чёрные';
  const opponentSideLabel = game.turn === 'w' ? 'Чёрные' : 'Белые';
  const offererLabel = drawOfferBy === 'w' ? 'Белые' : 'Чёрные';
  const responderLabel = drawOfferBy === 'w' ? 'Чёрные' : 'Белые';

  const actionBtnBase =
    'h-[38px] min-w-0 px-2.5 rounded-control text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer select-none focus-ring disabled:opacity-45 disabled:pointer-events-none';

  return (
    <div className="space-y-2">
      {game.status === 'waiting' && (
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={onStartMatch}
          leftIcon={<Play className="w-4 h-4 fill-current" strokeWidth={2} />}
        >
          Начать партию
        </Button>
      )}

      {isGameOver && (
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={() => {
            setConfirmResignOpen(false);
            onRequestNewGame();
          }}
          leftIcon={<Plus className="w-4 h-4" strokeWidth={2} />}
        >
          Новая партия
        </Button>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        {game.status === 'in_progress' && !game.isPaused && (
          <button
            type="button"
            onClick={onPauseMatch}
            className={`${actionBtnBase} bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong text-text-primary`}
          >
            <span aria-hidden="true" className="inline-flex">
              <PauseBadgeIcon className="w-[16px] h-[16px] shrink-0" />
            </span>
            <span className="truncate">Пауза</span>
          </button>
        )}

        {game.status === 'in_progress' && game.isPaused && (
          <button
            type="button"
            onClick={onResumeMatch}
            className={`${actionBtnBase} bg-accent hover:bg-accent-hover text-[#0C0D10] font-semibold`}
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" strokeWidth={2} aria-hidden="true" />
            <span className="truncate">Продолжить</span>
          </button>
        )}

        {!isGameOver && (
          <>
            <button
              type="button"
              onClick={() => {
                setConfirmResignOpen(false);
                onOfferDraw(game.turn);
              }}
              disabled={drawOfferBy !== null || game.moves.length === 0}
              className={`${actionBtnBase} bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong text-text-primary`}
            >
              <span aria-hidden="true" className="inline-flex">
                <DrawHandshakeIcon className="w-[17px] h-[17px] shrink-0" />
              </span>
              <span className="truncate">Ничья</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmResignOpen((prev) => !prev)}
              className={`${actionBtnBase} bg-danger/10 hover:bg-danger/20 border border-danger/30 text-[#f08b8b]`}
            >
              <span aria-hidden="true" className="inline-flex">
                <ResignFlagIcon className="w-[16px] h-[16px] shrink-0" />
              </span>
              <span className="truncate">Сдаться</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            setConfirmResignOpen(false);
            onRestartMatch();
          }}
          className={`${actionBtnBase} bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong text-text-primary ${
            isGameOver ? 'col-span-2' : ''
          }`}
        >
          <span aria-hidden="true" className="inline-flex">
            <RestartIcon className="w-[16px] h-[16px] shrink-0" />
          </span>
          <span className="truncate">Перезапуск</span>
        </button>

        {!isGameOver && game.status !== 'waiting' && (
          <button
            type="button"
            onClick={() => {
              setConfirmResignOpen(false);
              onRequestNewGame();
            }}
            className={`${actionBtnBase} bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong text-text-primary col-span-2`}
          >
            <Plus className="w-4 h-4 text-accent-text shrink-0" strokeWidth={2} aria-hidden="true" />
            <span className="truncate">Новая партия</span>
          </button>
        )}
      </div>

      {/* Inline resignation confirmation */}
      {confirmResignOpen && !isGameOver && (
        <div
          role="region"
          aria-label="Подтверждение сдачи"
          className="rounded-control bg-danger/10 border border-danger/35 p-2.5 space-y-2 overflow-hidden"
        >
          <p className="text-[12px] text-[#f4b4b4] leading-snug">
            {activeSideLabel} сдаются? Победа достанется стороне «{opponentSideLabel}».
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant="danger"
              size="sm"
              className="w-full min-w-0 !shrink px-2 text-[12px]"
              onClick={() => {
                setConfirmResignOpen(false);
                onResign(game.turn);
              }}
            >
              Подтвердить
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="w-full min-w-0 !shrink px-2 text-[12px]"
              onClick={() => setConfirmResignOpen(false)}
            >
              Отмена
            </Button>
          </div>
        </div>
      )}

      {/* Local draw offer banner for opponent response */}
      {drawOfferBy !== null && !isGameOver && (
        <div
          role="region"
          aria-label="Предложение ничьей"
          className="rounded-control bg-elevated border border-border-strong p-2.5 space-y-2 overflow-hidden"
        >
          <p className="text-[12px] text-text-primary leading-snug">
            {offererLabel} предлагают ничью. {responderLabel}, принять?
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant="subtle"
              size="sm"
              className="w-full min-w-0 !shrink px-2 text-[12px]"
              onClick={onAcceptDraw}
            >
              Принять
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="w-full min-w-0 !shrink px-2 text-[12px]"
              onClick={onDeclineDraw}
            >
              Отклонить
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
