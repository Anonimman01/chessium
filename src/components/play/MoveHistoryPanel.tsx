import React, {useEffect, useMemo, useRef} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
} from 'lucide-react';
import {MoveRecord} from '../../chess';

export interface MoveHistoryPanelProps {
  moves: MoveRecord[];
  activePly: number;
  isViewingHistory: boolean;
  onSelectPly: (ply: number | null) => void;
  hideNavOnMobile?: boolean;
}

export const MoveHistoryPanel: React.FC<MoveHistoryPanelProps> = ({
  moves,
  activePly,
  isViewingHistory,
  onSelectPly,
  hideNavOnMobile = false,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNumber: number;
      white?: MoveRecord;
      black?: MoveRecord;
    }> = [];
    for (let i = 0; i < moves.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: moves[i],
        black: moves[i + 1],
      });
    }
    return pairs;
  }, [moves]);

  // Auto-scroll to latest move when following live play
  useEffect(() => {
    if (isViewingHistory || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
  }, [moves.length, isViewingHistory]);

  return (
    <div className="flex flex-col flex-1 min-h-[156px] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border-divider bg-sidebar/50 shrink-0">
        <span className="text-[12px] font-medium text-text-secondary">
          Ходы · {moves.length}
        </span>
        {isViewingHistory && (
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] font-medium text-gold tabular-nums">
              Просмотр {activePly}/{moves.length}
            </span>
            {hideNavOnMobile && (
              <button
                type="button"
                onClick={() => onSelectPly(null)}
                title="Вернуться к партии"
                aria-label="Вернуться к партии"
                className="lg:hidden h-6 px-2 rounded-control bg-accent-surface hover:bg-accent-surface-hover border border-border-accent text-accent-text text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors focus-ring shrink-0"
              >
                <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                <span>К ходу</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div
        ref={scrollContainerRef}
        aria-label="Список ходов партии"
        className="flex-1 min-h-[72px] max-h-[168px] sm:max-h-[260px] lg:max-h-none overflow-y-auto bg-sidebar"
      >
        {moves.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center px-5 py-5 text-center">
            <p className="text-[13.5px] font-semibold text-text-primary">
              Ходов пока нет
            </p>
            <p className="mt-1 text-[12px] text-text-muted max-w-[240px]">
              Сделайте первый ход белыми на доске, и запись появится здесь.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border-divider text-[13px] font-mono">
            {movePairs.map((pair, idx) => (
              <div
                key={pair.moveNumber}
                className={`grid grid-cols-[44px_1fr_1fr] items-center px-2 py-1 tabular-nums ${
                  idx % 2 === 1 ? 'bg-surface/60' : 'bg-sidebar'
                }`}
              >
                <span className="text-text-muted text-[12px] pl-2 select-none">
                  {pair.moveNumber}.
                </span>

                {pair.white ? (
                  <button
                    type="button"
                    data-ply={pair.white.ply}
                    onClick={() =>
                      onSelectPly(
                        pair.white!.ply === moves.length ? null : pair.white!.ply
                      )
                    }
                    className={`text-left px-2.5 py-1 rounded-control cursor-pointer transition-colors focus-ring ${
                      pair.white.ply === activePly
                        ? 'bg-accent-surface text-accent-text font-semibold'
                        : 'text-text-primary hover:bg-elevated'
                    }`}
                  >
                    {pair.white.san}
                  </button>
                ) : (
                  <span />
                )}

                {pair.black ? (
                  <button
                    type="button"
                    data-ply={pair.black.ply}
                    onClick={() =>
                      onSelectPly(
                        pair.black!.ply === moves.length ? null : pair.black!.ply
                      )
                    }
                    className={`text-left px-2.5 py-1 rounded-control cursor-pointer transition-colors focus-ring ${
                      pair.black.ply === activePly
                        ? 'bg-accent-surface text-accent-text font-semibold'
                        : 'text-text-secondary hover:bg-elevated hover:text-text-primary'
                    }`}
                  >
                    {pair.black.san}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {moves.length > 0 && (
        <div
          className={`${
            hideNavOnMobile ? 'hidden lg:flex' : 'flex'
          } px-3.5 py-2 border-t border-border-divider bg-sidebar/50 items-center justify-between gap-2 shrink-0`}
        >
          <div className="grid grid-cols-4 gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => onSelectPly(0)}
              disabled={activePly === 0}
              aria-label="К начальной позиции"
              className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring touch-target"
            >
              <ChevronsLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(Math.max(0, activePly - 1))}
              disabled={activePly === 0}
              aria-label="Предыдущий ход"
              className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring touch-target"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(moves.length, activePly + 1);
                onSelectPly(next >= moves.length ? null : next);
              }}
              disabled={!isViewingHistory}
              aria-label="Следующий ход"
              className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring touch-target"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(null)}
              disabled={!isViewingHistory}
              aria-label="К текущей позиции"
              className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring touch-target"
            >
              <ChevronsRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {isViewingHistory && (
            <button
              type="button"
              onClick={() => onSelectPly(null)}
              title="Вернуться к партии"
              aria-label="Вернуться к партии"
              className="h-[34px] px-2.5 rounded-control bg-accent-surface hover:bg-accent-surface-hover border border-border-accent text-accent-text text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors focus-ring shrink-0 touch-target"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>К ходу</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
