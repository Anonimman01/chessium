import React, {useMemo, useState} from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Puzzle,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import {
  AchievementCategory,
  PlayerAchievement,
  PuzzleStats,
  RatingStoreState,
  computePlayerAchievements,
} from '../../chess';
import {Badge, Card} from '../ui';

export interface ProfileAchievementsProps {
  ratingStore: RatingStoreState;
  puzzleStats: PuzzleStats;
}

type AchievementFilter = 'all' | AchievementCategory;

function renderAchievementIcon(item: PlayerAchievement): React.ReactNode {
  const cls = 'w-4 h-4 shrink-0';
  switch (item.id) {
    case 'first-win':
      return <Trophy className={cls} strokeWidth={1.85} aria-hidden="true" />;
    case 'win-streak-3':
    case 'win-streak-5':
    case 'puzzle-streak-5':
      return <Flame className={cls} strokeWidth={1.85} aria-hidden="true" />;
    case 'games-10':
      return <Swords className={cls} strokeWidth={1.85} aria-hidden="true" />;
    case 'puzzles-10':
    case 'puzzles-50':
      return <Puzzle className={cls} strokeWidth={1.85} aria-hidden="true" />;
    case 'elo-1300':
      return <Target className={cls} strokeWidth={1.85} aria-hidden="true" />;
    case 'elo-1500':
      return <Crown className={cls} strokeWidth={1.85} aria-hidden="true" />;
    default:
      return <Sparkles className={cls} strokeWidth={1.85} aria-hidden="true" />;
  }
}

export const ProfileAchievements: React.FC<ProfileAchievementsProps> = ({
  ratingStore,
  puzzleStats,
}) => {
  const [filter, setFilter] = useState<AchievementFilter>('all');

  const summary = useMemo(
    () => computePlayerAchievements(ratingStore, puzzleStats),
    [ratingStore, puzzleStats]
  );

  const visibleItems = useMemo(() => {
    if (filter === 'all') return summary.items;
    return summary.items.filter((item) => item.category === filter);
  }, [summary.items, filter]);

  const filterTabs: Array<{id: AchievementFilter; label: string}> = [
    {id: 'all', label: 'Все'},
    {id: 'games', label: 'Партии'},
    {id: 'puzzles', label: 'Задачи'},
    {id: 'rating', label: 'Рейтинг'},
  ];

  return (
    <Card
      as="section"
      aria-label="Достижения игрока"
      padding="md"
      className="space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Award className="w-4 h-4 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary truncate">
            Достижения
          </h2>
        </div>

        <Badge
          variant={summary.unlockedCount > 0 ? 'success' : 'default'}
          size="sm"
        >
          {summary.unlockedCount} / {summary.totalCount}
        </Badge>
      </div>

      {/* Overall progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11.5px] text-text-muted tabular-nums">
          <span>Общий прогресс</span>
          <span className="font-mono font-semibold text-text-secondary">
            {summary.completionPct}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={summary.completionPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Общий прогресс достижений"
          className="w-full h-1.5 rounded-full bg-elevated overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{width: `${summary.completionPct}%`}}
          />
        </div>
      </div>

      {/* Compact category filter */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-subcard bg-sidebar border border-border-subtle">
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(tab.id)}
              className={`h-7 rounded-[6px] text-[11.5px] font-medium transition-colors cursor-pointer focus-ring ${
                active
                  ? 'bg-elevated text-text-primary border border-border-strong'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Achievement badges list */}
      <div className="space-y-2 max-h-[380px] overflow-y-auto pr-0.5">
        {visibleItems.map((item) => {
          const iconTone = item.unlocked
            ? item.tier === 'gold'
              ? 'bg-gold/15 border-gold/40 text-gold'
              : item.tier === 'silver'
                ? 'bg-accent-surface border-border-accent text-accent-text'
                : 'bg-success-surface border-border-success text-success-text'
            : 'bg-elevated border-border-subtle text-text-muted';

          const barTone = item.unlocked
            ? item.tier === 'gold'
              ? 'bg-gold'
              : 'bg-accent'
            : 'bg-text-muted/60';

          return (
            <div
              key={item.id}
              data-achievement-id={item.id}
              data-unlocked={item.unlocked ? 'true' : 'false'}
              className={`rounded-subcard border p-2.5 space-y-2 transition-colors ${
                item.unlocked
                  ? 'bg-sidebar border-border-accent/55'
                  : 'bg-sidebar/60 border-border-subtle opacity-85'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`w-8 h-8 rounded-[8px] border flex items-center justify-center shrink-0 ${iconTone}`}
                >
                  {renderAchievementIcon(item)}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-text-primary truncate">
                      {item.title}
                    </span>
                    {item.unlocked ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-success-text shrink-0"
                        strokeWidth={2.2}
                        aria-label="Открыто"
                      />
                    ) : (
                      <Lock
                        className="w-3.5 h-3.5 text-text-muted shrink-0"
                        strokeWidth={1.85}
                        aria-label="Закрыто"
                      />
                    )}
                  </div>
                  <p className="text-[11.5px] text-text-muted leading-snug mt-0.5">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className={item.unlocked ? 'text-accent-text font-medium' : 'text-text-muted'}>
                    {item.unlocked ? 'Получено' : 'Прогресс'}
                  </span>
                  <span className="text-text-secondary">
                    {item.current} / {item.target}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-elevated overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${barTone}`}
                    style={{width: `${item.progressPct}%`}}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
