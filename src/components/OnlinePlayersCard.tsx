import React from 'react';
import {ArrowRight, Crown, Users} from 'lucide-react';
import {OnlinePlayer} from '../utils/dashboardLogic';
import {Avatar, Card} from './ui';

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
    <Card
      as="section"
      padding="sm"
      aria-label="Онлайн сейчас"
      className="flex flex-col justify-between"
    >
      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-accent-text" strokeWidth={1.75} />
            <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em]">
              Онлайн сейчас
            </h2>
          </div>
          <span className="text-[15px] font-semibold text-text-primary tabular-nums">
            {totalOnlineCount}
          </span>
        </div>

        {/* Players List */}
        {players.length === 0 ? (
          <div className="py-5 text-center">
            <p className="text-[12.5px] text-text-muted">
              Игроки по запросу «{searchQuery}» не найдены
            </p>
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-2 text-[12px] font-medium text-accent-text hover:underline cursor-pointer focus-ring rounded-sm"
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
                className="w-full flex items-center gap-2.5 py-1 rounded-control hover:bg-elevated px-1.5 -mx-1.5 transition-colors cursor-pointer text-left focus-ring"
              >
                <Avatar src={player.avatarUrl} name={player.name} size="sm" />
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                />
                <span className="text-[13px] font-medium text-text-primary truncate">
                  {player.name}
                </span>
                {player.isCrown && (
                  <Crown className="w-3.5 h-3.5 text-gold shrink-0 ml-auto" strokeWidth={1.75} />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Footer Link */}
      <div className="mt-3 pt-2.5 border-t border-border-divider flex justify-end">
        <button
          type="button"
          onClick={onAllPlayersClick}
          className="text-[12px] font-medium text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap focus-ring rounded-sm"
        >
          <span>Все игроки</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </Card>
  );
};
