import React, {useMemo, useState} from 'react';
import {BookOpen, Eye, History, Lock} from 'lucide-react';
import {Link} from 'react-router-dom';
import {
  ProfileRecentGameViewItem,
  RatingGameResult,
  RecentPlayedGameRecord,
  getRatingPoolLabel,
  getRemainingReplayDaysLabel,
} from '../../chess';
import {Badge, Button, Card, EmptyState, Select, getButtonClasses} from '../ui';

export interface ProfileRecentGamesProps {
  games: readonly ProfileRecentGameViewItem[];
  onViewGame?: (record: RecentPlayedGameRecord) => void;
  emptyAction?: React.ReactNode | null;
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

function renderColorCell(color: 'w' | 'b' | null) {
  if (!color) {
    return (
      <span className="text-text-muted font-mono" title="Цвет не зафиксирован">
        —
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-text-secondary">
      <span
        className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
          color === 'w'
            ? 'bg-[#f4f1ea] border-white/50'
            : 'bg-[#1d2329] border-white/30'
        }`}
      />
      {color === 'w' ? 'Белые' : 'Чёрные'}
    </span>
  );
}

function isLinkablePlayer(username: string): boolean {
  const clean = username.trim();
  if (!clean) return false;
  if (clean.startsWith('Stockfish')) return false;
  if (clean === 'Соперник' || clean === 'Игрок' || clean === 'Гость') return false;
  return true;
}

export const ProfileRecentGames: React.FC<ProfileRecentGamesProps> = ({
  games,
  onViewGame,
  emptyAction,
}) => {
  const [selectedOpeningFilter, setSelectedOpeningFilter] = useState<string>('all');

  const openingOptions = useMemo(() => {
    const seen = new Map<string, {key: string; label: string; eco: string | null}>();
    for (const game of games) {
      if (!game.openingName) continue;
      const key = `${game.openingEco ?? ''}:${game.openingName}`;
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          eco: game.openingEco,
          label: game.openingEco ? `${game.openingEco} · ${game.openingName}` : game.openingName,
        });
      }
    }
    return Array.from(seen.values());
  }, [games]);

  const filteredGames = useMemo(() => {
    if (selectedOpeningFilter === 'all') return games;
    return games.filter((game) => {
      if (!game.openingName) return false;
      return `${game.openingEco ?? ''}:${game.openingName}` === selectedOpeningFilter;
    });
  }, [games, selectedOpeningFilter]);

  const resolvedEmptyAction =
    emptyAction === undefined ? (
      <Link to="/play" className={getButtonClasses({variant: 'secondary', size: 'sm'})}>
        Перейти к игре
      </Link>
    ) : (
      emptyAction
    );

  return (
    <Card
      as="section"
      aria-label="История последних партий"
      noPadding
      className="overflow-hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 sm:px-[18px] py-3.5 border-b border-border-subtle">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary">
            Последние партии
          </h2>
          {filteredGames.length > 0 && (
            <Badge variant="default" size="sm">
              {filteredGames.length}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {openingOptions.length > 0 && (
            <div className="w-full sm:w-[230px]">
              <Select
                size="sm"
                aria-label="Фильтр по дебюту"
                value={selectedOpeningFilter}
                onChange={(e) => setSelectedOpeningFilter(e.target.value)}
              >
                <option value="all">Все дебюты ({games.length})</option>
                {openingOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <span className="text-[12px] text-text-muted shrink-0">
            Просмотр до 5 дней
          </span>
        </div>
      </div>

      {filteredGames.length === 0 ? (
        <EmptyState
          headingAs="h3"
          icon={<History className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title={selectedOpeningFilter === 'all' ? 'История партий пока пуста' : 'Партий с таким дебютом нет'}
          description={
            selectedOpeningFilter === 'all'
              ? 'Завершённые онлайн-партии появятся здесь. Повтор партии можно просмотреть в течение 5 дней после игры.'
              : 'Выберите «Все дебюты», чтобы вернуться к полному списку партий.'
          }
          action={
            selectedOpeningFilter === 'all' ? (
              resolvedEmptyAction ?? undefined
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedOpeningFilter('all')}
              >
                Сбросить фильтр
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Mobile stacked cards */}
          <div className="md:hidden divide-y divide-border-subtle">
            {filteredGames.map((game) => {
              const res = formatResult(game.result);
              const replay = game.replayRecord;
              const canOpenOpponent = isLinkablePlayer(game.opponentUsername);
              return (
                <div key={game.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="default" size="sm">
                          {getRatingPoolLabel(game.pool)}
                        </Badge>
                        <Badge variant={res.variant} size="sm">
                          {res.label}
                        </Badge>
                        {renderColorCell(game.playerColor)}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[13.5px]">
                        {canOpenOpponent ? (
                          <Link
                            to={`/player/${encodeURIComponent(game.opponentUsername)}`}
                            state={{
                              opponentId: game.replayRecord?.opponentId ?? null,
                              opponentName: game.opponentUsername,
                              opponentRating: game.opponentRating,
                            }}
                            className="font-medium text-text-primary hover:text-accent-text transition-colors truncate"
                          >
                            {game.opponentUsername}
                          </Link>
                        ) : (
                          <span className="font-medium text-text-primary truncate">
                            {game.opponentUsername}
                          </span>
                        )}
                        {game.opponentRating !== null && (
                          <span className="font-mono text-[12px] text-text-muted tabular-nums">
                            ({game.opponentRating})
                          </span>
                        )}
                      </div>
                      {game.openingName && (
                        <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-text-secondary truncate">
                          <BookOpen className="w-3 h-3 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          {game.openingEco && (
                            <span className="font-mono text-accent-text shrink-0">{game.openingEco}</span>
                          )}
                          <span className="truncate">{game.openingName}</span>
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      {game.isRated &&
                      game.ratingBefore !== null &&
                      game.ratingAfter !== null &&
                      game.delta !== null ? (
                        <div className="font-mono text-[12.5px] tabular-nums">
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
                        </div>
                      ) : (
                        <span className="text-[11.5px] text-text-muted">Без рейтинга</span>
                      )}
                      <div className="text-[11.5px] text-text-muted mt-0.5">
                        {formatDate(game.playedAt)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    {game.replayStatus === 'available' && replay && onViewGame ? (
                      <>
                        <span className="text-[11.5px] text-accent-text">
                          {getRemainingReplayDaysLabel(game.playedAt)}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => onViewGame(replay)}
                          leftIcon={<Eye className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        >
                          Смотреть
                        </Button>
                      </>
                    ) : game.replayStatus === 'expired' ? (
                      <span className="inline-flex items-center gap-1.5 text-[11.5px] text-text-muted">
                        <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Недоступно (старше 5 дней)</span>
                      </span>
                    ) : (
                      <span className="text-[11.5px] text-text-muted">
                        Запись ходов не сохранена
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border-subtle bg-sidebar text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                  <th scope="col" className="py-2.5 px-4">Контроль</th>
                  <th scope="col" className="py-2.5 px-3">Соперник и дебют</th>
                  <th scope="col" className="py-2.5 px-3">Цвет</th>
                  <th scope="col" className="py-2.5 px-3">Результат</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Рейтинг</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Дата</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Партия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[13px]">
                {filteredGames.map((game) => {
                  const res = formatResult(game.result);
                  const replay = game.replayRecord;
                  const canOpenOpponent = isLinkablePlayer(game.opponentUsername);
                  return (
                    <tr key={game.id} className="hover:bg-elevated/45 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge variant="default" size="sm">
                          {getRatingPoolLabel(game.pool)}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {canOpenOpponent ? (
                            <Link
                              to={`/player/${encodeURIComponent(game.opponentUsername)}`}
                              state={{
                                opponentId: game.replayRecord?.opponentId ?? null,
                                opponentName: game.opponentUsername,
                                opponentRating: game.opponentRating,
                              }}
                              className="font-medium text-text-primary hover:text-accent-text transition-colors truncate"
                            >
                              {game.opponentUsername}
                            </Link>
                          ) : (
                            <span className="font-medium text-text-primary truncate">
                              {game.opponentUsername}
                            </span>
                          )}
                          {game.opponentRating !== null && (
                            <span className="font-mono text-[11.5px] text-text-muted tabular-nums shrink-0">
                              ({game.opponentRating})
                            </span>
                          )}
                        </div>
                        {game.openingName && (
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-text-muted max-w-[260px]">
                            {game.openingEco && (
                              <span className="font-mono text-accent-text shrink-0">
                                {game.openingEco}
                              </span>
                            )}
                            <span className="truncate">{game.openingName}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {renderColorCell(game.playerColor)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge variant={res.variant} size="sm">
                          {res.label}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {game.isRated &&
                        game.ratingBefore !== null &&
                        game.ratingAfter !== null &&
                        game.delta !== null ? (
                          <>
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
                          </>
                        ) : (
                          <span className="font-sans text-[12px] text-text-muted">
                            Без рейтинга
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right text-[12px] text-text-muted whitespace-nowrap">
                        {formatDate(game.playedAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {game.replayStatus === 'available' && replay && onViewGame ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => onViewGame(replay)}
                            title={getRemainingReplayDaysLabel(game.playedAt)}
                            leftIcon={<Eye className="w-3.5 h-3.5" strokeWidth={1.75} />}
                          >
                            Смотреть
                          </Button>
                        ) : game.replayStatus === 'expired' ? (
                          <span
                            className="inline-flex items-center justify-end gap-1 text-[11.5px] text-text-muted"
                            title="Просматривать можно только партии, сыгранные не более 5 дней назад"
                          >
                            <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>&gt; 5 дн.</span>
                          </span>
                        ) : (
                          <span className="text-[11.5px] text-text-muted">Нет записи</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
};
