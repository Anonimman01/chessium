import React from 'react';
import {ArrowRight, Crown, Users} from 'lucide-react';
import {OnlinePlayer} from '../utils/dashboardLogic';
import {KnightAvatar} from './Icons';

interface OnlinePlayersCardProps {
  players: OnlinePlayer[];
  totalOnlineCount: number;
  searchQuery: string;
  onClearSearch: () => void;
  onAllPlayersClick: () => void;
  onSelectPlayer: (player: OnlinePlayer) => void;
}

export const OnlinePlayersCard: React.FC<OnlinePlayersCardProps> = ({
  players,
  totalOnlineCount,
  searchQuery,
  onClearSearch,
  onAllPlayersClick,
  onSelectPlayer,
}) => {
  return (
    <section
      aria-label="Онлайн сейчас"
      className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 flex flex-col justify-between"
    >
      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#55ab4b]" strokeWidth={1.75} />
            <h2 className="text-[15px] font-semibold text-[#f3f4f6] tracking-[-0.01em]">
              Онлайн сейчас
            </h2>
          </div>
          <span className="text-[15px] font-semibold text-[#f3f4f6] tabular-nums">
            {totalOnlineCount}
          </span>
        </div>

        {/* Players List */}
        {players.length === 0 ? (
          <div className="py-5 text-center">
            <p className="text-[12.5px] text-[#878e99]">
              Игроки по запросу «{searchQuery}» не найдены
            </p>
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-2 text-[12px] font-medium text-[#55ab4b] hover:underline cursor-pointer"
            >
              Сбросить поиск
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            {players.map((player) => (
              <button
                key={player.id}
                type="button"
                onClick={() => onSelectPlayer(player)}
                className="w-full flex items-center gap-2.5 py-1 rounded-lg hover:bg-[#191c22] px-1.5 -mx-1.5 transition-colors cursor-pointer text-left"
              >
                {player.avatarUrl === 'knight-emblem' ? (
                  <KnightAvatar className="w-[26px] h-[26px]" />
                ) : (
                  <img
                    src={player.avatarUrl}
                    alt={player.name}
                    referrerPolicy="no-referrer"
                    className="w-[26px] h-[26px] rounded-full object-cover shrink-0 border border-[#2a2e38]"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[#4e9f45] shrink-0"
                />
                <span className="text-[13px] font-medium text-[#e5e7eb] truncate">
                  {player.name}
                </span>
                {player.isCrown && (
                  <Crown className="w-3.5 h-3.5 text-[#d8b454] shrink-0 ml-auto" strokeWidth={1.75} />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Footer Link */}
      <div className="mt-3 pt-2.5 border-t border-[#1d2027] flex justify-end">
        <button
          type="button"
          onClick={onAllPlayersClick}
          className="text-[12px] font-medium text-[#9ca3af] hover:text-[#f3f4f6] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>Все игроки</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </section>
  );
};
