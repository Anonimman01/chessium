import React from 'react';
import {Activity, ArrowRight, Flame, Puzzle, Trophy} from 'lucide-react';
import {Link} from 'react-router-dom';
import {
  ProfileRatedStatsSummary,
  ProfileStatsScope,
  PuzzleStats,
  RATING_POOLS,
} from '../../chess';
import {Card, EmptyState, Tabs, getButtonClasses} from '../ui';

export interface ProfileStatsSectionProps {
  scope: ProfileStatsScope;
  onScopeChange: (scope: ProfileStatsScope) => void;
  stats: ProfileRatedStatsSummary;
  puzzleStats: PuzzleStats;
}

const SCOPE_TABS: Array<{id: ProfileStatsScope; label: string}> = [
  {id: 'all', label: 'Все'},
  ...RATING_POOLS.map((p) => ({id: p.id, label: p.label})),
];

export const ProfileStatsSection: React.FC<ProfileStatsSectionProps> = ({
  scope,
  onScopeChange,
  stats,
  puzzleStats,
}) => {
  const winPct = stats.hasGames ? (stats.wins / stats.gamesPlayed) * 100 : 0;
  const drawPct = stats.hasGames ? (stats.draws / stats.gamesPlayed) * 100 : 0;
  const lossPct = stats.hasGames ? (stats.losses / stats.gamesPlayed) * 100 : 0;
  const hasPuzzleActivity = puzzleStats.totalSolved > 0 || puzzleStats.errors > 0;

  return (
    <Card
      as="section"
      aria-label="Статистика игрока"
      padding="md"
      className="space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary truncate">
            Статистика рейтинговых партий
          </h2>
        </div>

        <Tabs
          items={SCOPE_TABS}
          value={scope}
          onChange={onScopeChange}
          ariaLabel="Категория статистики"
          variant="surface"
          scrollableOnMobile
        />
      </div>

      {!stats.hasGames ? (
        <EmptyState
          compact
          headingAs="h3"
          icon={<Activity className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="Недостаточно данных для статистики"
          description="В выбранной категории пока нет завершённых рейтинговых партий. Рейтинг Elo начнёт учитываться после подключения онлайн-матчмейкинга."
          action={
            <Link to="/rating" className={getButtonClasses({variant: 'secondary', size: 'sm'})}>
              Подробнее о рейтинге
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 sm:gap-2.5">
            <div className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 sm:px-3 py-2 sm:py-2.5">
              <p className="text-[11px] sm:text-[11.5px] text-text-muted">Всего</p>
              <p
                data-testid="profile-stats-total"
                className="mt-1 text-[17px] sm:text-[19px] font-semibold font-mono tabular-nums text-text-primary"
              >
                {stats.gamesPlayed}
              </p>
            </div>
            <div className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 sm:px-3 py-2 sm:py-2.5">
              <p className="text-[11px] sm:text-[11.5px] text-text-muted">Победы</p>
              <p
                data-testid="profile-stats-wins"
                className="mt-1 text-[17px] sm:text-[19px] font-semibold font-mono tabular-nums text-success-text"
              >
                {stats.wins}
              </p>
            </div>
            <div className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 sm:px-3 py-2 sm:py-2.5">
              <p className="text-[11px] sm:text-[11.5px] text-text-muted">Поражения</p>
              <p className="mt-1 text-[17px] sm:text-[19px] font-semibold font-mono tabular-nums text-[#f08b8b]">
                {stats.losses}
              </p>
            </div>
            <div className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 sm:px-3 py-2 sm:py-2.5">
              <p className="text-[11px] sm:text-[11.5px] text-text-muted">Ничьи</p>
              <p className="mt-1 text-[17px] sm:text-[19px] font-semibold font-mono tabular-nums text-text-primary">
                {stats.draws}
              </p>
            </div>
            <div className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 sm:px-3 py-2 sm:py-2.5">
              <p className="text-[11px] sm:text-[11.5px] text-text-muted">% побед</p>
              <p
                data-testid="profile-stats-winrate"
                className="mt-1 text-[17px] sm:text-[19px] font-semibold font-mono tabular-nums text-text-primary"
              >
                {stats.winRate}%
              </p>
            </div>
            <div className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 sm:px-3 py-2 sm:py-2.5">
              <p className="text-[11px] sm:text-[11.5px] text-text-muted flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">Серия</span>
              </p>
              <p className="mt-1 text-[17px] sm:text-[19px] font-semibold font-mono tabular-nums text-text-primary">
                {stats.currentWinStreak}
              </p>
            </div>
            <div className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 sm:px-3 py-2 sm:py-2.5 col-span-2 sm:col-span-2 lg:col-span-1">
              <p className="text-[11px] sm:text-[11.5px] text-text-muted flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">Лучшая</span>
              </p>
              <p className="mt-1 text-[17px] sm:text-[19px] font-semibold font-mono tabular-nums text-text-primary">
                {stats.bestWinStreak}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-elevated overflow-hidden flex">
              {winPct > 0 && (
                <div style={{width: `${winPct}%`}} className="bg-success h-full" />
              )}
              {drawPct > 0 && (
                <div style={{width: `${drawPct}%`}} className="bg-text-muted/60 h-full" />
              )}
              {lossPct > 0 && (
                <div style={{width: `${lossPct}%`}} className="bg-danger h-full" />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-text-muted tabular-nums">
              <span>Победы {Math.round(winPct)}%</span>
              <span>Ничьи {Math.round(drawPct)}%</span>
              <span>Поражения {Math.round(lossPct)}%</span>
            </div>
          </div>
        </div>
      )}

      {hasPuzzleActivity && (
        <div className="pt-3 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12.5px]">
          <div className="flex items-center gap-2 text-text-secondary flex-wrap">
            <Puzzle className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Тренировка задач:</span>
            <span className="font-mono text-text-primary tabular-nums">
              {puzzleStats.totalSolved} решено
            </span>
            <span className="text-text-muted">·</span>
            <span className="font-mono text-text-primary tabular-nums">
              серия {puzzleStats.bestStreak}
            </span>
            <span className="text-text-muted">·</span>
            <span className="font-mono text-text-primary tabular-nums">
              {puzzleStats.sessionPoints} очк.
            </span>
          </div>

          <Link
            to="/puzzles"
            className="touch-target inline-flex items-center gap-1 text-[12px] font-medium text-text-secondary hover:text-text-primary transition-colors rounded-sm focus-ring shrink-0"
          >
            <span>К задачам</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      )}
    </Card>
  );
};
