import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  List,
  Puzzle,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  PUZZLE_CATEGORIES,
  PUZZLE_DIFFICULTIES,
  PuzzleDifficulty,
  filterPuzzles,
} from '../chess';
import {
  PuzzleBoardPanel,
  PuzzleInfoPanel,
  PuzzleStatsPanel,
} from '../components/puzzles';
import {Button, EmptyState} from '../components/ui';
import {usePuzzleSession} from '../hooks';

type PuzzleSidebarView = 'task' | 'stats' | 'catalog';

export const PuzzlesPage: React.FC = () => {
  const {
    allPuzzles,
    filteredPuzzles,
    currentIndex,
    category,
    difficulty,
    session,
    stats,
    onSelectCategory,
    onSelectDifficulty,
    onBoardMove,
    onHint,
    onShowSolution,
    onGiveUp,
    onRetry,
    onFlipOrientation,
    onStepBack,
    onStepForward,
    onNextPuzzle,
    onPrevPuzzle,
    onSelectPuzzleById,
    onResetStats,
  } = usePuzzleSession();

  const [panelView, setPanelView] = useState<PuzzleSidebarView>('task');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const isFinished = Boolean(
    session &&
      (session.status === 'solved' ||
        session.status === 'revealed' ||
        session.status === 'failed')
  );

  const activePuzzleId = session?.puzzle.id ?? null;
  useEffect(() => {
    setElapsedSeconds(0);
  }, [activePuzzleId]);

  useEffect(() => {
    if (!activePuzzleId || isFinished) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [activePuzzleId, isFinished]);

  const categoryItems = useMemo(
    () =>
      PUZZLE_CATEGORIES.map((cat) => ({
        id: cat.id,
        label: cat.label,
        count: filterPuzzles(allPuzzles, cat.id, difficulty).length,
      })),
    [allPuzzles, difficulty]
  );

  const isCurrentSolvedBefore = Boolean(
    session && stats.solvedIds.includes(session.puzzle.id)
  );

  const handlePrimaryAction = () => {
    if (!session) {
      onSelectCategory('all');
      onSelectDifficulty('all');
      setPanelView('task');
      return;
    }
    if (session.status === 'incorrect') {
      onRetry();
      return;
    }
    onNextPuzzle();
    setElapsedSeconds(0);
    setPanelView('task');
  };

  return (
    <div className="w-full">
      <h1 className="sr-only">Шахматные задачи — Chessium</h1>

      {/* Clean, balanced 2-column chess training workspace */}
      <div className="max-w-[1140px] mx-auto flex flex-col lg:flex-row lg:items-start lg:justify-center gap-4 xl:gap-6">
        {/* Left: Full unobstructed chessboard */}
        <div className="flex-1 min-w-0 flex justify-center">
          {session ? (
            <PuzzleBoardPanel
              session={session}
              onMove={onBoardMove}
              onRetry={() => {
                onRetry();
                setElapsedSeconds(0);
              }}
            />
          ) : (
            <div className="w-full max-w-[min(680px,calc(100vh-116px))] aspect-square rounded-[10px] bg-[#16191f] border border-[#262b35] flex items-center justify-center p-6">
              <EmptyState
                icon={<Puzzle className="w-5 h-5 text-[#7dbd68]" strokeWidth={1.75} />}
                title="Нет задач по выбранному фильтру"
                description="Попробуйте выбрать другую категорию или уровень сложности, чтобы продолжить тренировку."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      onSelectCategory('all');
                      onSelectDifficulty('all');
                    }}
                    leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  >
                    Сбросить фильтры
                  </Button>
                }
              />
            </div>
          )}
        </div>

        {/* Right: Restrained, professional hairline-divided task panel */}
        <aside
          aria-label="Панель задачи и статистики"
          className="w-full lg:w-[360px] xl:w-[388px] lg:max-h-[calc(100vh-92px)] shrink-0 rounded-[12px] bg-[#16191f] border border-[#262b35] shadow-[0_12px_32px_rgba(0,0,0,0.34)] flex flex-col overflow-hidden"
        >
          {/* Minimalist Panel Header */}
          <div className="px-5 h-[52px] border-b border-[#252a34] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {panelView !== 'task' && (
                <button
                  type="button"
                  onClick={() => setPanelView('task')}
                  aria-label="Вернуться к задаче"
                  className="w-7 h-7 rounded-[6px] hover:bg-[#232832] flex items-center justify-center text-[#c5cddb] cursor-pointer transition-colors focus-ring shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" strokeWidth={1.8} />
                </button>
              )}
              <span className="text-[14.5px] font-semibold text-[#f1f3f7] tracking-[-0.01em] truncate">
                {panelView === 'stats'
                  ? 'Статистика'
                  : panelView === 'catalog'
                    ? 'Каталог задач'
                    : 'Задачи'}
              </span>
              {panelView === 'task' && session && (
                <span className="font-mono text-[12px] text-[#7c8596] tabular-nums shrink-0">
                  {currentIndex >= 0 ? currentIndex + 1 : 1}/{filteredPuzzles.length}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {session && (
                <button
                  type="button"
                  onClick={onFlipOrientation}
                  title="Перевернуть доску"
                  aria-label="Перевернуть доску"
                  className="w-8 h-8 rounded-[7px] hover:bg-[#232832] flex items-center justify-center text-[#9aa3b4] hover:text-[#eef1f6] cursor-pointer transition-colors focus-ring"
                >
                  <ArrowUpDown className="w-4 h-4" strokeWidth={1.7} />
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setPanelView((prev) => (prev === 'catalog' ? 'task' : 'catalog'))
                }
                title="Фильтры задач"
                aria-label="Фильтры задач"
                aria-pressed={panelView === 'catalog'}
                className={`w-8 h-8 rounded-[7px] flex items-center justify-center cursor-pointer transition-colors focus-ring ${
                  panelView === 'catalog'
                    ? 'bg-[#243022] text-[#98d682]'
                    : 'hover:bg-[#232832] text-[#9aa3b4] hover:text-[#eef1f6]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" strokeWidth={1.7} />
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
            {panelView === 'task' && session && (
              <PuzzleInfoPanel
                session={session}
                stats={stats}
                totalCatalogCount={allPuzzles.length}
                currentIndex={currentIndex}
                totalInPool={filteredPuzzles.length}
                isAlreadySolved={isCurrentSolvedBefore}
                elapsedSeconds={elapsedSeconds}
                onHint={onHint}
                onRetry={() => {
                  onRetry();
                  setElapsedSeconds(0);
                }}
                onStepBack={onStepBack}
                onStepForward={onStepForward}
                onShowSolution={onShowSolution}
                onGiveUp={onGiveUp}
                onOpenStats={() => setPanelView('stats')}
              />
            )}

            {panelView === 'stats' && (
              <PuzzleStatsPanel
                stats={stats}
                totalCatalogCount={allPuzzles.length}
                onSelectPuzzle={(puzzleId) => {
                  onSelectPuzzleById(puzzleId);
                  setElapsedSeconds(0);
                  setPanelView('task');
                }}
                onResetStats={onResetStats}
              />
            )}

            {panelView === 'catalog' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="puzzle-difficulty-select"
                      className="text-[12px] font-medium text-[#b8c1d0]"
                    >
                      Сложность
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onPrevPuzzle();
                          setElapsedSeconds(0);
                        }}
                        disabled={filteredPuzzles.length <= 1}
                        aria-label="Предыдущая задача"
                        className="w-7 h-7 rounded-[6px] bg-[#1c2028] hover:bg-[#242a35] border border-[#2a303c] flex items-center justify-center text-[#ced5e1] disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-ring"
                      >
                        <ChevronLeft className="w-4 h-4" strokeWidth={1.8} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNextPuzzle();
                          setElapsedSeconds(0);
                        }}
                        disabled={filteredPuzzles.length <= 1}
                        aria-label="Следующая задача в списке"
                        className="w-7 h-7 rounded-[6px] bg-[#1c2028] hover:bg-[#242a35] border border-[#2a303c] flex items-center justify-center text-[#ced5e1] disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-ring"
                      >
                        <ChevronRight className="w-4 h-4" strokeWidth={1.8} />
                      </button>
                    </div>
                  </div>
                  <select
                    id="puzzle-difficulty-select"
                    value={difficulty}
                    onChange={(e) => {
                      onSelectDifficulty(e.target.value as PuzzleDifficulty | 'all');
                      setElapsedSeconds(0);
                    }}
                    className="w-full h-[38px] rounded-[7px] bg-[#1c2028] border border-[#2c3340] px-3 text-[13px] text-[#edf0f5] focus:outline-none focus:border-[#5a9e43] focus:ring-2 focus:ring-[#5a9e43]/25 cursor-pointer"
                  >
                    <option value="all">Любая сложность</option>
                    {PUZZLE_DIFFICULTIES.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-[#b8c1d0]">
                    Категории ({filteredPuzzles.length})
                  </div>
                  <div
                    role="tablist"
                    aria-label="Категории шахматных задач"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {categoryItems.map((cat) => {
                      const active = category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            onSelectCategory(cat.id);
                            setElapsedSeconds(0);
                            if (cat.count > 0) setPanelView('task');
                          }}
                          className={`h-[36px] px-2.5 rounded-[7px] border text-[12px] font-medium flex items-center justify-between gap-1.5 cursor-pointer transition-colors focus-ring ${
                            active
                              ? 'bg-[#222f20] border-[#4d7d3f] text-[#b4e3a2]'
                              : 'bg-[#1c2028] border-[#282e3a] text-[#c7cfdd] hover:bg-[#232833]'
                          }`}
                        >
                          <span className="truncate">{cat.label}</span>
                          <span className="font-mono text-[11px] tabular-nums opacity-70 shrink-0">
                            {cat.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Refined Flat Action Footer */}
          <div className="px-5 py-4 border-t border-[#252a34] bg-[#14171d] space-y-2 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              disabled={
                Boolean(session) &&
                session?.status !== 'incorrect' &&
                filteredPuzzles.length <= 1
              }
              className="w-full h-[42px] rounded-[8px] bg-[#4f8f3a] hover:bg-[#599f42] active:bg-[#478234] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none focus-ring"
            >
              {!session ? (
                <>
                  <RotateCcw className="w-4 h-4" strokeWidth={2} />
                  <span>Сбросить фильтры</span>
                </>
              ) : session.status === 'incorrect' ? (
                <>
                  <RotateCcw className="w-4 h-4" strokeWidth={2} />
                  <span>Повторить попытку</span>
                </>
              ) : (
                <>
                  <span>Следующая задача</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={2} />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setPanelView((prev) => (prev === 'catalog' ? 'task' : 'catalog'))
              }
              className="w-full h-[38px] rounded-[8px] bg-transparent hover:bg-[#1e232c] border border-[#2c3340] text-[#ced5e1] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-ring"
            >
              {panelView === 'catalog' ? (
                <>
                  <Puzzle className="w-3.5 h-3.5 text-[#89c972]" strokeWidth={1.8} />
                  <span>К текущей задаче</span>
                </>
              ) : (
                <>
                  <List className="w-3.5 h-3.5 text-[#9aa3b4]" strokeWidth={1.8} />
                  <span>Каталог задач</span>
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
