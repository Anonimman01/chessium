import React from 'react';
import {CheckCircle2, Eye, RotateCcw, ShieldAlert} from 'lucide-react';
import {PuzzleStats, getPuzzleCategoryLabel} from '../../chess';
import {Button} from '../ui';

export interface PuzzleStatsPanelProps {
  stats: PuzzleStats;
  totalCatalogCount: number;
  onSelectPuzzle: (puzzleId: string) => void;
  onResetStats: () => void;
}

export const PuzzleStatsPanel: React.FC<PuzzleStatsPanelProps> = ({
  stats,
  totalCatalogCount,
  onSelectPuzzle,
  onResetStats,
}) => {
  const hasAnyStats =
    stats.totalSolved > 0 ||
    stats.errors > 0 ||
    stats.hintsUsed > 0 ||
    stats.recentHistory.length > 0;

  return (
    <div className="space-y-4" data-puzzle-stats-panel="true">
      <div className="grid grid-cols-2 border border-border-subtle rounded-control divide-x divide-y divide-border-divider overflow-hidden bg-elevated">
        <div className="p-3">
          <div className="text-[11px] text-text-muted">Решено задач</div>
          <div
            data-stat-solved="true"
            className="mt-1 text-[17px] font-semibold text-text-primary font-mono tabular-nums"
          >
            {stats.totalSolved}{' '}
            <span className="text-[12px] font-normal text-text-muted">
              / {totalCatalogCount}
            </span>
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-text-muted">Верных решений</div>
          <div
            data-stat-correct="true"
            className="mt-1 text-[17px] font-semibold text-success-text font-mono tabular-nums"
          >
            {stats.correctSolutions}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-text-muted">Текущая серия</div>
          <div
            data-stat-streak="true"
            className="mt-1 text-[17px] font-semibold text-text-primary font-mono tabular-nums"
          >
            {stats.currentStreak}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-text-muted">Лучшая серия</div>
          <div
            data-stat-best-streak="true"
            className="mt-1 text-[17px] font-semibold text-gold font-mono tabular-nums"
          >
            {stats.bestStreak}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-text-muted">Ошибки</div>
          <div
            data-stat-errors="true"
            className="mt-1 text-[17px] font-semibold text-[#f08b8b] font-mono tabular-nums"
          >
            {stats.errors}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-text-muted">Подсказок</div>
          <div
            data-stat-hints="true"
            className="mt-1 text-[17px] font-semibold text-gold font-mono tabular-nums"
          >
            {stats.hintsUsed}
          </div>
        </div>
      </div>

      {/* Recent history */}
      <div className="space-y-2 pt-3 border-t border-border-divider">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-text-secondary">
            Последние попытки
          </span>
          {hasAnyStats && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetStats}
              leftIcon={<RotateCcw className="w-3 h-3" strokeWidth={1.75} />}
            >
              Сбросить
            </Button>
          )}
        </div>

        {stats.recentHistory.length === 0 ? (
          <p className="text-[12.5px] text-text-muted py-2">
            Пока нет завершённых задач. Решите первую позицию, чтобы увидеть историю и серию.
          </p>
        ) : (
          <div className="divide-y divide-border-divider rounded-control bg-elevated border border-border-subtle overflow-hidden">
            {stats.recentHistory.map((item, idx) => (
              <button
                key={`${item.puzzleId}-${item.completedAt}-${idx}`}
                type="button"
                onClick={() => onSelectPuzzle(item.puzzleId)}
                className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#222630] transition-colors cursor-pointer focus-ring"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {item.outcome === 'solved' ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-success-text shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ) : item.outcome === 'failed' ? (
                    <ShieldAlert
                      className="w-3.5 h-3.5 text-[#f08b8b] shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-text-primary truncate font-medium">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-text-muted truncate">
                      {getPuzzleCategoryLabel(item.category)} · попыток: {item.attempts} ·
                      подсказок: {item.hintsUsed}
                    </div>
                  </div>
                </div>

                <span className="text-[12px] font-mono text-gold shrink-0 tabular-nums font-medium">
                  {item.rating}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
