import type {LearnCategoryId} from '../chess/learnTypes';
import type {PuzzleDifficulty, PuzzleTopicCategory} from '../chess/puzzleTypes';

export interface AiPuzzleDraft {
  title: string;
  description: string;
  fen: string;
  solutionMoves: string[];
  alternativeMoves?: Record<number, string[]>;
  category: PuzzleTopicCategory;
  difficulty: PuzzleDifficulty;
  rating: number;
  themes: string[];
  hintTheme: string;
  hintPiece: string;
}

export interface AiLessonStepDraft {
  fen: string;
  instruction: string;
  hintText: string;
  expectedMoves: string[];
  opponentReplySan?: string;
  successNote: string;
  hintArrows?: Array<{from: string; to: string; color?: string}>;
}

export interface AiLessonDraft {
  category: LearnCategoryId;
  title: string;
  summary: string;
  orientation: 'w' | 'b';
  steps: AiLessonStepDraft[];
}

export interface AiExecutionMeta {
  slotIndex: number;
  totalSlots: number;
  modelUsed: string;
  failovers: number;
}

export interface GeminiPoolStatus {
  configured: boolean;
  totalSlots: number;
  availableSlots: number;
  cooldownSlots: number;
}

export function formatAiMetaNote(meta?: AiExecutionMeta): string {
  if (!meta) return '';
  if (meta.failovers > 0) {
    return ` (резервный API-канал #${meta.slotIndex}/${meta.totalSlots} · ${meta.modelUsed})`;
  }
  if (meta.totalSlots > 1) {
    return ` (API-канал #${meta.slotIndex}/${meta.totalSlots})`;
  }
  return '';
}

function resolveAiApiUrl(path: string): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env
      ? ((import.meta.env.VITE_AI_SERVER_URL as string | undefined) ?? '').trim().replace(/\/+$/, '')
      : '';
  return base ? `${base}${path}` : path;
}

export async function fetchCrmAiPoolStatus(): Promise<GeminiPoolStatus | null> {
  try {
    const response = await fetch(resolveAiApiUrl('/api/crm/ai/status'));
    if (!response.ok) return null;
    return (await response.json()) as GeminiPoolStatus;
  } catch {
    return null;
  }
}

export interface AiCourseDraft {
  title: string;
  description: string;
  category: LearnCategoryId;
  levelLabel: string;
  lessons: AiLessonDraft[];
}

async function postCrmAi<TReq extends object, TRes>(
  endpoint: string,
  payload: TReq,
  externalSignal?: AbortSignal
): Promise<TRes> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 95_000);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, {once: true});
  }

  let response: Response;
  try {
    response = await fetch(resolveAiApiUrl(endpoint), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new Error(
        'Превышено время ожидания ответа от Gemini (95 сек). Попробуйте уменьшить количество шагов или повторить запрос.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  const rawText = await response.text().catch(() => '');
  let data: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 405 && !data?.error) {
      throw new Error(
        'Ошибка сервера (405): POST-запрос к /api/crm/ai попал на статический хостинг вместо Node.js сервера.'
      );
    }
    const errMsg =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Ошибка сервера (${response.status})${
            rawText && !rawText.trimStart().startsWith('<')
              ? `: ${rawText.trim().slice(0, 180)}`
              : '.'
          }`;
    throw new Error(errMsg);
  }

  return (data ?? {}) as TRes;
}

export async function generatePuzzlesWithGemini(
  params: {
    prompt: string;
    count?: number;
    difficulty?: PuzzleDifficulty;
    category?: PuzzleTopicCategory | 'auto';
    currentFen?: string;
    useCurrentPosition?: boolean;
  },
  signal?: AbortSignal
): Promise<{puzzles: AiPuzzleDraft[]; warnings: string[]; meta?: AiExecutionMeta}> {
  return postCrmAi('/api/crm/ai/generate-puzzles', params, signal);
}

export async function autofillPuzzleWithGemini(
  params: {
    fen: string;
    solutionMoves?: string[];
    pgnContext?: string;
    notes?: string;
  },
  signal?: AbortSignal
): Promise<{puzzle: AiPuzzleDraft; meta?: AiExecutionMeta}> {
  return postCrmAi('/api/crm/ai/autofill-puzzle', params, signal);
}

export async function generateLessonsWithGemini(
  params: {
    prompt: string;
    courseTitle?: string;
    courseCategory?: LearnCategoryId;
    courseLevel?: string;
    existingLessonTitles?: string[];
    lessonCount?: number;
    stepsPerLesson?: number;
  },
  signal?: AbortSignal
): Promise<{lessons: AiLessonDraft[]; warnings: string[]; meta?: AiExecutionMeta}> {
  return postCrmAi('/api/crm/ai/generate-lessons', params, signal);
}

export async function generateCourseWithGemini(
  params: {
    prompt: string;
    category?: LearnCategoryId | 'auto';
    lessonCount?: number;
    stepsPerLesson?: number;
  },
  signal?: AbortSignal
): Promise<{course: AiCourseDraft; warnings: string[]; meta?: AiExecutionMeta}> {
  return postCrmAi('/api/crm/ai/generate-course', params, signal);
}

export async function autofillLessonWithGemini(
  params: {
    courseTitle?: string;
    courseCategory?: LearnCategoryId;
    orientation: 'w' | 'b';
    steps: Array<{
      fen: string;
      expectedMoves: string[];
      opponentReplySan?: string;
      instruction?: string;
    }>;
    notes?: string;
  },
  signal?: AbortSignal
): Promise<{
  title: string;
  summary: string;
  steps: Array<{instruction: string; hintText: string; successNote: string}>;
  meta?: AiExecutionMeta;
}> {
  return postCrmAi('/api/crm/ai/autofill-lesson', params, signal);
}
