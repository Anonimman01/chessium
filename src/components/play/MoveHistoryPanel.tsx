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
}

export const MoveHistoryPanel: React.FC<MoveHistoryPanelProps> = ({
  moves,
  activePly,
  isViewingHistory,
  onSelectPly,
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
      <div className="flex items-center justify-between px-4 py-2 border-b border-[#2e3545] bg-[#181c24] shrink-0">
        <span className="text-[11.5px] font-bold uppercase tracking-wider text-[#9ea8ba]">
          Ходы · {moves.length}
        </span>
        {isViewingHistory && (
          <span className="text-[11px] font-bold text-[#f2cf6b] tabular-nums">
            Просмотр {activePly}/{moves.length}
          </span>
        )}
      </div>

      <div
        ref={scrollContainerRef}
        aria-label="Список ходов партии"
        className="flex-1 min-h-[72px] max-h-[340px] lg:max-h-none overflow-y-auto bg-[#1e222a]"
      >
        {moves.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center px-5 py-5 text-center">
            <p className="text-[13.5px] font-semibold text-[#dce1ea]">
              Ходов пока нет
            </p>
            <p className="mt-1 text-[12px] text-[#98a2b3] max-w-[240px]">
              Сделайте первый ход белыми на доске, и запись появится здесь.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#282e3b]/80 text-[13.5px] font-mono">
            {movePairs.map((pair, idx) => (
              <div
                key={pair.moveNumber}
                className={`grid grid-cols-[44px_1fr_1fr] items-center px-2 py-1 tabular-nums ${
                  idx % 2 === 1 ? 'bg-[#252b36]' : 'bg-[#1e222a]'
                }`}
              >
                <span className="text-[#8e98aa] text-[12px] font-semibold pl-2 select-none">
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
                    className={`text-left px-2.5 py-1 rounded-[6px] cursor-pointer transition-colors focus-ring ${
                      pair.white.ply === activePly
                        ? 'bg-[#70bf48]/30 text-[#b4f796] font-bold ring-1 ring-[#78cf52]/40'
                        : 'text-[#f2f4f8] hover:bg-[#323a49]'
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
                    className={`text-left px-2.5 py-1 rounded-[6px] cursor-pointer transition-colors focus-ring ${
                      pair.black.ply === activePly
                        ? 'bg-[#70bf48]/30 text-[#b4f796] font-bold ring-1 ring-[#78cf52]/40'
                        : 'text-[#cfd6e3] hover:bg-[#323a49] hover:text-white'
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
        <div className="px-3 py-2 border-t border-[#2e3545] bg-[#181c24] flex items-center justify-between gap-2 shrink-0">
          <div className="grid grid-cols-4 gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => onSelectPly(0)}
              disabled={activePly === 0}
              aria-label="К начальной позиции"
              className="h-[34px] rounded-[7px] bg-[#2a313f] hover:bg-[#363f52] border border-[#3a4356] flex items-center justify-center text-[#dce1ea] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring"
            >
              <ChevronsLeft className="w-4 h-4" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(Math.max(0, activePly - 1))}
              disabled={activePly === 0}
              aria-label="Предыдущий ход"
              className="h-[34px] rounded-[7px] bg-[#2a313f] hover:bg-[#363f52] border border-[#3a4356] flex items-center justify-center text-[#dce1ea] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(moves.length, activePly + 1);
                onSelectPly(next >= moves.length ? null : next);
              }}
              disabled={!isViewingHistory}
              aria-label="Следующий ход"
              className="h-[34px] rounded-[7px] bg-[#2a313f] hover:bg-[#363f52] border border-[#3a4356] flex items-center justify-center text-[#dce1ea] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={() => onSelectPly(null)}
              disabled={!isViewingHistory}
              aria-label="К текущей позиции"
              className="h-[34px] rounded-[7px] bg-[#2a313f] hover:bg-[#363f52] border border-[#3a4356] flex items-center justify-center text-[#dce1ea] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring"
            >
              <ChevronsRight className="w-4 h-4" strokeWidth={2.2} />
            </button>
          </div>

          {isViewingHistory && (
            <button
              type="button"
              onClick={() => onSelectPly(null)}
              title="Вернуться к партии"
              aria-label="Вернуться к партии"
              className="h-[34px] px-2.5 rounded-[7px] bg-[#6fc048]/25 hover:bg-[#6fc048]/35 border border-[#78cf52]/50 text-[#b4f796] text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors focus-ring shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span>К ходу</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
