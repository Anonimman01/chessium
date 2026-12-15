import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import {Chess} from 'chess.js';
import {useNavigate} from 'react-router-dom';
import {
  LEARN_CATEGORIES,
  LEARN_COURSES_STORAGE_KEY,
  LEARN_COURSES_UPDATED_EVENT,
  LEARN_PROGRESS_KEY,
  LearnCategoryId,
  LearnCourseRecord,
  LearnLesson,
  LearnProgressState,
  getLearnCategoryLabel,
  loadLearnCourses,
  loadLearnProgress,
  loadSyncedLearnCourseIds,
  markLearnLessonCompleted,
  saveLearnProgress,
} from '../chess';
import {ChessBoard, ChessMovePayload} from '../components/chess';
import {PageHeader} from '../components/layout';
import {Button, Card, EmptyState, Tabs} from '../components/ui';
import {useAdminAccess, useChessiumSettings, useUiPreferences} from '../hooks';
import {fetchPublishedLearnCourses} from '../lib/supabase/adminService';
import {isSupabaseConfigured, supabase} from '../lib/supabase/client';

type CategoryFilter = 'all' | LearnCategoryId;

export const LearnPage: React.FC = () => {
  const navigate = useNavigate();
  const {isAdmin} = useAdminAccess();
  const {settings} = useChessiumSettings();
  const {uiPrefs} = useUiPreferences();

  const [courses, setCourses] = useState<LearnCourseRecord[]>(() => loadLearnCourses());
  const [loadingCourses, setLoadingCourses] = useState<boolean>(
    () => isSupabaseConfigured && Boolean(supabase)
  );
  const [progress, setProgress] = useState<LearnProgressState>(() =>
    loadLearnProgress()
  );
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  useEffect(() => {
    let cancelled = false;

    const refreshCourses = async () => {
      const localCourses = loadLearnCourses();
      if (isSupabaseConfigured && supabase) {
        const res = await fetchPublishedLearnCourses(supabase);
        if (cancelled) return;
        setLoadingCourses(false);
        if (res.ok) {
          const cloudCourses = res.data;
          const cloudIds = new Set(cloudCourses.map((c) => c.id));
          const syncedIds = loadSyncedLearnCourseIds();
          const unsyncedLocal = localCourses.filter(
            (c) => c.isPublished && !cloudIds.has(c.id) && !syncedIds.has(c.id)
          );
          setCourses([...unsyncedLocal, ...cloudCourses]);
          return;
        }
      }
      if (!cancelled) {
        setLoadingCourses(false);
        setCourses(localCourses);
      }
    };

    void refreshCourses();

    const handleCoursesUpdated = () => {
      void refreshCourses();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === LEARN_PROGRESS_KEY) {
        setProgress(loadLearnProgress());
      }
      if (event.key === null || event.key === LEARN_COURSES_STORAGE_KEY) {
        void refreshCourses();
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(LEARN_COURSES_UPDATED_EVENT, handleCoursesUpdated);
    window.addEventListener('online', handleCoursesUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(LEARN_COURSES_UPDATED_EVENT, handleCoursesUpdated);
      window.removeEventListener('online', handleCoursesUpdated);
    };
  }, []);

  const publishedCourses = useMemo(
    () => courses.filter((c) => c.isPublished),
    [courses]
  );

  const filteredCourses = useMemo(() => {
    if (categoryFilter === 'all') return publishedCourses;
    return publishedCourses.filter((c) => c.category === categoryFilter);
  }, [publishedCourses, categoryFilter]);

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(
    () => progress.lastOpenedCourseId ?? null
  );

  const activeCourse = useMemo(() => {
    if (filteredCourses.length === 0) return null;
    if (selectedCourseId) {
      const found = filteredCourses.find((c) => c.id === selectedCourseId);
      if (found) return found;
    }
    return filteredCourses[0];
  }, [filteredCourses, selectedCourseId]);

  const [activeLessonId, setActiveLessonId] = useState<string | null>(
    () => progress.lastOpenedLessonId ?? null
  );

  const activeLesson: LearnLesson | null = useMemo(() => {
    if (!activeCourse || activeCourse.lessons.length === 0) return null;
    if (activeLessonId) {
      const found = activeCourse.lessons.find((l) => l.id === activeLessonId);
      if (found) return found;
    }
    return activeCourse.lessons[0];
  }, [activeCourse, activeLessonId]);

  const [stepIndex, setStepIndex] = useState(0);
  const activeStep = useMemo(() => {
    if (!activeLesson || activeLesson.steps.length === 0) return null;
    return activeLesson.steps[stepIndex] ?? activeLesson.steps[0];
  }, [activeLesson, stepIndex]);

  const [boardFen, setBoardFen] = useState<string>(
    () => activeStep?.fen ?? new Chess().fen()
  );
  const [lastMove, setLastMove] = useState<{from: string; to: string} | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [stepState, setStepState] = useState<'active' | 'wrong' | 'solved'>('active');
  const [wrongMoveLabel, setWrongMoveLabel] = useState<string | null>(null);
  const [isWaitingReply, setIsWaitingReply] = useState(false);
  const replyTimerRef = useRef<number | null>(null);
  const skipStepSyncIdRef = useRef<string | null>(null);

  const clearReplyTimer = useCallback(() => {
    if (replyTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setIsWaitingReply(false);
  }, []);

  useEffect(() => clearReplyTimer, [clearReplyTimer]);

  // Clamp step index when lesson changes
  useEffect(() => {
    skipStepSyncIdRef.current = null;
    setStepIndex(0);
  }, [activeLesson?.id]);

  // Sync board with current active step
  useEffect(() => {
    if (activeStep && skipStepSyncIdRef.current === activeStep.id) {
      skipStepSyncIdRef.current = null;
      return;
    }
    clearReplyTimer();
    if (!activeStep) return;
    setBoardFen(activeStep.fen);
    setLastMove(null);
    setShowHint(false);
    setStepState('active');
    setWrongMoveLabel(null);
  }, [activeLesson?.id, activeStep, clearReplyTimer]);

  const completedSet = useMemo(
    () => new Set(progress.completedLessonIds),
    [progress.completedLessonIds]
  );

  const allPublishedLessons = useMemo(
    () => publishedCourses.flatMap((c) => c.lessons),
    [publishedCourses]
  );

  const totalLessonsCount = allPublishedLessons.length;
  const totalCompletedCount = useMemo(
    () => allPublishedLessons.filter((l) => completedSet.has(l.id)).length,
    [allPublishedLessons, completedSet]
  );
  const completionPct =
    totalLessonsCount > 0
      ? Math.round((totalCompletedCount / totalLessonsCount) * 100)
      : 0;

  const selectCourse = useCallback((course: LearnCourseRecord) => {
    setSelectedCourseId(course.id);
    const firstLesson = course.lessons[0] ?? null;
    setActiveLessonId(firstLesson?.id ?? null);
    setStepIndex(0);
    setProgress((prev) => {
      const updated: LearnProgressState = {
        ...prev,
        lastOpenedCourseId: course.id,
        lastOpenedLessonId: firstLesson?.id ?? prev.lastOpenedLessonId,
      };
      saveLearnProgress(updated);
      return updated;
    });
  }, []);

  const selectLesson = useCallback(
    (lessonId: string) => {
      if (!activeCourse) return;
      const next = activeCourse.lessons.find((l) => l.id === lessonId);
      if (!next) return;
      setActiveLessonId(next.id);
      setStepIndex(0);
      setBoardFen(next.steps[0]?.fen ?? new Chess().fen());
      setLastMove(null);
      setShowHint(false);
      setStepState('active');
      setWrongMoveLabel(null);
      setProgress((prev) => {
        const updated: LearnProgressState = {
          ...prev,
          lastOpenedCourseId: activeCourse.id,
          lastOpenedLessonId: next.id,
        };
        saveLearnProgress(updated);
        return updated;
      });
    },
    [activeCourse]
  );

  const nextStep = useMemo(() => {
    if (!activeLesson || stepIndex >= activeLesson.steps.length - 1) return null;
    return activeLesson.steps[stepIndex + 1] ?? null;
  }, [activeLesson, stepIndex]);

  const canContinueDirectly = useMemo(() => {
    if (stepState !== 'solved' || isWaitingReply || !nextStep) return false;
    const key = (fen: string) => fen.trim().split(/\s+/).slice(0, 4).join(' ');
    return key(nextStep.fen) === key(boardFen);
  }, [stepState, isWaitingReply, nextStep, boardFen]);

  const handleResetStep = () => {
    if (!activeStep) return;
    skipStepSyncIdRef.current = null;
    clearReplyTimer();
    setBoardFen(activeStep.fen);
    setLastMove(null);
    setStepState('active');
    setWrongMoveLabel(null);
  };

  const handleBoardMove = useCallback(
    (payload: ChessMovePayload) => {
      if (!activeStep || !activeLesson || isWaitingReply) return;
      if (stepState === 'solved' && !canContinueDirectly) return;

      const targetIndex = canContinueDirectly ? stepIndex + 1 : stepIndex;
      const targetStep = activeLesson.steps[targetIndex];
      if (!targetStep) return;

      try {
        const chess = new Chess(boardFen);
        const move = chess.move({
          from: payload.from,
          to: payload.to,
          promotion: payload.promotion,
        });
        if (!move) return;

        if (canContinueDirectly) {
          skipStepSyncIdRef.current = targetStep.id;
          setStepIndex(targetIndex);
          setShowHint(false);
        }

        const isExpected = targetStep.expectedMoves.includes(move.san);
        if (!isExpected) {
          if (canContinueDirectly) {
            setBoardFen(targetStep.fen);
            setLastMove(null);
          }
          setWrongMoveLabel(move.san);
          setStepState('wrong');
          return;
        }

        setWrongMoveLabel(null);
        setBoardFen(chess.fen());
        setLastMove({from: move.from, to: move.to});
        setStepState('solved');

        if (targetStep.opponentReplySan && typeof window !== 'undefined') {
          const replySan = targetStep.opponentReplySan;
          const nextFenSnapshot = chess.fen();
          clearReplyTimer();
          setIsWaitingReply(true);
          replyTimerRef.current = window.setTimeout(() => {
            replyTimerRef.current = null;
            try {
              const replyChess = new Chess(nextFenSnapshot);
              const reply = replyChess.move(replySan);
              if (reply) {
                setBoardFen(replyChess.fen());
                setLastMove({from: reply.from, to: reply.to});
              }
            } catch {
              // ignore invalid reply fallback
            } finally {
              setIsWaitingReply(false);
            }
          }, 380);
        }

        const isLastStep = targetIndex >= activeLesson.steps.length - 1;
        if (isLastStep) {
          setProgress((prev) =>
            markLearnLessonCompleted(prev, activeLesson.id, activeCourse?.id ?? null)
          );
        }
      } catch {
        // ignore invalid move attempts
      }
    },
    [
      activeStep,
      activeLesson,
      activeCourse?.id,
      isWaitingReply,
      stepState,
      canContinueDirectly,
      boardFen,
      stepIndex,
      clearReplyTimer,
    ]
  );

  const handleNextStepOrLesson = () => {
    if (!activeLesson || !activeCourse) return;
    if (stepIndex < activeLesson.steps.length - 1) {
      setStepIndex((prev) => prev + 1);
      return;
    }
    const idx = activeCourse.lessons.findIndex((l) => l.id === activeLesson.id);
    const nextLesson = activeCourse.lessons[idx + 1] ?? activeCourse.lessons[0];
    if (nextLesson) {
      selectLesson(nextLesson.id);
    }
  };

  const categoryTabs = useMemo(
    () => [
      {id: 'all' as CategoryFilter, label: 'Все курсы', count: publishedCourses.length},
      ...LEARN_CATEGORIES.map((cat) => ({
        id: cat.id as CategoryFilter,
        label: cat.label,
        count: publishedCourses.filter((c) => c.category === cat.id).length,
      })),
    ],
    [publishedCourses]
  );

  const isLastStepInLesson = activeLesson
    ? stepIndex >= activeLesson.steps.length - 1
    : true;
  const activeLessonIndex =
    activeCourse && activeLesson
      ? activeCourse.lessons.findIndex((l) => l.id === activeLesson.id)
      : -1;
  const hasNextLesson =
    activeCourse &&
    activeLessonIndex >= 0 &&
    activeLessonIndex < activeCourse.lessons.length - 1;

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <PageHeader
        title="Обучение"
        description="Учебные курсы и практические уроки из библиотеки клуба"
        icon={
          <span className="w-9 h-9 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent">
            <GraduationCap className="w-5 h-5" strokeWidth={1.9} />
          </span>
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Обучение'}]}
        action={
          totalLessonsCount > 0 ? (
            <div className="flex items-center gap-3 rounded-subcard bg-surface border border-border-subtle px-3 py-2">
              <div className="min-w-[130px]">
                <div className="flex items-center justify-between text-[11.5px] text-text-secondary mb-1">
                  <span>Пройдено уроков</span>
                  <span className="font-mono font-semibold text-text-primary tabular-nums">
                    {totalCompletedCount}/{totalLessonsCount}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all duration-300"
                    style={{width: `${completionPct}%`}}
                  />
                </div>
              </div>
            </div>
          ) : undefined
        }
      />

      {loadingCourses && publishedCourses.length === 0 ? (
        <Card padding="lg">
          <p className="text-[13.5px] text-text-muted">Загрузка курсов обучения...</p>
        </Card>
      ) : publishedCourses.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon={<GraduationCap className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title="Курсы обучения пока не добавлены"
            description={
              isAdmin
                ? 'Создайте первый учебный курс и добавьте в него уроки во вкладке «Курсы обучения» в Chessium CRM.'
                : 'Администратор скоро добавит учебные курсы и практические уроки.'
            }
            action={
              isAdmin ? (
                <Button variant="primary" size="sm" onClick={() => navigate('/admin')}>
                  Открыть CRM
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <Tabs
            items={categoryTabs}
            value={categoryFilter}
            onChange={setCategoryFilter}
            ariaLabel="Разделы курсов"
            variant="segmented"
            scrollableOnMobile
          />

          {filteredCourses.length === 0 ? (
            <Card padding="lg">
              <EmptyState
                compact
                icon={<BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                title="В этом разделе курсов пока нет"
                description="Выберите другой раздел или откройте вкладку «Все курсы»."
              />
            </Card>
          ) : (
            <div className="space-y-4">
              {/* Course Picker Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredCourses.map((course) => {
                  const isActive = activeCourse?.id === course.id;
                  const doneInCourse = course.lessons.filter((l) =>
                    completedSet.has(l.id)
                  ).length;
                  const catLabel = getLearnCategoryLabel(course.category);
                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => selectCourse(course)}
                      aria-current={isActive ? 'true' : undefined}
                      className={`text-left rounded-card border p-4 transition-colors cursor-pointer focus-ring ${
                        isActive
                          ? 'bg-accent-surface/55 border-border-accent'
                          : 'bg-surface border-border-subtle hover:bg-elevated/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h2
                          className={`text-[15px] font-semibold leading-snug ${
                            isActive ? 'text-accent-text' : 'text-text-primary'
                          }`}
                        >
                          {course.title}
                        </h2>
                        <span className="font-mono text-[12px] text-text-muted tabular-nums shrink-0">
                          {doneInCourse}/{course.lessons.length}
                        </span>
                      </div>
                      <div className="text-[12px] text-text-muted mt-1 flex flex-wrap items-center gap-1.5">
                        <span>{catLabel}</span>
                        {course.levelLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{course.levelLabel}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {course.lessons.length}{' '}
                          {course.lessons.length === 1
                            ? 'урок'
                            : course.lessons.length >= 2 && course.lessons.length <= 4
                              ? 'урока'
                              : 'уроков'}
                        </span>
                      </div>
                      {course.description && (
                        <p className="text-[12.5px] text-text-secondary mt-2 line-clamp-2 leading-relaxed">
                          {course.description}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active Course Lessons Workspace */}
              {activeCourse && (!activeLesson || !activeStep) ? (
                <Card padding="lg">
                  <EmptyState
                    compact
                    icon={<BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                    title={`В курсе «${activeCourse.title}» пока нет уроков`}
                    description={
                      isAdmin
                        ? 'Добавьте уроки в этот курс в разделе Chessium CRM.'
                        : 'Преподаватель скоро наполнит этот курс практическими уроками.'
                    }
                    action={
                      isAdmin ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate('/admin')}
                        >
                          Добавить уроки в CRM
                        </Button>
                      ) : undefined
                    }
                  />
                </Card>
              ) : (
                activeCourse &&
                activeLesson &&
                activeStep && (
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-4 items-start justify-center">
                    {/* Zone 1: Interactive Practice Board */}
                    <div className="w-full max-w-[560px] mx-auto lg:mx-0 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 px-1 text-[12.5px]">
                        <span className="text-text-secondary font-medium truncate">
                          {activeCourse.title} · {activeLesson.title}
                        </span>
                        <span className="font-mono text-[11.5px] text-text-muted tabular-nums shrink-0">
                          Шаг {stepIndex + 1} / {activeLesson.steps.length}
                        </span>
                      </div>

                      <ChessBoard
                        fen={boardFen}
                        orientation={activeLesson.orientation}
                        mode="puzzle"
                        disabled={isWaitingReply || (stepState === 'solved' && !canContinueDirectly)}
                        lastMove={lastMove}
                        hintArrows={showHint ? activeStep.hintArrows ?? null : null}
                        boardTheme={settings.boardTheme}
                        pieceSet={uiPrefs.pieceSet}
                        showCoordinates={uiPrefs.showCoordinates}
                        showLegalMoves={settings.showLegalMoves}
                        onMove={handleBoardMove}
                        ariaLabel={`Учебная доска: ${activeLesson.title}`}
                      />
                    </div>

                    {/* Zone 2: Controls, Explanation & Lessons inside Course */}
                    <div className="space-y-4 min-w-0">
                      <Card as="section" padding="lg" aria-label="Задание текущего урока" className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 text-[12px] text-text-muted">
                              <BookOpen className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                              <span>{getLearnCategoryLabel(activeCourse.category)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                Шаг {stepIndex + 1} из {activeLesson.steps.length}
                              </span>
                            </div>
                            <h2 className="text-[18px] font-semibold text-text-primary leading-snug">
                              {activeLesson.title}
                            </h2>
                          </div>

                          {completedSet.has(activeLesson.id) && (
                            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-success-text shrink-0">
                              <CheckCircle2 className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                              <span>Пройден</span>
                            </span>
                          )}
                        </div>

                        <p className="text-[13.5px] text-text-muted leading-relaxed">
                          {activeLesson.summary}
                        </p>

                        <div className="rounded-subcard bg-sidebar border border-border-subtle p-3.5 space-y-2">
                          <div className="text-[11.5px] font-medium uppercase tracking-wider text-text-muted">
                            Задание на доске
                          </div>
                          <p className="text-[14px] font-medium text-text-primary leading-relaxed">
                            {activeStep.instruction}
                          </p>
                        </div>

                        {showHint && (
                          <div
                            role="note"
                            className="rounded-subcard bg-warning/10 border border-warning/30 px-3.5 py-2.5 text-[13px] text-gold leading-relaxed"
                          >
                            {activeStep.hintText}
                          </div>
                        )}

                        {stepState === 'wrong' && wrongMoveLabel && (
                          <div
                            role="status"
                            className="rounded-subcard bg-danger/10 border border-danger/35 px-3.5 py-2.5 text-[13px] text-[#f4a4a4]"
                          >
                            Ход <span className="font-mono font-semibold">{wrongMoveLabel}</span> не решает задачу — попробуйте другой вариант или откройте подсказку.
                          </div>
                        )}

                        {stepState === 'solved' && (
                          <div
                            role="status"
                            className="rounded-subcard bg-success-surface border border-border-success px-3.5 py-3 space-y-1.5"
                          >
                            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-success-text">
                              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                              <span>Отличный ход!</span>
                            </div>
                            <p className="text-[13px] text-text-secondary leading-relaxed">
                              {activeStep.successNote}
                            </p>
                            {!isLastStepInLesson && (
                              <p className="text-[12px] text-success-text/90">
                                {canContinueDirectly
                                  ? 'Можете сделать следующий ход прямо на доске или нажать «Следующий шаг».'
                                  : 'Нажмите «Следующий шаг», чтобы перейти к новому заданию.'}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {stepState === 'solved' ? (
                            <Button
                              type="button"
                              variant="primary"
                              size="md"
                              onClick={handleNextStepOrLesson}
                              rightIcon={<ArrowRight className="w-4 h-4" strokeWidth={2} />}
                            >
                              {!isLastStepInLesson
                                ? 'Следующий шаг'
                                : hasNextLesson
                                  ? 'Следующий урок'
                                  : 'Повторить курс с начала'}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant={showHint ? 'secondary' : 'subtle'}
                              size="md"
                              onClick={() => setShowHint((prev) => !prev)}
                              leftIcon={<Lightbulb className="w-4 h-4" strokeWidth={1.85} />}
                            >
                              {showHint ? 'Скрыть подсказку' : 'Показать подсказку'}
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant="secondary"
                            size="md"
                            onClick={handleResetStep}
                            leftIcon={<RotateCcw className="w-4 h-4" strokeWidth={1.75} />}
                          >
                            Сбросить шаг
                          </Button>
                        </div>
                      </Card>

                      {/* Course Lessons Picker */}
                      <Card as="section" noPadding aria-label="Уроки курса" className="overflow-hidden">
                        <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-2">
                          <h3 className="text-[14.5px] font-semibold text-text-primary">
                            Уроки курса ({activeCourse.lessons.length})
                          </h3>
                          <span className="text-[12px] text-text-muted tabular-nums">
                            {
                              activeCourse.lessons.filter((l) =>
                                completedSet.has(l.id)
                              ).length
                            }{' '}
                            из {activeCourse.lessons.length} пройдено
                          </span>
                        </div>

                        <div className="divide-y divide-border-divider max-h-[340px] overflow-y-auto">
                          {activeCourse.lessons.map((lesson, idx) => {
                            const isActive = lesson.id === activeLesson.id;
                            const isDone = completedSet.has(lesson.id);
                            return (
                              <button
                                key={lesson.id}
                                type="button"
                                onClick={() => selectLesson(lesson.id)}
                                aria-current={isActive ? 'true' : undefined}
                                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer focus-ring ${
                                  isActive
                                    ? 'bg-accent-surface/65'
                                    : 'hover:bg-elevated/45'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`w-6 h-6 rounded-full text-[11.5px] font-mono font-semibold flex items-center justify-center shrink-0 ${
                                      isDone
                                        ? 'bg-success-surface text-success-text border border-border-success'
                                        : isActive
                                          ? 'bg-accent text-[#0C0D10]'
                                          : 'bg-sidebar text-text-muted border border-border-subtle'
                                    }`}
                                  >
                                    {isDone ? '✓' : idx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <div
                                      className={`text-[13.5px] font-medium truncate ${
                                        isActive ? 'text-accent-text' : 'text-text-primary'
                                      }`}
                                    >
                                      {lesson.title}
                                    </div>
                                    <div className="text-[11.5px] text-text-muted truncate tabular-nums">
                                      {lesson.steps.length}{' '}
                                      {lesson.steps.length === 1
                                        ? 'шаг'
                                        : lesson.steps.length >= 2 && lesson.steps.length <= 4
                                          ? 'шага'
                                          : 'шагов'}
                                    </div>
                                  </div>
                                </div>

                                {isActive && (
                                  <span className="text-[11.5px] font-medium text-accent-text shrink-0">
                                    Открыт
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </Card>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
