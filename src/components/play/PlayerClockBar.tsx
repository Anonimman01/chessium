import React from 'react';
import {Pause, Trophy} from 'lucide-react';
import {CapturedPieceType, ChessPlayerInfo, formatClockMs} from '../../chess';
import {MaterialStrip} from '../chess/MaterialStrip';
import {Avatar} from '../ui/Avatar';

export interface PlayerClockBarProps {
  player: ChessPlayerInfo;
  remainingMs: number;
  isActiveTurn: boolean;
  isClockRunning: boolean;
  isPaused: boolean;
  isTimedOut: boolean;
  isWinner: boolean;
  isConnected?: boolean;
  timeControlLabel?: string;
  capturedPieces?: readonly CapturedPieceType[];
  capturedColor?: 'w' | 'b';
  materialAdvantage?: number;
}

export const PlayerClockBar: React.FC<PlayerClockBarProps> = ({
  player,
  remainingMs,
  isActiveTurn,
  isClockRunning,
  isPaused,
  isTimedOut,
  isWinner,
  isConnected = true,
  timeControlLabel,
  capturedPieces,
  capturedColor,
  materialAdvantage = 0,
}) => {
  const isLowTime = remainingMs > 0 && remainingMs < 20_000;
  const isWhite = player.color === 'w';

  const barClass = isWinner
    ? 'bg-success-surface border-border-success'
    : isActiveTurn && !isPaused
      ? 'bg-surface border-border-strong'
      : 'bg-surface border-border-subtle';

  const clockClass = isTimedOut
    ? 'bg-danger text-white border-danger'
    : isPaused && isActiveTurn
      ? 'bg-elevated text-gold border-gold/40'
      : isClockRunning && isActiveTurn
        ? isLowTime
          ? 'bg-danger text-white border-danger'
          : 'bg-[#1a2c1c] text-accent-text border-accent/45'
        : isActiveTurn
          ? 'bg-elevated text-text-primary border-border-strong'
          : 'bg-sidebar text-text-secondary border-border-subtle';

  return (
    <div
      data-player-bar={player.color}
      className={`h-[44px] sm:h-[52px] rounded-[10px] border px-2 sm:px-3 flex items-center justify-between gap-2 select-none transition-colors duration-150 ${barClass}`}
    >
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <Avatar
          src={player.avatarUrl}
          name={player.username}
          size="md"
          isOnline={isConnected}
          decorative
        />

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13.5px] font-semibold text-text-primary truncate leading-tight">
              {player.username}
            </span>
            {isWinner && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success-text shrink-0">
                <Trophy className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                Победа
              </span>
            )}
            {!isWinner && isActiveTurn && isPaused && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-gold shrink-0">
                <Pause className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                Пауза
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted leading-tight mt-0.5 tabular-nums min-w-0 overflow-hidden">
            {player.rating !== null ? (
              <span className="font-mono text-text-secondary shrink-0">{player.rating}</span>
            ) : (
              <span className="shrink-0">{isWhite ? 'Белые' : 'Чёрные'}</span>
            )}
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full border shrink-0 ${
                isWhite
                  ? 'bg-[#eef1f6] border-[#c4cbd6]'
                  : 'bg-[#1d2028] border-[#525866]'
              }`}
            />
            {isActiveTurn && !isPaused && (
              <span className="text-accent-text font-medium shrink-0">Ход</span>
            )}
            {capturedPieces && (capturedPieces.length > 0 || materialAdvantage > 0) && (
              <MaterialStrip
                capturedPieces={capturedPieces}
                capturedColor={capturedColor ?? (isWhite ? 'b' : 'w')}
                advantage={materialAdvantage}
                className="ml-0.5"
              />
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {timeControlLabel && (
          <span className="hidden sm:inline-flex px-2 py-1 rounded-control bg-elevated border border-border-subtle text-[11px] font-medium text-text-secondary whitespace-nowrap">
            {timeControlLabel}
          </span>
        )}
        <div
          data-clock={player.color}
          data-clock-active={isClockRunning && isActiveTurn ? 'true' : 'false'}
          className={`min-w-[70px] sm:min-w-[98px] h-[30px] sm:h-[36px] rounded-control border px-2 sm:px-3 font-mono text-[14.5px] sm:text-[18px] font-semibold tracking-tight tabular-nums flex items-center justify-center transition-colors duration-150 shrink-0 ${clockClass}`}
        >
          {formatClockMs(remainingMs)}
        </div>
      </div>
    </div>
  );
};

