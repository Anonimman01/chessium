import React from 'react';
import {Pause, Trophy} from 'lucide-react';
import {ChessPlayerInfo, formatClockMs} from '../../chess';
import {PlayerThemeAvatar} from './PlayIcons';

export interface PlayerClockBarProps {
  player: ChessPlayerInfo;
  remainingMs: number;
  isActiveTurn: boolean;
  isClockRunning: boolean;
  isPaused: boolean;
  isTimedOut: boolean;
  isWinner: boolean;
}

export const PlayerClockBar: React.FC<PlayerClockBarProps> = ({
  player,
  remainingMs,
  isActiveTurn,
  isClockRunning,
  isPaused,
  isTimedOut,
  isWinner,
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
          : 'bg-[#f0f2f5] text-[#14161b] border-[#d7dce3]'
        : isActiveTurn
          ? 'bg-elevated text-text-primary border-border-strong'
          : 'bg-sidebar text-text-secondary border-border-subtle';

  return (
    <div
      data-player-bar={player.color}
      className={`h-[48px] rounded-[10px] border px-3 flex items-center justify-between gap-3 select-none transition-colors duration-150 ${barClass}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          aria-hidden="true"
          className={`w-[32px] h-[32px] rounded-[7px] shrink-0 overflow-hidden border ${
            isActiveTurn && !isPaused ? 'border-accent/60' : 'border-border-subtle'
          }`}
        >
          <PlayerThemeAvatar color={player.color} className="w-full h-full block" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13.5px] font-semibold text-text-primary truncate leading-tight">
              {player.username}
            </span>
            {player.rating !== null && (
              <span className="text-[11.5px] font-mono text-text-muted tabular-nums shrink-0 leading-tight">
                ({player.rating})
              </span>
            )}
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
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted leading-tight mt-0.5">
            <span>{isWhite ? 'Белые' : 'Чёрные'}</span>
            {isActiveTurn && !isPaused && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-accent-text font-medium">Ход</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div
        data-clock={player.color}
        data-clock-active={isClockRunning && isActiveTurn ? 'true' : 'false'}
        className={`min-w-[96px] sm:min-w-[108px] h-[34px] rounded-control border px-3 font-mono text-[17px] sm:text-[18px] font-semibold tracking-tight tabular-nums flex items-center justify-center transition-colors duration-150 shrink-0 ${clockClass}`}
      >
        {formatClockMs(remainingMs)}
      </div>
    </div>
  );
};
