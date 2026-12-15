import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Flame,
  Info,
  Lightbulb,
  List,
  Puzzle,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Target,
} from 'lucide-react';
import {
  PUZZLE_CATEGORIES,
  PUZZLE_DIFFICULTIES,
  PuzzleDifficulty,
  filterPuzzles,
  getActiveHintLines,
  getPuzzleCategoryLabel,
  getPuzzleDifficultyLabel,
} from '../chess';
import {ChessBoard} from '../components/chess';
import {KnightSilhouetteIcon} from '../components/Icons';
import {
  PuzzleBoardPanel,
  PuzzleInfoPanel,
  PuzzleStatsPanel,
} from '../components/puzzles';
import {Button, EmptyState, Select} from '../components/ui';
import {useChessiumSettings, usePuzzleSession, useUiPreferences} from '../hooks';
import type {PuzzleStatusFilter} from '../hooks/usePuzzleSession';

type PuzzleSidebarView = 'task' | 'stats' | 'catalog';
type MobilePuzzleScreen = 'hub' | 'solve';
type MobileHubSection = 'overview' | 'stats' | 'catalog';

export const PuzzlesPage: React.FC = () => {
  const {settings} = useChessiumSettings();
  const {uiPrefs} = useUiPreferences();
  const {
    allPuzzles,
    filteredPuzzles,
    currentIndex,
    category,
    difficulty,
    statusFilter,
    unsolvedCount,
    customCount,
    hasNextUnsolved,
    session,
    sessionRevision,
    initialElapsedSeconds,
    stats,
    cloudSyncError,
    onSelectCategory,
    onSelectDifficulty,
    onSelectStatusFilter,
    onBoardMove,
    onHint,
    onShowSolution,
    onGiveUp,
    onRetry,
    onFlipOrientation,
    onStepBack,
    onStepForward,
    onNextPuzzle,
    onNextUnsolvedPuzzle,
    onPrevPuzzle,
    onSelectPuzzleById,
    onResetStats,
  } = usePuzzleSession();

  const [panelView, setPanelView] = useState<PuzzleSidebarView>('task');
  const [mobileScreen, setMobileScreen] = useState<MobilePuzzleScreen>('hub');
  const [mobileHubSection, setMobileHubSection] =
    useState<MobileHubSection>('overview');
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
      PUZZLE_CATEGORIES.map((cat) => {
        let base = filterPuzzles(allPuzzles, cat.id, difficulty);
        if (statusFilter === 'unsolved') {
          const solvedSet = new Set(stats.solvedIds);
          base = base.filter((p) => !solvedSet.has(p.id));
        } else if (statusFilter === 'custom') {
          base = base.filter((p) => p.id.startsWith('crm-'));
        }
        return {
          id: cat.id,
          label: cat.label,
          count: base.length,
        };
      }),
    [allPuzzles, difficulty, statusFilter, stats.solvedIds]
  );

  const statusFilterOptions: Array<{
    id: PuzzleStatusFilter;
    label: string;
    count: number;
  }> = [
    {id: 'all', label: 'Все', count: allPuzzles.length},
    {id: 'unsolved', label: 'Нерешённые', count: unsolvedCount},
    {id: 'custom', label: 'Свои', count: customCount},
  ];

  const handleResetFilters = () => {
    onSelectCategory('all');
    onSelectDifficulty('all');
    onSelectStatusFilter('all');
  };

  const handleJumpNextUnsolved = () => {
    if (!hasNextUnsolved) return;
    onNextUnsolvedPuzzle();
    setElapsedSeconds(0);
    setPanelView('task');
  };

  const isCurrentSolvedBefore = Boolean(
    session && stats.solvedIds.includes(session.puzzle.id)
  );

  const activeHints = session ? getActiveHintLines(session) : [];
  const canUseHint = Boolean(
    session &&
      !isFinished &&
      session.status !== 'waiting_opponent' &&
      session.hintLevel < 3
  );
  const canGiveUpOrReveal = Boolean(
    session && !isFinished && session.status !== 'waiting_opponent'
  );
  const activeReviewPly = session
    ? session.reviewPly ?? session.solutionSteps.length
    : 0;
  const canStepBack = Boolean(
    session &&
      (session.status === 'incorrect' || (isFinished && activeReviewPly > 0))
  );
  const canStepForward = Boolean(
    session && isFinished && activeReviewPly < session.solutionSteps.length
  );

  const handlePrimaryAction = () => {
    if (!session) {
      handleResetFilters();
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

  const handleOpenMobileSolve = () => {
    if (!session) {
      handleResetFilters();
    }
    setMobileHubSection('overview');
    setMobileScreen('solve');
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

      {/* MOBILE SCREEN 1: Overview Hub without solving board */}
      {mobileScreen === 'hub' && (
        <div className="lg:hidden max-w-[480px] mx-auto space-y-3.5 pb-6">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {mobileHubSection !== 'overview' ? (
                  <button
                    type="button"
                    onClick={() => setMobileHubSection('overview')}
                    aria-label="Назад к обзору задач"
                    className="w-8 h-8 rounded-control bg-surface border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer focus-ring"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={1.9} />
                  </button>
                ) : (
                  <Puzzle
                    className="w-6 h-6 text-accent-text shrink-0"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                )}
                <h2 className="text-[22px] font-bold tracking-tight text-text-primary">
                  {mobileHubSection === 'stats'
                    ? 'Статистика задач'
                    : mobileHubSection === 'catalog'
                      ? 'Каталог задач'
                      : 'Задачи'}
                </h2>
              </div>
              {mobileHubSection === 'overview' && (
                <p className="mt-0.5 text-[12.5px] text-text-muted">
                  Тренируйся. Улучшайся. Становись сильнее.
                </p>
              )}
            </div>
          </div>

          {mobileHubSection === 'overview' && (
            <>
              {/* Hero Stats Card */}
              <div className="rounded-card border border-[#2a3f2f] bg-gradient-to-br from-[#19291d] via-surface to-surface p-4 grid grid-cols-2 divide-x divide-border-divider">
                <div className="pr-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                    <Flame className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.9} aria-hidden="true" />
                    <span>Лучшая серия</span>
                  </div>
                  <div className="text-[28px] font-bold font-mono tabular-nums text-text-primary leading-tight">
                    {stats.bestStreak}
                  </div>
                  <div className="text-[11.5px] text-text-muted">
                    Текущая: {stats.currentStreak}
                  </div>
                </div>

                <div className="pl-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                    <Star className="w-4 h-4 text-gold shrink-0" strokeWidth={1.9} aria-hidden="true" />
                    <span>Очки</span>
                  </div>
                  <div className="text-[28px] font-bold font-mono tabular-nums text-text-primary leading-tight">
                    {stats.sessionPoints}
                  </div>
                  <div className="text-[11.5px] text-accent-text font-medium">
                    Решено: {stats.totalSolved}
                  </div>
                </div>
              </div>

              {/* Secondary 2-Card Metrics */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-card bg-surface border border-border-subtle p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                    <CheckCircle2 className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.85} aria-hidden="true" />
                    <span className="truncate">Верных решений</span>
                  </div>
                  <div className="text-[22px] font-bold font-mono tabular-nums text-text-primary leading-tight">
                    {stats.correctSolutions}
                  </div>
                </div>

                <div className="rounded-card bg-surface border border-border-subtle p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                    <BarChart3 className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.85} aria-hidden="true" />
                    <span className="truncate">Всего решено</span>
                  </div>
                  <div className="text-[22px] font-bold font-mono tabular-nums text-text-primary leading-tight">
                    {stats.totalSolved}{' '}
                    <span className="text-[13px] font-normal text-text-muted">
                      / {allPuzzles.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Primary CTA: Solve Puzzle */}
              <button
                type="button"
                onClick={handleOpenMobileSolve}
                className="relative w-full overflow-hidden rounded-card border border-[#32593a] bg-gradient-to-r from-[#1b2e20] via-[#17241a] to-surface p-4 flex items-center justify-between gap-3 text-left transition-colors hover:border-border-accent cursor-pointer focus-ring"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -bottom-2 text-accent/10"
                >
                  <KnightSilhouetteIcon className="w-20 h-20" />
                </div>

                <div className="relative z-10 flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-accent-surface border border-border-accent flex items-center justify-center shrink-0">
                    <Target className="w-5 h-5 text-accent-text" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[16px] font-semibold text-text-primary leading-snug">
                      Решить задачу
                    </div>
                    <div className="text-[12.5px] text-text-secondary truncate">
                      {session ? session.puzzle.title : 'Проверь свои навыки'}
                    </div>
                  </div>
                </div>

                <ChevronRight
                  className="relative z-10 w-5 h-5 text-text-secondary shrink-0"
                  strokeWidth={2}
                />
              </button>

              {/* Categories */}
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-text-primary">
                    Категории
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMobileHubSection('catalog')}
                    className="text-[12px] font-medium text-accent-text hover:underline cursor-pointer"
                  >
                    Все ({filteredPuzzles.length})
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {categoryItems.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          onSelectCategory(cat.id);
                          setElapsedSeconds(0);
                        }}
                        className={`px-3.5 py-2 rounded-full text-[12.5px] font-medium whitespace-nowrap border transition-colors cursor-pointer shrink-0 focus-ring ${
                          active
                            ? 'bg-accent text-[#0C0D10] border-accent font-semibold'
                            : 'bg-surface border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                        }`}
                      >
                        {cat.id === 'all' ? 'Все' : cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Puzzle Preview Card */}
              {session ? (
                <div className="relative w-full rounded-card bg-surface border border-border-subtle hover:border-border-strong p-3 transition-colors">
                  <button
                    type="button"
                    onClick={handleOpenMobileSolve}
                    aria-label={`Решить задачу: ${getPuzzleCategoryLabel(session.puzzle.category)}, рейтинг ${session.puzzle.rating}`}
                    className="absolute inset-0 z-10 rounded-card cursor-pointer focus-ring"
                  />

                  <div className="flex items-center gap-3 text-left pointer-events-none">
                    <div
                      aria-hidden="true"
                      className="w-[92px] h-[92px] rounded-[7px] overflow-hidden shrink-0 border border-border-subtle"
                    >
                      <ChessBoard
                        fen={session.puzzle.fen}
                        orientation={session.orientation}
                        mode="puzzle"
                        disabled
                        boardTheme={settings.boardTheme}
                        showLegalMoves={false}
                        showCoordinates={false}
                        ariaLabel="Превью позиции задачи"
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
                        <span className="text-[13.5px] font-semibold text-text-primary truncate">
                          {getPuzzleCategoryLabel(session.puzzle.category)}
                        </span>
                      </div>

                      <p className="text-[12px] text-text-secondary line-clamp-2 leading-snug">
                        {session.puzzle.description}
                      </p>

                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-control bg-accent-surface border border-border-accent text-[11px] font-medium text-accent-text">
                          {getPuzzleDifficultyLabel(session.puzzle.difficulty)}
                        </span>
                        <span className="font-mono text-[11.5px] text-gold tabular-nums">
                          {session.puzzle.rating}
                        </span>
                      </div>
                    </div>

                    <ChevronRight
                      className="w-4 h-4 text-text-muted shrink-0"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-card bg-surface border border-border-subtle p-4 text-center space-y-2.5">
                  <p className="text-[13px] text-text-secondary">
                    Нет задач по выбранной категории.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Сбросить фильтры
                  </Button>
                </div>
              )}

              {/* Bottom Stats / History Trigger */}
              <button
                type="button"
                onClick={() => setMobileHubSection('stats')}
                className="w-full rounded-card bg-surface border border-border-subtle hover:border-border-strong px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-ring"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Info
                    className="w-4 h-4 text-text-muted shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="text-[12.5px] text-text-secondary leading-snug">
                    История попыток и подробная статистика
                  </span>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-text-muted shrink-0"
                  strokeWidth={1.9}
                />
              </button>
            </>
          )}

          {mobileHubSection === 'stats' && (
            <div className="rounded-card bg-surface border border-border-subtle p-3.5">
              <PuzzleStatsPanel
                stats={stats}
                totalCatalogCount={allPuzzles.length}
                onSelectPuzzle={(puzzleId) => {
                  onSelectPuzzleById(puzzleId);
                  setElapsedSeconds(0);
                  setMobileHubSection('overview');
                  setMobileScreen('solve');
                }}
                onResetStats={onResetStats}
              />
            </div>
          )}

          {mobileHubSection === 'catalog' && (
            <div className="rounded-card bg-surface border border-border-subtle p-3.5 space-y-3">
              <div className="space-y-1.5">
                <div className="text-[12px] font-medium text-text-secondary">
                  Подборка
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {statusFilterOptions.map((opt) => {
                    const active = statusFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          onSelectStatusFilter(opt.id);
                          setElapsedSeconds(0);
                        }}
                        className={`h-[34px] px-2 rounded-control border text-[11.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors focus-ring whitespace-nowrap ${
                          active
                            ? 'bg-accent-surface border-border-accent text-accent-text'
                            : 'bg-sidebar border-border-subtle text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span className="font-mono text-[10.5px] tabular-nums opacity-80">
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mobile-puzzle-difficulty-select"
                  className="text-[12px] font-medium text-text-secondary"
                >
                  Сложность
                </label>
                <Select
                  id="mobile-puzzle-difficulty-select"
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

              {hasNextUnsolved && (
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    handleJumpNextUnsolved();
                    setMobileHubSection('overview');
                    setMobileScreen('solve');
                  }}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" strokeWidth={1.9} />}
                >
                  К следующей нерешённой
                </Button>
              )}

              <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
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
                        setMobileHubSection('overview');
                        setMobileScreen('solve');
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-control border text-[12.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer focus-ring ${
                        isCurrent
                          ? 'bg-accent-surface border-border-accent text-text-primary'
                          : 'bg-sidebar border-border-subtle text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <span className="min-w-0 truncate font-medium">
                        {isCustom ? '★ ' : ''}
                        {item.title}
                      </span>
                      <span className="font-mono text-[11.5px] tabular-nums shrink-0 text-text-muted">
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

      {/* MOBILE SCREEN 2: Focused Board Solving Screen */}
      {mobileScreen === 'solve' && (
        <div className="lg:hidden max-w-[540px] mx-auto space-y-2 pb-6">
          {/* Top Solve Bar */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileScreen('hub')}
              aria-label="Назад к списку задач"
              className="w-9 h-9 rounded-control bg-surface border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer focus-ring"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2} />
            </button>

            <div className="text-center min-w-0">
              <div className="text-[16px] font-semibold text-text-primary leading-tight">
                Задача
              </div>
              {session && (
                <div className="text-[11px] font-mono text-text-muted tabular-nums">
                  {currentIndex >= 0 ? currentIndex + 1 : 1}/{filteredPuzzles.length}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileHubSection('catalog');
                setMobileScreen('hub');
              }}
              aria-label="Каталог и фильтры задач"
              className="w-9 h-9 rounded-control bg-surface border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center cursor-pointer focus-ring"
            >
              <SlidersHorizontal className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>

          {session ? (
            <>
              {/* Task Category + Difficulty Strip */}
              <div className="rounded-[10px] bg-surface border border-border-subtle px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-accent shrink-0" />
                  <span className="text-[13.5px] font-semibold text-text-primary truncate">
                    {getPuzzleCategoryLabel(session.puzzle.category)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-control bg-accent-surface border border-border-accent text-[11px] font-medium text-accent-text">
                    {getPuzzleDifficultyLabel(session.puzzle.difficulty)}
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-gold tabular-nums">
                    {session.puzzle.rating}
                  </span>
                </div>
              </div>

              {/* Board Panel */}
              <PuzzleBoardPanel
                session={session}
                boardTheme={settings.boardTheme}
                showLegalMoves={settings.showLegalMoves}
                showCoordinates={uiPrefs.showCoordinates}
                boardSize={uiPrefs.boardSize}
                onMove={onBoardMove}
                onRetry={onRetry}
                onFlipOrientation={onFlipOrientation}
              />

              {/* 4-Button Action Bar */}
              <div className="grid grid-cols-4 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onHint}
                  disabled={!canUseHint}
                  title={`Подсказка (${session.hintLevel}/3)`}
                  aria-label={`Подсказка (${session.hintLevel}/3)`}
                  className="h-[40px] sm:h-[44px] rounded-[10px] bg-surface hover:bg-elevated border border-border-subtle text-gold disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center gap-1 transition-colors cursor-pointer focus-ring"
                >
                  <Lightbulb className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  {session.hintLevel > 0 && (
                    <span className="text-[11px] font-mono font-semibold tabular-nums">
                      {session.hintLevel}/3
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onStepBack}
                  disabled={!canStepBack}
                  title="Назад"
                  aria-label="Назад"
                  className="h-[40px] sm:h-[44px] rounded-[10px] bg-surface hover:bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                >
                  <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={1.9} />
                </button>

                <button
                  type="button"
                  onClick={onStepForward}
                  disabled={!canStepForward}
                  title="Вперёд по решению"
                  aria-label="Вперёд по решению"
                  className="h-[40px] sm:h-[44px] rounded-[10px] bg-surface hover:bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                >
                  <ArrowRight className="w-[18px] h-[18px]" strokeWidth={1.9} />
                </button>

                <button
                  type="button"
                  onClick={onRetry}
                  title="Повторить задачу"
                  aria-label="Повторить задачу"
                  className="h-[40px] sm:h-[44px] rounded-[10px] bg-surface hover:bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring"
                >
                  <RotateCcw className="w-[18px] h-[18px]" strokeWidth={1.9} />
                </button>
              </div>

              {/* Active Hints */}
              {activeHints.length > 0 && (
                <div className="rounded-control border border-gold/30 bg-gold/10 divide-y divide-gold/15">
                  {activeHints.map((text, index) => (
                    <div
                      key={`mobile-hint-${index + 1}`}
                      className="px-3 py-2 text-[12.5px] text-[#f0dca0] leading-snug flex gap-2"
                    >
                      <span className="font-mono text-gold shrink-0 tabular-nums">
                        {index + 1}.
                      </span>
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Primary Bottom CTA */}
              {session.status === 'incorrect' ? null : isFinished ? (
                <div className="space-y-2">
                  {hasNextUnsolved ? (
                    <Button
                      variant="primary"
                      size="lg"
                      fullWidth
                      onClick={handleJumpNextUnsolved}
                      rightIcon={<ArrowRight className="w-4 h-4" strokeWidth={1.85} />}
                    >
                      К следующей нерешённой
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="lg"
                      fullWidth
                      disabled={filteredPuzzles.length <= 1}
                      onClick={handlePrimaryAction}
                      rightIcon={<ArrowRight className="w-4 h-4" strokeWidth={1.85} />}
                    >
                      Следующая задача
                    </Button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    disabled={!canGiveUpOrReveal}
                    onClick={onShowSolution}
                    leftIcon={<Flag className="w-4 h-4" strokeWidth={1.75} />}
                  >
                    Показать решение
                  </Button>
                  <Button
                    variant="ghost"
                    size="md"
                    disabled={!canGiveUpOrReveal}
                    onClick={onGiveUp}
                    className="shrink-0 text-text-muted hover:text-[#f08b8b]"
                  >
                    Сдаться
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-card bg-surface border border-border-subtle p-6">
              <EmptyState
                icon={<Puzzle className="w-5 h-5 text-accent-text" strokeWidth={1.75} aria-hidden="true" />}
                title="Нет задач по выбранному фильтру"
                description="Сбросьте фильтры или выберите другую категорию."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Сбросить фильтры
                  </Button>
                }
              />
            </div>
          )}
        </div>
      )}

      {/* DESKTOP: Unified Viewport-fitted 2-Column Workspace */}
      <div className="hidden lg:flex max-w-[1160px] mx-auto flex-row items-stretch justify-center gap-4 xl:gap-5">
        {/* Left: Board */}
        <div className="flex-1 min-w-0 flex justify-center">
          {session ? (
            <PuzzleBoardPanel
              session={session}
              boardTheme={settings.boardTheme}
              showLegalMoves={settings.showLegalMoves}
              showCoordinates={uiPrefs.showCoordinates}
              boardSize={uiPrefs.boardSize}
              onMove={onBoardMove}
              onRetry={onRetry}
              onFlipOrientation={onFlipOrientation}
            />
          ) : (
            <div className="w-full max-w-[540px] lg:max-w-[min(600px,calc(100vh-196px))] aspect-square rounded-subcard bg-surface border border-border-subtle flex items-center justify-center p-6">
              <EmptyState
                icon={<Puzzle className="w-5 h-5 text-accent-text" strokeWidth={1.75} aria-hidden="true" />}
                title="Нет задач по выбранному фильтру"
                description="Попробуйте выбрать другую категорию или уровень сложности, чтобы продолжить тренировку."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleResetFilters}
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
          className="w-[390px] xl:w-[420px] h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden"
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
                  <div className="text-[12px] font-medium text-text-secondary">
                    Подборка
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {statusFilterOptions.map((opt) => {
                      const active = statusFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            onSelectStatusFilter(opt.id);
                            setElapsedSeconds(0);
                          }}
                          className={`h-[34px] px-2 rounded-control border text-[11.5px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors focus-ring whitespace-nowrap ${
                            active
                              ? 'bg-accent-surface border-border-accent text-accent-text'
                              : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          <span
                            className={`font-mono text-[10.5px] tabular-nums ${
                              active ? 'text-accent-text' : 'text-text-muted'
                            }`}
                          >
                            {opt.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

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
          <div className="px-4 py-3 border-t border-border-divider bg-sidebar/70 flex flex-col gap-2 shrink-0">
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
              className="min-w-0 px-4 text-[13px]"
            >
              {!session
                ? 'Сбросить фильтры'
                : session.status === 'incorrect'
                  ? 'Повторить'
                  : 'Следующая'}
            </Button>

            {hasNextUnsolved && (
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                onClick={handleJumpNextUnsolved}
                rightIcon={
                  <ArrowRight className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.9} aria-hidden="true" />
                }
                className="min-w-0 px-3 text-[12.5px]"
              >
                К следующей нерешённой
              </Button>
            )}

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
              className="min-w-0 px-4 text-[13px]"
            >
              {panelView === 'catalog' ? 'К задаче' : 'Каталог задач'}
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
};

