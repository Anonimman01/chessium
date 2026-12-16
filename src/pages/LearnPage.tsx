import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Info,
  Lightbulb,
  List,
  Play,
  RotateCcw,
  X,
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
type MobileLearnScreen = 'hub' | 'lesson';
type MobileHubView = 'courses' | 'course';

function formatRuCount(count: number, one: string, few: string, many: string): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} ${many}`;
  if (mod10 === 1) return `${count} ${one}`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} ${few}`;
  return `${count} ${many}`;
}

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

  // Mobile navigation states (< lg)
  const [mobileScreen, setMobileScreen] = useState<MobileLearnScreen>('hub');
  const [mobileHubView, setMobileHubView] = useState<MobileHubView>('courses');
  const [mobileLessonsSheetOpen, setMobileLessonsSheetOpen] = useState(false);
  const [mobileSummaryExpanded, setMobileSummaryExpanded] = useState(false);
  const [isBoardFlipped, setIsBoardFlipped] = useState(false);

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

  // Clamp step index & reset flip/summary when lesson changes
  useEffect(() => {
    skipStepSyncIdRef.current = null;
    setStepIndex(0);
    setIsBoardFlipped(false);
    setMobileSummaryExpanded(false);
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

  // Close mobile lessons sheet on Escape
  useEffect(() => {
    if (!mobileLessonsSheetOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileLessonsSheetOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileLessonsSheetOpen]);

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

  // Recommended next lesson across published courses (for mobile quick-resume CTA)
  const resumeTarget = useMemo(() => {
    if (activeCourse && activeLesson) {
      return {course: activeCourse, lesson: activeLesson};
    }
    for (const course of publishedCourses) {
      const nextUnfinished = course.lessons.find((l) => !completedSet.has(l.id));
      if (nextUnfinished) {
        return {course, lesson: nextUnfinished};
      }
      if (course.lessons[0]) {
        return {course, lesson: course.lessons[0]};
      }
    }
    return null;
  }, [activeCourse, activeLesson, publishedCourses, completedSet]);

  const scrollMobileTop = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'auto'});
    }
  }, []);

  const selectCourse = useCallback((course: LearnCourseRecord) => {
    setSelectedCourseId(course.id);
    const nextUnfinished = course.lessons.find((l) => !completedSet.has(l.id));
    const targetLesson = nextUnfinished ?? course.lessons[0] ?? null;
    setActiveLessonId(targetLesson?.id ?? null);
    setStepIndex(0);
    setProgress((prev) => {
      const updated: LearnProgressState = {
        ...prev,
        lastOpenedCourseId: course.id,
        lastOpenedLessonId: targetLesson?.id ?? prev.lastOpenedLessonId,
      };
      saveLearnProgress(updated);
      return updated;
    });
  }, [completedSet]);

  const selectLesson = useCallback(
    (lessonId: string, courseOverride?: LearnCourseRecord) => {
      const targetCourse = courseOverride ?? activeCourse;
      if (!targetCourse) return;
      const next = targetCourse.lessons.find((l) => l.id === lessonId);
      if (!next) return;
      if (courseOverride) {
        setSelectedCourseId(courseOverride.id);
      }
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
          lastOpenedCourseId: targetCourse.id,
          lastOpenedLessonId: next.id,
        };
        saveLearnProgress(updated);
        return updated;
      });
    },
    [activeCourse]
  );

  const handleOpenMobileCourse = (course: LearnCourseRecord) => {
    selectCourse(course);
    setMobileHubView('course');
    scrollMobileTop();
  };

  const handleOpenMobileLesson = (lessonId: string, courseOverride?: LearnCourseRecord) => {
    selectLesson(lessonId, courseOverride);
    setMobileLessonsSheetOpen(false);
    setMobileHubView('course');
    setMobileScreen('lesson');
    scrollMobileTop();
  };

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
        setMobileSummaryExpanded(false);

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

  const boardOrientation: 'w' | 'b' = activeLesson
    ? isBoardFlipped
      ? activeLesson.orientation === 'w'
        ? 'b'
        : 'w'
      : activeLesson.orientation
    : 'w';

  const sideToMove = useMemo<'w' | 'b'>(() => {
    const turnPart = boardFen.trim().split(/\s+/)[1];
    return turnPart === 'b' ? 'b' : 'w';
  }, [boardFen]);

  const activeCourseCompletedCount = useMemo(() => {
    if (!activeCourse) return 0;
    return activeCourse.lessons.filter((l) => completedSet.has(l.id)).length;
  }, [activeCourse, completedSet]);

  return (
    <div className="w-full">
      {/* =================================================================== */}
      {/* MOBILE & TABLET (< lg): Compact Hub + Zero-Scroll Lesson Viewport   */}
      {/* =================================================================== */}
      <div className="lg:hidden">
        {loadingCourses && publishedCourses.length === 0 ? (
          <div className="max-w-[480px] mx-auto pt-2">
            <Card padding="lg">
              <p className="text-[13.5px] text-text-muted">Загрузка курсов обучения...</p>
            </Card>
          </div>
        ) : publishedCourses.length === 0 ? (
          <div className="max-w-[480px] mx-auto pt-2 space-y-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-accent-text shrink-0" strokeWidth={1.85} aria-hidden="true" />
              <h1 className="text-[19px] font-bold tracking-tight text-text-primary">
                Обучение
              </h1>
            </div>
            <Card padding="lg">
              <EmptyState
                icon={<GraduationCap className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                title="Курсы обучения пока не добавлены"
                description={
                  isAdmin
                    ? 'Создайте первый учебный курс во вкладке «Курсы обучения» в Chessium CRM.'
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
          </div>
        ) : mobileScreen === 'hub' ? (
          /* -------------------- MOBILE SCREEN 1: COMPACT LEARN HUB -------------------- */
          <div className="max-w-[520px] mx-auto space-y-2.5 pb-3">
            {/* Compact Mobile Hub Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                {mobileHubView === 'course' && publishedCourses.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileHubView('courses');
                      scrollMobileTop();
                    }}
                    aria-label="Назад ко всем курсам"
                    className="w-9 h-9 rounded-control bg-surface border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 cursor-pointer focus-ring"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={2} />
                  </button>
                ) : (
                  <span className="w-8 h-8 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent shrink-0">
                    <GraduationCap className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                )}
                <h1 className="text-[18px] font-bold tracking-tight text-text-primary truncate leading-tight">
                  {mobileHubView === 'course' && publishedCourses.length > 1 && activeCourse
                    ? activeCourse.title
                    : 'Обучение'}
                </h1>
              </div>

              {totalLessonsCount > 0 && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control bg-surface border border-border-subtle text-[11.5px] font-mono tabular-nums shrink-0">
                  <span className="text-accent-text font-semibold">{completionPct}%</span>
                  <span className="text-text-muted">
                    {totalCompletedCount}/{totalLessonsCount}
                  </span>
                </div>
              )}
            </div>

            {publishedCourses.length === 1 && activeCourse ? (
              /* Single-course compact view: Continue CTA + Course Lessons directly visible */
              <div className="space-y-2.5">
                <div className="rounded-card border border-[#2a3f2f] bg-gradient-to-br from-[#18261b] via-surface to-surface p-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-accent-text font-medium flex items-center gap-1.5">
                        <span>{getLearnCategoryLabel(activeCourse.category)}</span>
                        {activeCourse.levelLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-text-muted font-normal">
                              {activeCourse.levelLabel}
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className="text-[15.5px] font-semibold text-text-primary leading-snug truncate">
                        {activeCourse.title}
                      </h2>
                    </div>
                    <span className="font-mono text-[11.5px] font-semibold text-text-secondary tabular-nums shrink-0">
                      {activeCourseCompletedCount}/{activeCourse.lessons.length}
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-valuenow={completionPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Прогресс по курсу"
                    className="h-1.5 w-full rounded-full bg-elevated overflow-hidden"
                  >
                    <div
                      className="h-full bg-accent transition-[width] duration-200"
                      style={{width: `${completionPct}%`}}
                    />
                  </div>

                  {resumeTarget && (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenMobileLesson(resumeTarget.lesson.id, resumeTarget.course)
                      }
                      className="w-full h-11 rounded-subcard bg-accent hover:bg-accent-hover text-[#0C0D10] px-3 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer focus-ring"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                        <div className="min-w-0 flex items-baseline gap-1.5">
                          <span className="text-[13.5px] font-semibold shrink-0">
                            {totalCompletedCount > 0 ? 'Продолжить:' : 'Начать:'}
                          </span>
                          <span className="text-[12.5px] text-[#0C0D10]/80 truncate">
                            {resumeTarget.lesson.title}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {activeCourse.lessons.length === 0 ? (
                  <Card padding="lg">
                    <EmptyState
                      compact
                      icon={<BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                      title="В курсе пока нет уроков"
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
                  <div className="rounded-card bg-surface border border-border-subtle overflow-hidden">
                    <div className="px-3 py-2 border-b border-border-divider flex items-center justify-between">
                      <span className="text-[12.5px] font-semibold text-text-primary">
                        Уроки курса
                      </span>
                      <span className="text-[11.5px] text-text-muted tabular-nums">
                        {formatRuCount(activeCourse.lessons.length, 'урок', 'урока', 'уроков')}
                      </span>
                    </div>

                    <div className="divide-y divide-border-divider">
                      {activeCourse.lessons.map((lesson, idx) => {
                        const isDone = completedSet.has(lesson.id);
                        const isCurrent = activeLesson?.id === lesson.id;
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => handleOpenMobileLesson(lesson.id)}
                            className={`w-full min-h-[54px] px-3 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer focus-ring ${
                              isCurrent ? 'bg-accent-surface/45' : 'hover:bg-elevated/45'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-full text-[11.5px] font-mono font-semibold flex items-center justify-center shrink-0 ${
                                  isDone
                                    ? 'bg-success-surface text-success-text border border-border-success'
                                    : isCurrent
                                      ? 'bg-accent text-[#0C0D10]'
                                      : 'bg-sidebar text-text-muted border border-border-subtle'
                                }`}
                              >
                                {isDone ? (
                                  <Check className="w-3.5 h-3.5" strokeWidth={2.3} />
                                ) : (
                                  idx + 1
                                )}
                              </span>

                              <div className="min-w-0">
                                <div
                                  className={`text-[13.5px] font-medium leading-snug truncate ${
                                    isCurrent ? 'text-accent-text' : 'text-text-primary'
                                  }`}
                                >
                                  {lesson.title}
                                </div>
                                <div className="text-[11px] text-text-muted flex items-center gap-1.5 tabular-nums">
                                  <span>
                                    {formatRuCount(lesson.steps.length, 'шаг', 'шага', 'шагов')}
                                  </span>
                                  {isDone && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-success-text font-medium">Пройден</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <ChevronRight
                              className="w-4 h-4 text-text-muted shrink-0"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : mobileHubView === 'courses' ? (
              <>
                {/* Compact Quick Continue CTA */}
                {resumeTarget && (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenMobileLesson(resumeTarget.lesson.id, resumeTarget.course)
                    }
                    className="w-full h-11 rounded-card bg-accent hover:bg-accent-hover text-[#0C0D10] px-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-ring"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                      <div className="min-w-0 flex items-baseline gap-1.5">
                        <span className="text-[13.5px] font-semibold shrink-0">
                          {totalCompletedCount > 0 ? 'Продолжить:' : 'Начать:'}
                        </span>
                        <span className="text-[12.5px] text-[#0C0D10]/80 truncate">
                          {resumeTarget.lesson.title}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  </button>
                )}

                {/* Compact Category Filter Bar */}
                <div
                  role="tablist"
                  aria-label="Разделы курсов"
                  className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {categoryTabs
                    .filter((cat) => cat.id === 'all' || cat.count > 0)
                    .map((cat) => {
                      const active = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setCategoryFilter(cat.id)}
                          className={`h-8 px-3 rounded-control text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors cursor-pointer focus-ring ${
                            active
                              ? 'bg-accent-surface border-border-accent text-accent-text'
                              : 'bg-surface border-border-subtle text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          <span>{cat.id === 'all' ? 'Все' : cat.label}</span>
                          <span className="font-mono text-[10.5px] tabular-nums opacity-75">
                            {cat.count}
                          </span>
                        </button>
                      );
                    })}
                </div>

                {/* Compact Courses List */}
                {filteredCourses.length === 0 ? (
                  <Card padding="lg">
                    <EmptyState
                      compact
                      icon={<BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                      title="В этом разделе курсов пока нет"
                      description="Выберите другой раздел или откройте вкладку «Все»."
                    />
                  </Card>
                ) : (
                  <div className="space-y-2">
                    {filteredCourses.map((course) => {
                      const doneInCourse = course.lessons.filter((l) =>
                        completedSet.has(l.id)
                      ).length;
                      const totalInCourse = course.lessons.length;
                      const coursePct =
                        totalInCourse > 0
                          ? Math.round((doneInCourse / totalInCourse) * 100)
                          : 0;
                      const isActive = activeCourse?.id === course.id;
                      const isFinished = totalInCourse > 0 && doneInCourse === totalInCourse;

                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => handleOpenMobileCourse(course)}
                          className={`w-full text-left rounded-card border p-3 space-y-2 transition-colors cursor-pointer focus-ring ${
                            isActive
                              ? 'bg-surface border-border-accent'
                              : 'bg-surface border-border-subtle hover:border-border-strong'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[11px] text-text-muted flex flex-wrap items-center gap-1.5">
                                <span className="text-accent-text font-medium">
                                  {getLearnCategoryLabel(course.category)}
                                </span>
                                {course.levelLabel && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{course.levelLabel}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {formatRuCount(totalInCourse, 'урок', 'урока', 'уроков')}
                                </span>
                              </div>
                              <h2 className="text-[14.5px] font-semibold text-text-primary leading-snug">
                                {course.title}
                              </h2>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 pt-0.5">
                              <span
                                className={`font-mono text-[11.5px] font-semibold tabular-nums ${
                                  isFinished ? 'text-success-text' : 'text-text-secondary'
                                }`}
                              >
                                {doneInCourse}/{totalInCourse}
                              </span>
                              <ChevronRight
                                className="w-4 h-4 text-text-muted"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                            </div>
                          </div>

                          <div className="h-1 w-full rounded-full bg-elevated overflow-hidden">
                            <div
                              className={`h-full transition-[width] duration-200 ${
                                isFinished ? 'bg-success' : 'bg-accent'
                              }`}
                              style={{width: `${coursePct}%`}}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              /* -------------------- MOBILE HUB: SINGLE COURSE LESSONS -------------------- */
              activeCourse && (
                <div className="space-y-2.5">
                  <div className="rounded-card bg-surface border border-border-subtle p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-text-muted">Прогресс по курсу</span>
                      <span className="font-mono font-semibold text-text-primary tabular-nums">
                        {activeCourseCompletedCount} / {activeCourse.lessons.length}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                      <div
                        className="h-full bg-accent transition-[width] duration-200"
                        style={{
                          width: `${
                            activeCourse.lessons.length > 0
                              ? Math.round(
                                  (activeCourseCompletedCount /
                                    activeCourse.lessons.length) *
                                    100
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                    {activeLesson && (
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        fullWidth
                        onClick={() => handleOpenMobileLesson(activeLesson.id)}
                        leftIcon={<Play className="w-4 h-4 fill-current" />}
                      >
                        {activeCourseCompletedCount > 0
                          ? 'Продолжить обучение'
                          : 'Начать первый урок'}
                      </Button>
                    )}
                  </div>

                  {activeCourse.lessons.length === 0 ? (
                    <Card padding="lg">
                      <EmptyState
                        compact
                        icon={<BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                        title="В курсе пока нет уроков"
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
                    <div className="rounded-card bg-surface border border-border-subtle overflow-hidden">
                      <div className="divide-y divide-border-divider">
                        {activeCourse.lessons.map((lesson, idx) => {
                          const isDone = completedSet.has(lesson.id);
                          const isCurrent = activeLesson?.id === lesson.id;
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => handleOpenMobileLesson(lesson.id)}
                              className={`w-full min-h-[54px] px-3 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer focus-ring ${
                                isCurrent ? 'bg-accent-surface/45' : 'hover:bg-elevated/45'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-7 h-7 rounded-full text-[11.5px] font-mono font-semibold flex items-center justify-center shrink-0 ${
                                    isDone
                                      ? 'bg-success-surface text-success-text border border-border-success'
                                      : isCurrent
                                        ? 'bg-accent text-[#0C0D10]'
                                        : 'bg-sidebar text-text-muted border border-border-subtle'
                                  }`}
                                >
                                  {isDone ? (
                                    <Check className="w-3.5 h-3.5" strokeWidth={2.3} />
                                  ) : (
                                    idx + 1
                                  )}
                                </span>

                                <div className="min-w-0">
                                  <div
                                    className={`text-[13.5px] font-medium leading-snug truncate ${
                                      isCurrent ? 'text-accent-text' : 'text-text-primary'
                                    }`}
                                  >
                                    {lesson.title}
                                  </div>
                                  <div className="text-[11px] text-text-muted flex items-center gap-1.5 tabular-nums">
                                    <span>
                                      {formatRuCount(lesson.steps.length, 'шаг', 'шага', 'шагов')}
                                    </span>
                                    {isDone && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-success-text font-medium">
                                          Пройден
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <ChevronRight
                                className="w-4 h-4 text-text-muted shrink-0"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        ) : (
          /* -------------------- MOBILE SCREEN 2: FULL-VIEWPORT FOCUSED LESSON -------------------- */
          <div className="fixed inset-0 z-[45] bg-canvas pt-[env(safe-area-inset-top)] flex flex-col overflow-hidden md:static md:inset-auto md:z-auto md:bg-transparent md:pt-0 md:h-[calc(100dvh-92px)] md:max-w-[540px] md:mx-auto">
            {/* Minimal Single Top Bar (Chess.com style: Back | Title | Flip + List) */}
            <header className="shrink-0 h-11 px-2 flex items-center justify-between gap-2 border-b border-border-divider/80">
              <button
                type="button"
                onClick={() => {
                  setMobileScreen('hub');
                  setMobileHubView(publishedCourses.length <= 1 ? 'courses' : 'course');
                  scrollMobileTop();
                }}
                aria-label="Назад к списку уроков"
                className="w-9 h-9 rounded-control text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center justify-center shrink-0 cursor-pointer focus-ring"
              >
                <ArrowLeft className="w-5 h-5" strokeWidth={2} />
              </button>

              <div className="min-w-0 flex-1 text-center">
                <h1 className="text-[14.5px] font-semibold text-text-primary truncate leading-tight">
                  {activeLesson?.title ?? 'Урок'}
                </h1>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsBoardFlipped((prev) => !prev)}
                  aria-label="Перевернуть доску"
                  title="Перевернуть доску"
                  className="w-9 h-9 rounded-control text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center justify-center cursor-pointer focus-ring"
                >
                  <ArrowUpDown className="w-4 h-4" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileLessonsSheetOpen(true)}
                  aria-label="Уроки курса"
                  title="Уроки курса"
                  className="w-9 h-9 rounded-control text-text-secondary hover:text-text-primary hover:bg-elevated flex items-center justify-center cursor-pointer focus-ring"
                >
                  <List className="w-4 h-4" strokeWidth={1.85} />
                </button>
              </div>
            </header>

            {activeCourse && activeLesson && activeStep ? (
              <>
                {/* Coach / Task Prompt Bubble Directly Above Board (updates in-place for hint/wrong/solved) */}
                <div className="shrink-0 px-2.5 pt-2 pb-1.5">
                  <div
                    role={stepState === 'solved' || stepState === 'wrong' ? 'status' : undefined}
                    className={`rounded-subcard border px-3 py-2 transition-colors ${
                      mobileSummaryExpanded && activeLesson.summary
                        ? 'bg-surface border-border-strong'
                        : stepState === 'solved'
                          ? 'bg-success-surface border-border-success'
                          : stepState === 'wrong' && wrongMoveLabel
                            ? 'bg-danger/10 border-danger/35'
                            : showHint
                              ? 'bg-warning/10 border-warning/30'
                              : 'bg-surface border-border-subtle'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      {mobileSummaryExpanded && activeLesson.summary ? (
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent-text">
                          <BookOpen className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                          <span>Теория урока</span>
                        </span>
                      ) : stepState === 'solved' ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-success-text">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} aria-hidden="true" />
                          <span>Отличный ход!</span>
                        </span>
                      ) : stepState === 'wrong' && wrongMoveLabel ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#f4a4a4]">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                          <span>
                            Ход <span className="font-mono">{wrongMoveLabel}</span> не подходит
                          </span>
                        </span>
                      ) : showHint ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-gold">
                          <Lightbulb className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                          <span>Подсказка</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-text-secondary">
                          <span
                            aria-hidden="true"
                            className={`w-2.5 h-2.5 rounded-[2px] border shrink-0 ${
                              sideToMove === 'w'
                                ? 'bg-[#f0f2f5] border-[#cbd5e1]'
                                : 'bg-[#2a2d35] border-[#4b5263]'
                            }`}
                          />
                          <span>{sideToMove === 'w' ? 'Ход белых' : 'Ход чёрных'}</span>
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 shrink-0">
                        {completedSet.has(activeLesson.id) &&
                          stepState !== 'solved' &&
                          !mobileSummaryExpanded && (
                            <span className="text-[11px] font-medium text-success-text">
                              Пройден ✓
                            </span>
                          )}
                        {activeLesson.summary && (
                          <button
                            type="button"
                            onClick={() => setMobileSummaryExpanded((prev) => !prev)}
                            aria-expanded={mobileSummaryExpanded}
                            aria-label={mobileSummaryExpanded ? 'Скрыть теорию' : 'Теория урока'}
                            className={`w-6 h-6 rounded-control flex items-center justify-center transition-colors cursor-pointer focus-ring ${
                              mobileSummaryExpanded
                                ? 'bg-accent-surface text-accent-text'
                                : 'text-text-muted hover:text-text-primary'
                            }`}
                          >
                            {mobileSummaryExpanded ? (
                              <X className="w-3.5 h-3.5" strokeWidth={2} />
                            ) : (
                              <Info className="w-3.5 h-3.5" strokeWidth={1.85} />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-[66px] overflow-y-auto pr-0.5">
                      {mobileSummaryExpanded && activeLesson.summary ? (
                        <p className="text-[12.5px] text-text-secondary leading-snug">
                          {activeLesson.summary}
                        </p>
                      ) : stepState === 'solved' ? (
                        <p className="text-[12.5px] text-text-secondary leading-snug">
                          {activeStep.successNote}
                        </p>
                      ) : stepState === 'wrong' && wrongMoveLabel ? (
                        <p className="text-[12.5px] text-[#f4a4a4]/95 leading-snug">
                          {showHint
                            ? activeStep.hintText
                            : 'Попробуйте другой ход или нажмите «Подсказка».'}
                        </p>
                      ) : showHint ? (
                        <p className="text-[12.5px] text-gold leading-snug">
                          {activeStep.hintText}
                        </p>
                      ) : (
                        <p className="text-[13px] font-medium text-text-primary leading-snug">
                          {activeStep.instruction}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Centered Square Chessboard Sized to Fit Viewport Without Vertical Scroll */}
                <div className="flex-1 min-h-0 flex items-center justify-center px-1.5">
                  <div className="w-full max-w-[min(calc(100vw-12px),500px,calc(100dvh-235px))] md:max-w-[min(500px,calc(100dvh-310px))] min-w-[210px] aspect-square">
                    <ChessBoard
                      fen={boardFen}
                      orientation={boardOrientation}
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
                </div>

                {/* Step Progress Directly Below Board */}
                <div className="shrink-0 px-3 pt-1.5 pb-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-text-primary tabular-nums">
                      Задание {stepIndex + 1} из {activeLesson.steps.length}
                    </span>
                    <span className="text-[11.5px] text-text-muted truncate">
                      {activeCourse.title}
                    </span>
                  </div>

                  {activeLesson.steps.length > 1 && (
                    <div
                      role="progressbar"
                      aria-valuenow={stepIndex + 1}
                      aria-valuemin={1}
                      aria-valuemax={activeLesson.steps.length}
                      aria-label="Прогресс по шагам урока"
                      className="grid gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${activeLesson.steps.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {activeLesson.steps.map((s, idx) => {
                        const isCurrent = idx === stepIndex;
                        const isPassed = idx < stepIndex || (isCurrent && stepState === 'solved');
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setStepIndex(idx)}
                            aria-label={`Перейти к шагу ${idx + 1}`}
                            className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                              isPassed
                                ? 'bg-accent'
                                : isCurrent
                                  ? 'bg-accent/55'
                                  : 'bg-elevated'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Docked Bottom Action Bar */}
                <div className="shrink-0 border-t border-border-divider bg-sidebar/95 px-3 pt-2 pb-[calc(10px+env(safe-area-inset-bottom))] md:pb-2 md:rounded-b-card flex items-center gap-2">
                  {stepState === 'solved' ? (
                    <>
                      <button
                        type="button"
                        onClick={handleResetStep}
                        aria-label="Сбросить шаг"
                        title="Сбросить шаг"
                        className="w-11 h-11 rounded-control bg-surface hover:bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-ring"
                      >
                        <RotateCcw className="w-[18px] h-[18px]" strokeWidth={1.9} />
                      </button>
                      <Button
                        type="button"
                        variant="primary"
                        size="lg"
                        fullWidth
                        onClick={handleNextStepOrLesson}
                        rightIcon={<ArrowRight className="w-4 h-4" strokeWidth={2} />}
                        className="h-11"
                      >
                        {!isLastStepInLesson
                          ? 'Следующий шаг'
                          : hasNextLesson
                            ? 'Следующий урок'
                            : 'Повторить курс'}
                      </Button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSummaryExpanded(false);
                          setShowHint((prev) => !prev);
                        }}
                        className={`flex-1 h-11 px-3 rounded-control border text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-ring whitespace-nowrap ${
                          showHint
                            ? 'bg-warning/15 border-warning/40 text-gold'
                            : 'bg-surface hover:bg-elevated border-border-subtle text-gold'
                        }`}
                      >
                        <Lightbulb className="w-4 h-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                        <span>{showHint ? 'Скрыть подсказку' : 'Подсказка'}</span>
                      </button>

                      {activeLesson.steps.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                            disabled={stepIndex <= 0}
                            aria-label="Предыдущий шаг"
                            title="Предыдущий шаг"
                            className="w-11 h-11 rounded-control bg-surface hover:bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-ring"
                          >
                            <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={1.9} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStepIndex((prev) =>
                                Math.min(activeLesson.steps.length - 1, prev + 1)
                              )
                            }
                            disabled={stepIndex >= activeLesson.steps.length - 1}
                            aria-label="Следующий шаг"
                            title="Следующий шаг"
                            className="w-11 h-11 rounded-control bg-surface hover:bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-ring"
                          >
                            <ChevronRight className="w-[18px] h-[18px]" strokeWidth={1.9} />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={handleResetStep}
                        aria-label="Сбросить шаг"
                        title="Сбросить шаг"
                        className="w-11 h-11 rounded-control bg-surface hover:bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-ring"
                      >
                        <RotateCcw className="w-[18px] h-[18px]" strokeWidth={1.9} />
                      </button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="p-4">
                <Card padding="lg">
                  <EmptyState
                    compact
                    icon={<BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                    title="Урок не выбран"
                    description="Вернитесь к списку курсов и выберите урок для практики."
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setMobileScreen('hub');
                          setMobileHubView('courses');
                        }}
                      >
                        К списку курсов
                      </Button>
                    }
                  />
                </Card>
              </div>
            )}

            {/* Mobile Course Lessons Bottom Sheet */}
            {mobileLessonsSheetOpen && activeCourse && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Уроки курса"
                className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
              >
                <div
                  aria-hidden="true"
                  onClick={() => setMobileLessonsSheetOpen(false)}
                  className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
                />

                <div className="relative z-10 rounded-t-[20px] bg-surface border-t border-border-strong max-h-[78dvh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]">
                  <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                    <span className="w-10 h-1 rounded-full bg-border-strong" aria-hidden="true" />
                  </div>

                  <div className="px-4 py-2.5 border-b border-border-divider flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold text-text-primary truncate">
                        {activeCourse.title}
                      </div>
                      <div className="text-[11.5px] text-text-muted tabular-nums">
                        {activeCourseCompletedCount} из {activeCourse.lessons.length} пройдено
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileLessonsSheetOpen(false)}
                      aria-label="Закрыть список уроков"
                      className="w-9 h-9 rounded-control bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center shrink-0 cursor-pointer focus-ring"
                    >
                      <X className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>

                  <div className="overflow-y-auto divide-y divide-border-divider">
                    {activeCourse.lessons.map((lesson, idx) => {
                      const isActive = activeLesson?.id === lesson.id;
                      const isDone = completedSet.has(lesson.id);
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => handleOpenMobileLesson(lesson.id)}
                          aria-current={isActive ? 'true' : undefined}
                          className={`w-full min-h-[56px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer focus-ring ${
                            isActive ? 'bg-accent-surface/65' : 'hover:bg-elevated/45'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-full text-[11.5px] font-mono font-semibold flex items-center justify-center shrink-0 ${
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
                              <div className="text-[11.5px] text-text-muted tabular-nums">
                                {formatRuCount(lesson.steps.length, 'шаг', 'шага', 'шагов')}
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

                  <div className="p-3 border-t border-border-divider bg-sidebar/50 shrink-0">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      fullWidth
                      onClick={() => {
                        setMobileLessonsSheetOpen(false);
                        setMobileScreen('hub');
                        setMobileHubView('courses');
                        scrollMobileTop();
                      }}
                    >
                      Все курсы
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* DESKTOP (>= lg): Preserved 2-Column Workspace Layout                */}
      {/* =================================================================== */}
      <div className="hidden lg:block space-y-5">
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
                            {formatRuCount(course.lessons.length, 'урок', 'урока', 'уроков')}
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
                          orientation={boardOrientation}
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
                              {activeCourseCompletedCount} из {activeCourse.lessons.length} пройдено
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
                                        {formatRuCount(lesson.steps.length, 'шаг', 'шага', 'шагов')}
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
    </div>
  );
};
