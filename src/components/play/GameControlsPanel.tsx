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

  const tactileBtnBase =
    'h-[38px] min-w-0 px-2.5 rounded-[9px] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none focus-ring disabled:opacity-45 disabled:pointer-events-none active:translate-y-[1px] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]';

  return (
    <div className="space-y-2">
      {game.status === 'waiting' && (
        <button
          type="button"
          onClick={onStartMatch}
          className="w-full h-[46px] rounded-[10px] bg-gradient-to-b from-[#7cc952] to-[#5eab39] hover:from-[#86d45b] hover:to-[#66b83f] border-b-[4px] border-[#3f7a24] active:border-b-[2px] active:translate-y-[2px] text-white text-[15.5px] font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_8px_18px_rgba(98,179,62,0.3)] focus-ring"
        >
          <Play className="w-4 h-4 fill-current" strokeWidth={2.2} />
          Начать партию
        </button>
      )}

      {isGameOver && (
        <button
          type="button"
          onClick={() => {
            setConfirmResignOpen(false);
            onRequestNewGame();
          }}
          className="w-full h-[46px] rounded-[10px] bg-gradient-to-b from-[#7cc952] to-[#5eab39] hover:from-[#86d45b] hover:to-[#66b83f] border-b-[4px] border-[#3f7a24] active:border-b-[2px] active:translate-y-[2px] text-white text-[15.5px] font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_8px_18px_rgba(98,179,62,0.3)] focus-ring"
        >
          <Plus className="w-4 h-4" strokeWidth={2.8} />
          Новая партия
        </button>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        {game.status === 'in_progress' && !game.isPaused && (
          <button
            type="button"
            onClick={onPauseMatch}
            className={`${tactileBtnBase} bg-[#2b3240] hover:bg-[#353d4e] border border-[#3c4558] border-b-[2px] border-b-[#181c24] text-[#f2f4f8]`}
          >
            <PauseBadgeIcon className="w-[17px] h-[17px] shrink-0" />
            <span className="truncate">Пауза</span>
          </button>
        )}

        {game.status === 'in_progress' && game.isPaused && (
          <button
            type="button"
            onClick={onResumeMatch}
            className={`${tactileBtnBase} bg-gradient-to-b from-[#7cc952] to-[#5eab39] hover:from-[#86d45b] border-b-[2px] border-[#3f7a24] text-white`}
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" strokeWidth={2} />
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
              className={`${tactileBtnBase} bg-[#2b3240] hover:bg-[#353d4e] border border-[#3c4558] border-b-[2px] border-b-[#181c24] text-[#e8ecf4]`}
            >
              <DrawHandshakeIcon className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate">Ничья</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmResignOpen((prev) => !prev)}
              className={`${tactileBtnBase} bg-[#3c2428] hover:bg-[#4a2b30] border border-[#6e3a42] border-b-[2px] border-b-[#241316] text-[#ffb0b0]`}
            >
              <ResignFlagIcon className="w-[17px] h-[17px] shrink-0" />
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
          className={`${tactileBtnBase} bg-[#2b3240] hover:bg-[#353d4e] border border-[#3c4558] border-b-[2px] border-b-[#181c24] text-[#e8ecf4] ${
            isGameOver ? 'col-span-2' : ''
          }`}
        >
          <RestartIcon className="w-[17px] h-[17px] shrink-0" />
          <span className="truncate">Перезапуск</span>
        </button>

        {!isGameOver && game.status !== 'waiting' && (
          <button
            type="button"
            onClick={() => {
              setConfirmResignOpen(false);
              onRequestNewGame();
            }}
            className={`${tactileBtnBase} bg-[#2b3240] hover:bg-[#353d4e] border border-[#3c4558] border-b-[2px] border-b-[#181c24] text-[#f2f4f8] col-span-2`}
          >
            <Plus className="w-4 h-4 text-[#7cd056] shrink-0" strokeWidth={2.5} />
            <span className="truncate">Новая партия</span>
          </button>
        )}
      </div>

      {/* Inline resignation confirmation */}
      {confirmResignOpen && !isGameOver && (
        <div
          role="region"
          aria-label="Подтверждение сдачи"
          className="rounded-[9px] bg-[#3a2024] border border-[#7c3b44] p-2.5 space-y-2 overflow-hidden"
        >
          <p className="text-[12px] text-[#ffe1e1] leading-snug">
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
          className="rounded-[9px] bg-[#2a303d] border border-[#454f63] p-2.5 space-y-2 overflow-hidden"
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
