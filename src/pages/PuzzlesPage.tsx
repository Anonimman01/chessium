import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
import {useChessiumSettings, usePuzzleSession} from '../hooks';

type PuzzleSidebarView = 'task' | 'stats' | 'catalog';

export const PuzzlesPage: React.FC = () => {
  const {settings} = useChessiumSettings();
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

      {/* Unified Viewport-fitted 2-Column Workspace */}
      <div className="max-w-[1160px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-4 xl:gap-5">
        {/* Left: Board */}
        <div className="flex-1 min-w-0 flex justify-center">
          {session ? (
            <PuzzleBoardPanel
              session={session}
              boardTheme={settings.boardTheme}
              showLegalMoves={settings.showLegalMoves}
              onMove={onBoardMove}
              onRetry={() => {
                onRetry();
                setElapsedSeconds(0);
              }}
              onFlipOrientation={onFlipOrientation}
            />
          ) : (
            <div className="w-full max-w-[min(600px,calc(100vh-196px))] aspect-square rounded-[10px] bg-surface border border-border-subtle flex items-center justify-center p-6">
              <EmptyState
                icon={<Puzzle className="w-5 h-5 text-accent-text" strokeWidth={1.75} />}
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

        {/* Right: Unified Chessium Task Panel */}
        <aside
          aria-label="Панель задачи и статистики"
          className="w-full lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-[14px] bg-surface border border-border-subtle flex flex-col overflow-hidden"
        >
          {/* Unified Panel Header */}
          <div className="px-4 py-3 border-b border-border-divider bg-sidebar/60 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {panelView !== 'task' && (
                <button
                  type="button"
                  onClick={() => setPanelView('task')}
                  aria-label="Вернуться к задаче"
                  className="w-8 h-8 rounded-control bg-elevated hover:bg-[#232731] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
                </button>
              )}
              <span className="text-[15px] font-bold text-text-primary truncate">
                {panelView === 'stats'
                  ? 'Статистика'
                  : panelView === 'catalog'
                    ? 'Каталог задач'
                    : 'Задачи'}
              </span>
              {panelView === 'task' && session && (
                <span className="font-mono text-[12px] text-text-muted tabular-nums shrink-0">
                  {currentIndex >= 0 ? currentIndex + 1 : 1}/{filteredPuzzles.length}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {panelView === 'task' && filteredPuzzles.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onPrevPuzzle();
                      setElapsedSeconds(0);
                    }}
                    title="Предыдущая задача"
                    aria-label="Предыдущая задача"
                    className="w-8 h-8 rounded-control bg-elevated border border-border-subtle hover:bg-[#232731] text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer transition-colors focus-ring"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNextPuzzle();
                      setElapsedSeconds(0);
                    }}
                    title="Следующая задача"
                    aria-label="Следующая задача"
                    className="w-8 h-8 rounded-control bg-elevated border border-border-subtle hover:bg-[#232731] text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer transition-colors focus-ring"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  setPanelView((prev) => (prev === 'catalog' ? 'task' : 'catalog'))
                }
                title="Фильтры задач"
                aria-label="Фильтры задач"
                aria-pressed={panelView === 'catalog'}
                className={`w-8 h-8 rounded-control border flex items-center justify-center cursor-pointer transition-colors focus-ring ${
                  panelView === 'catalog'
                    ? 'bg-accent-surface border-border-accent text-accent-text'
                    : 'bg-elevated border-border-subtle hover:bg-[#232731] text-text-secondary hover:text-text-primary'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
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
                      className="text-[12px] font-medium text-text-secondary"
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
                        className="w-7 h-7 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-ring"
                      >
                        <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNextPuzzle();
                          setElapsedSeconds(0);
                        }}
                        disabled={filteredPuzzles.length <= 1}
                        aria-label="Следующая задача в списке"
                        className="w-7 h-7 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-ring"
                      >
                        <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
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
                    className="w-full h-[38px] rounded-control bg-sidebar border border-border-subtle px-3 text-[13px] text-text-primary focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25 cursor-pointer"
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
                  <div className="text-[12px] font-medium text-text-secondary">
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
                          className={`h-[36px] px-2.5 rounded-control border text-[12px] font-medium flex items-center justify-between gap-1.5 cursor-pointer transition-colors focus-ring ${
                            active
                              ? 'bg-accent-surface border-border-accent text-accent-text'
                              : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                          }`}
                        >
                          <span className="truncate">{cat.label}</span>
                          <span className="font-mono text-[11px] tabular-nums opacity-75 shrink-0">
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

          {/* Unified Action Footer */}
          <div className="px-4 py-3 border-t border-border-divider bg-sidebar/70 space-y-2 shrink-0">
            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={handlePrimaryAction}
              disabled={
                Boolean(session) &&
                session?.status !== 'incorrect' &&
                filteredPuzzles.length <= 1
              }
              leftIcon={
                !session || session.status === 'incorrect' ? (
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                ) : undefined
              }
              rightIcon={
                session && session.status !== 'incorrect' ? (
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                ) : undefined
              }
            >
              {!session
                ? 'Сбросить фильтры'
                : session.status === 'incorrect'
                  ? 'Повторить попытку'
                  : 'Следующая задача'}
            </Button>

            <Button
              variant="secondary"
              size="md"
              fullWidth
              onClick={() =>
                setPanelView((prev) => (prev === 'catalog' ? 'task' : 'catalog'))
              }
              leftIcon={
                panelView === 'catalog' ? (
                  <Puzzle className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.75} />
                ) : (
                  <List className="w-3.5 h-3.5 text-text-secondary" strokeWidth={1.75} />
                )
              }
            >
              {panelView === 'catalog' ? 'К текущей задаче' : 'Каталог задач'}
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
};
