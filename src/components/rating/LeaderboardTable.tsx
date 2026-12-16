import React from 'react';
import {ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Trophy} from 'lucide-react';
import {Link} from 'react-router-dom';
import {LeaderboardRow, RatingPool} from '../../chess';
import {Avatar, Badge, Button, Card, EmptyState} from '../ui';

export interface LeaderboardTableProps {
  poolLabel: string;
  pool?: RatingPool;
  rows: readonly LeaderboardRow[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  sortOrder: 'desc' | 'asc';
  onToggleSort: () => void;
  isLoading?: boolean;
  subtitle?: string;
}

export const LeaderboardTable: React.FC<LeaderboardTableProps> = ({
  poolLabel,
  pool = 'blitz',
  rows,
  totalCount,
  currentPage,
  totalPages,
  onPageChange,
  sortOrder,
  onToggleSort,
  isLoading = false,
  subtitle = 'Локальные данные текущего устройства',
}) => {
  return (
    <Card
      as="section"
      aria-label={`Таблица лидеров ${poolLabel}`}
      noPadding
      className="overflow-hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 sm:px-[18px] py-3.5 border-b border-border-subtle">
        <div className="flex items-center gap-2 min-w-0">
          <Trophy className="w-4 h-4 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary truncate">
            Таблица лидеров — {poolLabel}
          </h2>
          {totalCount > 0 && (
            <Badge variant="default" size="sm">
              {totalCount}
            </Badge>
          )}
        </div>

        <span className="text-[12px] text-text-muted">{subtitle}</span>
      </div>

      {isLoading ? (
        <div className="p-4 sm:p-[18px] space-y-2.5" aria-busy="true" aria-label="Загрузка таблицы лидеров">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-11 rounded-subcard bg-elevated/70 animate-pulse"
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          headingAs="h3"
          icon={<Trophy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Таблица лидеров пуста"
          description="Пока нет игроков в рейтинге. Сыграйте рейтинговые партии, чтобы появиться в таблице."
        />
      ) : (
        <>
          {/* Mobile compact list (no horizontal scroll needed) */}
          <div className="md:hidden divide-y divide-border-subtle">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-sidebar border-b border-border-subtle text-[11px] font-medium text-text-muted uppercase tracking-wider">
              <span>Игрок</span>
              <button
                type="button"
                onClick={onToggleSort}
                aria-label={`Сортировать по рейтингу (${sortOrder === 'desc' ? 'по убыванию' : 'по возрастанию'})`}
                className="inline-flex items-center gap-1 hover:text-text-primary transition-colors cursor-pointer uppercase focus-ring rounded-sm touch-target"
              >
                <span>Рейтинг</span>
                {sortOrder === 'desc' ? (
                  <ArrowDown className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <ArrowUp className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                )}
              </button>
            </div>

            {rows.map((row) => (
              <div
                key={row.playerId}
                data-current-user={row.isCurrentUser ? 'true' : undefined}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 ${
                  row.isCurrentUser ? 'bg-accent-surface/55' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 text-[12px] font-mono tabular-nums text-text-muted shrink-0">
                    #{row.rank}
                  </span>
                  <Avatar
                    src={row.avatarUrl}
                    name={row.username}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Link
                        to={row.isCurrentUser ? '/profile' : `/player/${encodeURIComponent(row.username || row.playerId)}`}
                        state={row.isCurrentUser ? undefined : {leaderboardRow: row, pool}}
                        className="text-[13px] font-medium text-text-primary hover:text-accent-text transition-colors truncate"
                      >
                        {row.username}
                      </Link>
                      {row.isCurrentUser && (
                        <Badge variant="success" size="sm">
                          Вы
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-text-muted font-mono tabular-nums">
                      {row.gamesPlayed} игр · {row.wins} поб. · {row.winRate}%
                    </p>
                  </div>
                </div>

                <span className="font-mono text-[14px] font-semibold tabular-nums text-text-primary shrink-0">
                  {row.rating}
                </span>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[540px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border-subtle bg-sidebar text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                  <th scope="col" className="py-2.5 px-4 w-[76px]">Место</th>
                  <th scope="col" className="py-2.5 px-3">Игрок</th>
                  <th
                    scope="col"
                    aria-sort={sortOrder === 'desc' ? 'descending' : 'ascending'}
                    className="py-2.5 px-3 text-right"
                  >
                    <button
                      type="button"
                      onClick={onToggleSort}
                      aria-label={`Сортировать по рейтингу (${sortOrder === 'desc' ? 'по убыванию' : 'по возрастанию'})`}
                      className="inline-flex items-center gap-1 hover:text-text-primary transition-colors cursor-pointer uppercase focus-ring rounded-sm touch-target"
                    >
                      <span>Рейтинг</span>
                      {sortOrder === 'desc' ? (
                        <ArrowDown className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <ArrowUp className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                      )}
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-right">Партии</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Победы</th>
                  <th scope="col" className="py-2.5 px-4 text-right">% побед</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[13.5px]">
                {rows.map((row) => (
                  <tr
                    key={row.playerId}
                    data-current-user={row.isCurrentUser ? 'true' : undefined}
                    className={`transition-colors ${
                      row.isCurrentUser
                        ? 'bg-accent-surface/55'
                        : 'hover:bg-elevated/50'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-text-secondary">
                      #{row.rank}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={row.avatarUrl}
                          name={row.username}
                          size="sm"
                        />
                        <Link
                          to={row.isCurrentUser ? '/profile' : `/player/${encodeURIComponent(row.username || row.playerId)}`}
                          state={row.isCurrentUser ? undefined : {leaderboardRow: row, pool}}
                          className="font-medium text-text-primary hover:text-accent-text transition-colors truncate"
                        >
                          {row.username}
                        </Link>
                        {row.isCurrentUser && (
                          <Badge variant="success" size="sm">
                            Вы
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-text-primary">
                      {row.rating}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-text-secondary">
                      {row.gamesPlayed}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-text-secondary">
                      {row.wins}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-text-primary">
                      {row.winRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 px-4 sm:px-[18px] py-3 border-t border-border-subtle bg-sidebar">
              <span className="text-[12px] text-text-muted tabular-nums">
                Страница {currentPage} из {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => onPageChange(currentPage - 1)}
                  leftIcon={<ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Назад
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => onPageChange(currentPage + 1)}
                  rightIcon={<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Вперёд
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
};
