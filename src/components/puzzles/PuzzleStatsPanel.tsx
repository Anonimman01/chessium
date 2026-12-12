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
      <div className="grid grid-cols-2 border border-[#252a34] rounded-[8px] divide-x divide-y divide-[#252a34] overflow-hidden bg-[#1a1e25]">
        <div className="p-3">
          <div className="text-[11px] text-[#838d9e]">Решено задач</div>
          <div
            data-stat-solved="true"
            className="mt-1 text-[17px] font-semibold text-[#f1f3f7] font-mono tabular-nums"
          >
            {stats.totalSolved}{' '}
            <span className="text-[12px] font-normal text-[#798293]">
              / {totalCatalogCount}
            </span>
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#838d9e]">Верных решений</div>
          <div
            data-stat-correct="true"
            className="mt-1 text-[17px] font-semibold text-[#82be6d] font-mono tabular-nums"
          >
            {stats.correctSolutions}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#838d9e]">Текущая серия</div>
          <div
            data-stat-streak="true"
            className="mt-1 text-[17px] font-semibold text-[#f1f3f7] font-mono tabular-nums"
          >
            {stats.currentStreak}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#838d9e]">Лучшая серия</div>
          <div
            data-stat-best-streak="true"
            className="mt-1 text-[17px] font-semibold text-[#d4bc7b] font-mono tabular-nums"
          >
            {stats.bestStreak}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#838d9e]">Ошибки</div>
          <div
            data-stat-errors="true"
            className="mt-1 text-[17px] font-semibold text-[#e28585] font-mono tabular-nums"
          >
            {stats.errors}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-[#838d9e]">Подсказок</div>
          <div
            data-stat-hints="true"
            className="mt-1 text-[17px] font-semibold text-[#d4b668] font-mono tabular-nums"
          >
            {stats.hintsUsed}
          </div>
        </div>
      </div>

      {/* Recent history */}
      <div className="space-y-2 pt-3 border-t border-[#252a34]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[#b8c1d0]">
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
          <p className="text-[12.5px] text-[#848d9e] py-2">
            Пока нет завершённых задач. Решите первую позицию, чтобы увидеть историю и серию.
          </p>
        ) : (
          <div className="divide-y divide-[#252a34] rounded-[8px] bg-[#1a1e25] border border-[#252a34] overflow-hidden">
            {stats.recentHistory.map((item, idx) => (
              <button
                key={`${item.puzzleId}-${item.completedAt}-${idx}`}
                type="button"
                onClick={() => onSelectPuzzle(item.puzzleId)}
                className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#222732] transition-colors cursor-pointer focus-ring"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {item.outcome === 'solved' ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-[#7dbd68] shrink-0"
                      strokeWidth={1.8}
                    />
                  ) : item.outcome === 'failed' ? (
                    <ShieldAlert
                      className="w-3.5 h-3.5 text-[#e28585] shrink-0"
                      strokeWidth={1.8}
                    />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-[#d4b668] shrink-0" strokeWidth={1.8} />
                  )}
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-[#eef1f6] truncate font-medium">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#838d9e] truncate">
                      {getPuzzleCategoryLabel(item.category)} · попыток: {item.attempts} ·
                      подсказок: {item.hintsUsed}
                    </div>
                  </div>
                </div>

                <span className="text-[12px] font-mono text-[#d4bc7b] shrink-0 tabular-nums font-medium">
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
