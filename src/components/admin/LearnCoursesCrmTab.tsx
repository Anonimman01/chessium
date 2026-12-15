import React, {useCallback, useMemo, useRef, useState} from 'react';
import {Chess} from 'chess.js';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CloudUpload,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  FlipVertical2,
  GraduationCap,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  BoardOrientation,
  LEARN_CATEGORIES,
  LearnCategoryId,
  LearnCourseRecord,
  LearnLesson,
  LearnStepInput,
  computeNextLearnStepFen,
  deleteLearnCourse,
  deleteLessonFromCourse,
  getLearnCategoryLabel,
  moveLessonInCourse,
  parseAlternativeMovesInput,
  parseImportedLearnCoursesJson,
  toggleLearnCoursePublished,
  upsertLearnCourse,
  upsertLessonInCourse,
  validateFenString,
} from '../../chess';
import {ChessBoard, ChessMovePayload} from '../chess';
import {Badge, Button, Card, EmptyState, Input, Select} from '../ui';
import {useChessiumSettings, useUiPreferences} from '../../hooks';
import type {AiCourseDraft, AiLessonDraft} from '../../lib/crmAiClient';
import {CrmCourseAiPanel} from './CrmCourseAiPanel';

const STANDARD_FEN = new Chess().fen();

interface EditableStepDraft extends LearnStepInput {
  id: string;
  expectedMovesText: string;
}

function createEmptyStepDraft(initialFen: string = STANDARD_FEN): EditableStepDraft {
  return {
    id: `step_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    fen: initialFen,
    instruction: '',
    hintText: '',
    hintArrows: [],
    expectedMoves: [],
    expectedMovesText: '',
    opponentReplySan: '',
    successNote: '',
  };
}

interface LearnCoursesCrmTabProps {
  courses: LearnCourseRecord[];
  creatorId?: string | null;
  isCloudEnabled?: boolean;
  isSyncingCourses?: boolean;
  coursesCloudMissingTable?: boolean;
  coursesCloudError?: string | null;
  onCoursesChange: (next: LearnCourseRecord[]) => void;
  onPersistCourseToCloud?: (course: LearnCourseRecord) => Promise<boolean>;
  onDeleteCourseFromCloud?: (courseId: string) => Promise<boolean>;
  onSyncLocalCoursesNow?: () => Promise<void>;
  onImportCourses?: (imported: LearnCourseRecord[]) => Promise<void>;
  onNotice: (message: string | null) => void;
  onError: (message: string | null) => void;
}

export const LearnCoursesCrmTab: React.FC<LearnCoursesCrmTabProps> = ({
  courses,
  creatorId,
  isCloudEnabled = false,
  isSyncingCourses = false,
  coursesCloudMissingTable = false,
  coursesCloudError = null,
  onCoursesChange,
  onPersistCourseToCloud,
  onDeleteCourseFromCloud,
  onSyncLocalCoursesNow,
  onImportCourses,
  onNotice,
  onError,
}) => {
  const {settings} = useChessiumSettings();
  const {uiPrefs} = useUiPreferences();

  // Course form state
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseCategory, setCourseCategory] = useState<LearnCategoryId>('tactics');
  const [courseLevel, setCourseLevel] = useState('Начальный');
  const [courseDescription, setCourseDescription] = useState('');
  const [coursePublished, setCoursePublished] = useState(true);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);

  // Selected course for lesson management
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(
    () => courses[0]?.id ?? null
  );

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null,
    [courses, selectedCourseId]
  );

  // Lesson builder state
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonOrientation, setLessonOrientation] = useState<BoardOrientation>('w');
  const [steps, setSteps] = useState<EditableStepDraft[]>(() => [
    createEmptyStepDraft(STANDARD_FEN),
  ]);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [fenDraftInput, setFenDraftInput] = useState(STANDARD_FEN);
  const [recordMode, setRecordMode] = useState<'expected' | 'reply'>('expected');
  const [confirmDeleteLessonId, setConfirmDeleteLessonId] = useState<string | null>(null);
  const [isSavingCourse, setIsSavingCourse] = useState(false);
  const [isSavingLesson, setIsSavingLesson] = useState(false);
  const lessonBuilderRef = useRef<HTMLDivElement>(null);
  const importCoursesInputRef = useRef<HTMLInputElement>(null);

  const currentStep = steps[activeStepIdx] ?? steps[0];

  const scrollToLessonBuilder = useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        lessonBuilderRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
      });
    });
  }, []);

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseTitle('');
    setCourseCategory('tactics');
    setCourseLevel('Начальный');
    setCourseDescription('');
    setCoursePublished(true);
  };

  const resetLessonForm = useCallback((defaultFen: string = STANDARD_FEN) => {
    const freshStep = createEmptyStepDraft(defaultFen);
    setEditingLessonId(null);
    setLessonTitle('');
    setLessonSummary('');
    setLessonOrientation('w');
    setSteps([freshStep]);
    setActiveStepIdx(0);
    setFenDraftInput(freshStep.fen);
    setRecordMode('expected');
  }, []);

  const handleSaveCourse = async (event: React.FormEvent) => {
    event.preventDefault();
    onError(null);
    onNotice(null);

    const res = upsertLearnCourse({
      id: editingCourseId ?? undefined,
      title: courseTitle,
      description: courseDescription,
      category: courseCategory,
      levelLabel: courseLevel,
      isPublished: coursePublished,
      createdBy: creatorId ?? null,
    });

    if (!res.ok) {
      onError(res.error);
      return;
    }

    onCoursesChange(res.courses);
    setSelectedCourseId(res.course.id);

    if (onPersistCourseToCloud) {
      setIsSavingCourse(true);
      const ok = await onPersistCourseToCloud(res.course);
      setIsSavingCourse(false);
      if (!ok) return;
    }

    onNotice(
      editingCourseId
        ? `Курс «${res.course.title}» обновлён${isCloudEnabled ? ' и синхронизирован в облако' : ''}.`
        : `Курс «${res.course.title}» создан${isCloudEnabled ? ' и сохранён в облаке' : ''}. Теперь добавьте уроки внутрь курса.`
    );
    resetCourseForm();
  };

  const handleStartEditCourse = (course: LearnCourseRecord) => {
    onError(null);
    onNotice(null);
    setEditingCourseId(course.id);
    setCourseTitle(course.title);
    setCourseCategory(course.category);
    setCourseLevel(course.levelLabel || '');
    setCourseDescription(course.description);
    setCoursePublished(course.isPublished);
    setSelectedCourseId(course.id);
  };

  const handleTogglePublishCourse = async (course: LearnCourseRecord) => {
    onError(null);
    const updated = toggleLearnCoursePublished(course.id);
    onCoursesChange(updated);
    const target = updated.find((c) => c.id === course.id);
    if (target && onPersistCourseToCloud) {
      const ok = await onPersistCourseToCloud(target);
      if (!ok) return;
    }
    onNotice(
      course.isPublished
        ? `Курс «${course.title}» скрыт в черновики.`
        : `Курс «${course.title}» опубликован в разделе «Обучение».`
    );
  };

  const handleDeleteCourse = async (courseId: string) => {
    onError(null);
    setConfirmDeleteCourseId(null);
    const updated = deleteLearnCourse(courseId);
    onCoursesChange(updated);
    if (selectedCourseId === courseId) {
      setSelectedCourseId(updated[0]?.id ?? null);
      resetLessonForm();
    }
    if (editingCourseId === courseId) {
      resetCourseForm();
    }
    if (onDeleteCourseFromCloud) {
      const ok = await onDeleteCourseFromCloud(courseId);
      if (!ok) return;
    }
    onNotice('Курс удалён.');
  };

  const updateCurrentStep = useCallback(
    (updater: (step: EditableStepDraft) => EditableStepDraft) => {
      setSteps((prev) =>
        prev.map((s, idx) => (idx === activeStepIdx ? updater(s) : s))
      );
    },
    [activeStepIdx]
  );

  // Position displayed on builder chessboard
  const builderBoardInfo = useMemo(() => {
    if (!currentStep) {
      return {
        fen: STANDARD_FEN,
        lastMove: null as {from: string; to: string} | null,
        hintArrow: null as {from: string; to: string; color?: string}[] | null,
        canRecordReply: false,
        sideToMove: 'w' as 'w' | 'b',
      };
    }

    try {
      const baseChess = new Chess(currentStep.fen);
      const firstExpected = currentStep.expectedMoves[0];
      const legalMoves = baseChess.moves({verbose: true});
      const expectedVerbose = firstExpected
        ? legalMoves.find(
            (m) =>
              m.san === firstExpected ||
              `${m.from}${m.to}${m.promotion ?? ''}` === firstExpected
          ) ?? null
        : null;

      if (recordMode === 'reply' && expectedVerbose) {
        const afterPlayer = new Chess(currentStep.fen);
        const mv = afterPlayer.move(expectedVerbose.san);
        const replySan = (currentStep.opponentReplySan ?? '').trim();
        let lastMove: {from: string; to: string} | null = mv
          ? {from: mv.from, to: mv.to}
          : null;

        if (replySan) {
          try {
            const replyChess = new Chess(afterPlayer.fen());
            const replyMv = replyChess.move(replySan);
            if (replyMv) {
              return {
                fen: replyChess.fen(),
                lastMove: {from: replyMv.from, to: replyMv.to},
                hintArrow: null,
                canRecordReply: true,
                sideToMove: replyChess.turn(),
              };
            }
          } catch {
            // keep position before reply
          }
        }

        return {
          fen: afterPlayer.fen(),
          lastMove,
          hintArrow: null,
          canRecordReply: true,
          sideToMove: afterPlayer.turn(),
        };
      }

      return {
        fen: baseChess.fen(),
        lastMove: null,
        hintArrow: expectedVerbose
          ? [{from: expectedVerbose.from, to: expectedVerbose.to, color: '#66B85A'}]
          : null,
        canRecordReply: Boolean(expectedVerbose),
        sideToMove: baseChess.turn(),
      };
    } catch {
      return {
        fen: STANDARD_FEN,
        lastMove: null,
        hintArrow: null,
        canRecordReply: false,
        sideToMove: 'w' as 'w' | 'b',
      };
    }
  }, [currentStep, recordMode]);

  const handleApplyStepFen = (targetFen: string) => {
    onError(null);
    const trimmed = targetFen.trim();
    const check = validateFenString(trimmed);
    if (!check.valid) {
      onError(check.error ?? 'Некорректный формат FEN-позиции.');
      return;
    }
    const normalizedFen = new Chess(trimmed).fen();
    setFenDraftInput(normalizedFen);
    setRecordMode('expected');
    updateCurrentStep((step) => ({
      ...step,
      fen: normalizedFen,
      expectedMoves: [],
      expectedMovesText: '',
      opponentReplySan: '',
      hintArrows: [],
    }));
  };

  const handleBuilderBoardMove = useCallback(
    (payload: ChessMovePayload) => {
      if (!currentStep) return;
      onError(null);
      try {
        if (recordMode === 'expected') {
          const chess = new Chess(currentStep.fen);
          const mv = chess.move({
            from: payload.from,
            to: payload.to,
            promotion: payload.promotion,
          });
          if (!mv) return;
          updateCurrentStep((step) => ({
            ...step,
            expectedMoves: [mv.san],
            expectedMovesText: mv.san,
            hintArrows: [{from: mv.from, to: mv.to, color: '#66B85A'}],
          }));
          return;
        }

        // Recording opponent reply after primary expected move
        const firstExpected = currentStep.expectedMoves[0];
        if (!firstExpected) return;
        const afterPlayer = new Chess(currentStep.fen);
        const playerMv = afterPlayer.move(firstExpected);
        if (!playerMv) return;
        const replyMv = afterPlayer.move({
          from: payload.from,
          to: payload.to,
          promotion: payload.promotion,
        });
        if (!replyMv) return;
        updateCurrentStep((step) => ({
          ...step,
          opponentReplySan: replyMv.san,
        }));
      } catch {
        // ignore illegal drag
      }
    },
    [currentStep, recordMode, onError, updateCurrentStep]
  );

  const handleSelectStepIndex = (idx: number) => {
    const target = steps[idx];
    if (!target) return;
    setActiveStepIdx(idx);
    setFenDraftInput(target.fen);
    setRecordMode('expected');
  };

  const handleAddStep = () => {
    onError(null);
    const lastStep = steps[steps.length - 1];
    const computedFen =
      lastStep && lastStep.expectedMoves.length > 0
        ? computeNextLearnStepFen({
            fen: lastStep.fen,
            expectedMoves: lastStep.expectedMoves,
            opponentReplySan: lastStep.opponentReplySan,
          })
        : null;
    const nextFen = computedFen ?? lastStep?.fen ?? STANDARD_FEN;
    const nextDraft = createEmptyStepDraft(nextFen);
    setSteps((prev) => [...prev, nextDraft]);
    setActiveStepIdx(steps.length);
    setFenDraftInput(nextFen);
    setRecordMode('expected');
  };

  const handleRemoveCurrentStep = () => {
    if (steps.length <= 1) return;
    const nextSteps = steps.filter((_, idx) => idx !== activeStepIdx);
    const nextIdx = Math.max(0, activeStepIdx - 1);
    setSteps(nextSteps);
    setActiveStepIdx(nextIdx);
    setFenDraftInput(nextSteps[nextIdx]?.fen ?? STANDARD_FEN);
    setRecordMode('expected');
  };

  const handleSaveLesson = async (event: React.FormEvent) => {
    event.preventDefault();
    onError(null);
    onNotice(null);

    if (!selectedCourse) {
      onError('Сначала создайте или выберите курс слева.');
      return;
    }

    const res = upsertLessonInCourse(selectedCourse.id, {
      id: editingLessonId ?? undefined,
      category: selectedCourse.category,
      title: lessonTitle,
      summary: lessonSummary,
      orientation: lessonOrientation,
      steps: steps.map((s) => ({
        id: s.id,
        fen: s.fen,
        instruction: s.instruction,
        hintText: s.hintText,
        hintArrows: s.hintArrows,
        expectedMoves: s.expectedMoves,
        opponentReplySan: s.opponentReplySan,
        successNote: s.successNote,
      })),
    });

    if (!res.ok) {
      onError(res.error);
      return;
    }

    onCoursesChange(res.courses);

    if (onPersistCourseToCloud) {
      setIsSavingLesson(true);
      const ok = await onPersistCourseToCloud(res.course);
      setIsSavingLesson(false);
      if (!ok) return;
    }

    onNotice(
      editingLessonId
        ? `Урок «${res.lesson.title}» обновлён в курсе «${selectedCourse.title}».`
        : `Урок «${res.lesson.title}» добавлен в курс «${selectedCourse.title}».`
    );
    resetLessonForm();
  };

  const handleEditLesson = (lesson: LearnLesson) => {
    onError(null);
    onNotice(null);
    setEditingLessonId(lesson.id);
    setLessonTitle(lesson.title);
    setLessonSummary(lesson.summary);
    setLessonOrientation(lesson.orientation);
    const editableSteps: EditableStepDraft[] = lesson.steps.map((s) => ({
      ...s,
      expectedMovesText: s.expectedMoves.join(', '),
      opponentReplySan: s.opponentReplySan ?? '',
    }));
    setSteps(editableSteps);
    setActiveStepIdx(0);
    setFenDraftInput(editableSteps[0]?.fen ?? STANDARD_FEN);
    setRecordMode('expected');
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!selectedCourse) return;
    onError(null);
    setConfirmDeleteLessonId(null);
    const updated = deleteLessonFromCourse(selectedCourse.id, lessonId);
    onCoursesChange(updated);
    if (editingLessonId === lessonId) {
      resetLessonForm();
    }
    const target = updated.find((c) => c.id === selectedCourse.id);
    if (target && onPersistCourseToCloud) {
      const ok = await onPersistCourseToCloud(target);
      if (!ok) return;
    }
    onNotice('Урок удалён из курса.');
  };

  const handleMoveLesson = async (lessonId: string, direction: 'up' | 'down') => {
    if (!selectedCourse) return;
    const updated = moveLessonInCourse(selectedCourse.id, lessonId, direction);
    onCoursesChange(updated);
    const target = updated.find((c) => c.id === selectedCourse.id);
    if (target && onPersistCourseToCloud) {
      await onPersistCourseToCloud(target);
    }
  };

  const handleLoadAiLessonToBuilder = useCallback(
    (draft: AiLessonDraft) => {
      onError(null);
      setEditingLessonId(null);
      setLessonTitle(draft.title);
      setLessonSummary(draft.summary);
      setLessonOrientation(draft.orientation);
      const editableSteps: EditableStepDraft[] = draft.steps.map((s, idx) => ({
        id: `step_${Date.now().toString(36)}_${idx}`,
        fen: s.fen,
        instruction: s.instruction,
        hintText: s.hintText,
        hintArrows: s.hintArrows ?? [],
        expectedMoves: s.expectedMoves,
        expectedMovesText: s.expectedMoves.join(', '),
        opponentReplySan: s.opponentReplySan ?? '',
        successNote: s.successNote,
      }));
      setSteps(editableSteps);
      setActiveStepIdx(0);
      setFenDraftInput(editableSteps[0]?.fen ?? STANDARD_FEN);
      setRecordMode('expected');
      scrollToLessonBuilder();
    },
    [onError, scrollToLessonBuilder]
  );

  const ensureCourseExistsForLesson = useCallback(
    (draft: AiLessonDraft): {course: LearnCourseRecord; courses: LearnCourseRecord[]} | null => {
      if (selectedCourse) {
        return {course: selectedCourse, courses};
      }
      const courseRes = upsertLearnCourse({
        title: draft.title,
        description: draft.summary,
        category: draft.category,
        levelLabel: 'Начальный',
        isPublished: true,
        createdBy: creatorId ?? null,
      });
      if (!courseRes.ok) {
        onError(courseRes.error);
        return null;
      }
      onCoursesChange(courseRes.courses);
      setSelectedCourseId(courseRes.course.id);
      if (onPersistCourseToCloud) {
        void onPersistCourseToCloud(courseRes.course);
      }
      return {course: courseRes.course, courses: courseRes.courses};
    },
    [courses, creatorId, onCoursesChange, onError, onPersistCourseToCloud, selectedCourse]
  );

  const handleEnsureCourseAndLoadLesson = useCallback(
    (draft: AiLessonDraft) => {
      const ensured = ensureCourseExistsForLesson(draft);
      if (!ensured) return;
      handleLoadAiLessonToBuilder(draft);
    },
    [ensureCourseExistsForLesson, handleLoadAiLessonToBuilder]
  );

  const handleAddAiLessonDirectly = useCallback(
    async (draft: AiLessonDraft): Promise<boolean> => {
      onError(null);
      const ensured = ensureCourseExistsForLesson(draft);
      if (!ensured) {
        return false;
      }
      const res = upsertLessonInCourse(ensured.course.id, {
        category: ensured.course.category,
        title: draft.title,
        summary: draft.summary,
        orientation: draft.orientation,
        steps: draft.steps.map((s) => ({
          fen: s.fen,
          instruction: s.instruction,
          hintText: s.hintText,
          hintArrows: s.hintArrows,
          expectedMoves: s.expectedMoves,
          opponentReplySan: s.opponentReplySan,
          successNote: s.successNote,
        })),
      });
      if (!res.ok) {
        onError(res.error);
        return false;
      }
      onCoursesChange(res.courses);
      if (onPersistCourseToCloud) {
        const ok = await onPersistCourseToCloud(res.course);
        if (!ok) return false;
      }
      onNotice(`Урок «${res.lesson.title}» добавлен в курс «${ensured.course.title}».`);
      return true;
    },
    [ensureCourseExistsForLesson, onCoursesChange, onError, onNotice, onPersistCourseToCloud]
  );

  const handleCreateAiCourseDirectly = useCallback(
    async (draft: AiCourseDraft): Promise<boolean> => {
      onError(null);
      const courseRes = upsertLearnCourse({
        title: draft.title,
        description: draft.description,
        category: draft.category,
        levelLabel: draft.levelLabel,
        isPublished: true,
        createdBy: creatorId ?? null,
      });
      if (!courseRes.ok) {
        onError(courseRes.error);
        return false;
      }

      let latestCourses = courseRes.courses;
      let latestCourse = courseRes.course;
      let addedCount = 0;
      for (const lesson of draft.lessons) {
        const lessonRes = upsertLessonInCourse(courseRes.course.id, {
          category: draft.category,
          title: lesson.title,
          summary: lesson.summary,
          orientation: lesson.orientation,
          steps: lesson.steps.map((s) => ({
            fen: s.fen,
            instruction: s.instruction,
            hintText: s.hintText,
            hintArrows: s.hintArrows,
            expectedMoves: s.expectedMoves,
            opponentReplySan: s.opponentReplySan,
            successNote: s.successNote,
          })),
        });
        if (lessonRes.ok) {
          latestCourses = lessonRes.courses;
          latestCourse = lessonRes.course;
          addedCount += 1;
        }
      }

      onCoursesChange(latestCourses);
      setSelectedCourseId(courseRes.course.id);
      resetLessonForm();

      if (onPersistCourseToCloud) {
        const ok = await onPersistCourseToCloud(latestCourse);
        if (!ok) return false;
      }

      onNotice(
        `Курс «${courseRes.course.title}» создан и наполнен (${addedCount} уроков).`
      );
      return true;
    },
    [creatorId, onCoursesChange, onError, onNotice, onPersistCourseToCloud, resetLessonForm]
  );

  const handleExportCoursesJson = () => {
    if (courses.length === 0) return;
    try {
      const json = JSON.stringify(courses, null, 2);
      const blob = new Blob([json], {type: 'application/json;charset=utf-8'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `chessium-courses-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotice(`Экспортировано курсов: ${courses.length}.`);
    } catch {
      onError('Не удалось экспортировать курсы в JSON.');
    }
  };

  const handleImportCoursesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onError(null);
    onNotice(null);
    try {
      const raw = await file.text();
      const parsed = parseImportedLearnCoursesJson(raw);
      if (!parsed.ok) {
        onError(parsed.error);
        return;
      }
      if (onImportCourses) {
        await onImportCourses(parsed.courses);
      }
    } catch {
      onError('Не удалось прочитать выбранный JSON-файл.');
    }
  };

  const handleApplyAiLessonAutofill = useCallback(
    (data: {
      title: string;
      summary: string;
      steps: Array<{instruction: string; hintText: string; successNote: string}>;
    }) => {
      setLessonTitle(data.title);
      setLessonSummary(data.summary);
      setSteps((prev) =>
        prev.map((step, idx) => {
          const patch = data.steps[idx];
          if (!patch) return step;
          return {
            ...step,
            instruction: patch.instruction,
            hintText: patch.hintText,
            successNote: patch.successNote,
          };
        })
      );
    },
    []
  );

  return (
    <div className="space-y-5">
      <CrmCourseAiPanel
        selectedCourse={selectedCourse}
        currentLessonOrientation={lessonOrientation}
        currentLessonSteps={steps.map((s) => ({
          fen: s.fen,
          expectedMoves: s.expectedMoves,
          opponentReplySan: s.opponentReplySan,
          instruction: s.instruction,
        }))}
        onLoadLessonDraftToBuilder={handleLoadAiLessonToBuilder}
        onEnsureCourseAndLoadLesson={handleEnsureCourseAndLoadLesson}
        onAddLessonDirectly={handleAddAiLessonDirectly}
        onCreateFullCourseDirectly={handleCreateAiCourseDirectly}
        onApplyLessonAutofill={handleApplyAiLessonAutofill}
        onNotice={onNotice}
        onError={onError}
      />

      {!coursesCloudMissingTable && coursesCloudError && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12.5px] text-[#f08b8b]"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Ошибка облачной синхронизации курсов: {coursesCloudError}</span>
          </div>
          {onSyncLocalCoursesNow && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isSyncingCourses}
              onClick={() => void onSyncLocalCoursesNow()}
            >
              Повторить
            </Button>
          )}
        </div>
      )}

      {coursesCloudMissingTable && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-subcard bg-warning/10 border border-warning/35 px-3.5 py-2.5 text-[12.5px] text-warning"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Чтобы курсы с телефона автоматически появлялись на компьютере, выполните SQL-миграцию{' '}
              <code className="font-mono text-[11.5px] bg-black/25 px-1 py-0.5 rounded">
                supabase/migrations/202612150001_learn_courses.sql
              </code>{' '}
              в Supabase SQL Editor и нажмите «Синхронизировать». Пока курсы сохраняются только в этом браузере.
            </span>
          </div>
          {onSyncLocalCoursesNow && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isSyncingCourses}
              onClick={() => void onSyncLocalCoursesNow()}
            >
              Проверить снова
            </Button>
          )}
        </div>
      )}

      {/* Row 1: Create Course Form + Courses Catalog */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <Card padding="md" className="xl:col-span-5">
          <form onSubmit={(e) => void handleSaveCourse(e)} className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
              <h2 className="text-[15px] font-semibold text-text-primary">
                {editingCourseId ? 'Редактирование курса' : 'Новый учебный курс'}
              </h2>
              {editingCourseId && (
                <Button variant="ghost" size="sm" onClick={resetCourseForm}>
                  Создать новый
                </Button>
              )}
            </div>

            <Input
              id="crm-course-title"
              label="Название курса"
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              placeholder="Например, Базовая тактика: вилки и связки"
              maxLength={100}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                id="crm-course-category"
                label="Раздел"
                value={courseCategory}
                onChange={(e) => setCourseCategory(e.target.value as LearnCategoryId)}
              >
                {LEARN_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </Select>

              <Input
                id="crm-course-level"
                label="Уровень (опционально)"
                value={courseLevel}
                onChange={(e) => setCourseLevel(e.target.value)}
                placeholder="Начальный / 1200–1600"
                maxLength={60}
              />
            </div>

            <div>
              <label
                htmlFor="crm-course-desc"
                className="block text-[12.5px] font-medium text-text-secondary mb-1.5"
              >
                Описание курса
              </label>
              <textarea
                id="crm-course-desc"
                rows={2}
                maxLength={400}
                value={courseDescription}
                onChange={(e) => setCourseDescription(e.target.value)}
                placeholder="Чему научится ученик после прохождения курса..."
                className="w-full rounded-control bg-sidebar border border-border-subtle px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
              />
            </div>

            <label className="flex items-center gap-2.5 rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={coursePublished}
                onChange={(e) => setCoursePublished(e.target.checked)}
                className="w-4 h-4 accent-accent cursor-pointer"
              />
              <span className="text-[13px] text-text-primary">
                Опубликовать курс в разделе «Обучение»
              </span>
            </label>

            <div className="flex justify-end pt-1 border-t border-border-subtle">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={isSavingCourse}
                leftIcon={<Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />}
              >
                {editingCourseId ? 'Сохранить курс' : 'Добавить курс'}
              </Button>
            </div>
          </form>
        </Card>

        <Card padding="md" className="xl:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-text-primary">
                Курсы в обучении ({courses.length})
              </h2>
              <p className="text-[12px] text-text-muted">
                {isCloudEnabled && !coursesCloudMissingTable && !coursesCloudError
                  ? 'Синхронизируются через облако и видны на всех устройствах.'
                  : 'Выберите курс, чтобы добавлять и редактировать уроки внутри него.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={importCoursesInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => void handleImportCoursesFile(e)}
              />
              {isCloudEnabled && onSyncLocalCoursesNow && (
                <Button
                  type="button"
                  variant="subtle"
                  size="sm"
                  loading={isSyncingCourses}
                  leftIcon={<CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={() => void onSyncLocalCoursesNow()}
                >
                  Синхронизировать
                </Button>
              )}
              {courses.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={handleExportCoursesJson}
                >
                  Экспорт
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<FileUp className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => importCoursesInputRef.current?.click()}
              >
                Импорт
              </Button>
            </div>
          </div>

          {courses.length === 0 ? (
            <EmptyState
              compact
              icon={<GraduationCap className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
              title="Курсов пока нет"
              description="Создайте первый курс в форме слева — затем вы сможете наполнить его интерактивными уроками."
            />
          ) : (
            <div className="divide-y divide-border-subtle border border-border-subtle rounded-subcard overflow-hidden">
              {courses.map((course) => {
                const isSelected = selectedCourse?.id === course.id;
                const catLabel = getLearnCategoryLabel(course.category);
                return (
                  <div
                    key={course.id}
                    className={`p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isSelected ? 'bg-accent-surface/40' : 'bg-sidebar/30 hover:bg-sidebar/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCourseId(course.id);
                        resetLessonForm();
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer focus-ring rounded"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[14px] font-semibold ${
                            isSelected ? 'text-accent-text' : 'text-text-primary'
                          }`}
                        >
                          {course.title}
                        </span>
                        <Badge variant={course.isPublished ? 'success' : 'default'}>
                          {course.isPublished ? 'Опубликован' : 'Черновик'}
                        </Badge>
                      </div>
                      <div className="text-[12px] text-text-muted mt-0.5 flex flex-wrap items-center gap-1.5">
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
                        <p className="text-[12px] text-text-secondary line-clamp-1 mt-1">
                          {course.description}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant={isSelected ? 'secondary' : 'ghost'}
                        size="sm"
                        onClick={() => {
                          setSelectedCourseId(course.id);
                          resetLessonForm();
                        }}
                      >
                        {isSelected ? 'Выбран' : 'Уроки'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Редактировать курс"
                        onClick={() => handleStartEditCourse(course)}
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title={course.isPublished ? 'Скрыть в черновики' : 'Опубликовать'}
                        onClick={() => void handleTogglePublishCourse(course)}
                      >
                        {course.isPublished ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </Button>
                      {confirmDeleteCourseId === course.id ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void handleDeleteCourse(course.id)}
                          >
                            Удалить
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteCourseId(null)}
                          >
                            Нет
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Удалить курс"
                          onClick={() => setConfirmDeleteCourseId(course.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-danger" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Row 2: Lesson Builder inside Selected Course */}
      {selectedCourse && (
        <div ref={lessonBuilderRef} className="space-y-5 scroll-mt-4">
          <Card padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-subtle">
              <div>
                <div className="text-[12px] text-text-muted">
                  Курс · {getLearnCategoryLabel(selectedCourse.category)}
                </div>
                <h2 className="text-[16px] font-semibold text-text-primary">
                  {editingLessonId
                    ? `Редактирование урока в курсе «${selectedCourse.title}»`
                    : `Добавить урок в курс «${selectedCourse.title}»`}
                </h2>
              </div>
              {editingLessonId && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => resetLessonForm()}
                >
                  Создать новый урок
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left: Step Interactive Board */}
              <div className="xl:col-span-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRecordMode('expected')}
                      className={`px-2.5 py-1.5 text-[12px] font-medium rounded-control transition-colors cursor-pointer whitespace-nowrap ${
                        recordMode === 'expected'
                          ? 'bg-accent text-[#0C0D10]'
                          : 'bg-sidebar text-text-secondary hover:text-text-primary border border-border-subtle'
                      }`}
                    >
                      Ход ученика
                    </button>
                    <button
                      type="button"
                      disabled={!builderBoardInfo.canRecordReply}
                      onClick={() => setRecordMode('reply')}
                      className={`px-2.5 py-1.5 text-[12px] font-medium rounded-control transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                        recordMode === 'reply'
                          ? 'bg-accent text-[#0C0D10]'
                          : 'bg-sidebar text-text-secondary hover:text-text-primary border border-border-subtle'
                      }`}
                    >
                      Ответ соперника
                    </button>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    leftIcon={<FlipVertical2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                    onClick={() =>
                      setLessonOrientation((o) => (o === 'w' ? 'b' : 'w'))
                    }
                  >
                    Повернуть
                  </Button>
                </div>

                <div className="w-full max-w-[440px] mx-auto xl:mx-0">
                  <ChessBoard
                    fen={builderBoardInfo.fen}
                    orientation={lessonOrientation}
                    mode="analysis"
                    lastMove={builderBoardInfo.lastMove}
                    hintArrows={builderBoardInfo.hintArrow}
                    boardTheme={settings.boardTheme}
                    pieceSet={uiPrefs.pieceSet}
                    showCoordinates={uiPrefs.showCoordinates}
                    showLegalMoves={settings.showLegalMoves}
                    onMove={handleBuilderBoardMove}
                    ariaLabel="Доска конструктора шага урока"
                  />
                </div>

                <div className="rounded-subcard bg-sidebar border border-border-subtle p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[12px] text-text-secondary">
                    <span>
                      {recordMode === 'expected'
                        ? 'Сделайте правильный ход на доске (ход ' +
                          (builderBoardInfo.sideToMove === 'w' ? 'белых' : 'чёрных') +
                          ')'
                        : 'Сделайте ответный ход соперника (необязательно)'}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                      onClick={() => handleApplyStepFen(STANDARD_FEN)}
                    >
                      Сброс FEN
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-[180px]">
                      <Input
                        id="crm-lesson-step-fen"
                        aria-label="FEN позиции шага"
                        value={fenDraftInput}
                        onChange={(e) => setFenDraftInput(e.target.value)}
                        placeholder="FEN позиции..."
                        size="sm"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleApplyStepFen(fenDraftInput)}
                    >
                      Загрузить FEN
                    </Button>
                  </div>
                </div>
              </div>

              {/* Right: Lesson & Steps Form */}
              <form onSubmit={(e) => void handleSaveLesson(e)} className="xl:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    id="crm-lesson-title"
                    label="Название урока"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder="Например, Королевская вилка конём"
                    maxLength={120}
                    required
                  />
                  <Select
                    id="crm-lesson-orientation"
                    label="Сторона ученика"
                    value={lessonOrientation}
                    onChange={(e) =>
                      setLessonOrientation(e.target.value as BoardOrientation)
                    }
                  >
                    <option value="w">Белые</option>
                    <option value="b">Чёрные</option>
                  </Select>
                </div>

                <div>
                  <label
                    htmlFor="crm-lesson-summary"
                    className="block text-[12.5px] font-medium text-text-secondary mb-1.5"
                  >
                    Краткая теория / описание урока
                  </label>
                  <textarea
                    id="crm-lesson-summary"
                    rows={2}
                    maxLength={400}
                    value={lessonSummary}
                    onChange={(e) => setLessonSummary(e.target.value)}
                    placeholder="Объясните идею урока простыми словами..."
                    className="w-full rounded-control bg-sidebar border border-border-subtle px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>

                {/* Multi-step bar */}
                <div className="rounded-subcard bg-sidebar border border-border-subtle p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {steps.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSelectStepIndex(idx)}
                          className={`px-2.5 py-1 text-[12px] font-medium rounded-control transition-colors cursor-pointer tabular-nums ${
                            idx === activeStepIdx
                              ? 'bg-accent text-[#0C0D10]'
                              : 'bg-surface text-text-secondary hover:text-text-primary border border-border-subtle'
                          }`}
                        >
                          Шаг {idx + 1}
                          {s.expectedMoves[0] ? ` · ${s.expectedMoves[0]}` : ''}
                        </button>
                      ))}
                      <Button
                        type="button"
                        variant="subtle"
                        size="sm"
                        leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                        onClick={handleAddStep}
                      >
                        Добавить шаг
                      </Button>
                    </div>

                    {steps.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveCurrentStep}
                      >
                        Удалить шаг {activeStepIdx + 1}
                      </Button>
                    )}
                  </div>

                  {currentStep && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label
                          htmlFor="crm-step-instruction"
                          className="block text-[12.5px] font-medium text-text-secondary mb-1.5"
                        >
                          Задание на доске (шаг {activeStepIdx + 1})
                        </label>
                        <textarea
                          id="crm-step-instruction"
                          rows={2}
                          maxLength={400}
                          value={currentStep.instruction}
                          onChange={(e) =>
                            updateCurrentStep((s) => ({...s, instruction: e.target.value}))
                          }
                          placeholder="Например, Найдите ход конём с двойным ударом на короля и ладью."
                          required
                          className="w-full rounded-control bg-surface border border-border-subtle px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          id="crm-step-expected"
                          label="Правильные ходы (SAN через запятую)"
                          value={currentStep.expectedMovesText}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateCurrentStep((s) => ({
                              ...s,
                              expectedMovesText: val,
                              expectedMoves: parseAlternativeMovesInput(val),
                            }));
                          }}
                          placeholder="Например: Nc7+"
                          required
                        />
                        <Input
                          id="crm-step-reply"
                          label="Ответ соперника (SAN, опционально)"
                          value={currentStep.opponentReplySan ?? ''}
                          onChange={(e) =>
                            updateCurrentStep((s) => ({
                              ...s,
                              opponentReplySan: e.target.value,
                            }))
                          }
                          placeholder="Например: Kd7"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          id="crm-step-hint"
                          label="Текст подсказки (опционально)"
                          value={currentStep.hintText ?? ''}
                          onChange={(e) =>
                            updateCurrentStep((s) => ({...s, hintText: e.target.value}))
                          }
                          placeholder="Поставьте коня на c7..."
                        />
                        <Input
                          id="crm-step-success"
                          label="Комментарий после успеха (опционально)"
                          value={currentStep.successNote ?? ''}
                          onChange={(e) =>
                            updateCurrentStep((s) => ({...s, successNote: e.target.value}))
                          }
                          placeholder="Отлично! Вилка выигрывает ладью."
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                  <Button type="submit" variant="primary" size="md" loading={isSavingLesson}>
                    {editingLessonId ? 'Обновить урок' : 'Сохранить урок в курс'}
                  </Button>
                </div>
              </form>
            </div>
          </Card>

          {/* Lessons Table inside Selected Course */}
          <Card padding="md" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-text-primary">
                  Уроки курса «{selectedCourse.title}» ({selectedCourse.lessons.length})
                </h3>
                <p className="text-[12px] text-text-muted">
                  Порядок уроков здесь определяет последовательность прохождения в разделе «Обучение».
                </p>
              </div>
            </div>

            {selectedCourse.lessons.length === 0 ? (
              <EmptyState
                compact
                icon={<BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                title="В этом курсе пока нет уроков"
                description="Заполните конструктор выше и нажмите «Сохранить урок в курс»."
              />
            ) : (
              <div className="overflow-x-auto border border-border-subtle rounded-subcard">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-sidebar border-b border-border-subtle text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                      <th scope="col" className="py-2.5 px-3 w-12">#</th>
                      <th scope="col" className="py-2.5 px-3">Урок</th>
                      <th scope="col" className="py-2.5 px-3">Сторона</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Шагов</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-[13px]">
                    {selectedCourse.lessons.map((lesson, idx) => (
                      <tr key={lesson.id} className="bg-sidebar/30 hover:bg-sidebar/60">
                        <td className="py-2.5 px-3 font-mono tabular-nums text-text-muted">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-text-primary">{lesson.title}</p>
                          <p className="text-[11.5px] text-text-muted line-clamp-1">
                            {lesson.summary}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-text-secondary">
                          {lesson.orientation === 'w' ? 'Белые' : 'Чёрные'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-primary">
                          {lesson.steps.length}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Поднять выше"
                              disabled={idx === 0}
                              onClick={() => void handleMoveLesson(lesson.id, 'up')}
                            >
                              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Опустить ниже"
                              disabled={idx === selectedCourse.lessons.length - 1}
                              onClick={() => void handleMoveLesson(lesson.id, 'down')}
                            >
                              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Редактировать урок"
                              onClick={() => handleEditLesson(lesson)}
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            </Button>
                            {confirmDeleteLessonId === lesson.id ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() => void handleDeleteLesson(lesson.id)}
                                >
                                  Удалить
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setConfirmDeleteLessonId(null)}
                                >
                                  Нет
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Удалить урок"
                                onClick={() => setConfirmDeleteLessonId(lesson.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5 text-danger" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
