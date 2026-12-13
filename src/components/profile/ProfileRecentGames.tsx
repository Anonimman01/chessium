import React from 'react';
import {History} from 'lucide-react';
import {Link} from 'react-router-dom';
import {
  RatingGameResult,
  RatingHistoryEntry,
  getRatingPoolLabel,
} from '../../chess';
import {Badge, Card, EmptyState, getButtonClasses} from '../ui';

export interface ProfileRecentGamesProps {
  games: readonly RatingHistoryEntry[];
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatResult(result: RatingGameResult): {
  label: string;
  variant: 'success' | 'danger' | 'default';
} {
  if (result === 'win') return {label: 'Победа', variant: 'success'};
  if (result === 'loss') return {label: 'Поражение', variant: 'danger'};
  return {label: 'Ничья', variant: 'default'};
}

export const ProfileRecentGames: React.FC<ProfileRecentGamesProps> = ({
  games,
}) => {
  return (
    <Card
      as="section"
      aria-label="История последних партий"
      noPadding
      className="overflow-hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 px-4 sm:px-[18px] py-3.5 border-b border-border-subtle">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary">
            Последние партии
          </h2>
          {games.length > 0 && (
            <Badge variant="default" size="sm">
              {games.length}
            </Badge>
          )}
        </div>
        {games.length > 0 && (
          <span className="text-[12px] text-text-muted shrink-0">
            Только рейтинговые записи
          </span>
        )}
      </div>

      {games.length === 0 ? (
        <EmptyState
          headingAs="h3"
          icon={<History className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="История партий пока пуста"
          description="Здесь будут отображаться завершённые рейтинговые партии. Архив локальных партий станет доступен после подключения сервера."
          action={
            <Link to="/play" className={getButtonClasses({variant: 'secondary', size: 'sm'})}>
              Перейти к игре
            </Link>
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left border-collapse">
            <thead>
              <tr className="border-b border-border-subtle bg-sidebar text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                <th scope="col" className="py-2.5 px-4">Контроль</th>
                <th scope="col" className="py-2.5 px-3">Соперник</th>
                <th scope="col" className="py-2.5 px-3">Цвет</th>
                <th scope="col" className="py-2.5 px-3">Результат</th>
                <th scope="col" className="py-2.5 px-3 text-right">Рейтинг</th>
                <th scope="col" className="py-2.5 px-4 text-right">Дата</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-[13px]">
              {games.map((game) => {
                const res = formatResult(game.result);
                return (
                  <tr key={game.id} className="hover:bg-elevated/45 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Badge variant="default" size="sm">
                        {getRatingPoolLabel(game.pool)}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-text-primary truncate">
                          {game.opponentUsername}
                        </span>
                        <span className="font-mono text-[11.5px] text-text-muted tabular-nums shrink-0">
                          ({game.opponentRating})
                        </span>
                      </div>
                    </td>
                    <td
                      className="py-3 px-3 text-text-muted font-mono"
                      title="Цвет фигур не фиксируется в локальной истории Elo"
                    >
                      —
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge variant={res.variant} size="sm">
                        {res.label}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-text-secondary">
                        {game.ratingBefore}→{game.ratingAfter}
                      </span>{' '}
                      <span
                        className={`font-semibold ${
                          game.delta > 0
                            ? 'text-success-text'
                            : game.delta < 0
                              ? 'text-[#f08b8b]'
                              : 'text-text-muted'
                        }`}
                      >
                        {game.delta > 0 ? `+${game.delta}` : game.delta}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right text-[12px] text-text-muted whitespace-nowrap">
                      {formatDate(game.playedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
