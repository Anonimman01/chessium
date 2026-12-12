import React from 'react';
import {ChevronRight, Clock} from 'lucide-react';
import {RECENT_GAMES, RecentGame} from '../utils/dashboardLogic';
import {Avatar, Card} from './ui';

interface RecentGamesCardProps {
  onSelectGame: (game: RecentGame) => void;
}

export const RecentGamesCard: React.FC<RecentGamesCardProps> = ({onSelectGame}) => {
  return (
    <Card
      as="section"
      padding="md"
      aria-label="Последние партии"
      className="flex flex-col justify-between h-full"
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <Clock className="w-4 h-4 text-text-muted" strokeWidth={1.75} />
        <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em]">
          Последние партии
        </h2>
      </div>

      {/* Games List */}
      <div className="divide-y divide-border-divider">
        {RECENT_GAMES.map((game) => {
          const scoreColor =
            game.outcome === 'win'
              ? 'text-accent-text'
              : game.outcome === 'loss'
                ? 'text-danger'
                : 'text-text-secondary';

          return (
            <button
              key={game.id}
              type="button"
              onClick={() => onSelectGame(game)}
              className="w-full py-2.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2.5 text-left hover:bg-elevated rounded-control px-1.5 -mx-1.5 transition-colors cursor-pointer focus-ring"
            >
              {/* Left Player */}
              <div className="flex items-center gap-2 min-w-0">
                <Avatar src={game.whiteAvatarUrl} name={game.whiteName} size="sm" />
                <span className="text-[13px] font-medium text-text-primary truncate">
                  {game.whiteName}
                </span>
              </div>

              {/* Score */}
              <div className={`text-[13px] font-semibold tabular-nums px-1.5 ${scoreColor}`}>
                {game.score}
              </div>

              {/* Right Player */}
              <div className="flex items-center gap-2 min-w-0">
                <Avatar src={game.blackAvatarUrl} name={game.blackName} size="sm" />
                <span className="text-[13px] font-medium text-text-primary truncate">
                  {game.blackName}
                </span>
              </div>

              {/* Timestamp & Chevron */}
              <div className="flex items-center gap-1.5 text-[11.5px] text-text-muted whitespace-nowrap justify-end pl-1">
                <span className="hidden sm:inline">{game.timeAgo}</span>
                <ChevronRight className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.75} />
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
};
