import React, {useEffect, useMemo, useRef, useState} from 'react';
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
import {Button, EmptyState, Select} from '../components/ui';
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
    sessionRevision,
    initialElapsedSeconds,
    stats,
    cloudSyncError,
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
  const [elapsedSeconds, setElapsedSeconds] = useState(initialElapsedSeconds);
  const categoryTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const isFinished = Boolean(
    session &&
      (session.status === 'solved' ||
        session.status === 'revealed' ||
        session.status === 'failed')
  );

  const activePuzzleId = session?.puzzle.id ?? null;
  useEffect(() => {
    setElapsedSeconds(initialElapsedSeconds);
  }, [sessionRevision, initialElapsedSeconds]);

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

      {cloudSyncError && (
        <div
          role="status"
          className="max-w-[1160px] mx-auto mb-3 rounded-subcard bg-warning/10 border border-warning/30 px-3.5 py-2 text-[12px] text-warning"
        >
          Облачная синхронизация задач временно недоступна — попытки поставлены в локальную очередь и отправятся при восстановлении связи.
        </div>
      )}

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
              onRetry={onRetry}
              onFlipOrientation={onFlipOrientation}
            />
          ) : (
            <div className="w-full max-w-[min(600px,calc(100vh-196px))] aspect-square rounded-subcard bg-surface border border-border-subtle flex items-center justify-center p-6">
              <EmptyState
                icon={<Puzzle className="w-5 h-5 text-accent-text" strokeWidth={1.75} aria-hidden="true" />}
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
                    leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}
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
          className="w-full lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden"
        >
          {/* Unified Panel Header */}
          <div className="px-4 py-3 border-b border-border-divider bg-sidebar/60 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {panelView !== 'task' && (
                <button
                  type="button"
                  onClick={() => setPanelView('task')}
                  aria-label="Вернуться к задаче"
                  className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring shrink-0 touch-target"
                >
                  <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
              <h2 className="text-[15px] font-semibold text-text-primary truncate">
                {panelView === 'stats'
                  ? 'Статистика'
                  : panelView === 'catalog'
                    ? 'Каталог задач'
                    : 'Задачи'}
              </h2>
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
                    className="w-8 h-8 rounded-control bg-elevated border border-border-subtle hover:bg-[#222630] text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer transition-colors focus-ring touch-target"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNextPuzzle();
                      setElapsedSeconds(0);
                    }}
                    title="Следующая задача"
                    aria-label="Следующая задача"
                    className="w-8 h-8 rounded-control bg-elevated border border-border-subtle hover:bg-[#222630] text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer transition-colors focus-ring touch-target"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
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
                className={`w-8 h-8 rounded-control border flex items-center justify-center cursor-pointer transition-colors focus-ring touch-target ${
                  panelView === 'catalog'
                    ? 'bg-accent-surface border-border-accent text-accent-text'
                    : 'bg-elevated border-border-subtle hover:bg-[#222630] text-text-secondary hover:text-text-primary'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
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
                onRetry={onRetry}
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
                        className="w-7 h-7 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-ring touch-target"
                      >
                        <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNextPuzzle();
                          setElapsedSeconds(0);
                        }}
                        disabled={filteredPuzzles.length <= 1}
                        aria-label="Следующая задача в списке"
                        className="w-7 h-7 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-ring touch-target"
                      >
                        <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <Select
                    id="puzzle-difficulty-select"
                    value={difficulty}
                    onChange={(e) => {
                      onSelectDifficulty(e.target.value as PuzzleDifficulty | 'all');
                      setElapsedSeconds(0);
                    }}
                    className="bg-sidebar"
                  >
                    <option value="all">Любая сложность</option>
                    {PUZZLE_DIFFICULTIES.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </Select>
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
                    {categoryItems.map((cat, idx) => {
                      const active = category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          ref={(el) => {
                            categoryTabRefs.current[idx] = el;
                          }}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          tabIndex={active ? 0 : -1}
                          onClick={() => {
                            onSelectCategory(cat.id);
                            setElapsedSeconds(0);
                            if (cat.count > 0) setPanelView('task');
                          }}
                          onKeyDown={(e) => {
                            let nextIdx: number | null = null;
                            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                              nextIdx = (idx + 1) % categoryItems.length;
                            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                              nextIdx = (idx - 1 + categoryItems.length) % categoryItems.length;
                            } else if (e.key === 'Home') {
                              nextIdx = 0;
                            } else if (e.key === 'End') {
                              nextIdx = categoryItems.length - 1;
                            }
                            if (nextIdx !== null) {
                              e.preventDefault();
                              onSelectCategory(categoryItems[nextIdx].id);
                              setElapsedSeconds(0);
                              categoryTabRefs.current[nextIdx]?.focus();
                            }
                          }}
                          className={`h-[36px] px-2.5 rounded-control border text-[12px] font-medium flex items-center justify-between gap-1.5 cursor-pointer transition-colors focus-ring touch-target ${
                            active
                              ? 'bg-accent-surface border-border-accent text-accent-text'
                              : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                          }`}
                        >
                          <span className="truncate">{cat.label}</span>
                          <span
                            className={`font-mono text-[11px] tabular-nums shrink-0 ${
                              active ? 'text-accent-text' : 'text-text-muted'
                            }`}
                          >
                            {cat.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredPuzzles.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-border-divider">
                    <div className="text-[12px] font-medium text-text-secondary">
                      Список задач ({filteredPuzzles.length})
                    </div>
                    <div className="max-h-[240px] overflow-y-auto space-y-1 pr-0.5">
                      {filteredPuzzles.map((item) => {
                        const isCurrent = session?.puzzle.id === item.id;
                        const isSolved = stats.solvedIds.includes(item.id);
                        const isCustom = item.id.startsWith('crm-');
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onSelectPuzzleById(item.id);
                              setElapsedSeconds(0);
                              setPanelView('task');
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-control border text-[12px] flex items-center justify-between gap-2 transition-colors cursor-pointer focus-ring ${
                              isCurrent
                                ? 'bg-accent-surface border-border-accent text-text-primary'
                                : 'bg-sidebar border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                            }`}
                          >
                            <span className="min-w-0 truncate font-medium">
                              {isCustom ? '★ ' : ''}
                              {item.title}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums shrink-0 text-text-muted">
                              {isSolved ? '✓ ' : ''}
                              {item.rating}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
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
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                ) : undefined
              }
              rightIcon={
                session && session.status !== 'incorrect' ? (
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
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
                  <Puzzle className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <List className="w-3.5 h-3.5 text-text-secondary" strokeWidth={1.75} aria-hidden="true" />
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
