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

  // Warm espresso-stone bar container with subtle olive lift on active turn
  const barClass = isWinner
    ? 'bg-[#252e20] border-[#5d8242] shadow-[inset_0_1px_0_rgba(240,236,210,0.08)]'
    : isActiveTurn && !isPaused
      ? 'bg-[#292b22] border-[#53663d] shadow-[inset_0_1px_0_rgba(245,240,216,0.07),0_3px_12px_rgba(0,0,0,0.22)]'
      : 'bg-[#23221d] border-[#36332a] shadow-[inset_0_1px_0_rgba(255,248,220,0.04)]';

  // Warm, high-contrast digital clock harmonized with cream & leaf-green board
  const clockClass = isTimedOut
    ? 'bg-[#c93f3b] text-[#fff4f2] border-[#962a26]'
    : isPaused && isActiveTurn
      ? 'bg-[#3d331d] text-[#f5d370] border-[#78612e]'
      : isClockRunning && isActiveTurn
        ? isLowTime
          ? 'bg-[#c93f3b] text-[#fff4f2] border-[#962a26]'
          : 'bg-gradient-to-b from-[#faf6e3] to-[#ebe4c4] text-[#1f1d17] border-[#cfc598] ring-2 ring-[#7ab854]/55 shadow-[0_0_16px_rgba(122,184,84,0.3)]'
        : isActiveTurn
          ? 'bg-[#3b3e2f] text-[#f5f0da] border-[#5d6646]'
          : 'bg-[#302e27] text-[#cbc4b3] border-[#454137]';

  return (
    <div
      data-player-bar={player.color}
      className={`h-[50px] sm:h-[52px] rounded-[11px] border px-2.5 sm:px-3 flex items-center justify-between gap-3 select-none transition-all duration-150 ${barClass}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          aria-hidden="true"
          className={`w-[36px] h-[36px] sm:w-[38px] sm:h-[38px] rounded-[9px] shrink-0 overflow-hidden transition-shadow ${
            isActiveTurn && !isPaused
              ? 'shadow-[0_2px_10px_rgba(0,0,0,0.38),0_0_0_1.5px_rgba(130,207,89,0.45)]'
              : 'shadow-[0_2px_7px_rgba(0,0,0,0.34)]'
          }`}
        >
          <PlayerThemeAvatar color={player.color} className="w-full h-full block" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[14px] font-bold text-[#f7f4eb] truncate leading-tight">
              {player.username}
            </span>
            {player.rating !== null && (
              <span className="inline-flex items-center rounded-[5px] bg-[#363022] border border-[#4f4630] px-1.5 py-[1px] text-[11px] font-semibold text-[#ecd38a] tabular-nums shrink-0 leading-tight">
                {player.rating}
              </span>
            )}
            {isWinner && (
              <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#74b94c]/25 border border-[#84cc5a]/55 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#bdf59d] shrink-0">
                <Trophy className="w-2.5 h-2.5" strokeWidth={2.2} aria-hidden="true" />
                Победа
              </span>
            )}
            {!isWinner && isActiveTurn && isPaused && (
              <span className="inline-flex items-center gap-0.5 rounded-[5px] bg-[#45381e] border border-[#7d6530] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#f5d370] shrink-0">
                <Pause className="w-2.5 h-2.5" strokeWidth={2.2} aria-hidden="true" />
                Пауза
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#b9b2a1] leading-tight mt-0.5">
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                isActiveTurn && !isPaused
                  ? 'bg-[#82cf59] shadow-[0_0_6px_rgba(130,207,89,0.65)]'
                  : 'bg-[#5c574b]'
              }`}
            />
            <span>{isWhite ? 'Белые' : 'Чёрные'}</span>
          </div>
        </div>
      </div>

      <div
        data-clock={player.color}
        data-clock-active={isClockRunning && isActiveTurn ? 'true' : 'false'}
        className={`min-w-[100px] sm:min-w-[114px] h-[36px] sm:h-[38px] rounded-[8px] border px-3 font-mono text-[19px] sm:text-[20px] font-bold tracking-tight tabular-nums flex items-center justify-center transition-all duration-150 shrink-0 ${clockClass}`}
      >
        {formatClockMs(remainingMs)}
      </div>
    </div>
  );
};
