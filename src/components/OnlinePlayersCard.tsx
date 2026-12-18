import React from 'react';
import {ArrowRight, Crown, Eye, Swords, Users} from 'lucide-react';
import {OnlinePlayer} from '../utils/dashboardLogic';
import {Avatar, Card} from './ui';

interface OnlinePlayersCardProps {
  players: OnlinePlayer[];
  searchQuery: string;
  onClearSearch: () => void;
  onAllPlayersClick: () => void;
  onSelectPlayer: (player: OnlinePlayer) => void;
  onChallengePlayer?: (player: OnlinePlayer) => void;
  onWatchPlayer?: (player: OnlinePlayer) => void;
}

export const OnlinePlayersCard: React.FC<OnlinePlayersCardProps> = ({
  players,
  searchQuery,
  onClearSearch,
  onAllPlayersClick,
  onSelectPlayer,
  onChallengePlayer,
  onWatchPlayer,
}) => {
  return (
    <Card
      as="section"
      padding="sm"
      aria-label="Игроки в сети"
      className="flex flex-col justify-between"
    >
      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-2 sm:mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em] truncate">
              В сети
            </h2>
          </div>
          {players.length > 0 && (
            <span className="text-[11.5px] font-medium text-accent-text tabular-nums shrink-0">
              {players.length}
            </span>
          )}
        </div>

        {/* Players List */}
        {players.length === 0 ? (
          <div className="py-2 sm:py-5 text-center">
            <p className="text-[12.5px] text-text-muted">
              {searchQuery.trim()
                ? `Игроки по запросу «${searchQuery}» не найдены`
                : 'Сейчас нет других игроков в сети'}
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={onClearSearch}
                className="mt-2 min-h-[24px] px-2 py-0.5 inline-flex items-center justify-center text-[12px] font-medium text-accent-text hover:underline cursor-pointer focus-ring rounded-sm touch-target"
              >
                Сбросить поиск
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            {players.slice(0, 6).map((player) => (
              <div
                key={player.id}
                className="flex items-center justify-between gap-1.5 rounded-control hover:bg-elevated/70 px-1.5 -mx-1.5 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectPlayer(player)}
                  className="flex-1 min-w-0 flex items-center gap-2.5 py-1.5 cursor-pointer text-left focus-ring rounded-control"
                >
                  <Avatar
                    src={player.avatarUrl}
                    name={player.name}
                    size="sm"
                    isOnline={player.isOnline}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-[13px] font-medium text-text-primary truncate">
                        {player.name}
                      </span>
                      {player.isCrown && (
                        <Crown className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </div>
                    {player.activity === 'in_game' && (
                      <div className="text-[10.5px] text-accent-text leading-tight">
                        В партии
                      </div>
                    )}
                  </div>
                </button>
                {player.activity === 'in_game' && onWatchPlayer && (
                  <button
                    type="button"
                    onClick={() => onWatchPlayer(player)}
                    title={`Смотреть партию ${player.name}`}
                    aria-label={`Смотреть партию ${player.name}`}
                    className="w-8 h-8 rounded-control flex items-center justify-center text-accent-text hover:bg-accent-surface transition-colors cursor-pointer shrink-0 focus-ring touch-target"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.85} aria-hidden="true" />
                  </button>
                )}
                {onChallengePlayer && (
                  <button
                    type="button"
                    onClick={() => onChallengePlayer(player)}
                    title={`Вызвать ${player.name} на партию`}
                    aria-label={`Вызвать ${player.name} на партию`}
                    className="w-8 h-8 rounded-control flex items-center justify-center text-text-secondary hover:text-accent-text hover:bg-accent-surface transition-colors cursor-pointer shrink-0 focus-ring touch-target"
                  >
                    <Swords className="w-3.5 h-3.5" strokeWidth={1.85} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Link */}
      <div className="mt-2 sm:mt-3 pt-2 sm:pt-2.5 border-t border-border-divider flex justify-end">
        <button
          type="button"
          onClick={onAllPlayersClick}
          className="min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 text-[12px] font-medium text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap focus-ring rounded-sm touch-target"
        >
          <span>Все игроки</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </Card>
  );
};

