import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Save,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  PUZZLE_CATEGORIES,
  PUZZLE_DIFFICULTIES,
  PuzzleDifficulty,
  PuzzleTopicCategory,
  getPuzzleCategoryLabel,
  getPuzzleDifficultyLabel,
} from '../../chess';
import {
  AiPuzzleDraft,
  GeminiPoolStatus,
  autofillPuzzleWithGemini,
  fetchCrmAiPoolStatus,
  formatAiMetaNote,
  generatePuzzlesWithGemini,
} from '../../lib/crmAiClient';
import {Badge, Button, Card, Select} from '../ui';

const TOPIC_CATEGORIES = PUZZLE_CATEGORIES.filter(
  (c): c is {id: PuzzleTopicCategory; label: string} => c.id !== 'all'
);

const PUZZLE_PRESETS: Array<{label: string; prompt: string; category: PuzzleTopicCategory | 'auto'; difficulty: PuzzleDifficulty}> = [
  {
    label: 'Мат в 1 ход',
    prompt: 'Мат в 1 ход в миттельшпиле или эндшпиле с понятной матовой конструкцией',
    category: 'mate1',
    difficulty: 'beginner',
  },
  {
    label: 'Вилка конём',
    prompt: 'Тактическая задача на коневую вилку на короля и ферзя или ладью',
    category: 'fork',
    difficulty: 'easy',
  },
  {
    label: 'Связка',
    prompt: 'Использование связки по диагонали или вертикали для выигрыша материала',
    category: 'pin',
    difficulty: 'medium',
  },
  {
    label: 'Мат в 2 хода',
    prompt: 'Форсированный мат в 2 хода с жертвой фигуры или вскрытием линии',
    category: 'mate2',
    difficulty: 'medium',
  },
  {
    label: 'Эндшпиль',
    prompt: 'Тактический или пешечный прорыв в ладейном или пешечном эндшпиле',
    category: 'endgame',
    difficulty: 'hard',
  },
];

interface CrmPuzzleAiPanelProps {
  activeBoardFen: string;
  recordedMoves: string[];
  pgnContext?: string;
  onApplyDraftToBuilder: (draft: AiPuzzleDraft) => void;
  onSaveDraftDirectly: (draft: AiPuzzleDraft) => Promise<boolean>;
  onNotice: (message: string | null) => void;
  onError: (message: string | null) => void;
}

export const CrmPuzzleAiPanel: React.FC<CrmPuzzleAiPanelProps> = ({
  activeBoardFen,
  recordedMoves,
  pgnContext,
  onApplyDraftToBuilder,
  onSaveDraftDirectly,
  onNotice,
  onError,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [count, setCount] = useState(1);
  const [difficulty, setDifficulty] = useState<PuzzleDifficulty>('medium');
  const [category, setCategory] = useState<PuzzleTopicCategory | 'auto'>('auto');
  const [useCurrentPosition, setUseCurrentPosition] = useState(false);
  const [autoFillBuilder, setAutoFillBuilder] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [isBatchSaving, setIsBatchSaving] = useState(false);
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [savedIndices, setSavedIndices] = useState<number[]>([]);
  const [drafts, setDrafts] = useState<AiPuzzleDraft[]>([]);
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

  const handleCancelGenerate = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = prompt.trim();
    if (cleaned.length < 3) {
      onError('Опишите для Gemini, какие задачи нужно создать (например: «Вилка конём для новичков»).');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    onError(null);
    onNotice(null);
    setIsGenerating(true);
    setSavedIndices([]);
    setWarnings([]);

    try {
      const res = await generatePuzzlesWithGemini(
        {
          prompt: cleaned,
          count: useCurrentPosition ? 1 : count,
          difficulty,
          category,
          currentFen: useCurrentPosition ? activeBoardFen : undefined,
          useCurrentPosition,
        },
        controller.signal
      );
      setDrafts(res.puzzles);
      setWarnings(res.warnings ?? []);
      void fetchCrmAiPoolStatus().then((status) => {
        if (status) setPoolStatus(status);
      });

      const isSingleMode = useCurrentPosition || count === 1;
      if (isSingleMode && autoFillBuilder && res.puzzles[0]) {
        onApplyDraftToBuilder(res.puzzles[0]);
        onNotice(
          `Gemini сгенерировал задачу «${res.puzzles[0].title}» и сразу заполнил поля и доску конструктора${formatAiMetaNote(res.meta)}.`
        );
      } else {
        onNotice(
          `Gemini подготовил ${res.puzzles.length} ${
            res.puzzles.length === 1 ? 'задачу' : 'задачи'
          } с проверкой легальности ходов${formatAiMetaNote(res.meta)}.`
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onNotice('Генерация отменена.');
      } else {
        onError(err instanceof Error ? err.message : 'Не удалось сгенерировать задачи через Gemini.');
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsGenerating(false);
    }
  };

  const handleAutofillFromBoard = async () => {
    onError(null);
    onNotice(null);
    setIsAutofilling(true);
    try {
      const res = await autofillPuzzleWithGemini({
        fen: activeBoardFen,
        solutionMoves: recordedMoves.length > 0 ? recordedMoves : undefined,
        pgnContext,
        notes: prompt.trim() || undefined,
      });
      onApplyDraftToBuilder(res.puzzle);
      void fetchCrmAiPoolStatus().then((status) => {
        if (status) setPoolStatus(status);
      });
      onNotice(
        (recordedMoves.length > 0
          ? 'Gemini заполнил название, описание, теги и подсказки по вашей позиции и решению'
          : 'Gemini нашёл тактическую линию в текущей позиции и заполнил параметры задачи') +
          `${formatAiMetaNote(res.meta)}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось автозаполнить задачу.');
    } finally {
      setIsAutofilling(false);
    }
  };

  const handleSaveOne = async (draft: AiPuzzleDraft, idx: number) => {
    if (savedIndices.includes(idx) || savingIdx !== null) return;
    setSavingIdx(idx);
    const ok = await onSaveDraftDirectly(draft);
    setSavingIdx(null);
    if (ok) {
      setSavedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
    }
  };

  const handleSaveAll = async () => {
    if (drafts.length === 0 || isBatchSaving) return;
    setIsBatchSaving(true);
    let savedCount = 0;
    for (let i = 0; i < drafts.length; i += 1) {
      if (savedIndices.includes(i)) continue;
      const ok = await onSaveDraftDirectly(drafts[i]);
      if (ok) {
        savedCount += 1;
        setSavedIndices((prev) => (prev.includes(i) ? prev : [...prev, i]));
      }
    }
    setIsBatchSaving(false);
    if (savedCount > 0) {
      onNotice(`В базу добавлено задач: ${savedCount}.`);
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
                ИИ-ассистент Gemini для задач
              </h2>
              <Badge variant="success">chess.js проверка</Badge>
              {poolStatus && poolStatus.totalSlots > 1 && (
                <Badge variant="default">
                  Мульти-API: {poolStatus.availableSlots}/{poolStatus.totalSlots}
                </Badge>
              )}
            </div>
            <p className="text-[12px] text-text-muted">
              Быстрая генерация проверенных задач по теме или автозаполнение описания и подсказок по текущей доске.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="subtle"
            size="sm"
            loading={isAutofilling}
            leftIcon={<Wand2 className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => void handleAutofillFromBoard()}
          >
            Автозаполнить по доске
          </Button>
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
          <div className="flex flex-wrap items-center gap-1.5">
            {PUZZLE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setPrompt(preset.prompt);
                  setCategory(preset.category);
                  setDifficulty(preset.difficulty);
                }}
                className="px-2.5 py-1 rounded-control text-[12px] font-medium bg-sidebar border border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleGenerate(e)} className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-6">
                <label
                  htmlFor="crm-ai-puzzle-prompt"
                  className="block text-[12.5px] font-medium text-text-secondary mb-1.5"
                >
                  Что нужно сгенерировать
                </label>
                <input
                  id="crm-ai-puzzle-prompt"
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Например: 3 задачи на отвлечение ферзя на рейтинг 1300–1500"
                  maxLength={320}
                  className="w-full h-[36px] rounded-control bg-sidebar border border-border-subtle px-3 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div className="lg:col-span-2">
                <Select
                  id="crm-ai-puzzle-category"
                  label="Категория"
                  size="sm"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as PuzzleTopicCategory | 'auto')
                  }
                >
                  <option value="auto">Автовыбор</option>
                  {TOPIC_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="lg:col-span-2">
                <Select
                  id="crm-ai-puzzle-difficulty"
                  label="Сложность"
                  size="sm"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as PuzzleDifficulty)}
                >
                  {PUZZLE_DIFFICULTIES.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="lg:col-span-2">
                <Select
                  id="crm-ai-puzzle-count"
                  label="Количество"
                  size="sm"
                  value={String(useCurrentPosition ? 1 : count)}
                  disabled={useCurrentPosition}
                  onChange={(e) => setCount(Number(e.target.value))}
                >
                  <option value="1">1 задача</option>
                  <option value="2">2 задачи</option>
                  <option value="3">3 задачи</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-[12.5px] text-text-secondary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useCurrentPosition}
                    onChange={(e) => setUseCurrentPosition(e.target.checked)}
                    className="w-4 h-4 accent-accent cursor-pointer"
                  />
                  <span>Использовать текущую позицию на доске</span>
                </label>

                {(useCurrentPosition || count === 1) && (
                  <label className="flex items-center gap-2 text-[12.5px] text-text-secondary cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoFillBuilder}
                      onChange={(e) => setAutoFillBuilder(e.target.checked)}
                      className="w-4 h-4 accent-accent cursor-pointer"
                    />
                    <span>Сразу заполнить конструктор</span>
                  </label>
                )}
              </div>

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
                    : useCurrentPosition || count === 1
                      ? 'Сгенерировать и заполнить'
                      : 'Сгенерировать задачи'}
                </Button>
              </div>
            </div>
          </form>

          {warnings.length > 0 && (
            <div className="rounded-subcard bg-warning/10 border border-warning/30 px-3 py-2 text-[12px] text-warning">
              Часть черновиков не прошла проверку легальности: {warnings[0]}
            </div>
          )}

          {drafts.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-border-subtle">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-text-secondary">
                  Сгенерировано вариантов: {drafts.length}
                </span>
                {drafts.length > 1 && (
                  <Button
                    type="button"
                    variant="subtle"
                    size="sm"
                    loading={isBatchSaving}
                    leftIcon={<Save className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => void handleSaveAll()}
                  >
                    Сохранить все ({drafts.length - savedIndices.length})
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {drafts.map((draft, idx) => {
                  const isSaved = savedIndices.includes(idx);
                  const isSavingThis = savingIdx === idx;
                  return (
                    <div
                      key={`${draft.title}-${idx}`}
                      className="rounded-subcard bg-sidebar border border-border-subtle p-3 space-y-2 flex flex-col justify-between"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-text-primary">
                            {draft.title}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="default">
                              {getPuzzleCategoryLabel(draft.category)}
                            </Badge>
                            <Badge variant="default">
                              {getPuzzleDifficultyLabel(draft.difficulty)} · {draft.rating}
                            </Badge>
                          </div>
                        </div>

                        <p className="text-[12px] text-text-secondary">{draft.description}</p>

                        <div className="text-[11.5px] font-mono text-accent-text bg-surface border border-border-subtle rounded-control px-2 py-1">
                          Решение: {draft.solutionMoves.join(' ')}
                        </div>

                        <div className="text-[11px] text-text-muted font-mono truncate">
                          FEN: {draft.fen}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            onApplyDraftToBuilder(draft);
                            onNotice(`Задача «${draft.title}» загружена в конструктор.`);
                          }}
                        >
                          В конструктор
                        </Button>
                        <Button
                          type="button"
                          variant={isSaved ? 'subtle' : 'primary'}
                          size="sm"
                          disabled={isSaved}
                          loading={isSavingThis}
                          leftIcon={
                            isSaved ? (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Save className="w-3.5 h-3.5" aria-hidden="true" />
                            )
                          }
                          onClick={() => void handleSaveOne(draft, idx)}
                        >
                          {isSaved ? 'Сохранено' : 'Сохранить сразу'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
