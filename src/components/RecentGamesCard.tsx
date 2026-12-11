import React from 'react';
import {ChevronRight, Clock} from 'lucide-react';
import {RECENT_GAMES, RecentGame} from '../utils/dashboardLogic';
import {KnightAvatar} from './Icons';

interface RecentGamesCardProps {
  onSelectGame: (game: RecentGame) => void;
}

export const RecentGamesCard: React.FC<RecentGamesCardProps> = ({onSelectGame}) => {
  return (
    <section
      aria-label="Последние партии"
      className="rounded-[14px] bg-[#14161b] border border-[#21242c] px-4 sm:px-[18px] py-4 flex flex-col justify-between h-full"
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <Clock className="w-4 h-4 text-[#7d8491]" strokeWidth={1.75} />
        <h2 className="text-[15px] font-semibold text-[#f3f4f6] tracking-[-0.01em]">
          Последние партии
        </h2>
      </div>

      {/* Games List */}
      <div className="divide-y divide-[#1d2027]">
        {RECENT_GAMES.map((game) => {
          const scoreColor =
            game.outcome === 'win'
              ? 'text-[#55ab4b]'
              : game.outcome === 'loss'
                ? 'text-[#d45757]'
                : 'text-[#9ca3af]';

          return (
            <button
              key={game.id}
              type="button"
              onClick={() => onSelectGame(game)}
              className="w-full py-2.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2.5 text-left hover:bg-[#191c22] rounded-lg px-1.5 -mx-1.5 transition-colors cursor-pointer"
            >
              {/* Left Player */}
              <div className="flex items-center gap-2 min-w-0">
                {game.whiteAvatarUrl === 'knight-emblem' ? (
                  <KnightAvatar className="w-[26px] h-[26px]" />
                ) : (
                  <img
                    src={game.whiteAvatarUrl}
                    alt={game.whiteName}
                    referrerPolicy="no-referrer"
                    className="w-[26px] h-[26px] rounded-full object-cover shrink-0 border border-[#2a2e38]"
                  />
                )}
                <span className="text-[13px] font-medium text-[#e5e7eb] truncate">
                  {game.whiteName}
                </span>
              </div>

              {/* Score */}
              <div className={`text-[13px] font-semibold tabular-nums px-1.5 ${scoreColor}`}>
                {game.score}
              </div>

              {/* Right Player */}
              <div className="flex items-center gap-2 min-w-0">
                {game.blackAvatarUrl === 'knight-emblem' ? (
                  <KnightAvatar className="w-[26px] h-[26px]" />
                ) : (
                  <img
                    src={game.blackAvatarUrl}
                    alt={game.blackName}
                    referrerPolicy="no-referrer"
                    className="w-[26px] h-[26px] rounded-full object-cover shrink-0 border border-[#2a2e38]"
                  />
                )}
                <span className="text-[13px] font-medium text-[#e5e7eb] truncate">
                  {game.blackName}
                </span>
              </div>

              {/* Timestamp & Chevron */}
              <div className="flex items-center gap-1.5 text-[11.5px] text-[#7d8491] whitespace-nowrap justify-end pl-1">
                <span className="hidden sm:inline">{game.timeAgo}</span>
                <ChevronRight className="w-3.5 h-3.5 text-[#6b7280]" strokeWidth={1.75} />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
