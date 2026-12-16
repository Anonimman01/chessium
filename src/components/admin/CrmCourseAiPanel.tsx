import React, {useEffect, useRef, useState} from 'react';
import {
  BookPlus,
  Check,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  LEARN_CATEGORIES,
  LearnCategoryId,
  LearnCourseRecord,
  getLearnCategoryLabel,
} from '../../chess';
import {
  AiCourseDraft,
  AiLessonDraft,
  GeminiPoolStatus,
  autofillLessonWithGemini,
  fetchCrmAiPoolStatus,
  formatAiMetaNote,
  generateCourseWithGemini,
  generateLessonsWithGemini,
} from '../../lib/crmAiClient';
import {Badge, Button, Card, Select} from '../ui';

type AssistantMode = 'lessons' | 'course';

const LESSON_PRESETS: Array<{label: string; prompt: string; steps?: number}> = [
  {
    label: 'Дебют 4 коней',
    prompt:
      'Урок по дебюту четырёх коней (1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Bb5) с объяснением смысла каждого развивающего хода',
    steps: 4,
  },
  {label: 'Вилки конём', prompt: 'Урок про двойной удар (вилку) конём с двумя практическими позициями', steps: 2},
  {label: 'Связка и атака', prompt: 'Использование полной и неполной связки для выигрыша фигуры', steps: 2},
  {label: 'Открытый шах', prompt: 'Приём открытого шаха и вскрытого нападения в миттельшпиле', steps: 2},
  {label: 'Пешечный эндшпиль', prompt: 'Ключевые поля и оппозиция в пешечном эндшпиле', steps: 3},
];

const COURSE_PRESETS = [
  {
    label: 'Курс по тактике (3 урока)',
    prompt: 'Практический курс по базовой тактике для новичков: вилки, связки и двойные удары',
    category: 'tactics' as const,
  },
  {
    label: 'Курс по эндшпилю (3 урока)',
    prompt: 'Курс по основам эндшпиля: правило квадрата, оппозиция и линейный мат',
    category: 'endgame' as const,
  },
  {
    label: 'Дебютные принципы (3 урока)',
    prompt: 'Курс по главным принципам дебюта: борьба за центр, быстрое развитие и рокировка',
    category: 'openings' as const,
  },
];

interface EditableStepForAutofill {
  fen: string;
  expectedMoves: string[];
  opponentReplySan?: string;
  instruction?: string;
}

interface CrmCourseAiPanelProps {
  selectedCourse: LearnCourseRecord | null;
  currentLessonOrientation: 'w' | 'b';
  currentLessonSteps: EditableStepForAutofill[];
  onLoadLessonDraftToBuilder: (draft: AiLessonDraft) => void;
  onEnsureCourseAndLoadLesson: (draft: AiLessonDraft) => void;
  onAddLessonDirectly: (draft: AiLessonDraft) => boolean | Promise<boolean>;
  onCreateFullCourseDirectly: (draft: AiCourseDraft) => boolean | Promise<boolean>;
  onApplyLessonAutofill: (data: {
    title: string;
    summary: string;
    steps: Array<{instruction: string; hintText: string; successNote: string}>;
  }) => void;
  onNotice: (message: string | null) => void;
  onError: (message: string | null) => void;
}

export const CrmCourseAiPanel: React.FC<CrmCourseAiPanelProps> = ({
  selectedCourse,
  currentLessonOrientation,
  currentLessonSteps,
  onLoadLessonDraftToBuilder,
  onEnsureCourseAndLoadLesson,
  onAddLessonDirectly,
  onCreateFullCourseDirectly,
  onApplyLessonAutofill,
  onNotice,
  onError,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<AssistantMode>('lessons');
  const [prompt, setPrompt] = useState('');
  const [lessonCount, setLessonCount] = useState(1);
  const [stepsPerLesson, setStepsPerLesson] = useState(3);
  const [courseCategory, setCourseCategory] = useState<LearnCategoryId | 'auto'>('auto');
  const [autoFillBuilder, setAutoFillBuilder] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [generatedLessons, setGeneratedLessons] = useState<AiLessonDraft[]>([]);
  const [addedLessonIndices, setAddedLessonIndices] = useState<number[]>([]);
  const [generatedCourse, setGeneratedCourse] = useState<AiCourseDraft | null>(null);
  const [courseCreated, setCourseCreated] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [poolStatus, setPoolStatus] = useState<GeminiPoolStatus | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    void fetchCrmAiPoolStatus().then((status) => {
      if (status) setPoolStatus(status);
    });
  }, []);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [isGenerating]);

  const effectiveMode: AssistantMode = mode;

  const openLessonInBuilder = (lesson: AiLessonDraft) => {
    if (selectedCourse) {
      onLoadLessonDraftToBuilder(lesson);
    } else {
      onEnsureCourseAndLoadLesson(lesson);
    }
  };

  const handleCancelGenerate = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (cleaned.length < 3) {
      onError(
        effectiveMode === 'course'
          ? 'Опишите тему курса для Gemini (например: «Курс по эндшпилю для начинающих»).'
          : 'Опишите тему урока для Gemini (например: «Сделай урок по дебюту 4 коней»).'
      );
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    onError(null);
    onNotice(null);
    setIsGenerating(true);
    setWarnings([]);

    try {
      if (effectiveMode === 'lessons') {
        setAddedLessonIndices([]);
        const res = await generateLessonsWithGemini(
          {
            prompt: cleaned,
            ...(selectedCourse
              ? {
                  courseTitle: selectedCourse.title,
                  courseCategory: selectedCourse.category,
                  courseLevel: selectedCourse.levelLabel,
                  existingLessonTitles: selectedCourse.lessons.map((l) => l.title),
                }
              : {}),
            lessonCount,
            stepsPerLesson,
          },
          controller.signal
        );
        setGeneratedLessons(res.lessons);
        setGeneratedCourse(null);
        setWarnings(res.warnings ?? []);
        void fetchCrmAiPoolStatus().then((status) => {
          if (status) setPoolStatus(status);
        });

        if (lessonCount === 1 && autoFillBuilder && res.lessons[0]) {
          const firstLesson = res.lessons[0];
          openLessonInBuilder(firstLesson);
          onNotice(
            `Gemini сгенерировал урок «${firstLesson.title}» и сразу заполнил поля и шаги конструктора${formatAiMetaNote(res.meta)}. Проверьте шаги и нажмите «Сохранить урок в курс».`
          );
        } else {
          onNotice(
            `Gemini подготовил ${res.lessons.length} ${
              res.lessons.length === 1 ? 'урок' : 'урока'
            } с проверкой позиций и ходов${formatAiMetaNote(res.meta)}.`
          );
        }
      } else {
        setCourseCreated(false);
        const res = await generateCourseWithGemini(
          {
            prompt: cleaned,
            category: courseCategory,
            lessonCount: Math.max(2, lessonCount),
            stepsPerLesson,
          },
          controller.signal
        );
        setGeneratedCourse(res.course);
        setGeneratedLessons([]);
        setWarnings(res.warnings ?? []);
        void fetchCrmAiPoolStatus().then((status) => {
          if (status) setPoolStatus(status);
        });
        onNotice(
          `Gemini подготовил курс «${res.course.title}» (${res.course.lessons.length} уроков)${formatAiMetaNote(res.meta)}.`
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onNotice('Генерация отменена.');
      } else {
        onError(err instanceof Error ? err.message : 'Ошибка генерации через Gemini.');
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsGenerating(false);
    }
  };

  const handleAutofillCurrentLesson = async () => {
    const validSteps = currentLessonSteps.filter((s) => s.expectedMoves.length > 0);
    if (validSteps.length === 0) {
      onError('Сначала сделайте хотя бы один правильный ход на доске в шаге урока.');
      return;
    }
    onError(null);
    onNotice(null);
    setIsAutofilling(true);
    try {
      const res = await autofillLessonWithGemini({
        courseTitle: selectedCourse?.title,
        courseCategory: selectedCourse?.category,
        orientation: currentLessonOrientation,
        steps: currentLessonSteps,
        notes: prompt.trim() || undefined,
      });
      onApplyLessonAutofill(res);
      void fetchCrmAiPoolStatus().then((status) => {
        if (status) setPoolStatus(status);
      });
      onNotice(
        `Gemini заполнил название, теорию и тексты подсказок для шагов урока${formatAiMetaNote(res.meta)}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось автозаполнить урок.');
    } finally {
      setIsAutofilling(false);
    }
  };

  return (
    <Card padding="md" className="border-border-accent/70 bg-gradient-to-b from-accent-surface/20 to-surface space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-control bg-accent-surface border border-border-accent flex items-center justify-center text-accent-text shrink-0">
            <Sparkles className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold text-text-primary">
                ИИ-ассистент Gemini для курсов и уроков
              </h2>
              <Badge variant="success">chess.js проверка</Badge>
              {poolStatus && poolStatus.totalSlots > 1 && (
                <Badge variant="default">
                  Мульти-API: {poolStatus.availableSlots}/{poolStatus.totalSlots}
                </Badge>
              )}
            </div>
            <p className="text-[12px] text-text-muted">
              Напишите промт (например, «урок по дебюту 4 коней») — Gemini создаст шаги и сразу заполнит поля конструктора.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCourse && (
            <Button
              type="button"
              variant="subtle"
              size="sm"
              loading={isAutofilling}
              leftIcon={<Wand2 className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={() => void handleAutofillCurrentLesson()}
            >
              Заполнить тексты урока по доске
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            rightIcon={
              expanded ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )
            }
          >
            {expanded ? 'Свернуть' : 'Открыть'}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 pt-2 border-t border-border-subtle">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode('lessons')}
                className={`px-3 py-1.5 rounded-control text-[12px] font-medium transition-colors cursor-pointer ${
                  effectiveMode === 'lessons'
                    ? 'bg-accent text-[#0C0D10]'
                    : 'bg-sidebar text-text-secondary hover:text-text-primary border border-border-subtle'
                }`}
              >
                {selectedCourse
                  ? `Урок в курс «${selectedCourse.title}»`
                  : 'Сделать урок по промту'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('course');
                  if (lessonCount < 2) setLessonCount(3);
                }}
                className={`px-3 py-1.5 rounded-control text-[12px] font-medium transition-colors cursor-pointer ${
                  effectiveMode === 'course'
                    ? 'bg-accent text-[#0C0D10]'
                    : 'bg-sidebar text-text-secondary hover:text-text-primary border border-border-subtle'
                }`}
              >
                Новый курс с уроками
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {effectiveMode === 'lessons'
              ? LESSON_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setPrompt(p.prompt);
                      if (p.steps) setStepsPerLesson(p.steps);
                      setLessonCount(1);
                    }}
                    className="px-2.5 py-1 rounded-control text-[12px] font-medium bg-sidebar border border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))
              : COURSE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setPrompt(p.prompt);
                      setCourseCategory(p.category);
                      setLessonCount(3);
                    }}
                    className="px-2.5 py-1 rounded-control text-[12px] font-medium bg-sidebar border border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
          </div>

          <form onSubmit={(e) => void handleGenerate(e)} className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className={effectiveMode === 'course' ? 'lg:col-span-6' : 'lg:col-span-8'}>
                <label
                  htmlFor="crm-ai-course-prompt"
                  className="block text-[12.5px] font-medium text-text-secondary mb-1.5"
                >
                  {effectiveMode === 'course'
                    ? 'Опишите учебный курс'
                    : 'Опишите урок или серию уроков'}
                </label>
                <input
                  id="crm-ai-course-prompt"
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    effectiveMode === 'course'
                      ? 'Например: Курс по ладейным окончаниям для уровня 1200–1500'
                      : 'Например: Сделай урок по дебюту 4 коней'
                  }
                  maxLength={320}
                  className="w-full h-[36px] rounded-control bg-sidebar border border-border-subtle px-3 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              {effectiveMode === 'course' && (
                <div className="lg:col-span-2">
                  <Select
                    id="crm-ai-course-cat"
                    label="Раздел"
                    size="sm"
                    value={courseCategory}
                    onChange={(e) =>
                      setCourseCategory(e.target.value as LearnCategoryId | 'auto')
                    }
                  >
                    <option value="auto">Автовыбор</option>
                    {LEARN_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="lg:col-span-2">
                <Select
                  id="crm-ai-lesson-count"
                  label="Уроков"
                  size="sm"
                  value={String(effectiveMode === 'course' ? Math.max(2, lessonCount) : lessonCount)}
                  onChange={(e) => setLessonCount(Number(e.target.value))}
                >
                  {effectiveMode === 'lessons' && <option value="1">1 урок</option>}
                  <option value="2">2 урока</option>
                  <option value="3">3 урока</option>
                  <option value="4">4 урока</option>
                </Select>
              </div>

              <div className="lg:col-span-2">
                <Select
                  id="crm-ai-steps-count"
                  label="Шагов в уроке"
                  size="sm"
                  value={String(stepsPerLesson)}
                  onChange={(e) => setStepsPerLesson(Number(e.target.value))}
                >
                  <option value="1">1 шаг</option>
                  <option value="2">2 шага</option>
                  <option value="3">3 шага</option>
                  <option value="4">4 шага</option>
                  <option value="5">5 шагов</option>
                  <option value="6">6 шагов</option>
                  <option value="7">7 шагов</option>
                  <option value="8">8 шагов</option>
                  <option value="9">9 шагов</option>
                  <option value="10">10 шагов</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {effectiveMode === 'lessons' && lessonCount === 1 ? (
                <label className="flex items-center gap-2 text-[12.5px] text-text-secondary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoFillBuilder}
                    onChange={(e) => setAutoFillBuilder(e.target.checked)}
                    className="w-4 h-4 accent-accent cursor-pointer"
                  />
                  <span>
                    Сразу заполнить поля конструктора
                    {!selectedCourse ? ' (создаст курс автоматически)' : ''}
                  </span>
                </label>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                {isGenerating && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelGenerate}
                  >
                    Отмена
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={isGenerating}
                  leftIcon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  {isGenerating
                    ? `Генерация и проверка...${elapsedSec > 0 ? ` (${elapsedSec}с)` : ''}`
                    : effectiveMode === 'course'
                      ? 'Сгенерировать курс'
                      : lessonCount === 1
                        ? 'Сгенерировать и заполнить урок'
                        : 'Сгенерировать уроки'}
                </Button>
              </div>
            </div>
          </form>

          {warnings.length > 0 && (
            <div className="rounded-subcard bg-warning/10 border border-warning/30 px-3 py-2 text-[12px] text-warning">
              Примечание по проверке: {warnings[0]}
            </div>
          )}

          {/* Generated Lessons Preview */}
          {generatedLessons.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-border-subtle">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-text-secondary">
                  {selectedCourse
                    ? `Готовые уроки для курса «${selectedCourse.title}»: ${generatedLessons.length}`
                    : `Готовые уроки: ${generatedLessons.length}`}
                </span>
                {generatedLessons.length > 1 && (
                  <Button
                    type="button"
                    variant="subtle"
                    size="sm"
                    leftIcon={<BookPlus className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => {
                      void (async () => {
                        let countAdded = 0;
                        for (let idx = 0; idx < generatedLessons.length; idx += 1) {
                          const l = generatedLessons[idx];
                          if (!addedLessonIndices.includes(idx) && (await onAddLessonDirectly(l))) {
                            countAdded += 1;
                            setAddedLessonIndices((prev) => [...prev, idx]);
                          }
                        }
                        if (countAdded > 0) {
                          onNotice(`В курс добавлено уроков: ${countAdded}.`);
                        }
                      })();
                    }}
                  >
                    Добавить все в курс
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {generatedLessons.map((lesson, idx) => {
                  const isAdded = addedLessonIndices.includes(idx);
                  return (
                    <div
                      key={`${lesson.title}-${idx}`}
                      className="rounded-subcard bg-sidebar border border-border-subtle p-3 space-y-2 flex flex-col justify-between"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-text-primary">
                            {lesson.title}
                          </span>
                          <Badge variant="default">
                            {lesson.orientation === 'w' ? 'Белые' : 'Чёрные'} ·{' '}
                            {lesson.steps.length}{' '}
                            {lesson.steps.length === 1
                              ? 'шаг'
                              : lesson.steps.length >= 2 && lesson.steps.length <= 4
                                ? 'шага'
                                : 'шагов'}
                          </Badge>
                        </div>
                        <p className="text-[12px] text-text-secondary">{lesson.summary}</p>
                        <div className="space-y-1 pt-1">
                          {lesson.steps.map((s, sIdx) => (
                            <div
                              key={sIdx}
                              className="text-[11.5px] bg-surface border border-border-subtle rounded-control px-2.5 py-1.5 text-text-secondary"
                            >
                              <span className="font-medium text-text-primary">
                                Шаг {sIdx + 1}:
                              </span>{' '}
                              {s.instruction}{' '}
                              <span className="font-mono text-accent-text">
                                [{s.expectedMoves.join(', ')}
                                {s.opponentReplySan ? ` → ${s.opponentReplySan}` : ''}]
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            openLessonInBuilder(lesson);
                            onNotice(`Урок «${lesson.title}» загружен в конструктор.`);
                          }}
                        >
                          В конструктор
                        </Button>
                        <Button
                          type="button"
                          variant={isAdded ? 'subtle' : 'primary'}
                          size="sm"
                          disabled={isAdded}
                          leftIcon={
                            isAdded ? (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <BookPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            )
                          }
                          onClick={() => {
                            void (async () => {
                              if (await onAddLessonDirectly(lesson)) {
                                setAddedLessonIndices((prev) => [...prev, idx]);
                              }
                            })();
                          }}
                        >
                          {isAdded ? 'Добавлен' : 'Добавить в курс'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Generated Full Course Preview */}
          {generatedCourse && (
            <div className="rounded-subcard bg-sidebar border border-border-subtle p-3.5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[14px] font-semibold text-text-primary">
                      {generatedCourse.title}
                    </h3>
                    <Badge variant="default">
                      {getLearnCategoryLabel(generatedCourse.category)}
                    </Badge>
                    {generatedCourse.levelLabel && (
                      <Badge variant="default">{generatedCourse.levelLabel}</Badge>
                    )}
                  </div>
                  <p className="text-[12.5px] text-text-secondary mt-1">
                    {generatedCourse.description}
                  </p>
                </div>

                <Button
                  type="button"
                  variant={courseCreated ? 'subtle' : 'primary'}
                  size="sm"
                  disabled={courseCreated}
                  leftIcon={
                    courseCreated ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    )
                  }
                  onClick={() => {
                    void (async () => {
                      if (await onCreateFullCourseDirectly(generatedCourse)) {
                        setCourseCreated(true);
                      }
                    })();
                  }}
                >
                  {courseCreated
                    ? 'Курс создан'
                    : `Создать курс с ${generatedCourse.lessons.length} уроками`}
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {generatedCourse.lessons.map((l, idx) => (
                  <div
                    key={`${l.title}-${idx}`}
                    className="rounded-control bg-surface border border-border-subtle p-2.5 space-y-1"
                  >
                    <div className="text-[12.5px] font-semibold text-text-primary">
                      {idx + 1}. {l.title}
                    </div>
                    <p className="text-[11.5px] text-text-muted">{l.summary}</p>
                    <div className="text-[11px] font-mono text-accent-text">
                      {l.steps
                        .map(
                          (s, sIdx) =>
                            `Шаг ${sIdx + 1}: ${s.expectedMoves[0] ?? ''}`
                        )
                        .join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
