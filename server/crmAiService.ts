import {GoogleGenAI} from '@google/genai';
import {Chess} from 'chess.js';
import type {LearnCategoryId} from '../src/chess/learnTypes';
import type {PuzzleDifficulty, PuzzleTopicCategory} from '../src/chess/puzzleTypes';

export interface GeneratedPuzzleDraft {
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

export interface GeneratedLessonStepDraft {
  fen: string;
  instruction: string;
  hintText: string;
  expectedMoves: string[];
  opponentReplySan?: string;
  successNote: string;
  hintArrows?: Array<{from: string; to: string; color?: string}>;
}

export interface GeneratedLessonDraft {
  category: LearnCategoryId;
  title: string;
  summary: string;
  orientation: 'w' | 'b';
  steps: GeneratedLessonStepDraft[];
}

export interface GeneratedCourseDraft {
  title: string;
  description: string;
  category: LearnCategoryId;
  levelLabel: string;
  lessons: GeneratedLessonDraft[];
}

const VALID_PUZZLE_CATEGORIES: ReadonlySet<PuzzleTopicCategory> = new Set([
  'tactics',
  'mate1',
  'mate2',
  'mate3',
  'fork',
  'pin',
  'discovered_attack',
  'defense',
  'endgame',
]);

const VALID_PUZZLE_DIFFICULTIES: ReadonlySet<PuzzleDifficulty> = new Set([
  'beginner',
  'easy',
  'medium',
  'hard',
  'expert',
]);

const VALID_LEARN_CATEGORIES: ReadonlySet<LearnCategoryId> = new Set([
  'basics',
  'tactics',
  'openings',
  'endgame',
]);

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const RATE_LIMIT_COOLDOWN_MS = 65_000;
const INVALID_KEY_COOLDOWN_MS = 10 * 60_000;
const TRANSIENT_COOLDOWN_MS = 10_000;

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

interface KeySlotState {
  slotIndex: number;
  apiKey: string;
  client: GoogleGenAI;
  cooldownUntil: number;
  lastReason: string | null;
}

const slotStateCache = new Map<string, KeySlotState>();

function parseKeyList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function collectConfiguredApiKeys(): string[] {
  const collected: string[] = [];
  const seen = new Set<string>();

  const pushKeys = (raw: string | undefined) => {
    for (const key of parseKeyList(raw)) {
      if (!seen.has(key)) {
        seen.add(key);
        collected.push(key);
      }
    }
  };

  pushKeys(process.env.GEMINI_API_KEY);
  pushKeys(process.env.GEMINI_API_KEYS);
  for (let i = 1; i <= 10; i += 1) {
    pushKeys(process.env[`GEMINI_API_KEY_${i}`]);
  }

  return collected;
}

function getKeySlots(): KeySlotState[] {
  const keys = collectConfiguredApiKeys();
  return keys.map((apiKey, idx) => {
    const existing = slotStateCache.get(apiKey);
    if (existing) {
      existing.slotIndex = idx + 1;
      return existing;
    }
    const created: KeySlotState = {
      slotIndex: idx + 1,
      apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      }),
      cooldownUntil: 0,
      lastReason: null,
    };
    slotStateCache.set(apiKey, created);
    return created;
  });
}

export function getGeminiPoolStatus(): GeminiPoolStatus {
  const slots = getKeySlots();
  const now = Date.now();
  const availableSlots = slots.filter((s) => s.cooldownUntil <= now).length;
  return {
    configured: slots.length > 0,
    totalSlots: slots.length,
    availableSlots,
    cooldownSlots: slots.length - availableSlots,
  };
}

function classifyGeminiError(err: unknown): {
  kind: 'rate_limit' | 'auth' | 'timeout' | 'transient' | 'bad_request' | 'other';
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes('resource_exhausted') ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return {kind: 'rate_limit', message: raw};
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('401') ||
    lower.includes('unauthorized')
  ) {
    return {kind: 'auth', message: raw};
  }
  if (
    lower.includes('timeout') ||
    lower.includes('таймаут') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('504') ||
    lower.includes('aborted')
  ) {
    return {kind: 'timeout', message: raw};
  }
  if (
    lower.includes('503') ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('unavailable')
  ) {
    return {kind: 'transient', message: raw};
  }
  if (lower.includes('400') || lower.includes('invalid_argument')) {
    return {kind: 'bad_request', message: raw};
  }
  return {kind: 'other', message: raw};
}

function mapGeminiError(err: unknown): {statusCode: number; message: string} {
  if (err && typeof err === 'object' && 'statusCode' in err && typeof err.statusCode === 'number') {
    const rawCode = err.statusCode;
    const safeCode =
      Number.isInteger(rawCode) && rawCode >= 400 && rawCode <= 599 && rawCode !== 500
        ? rawCode
        : 502;
    const rawMsg = err instanceof Error ? err.message.trim() : '';
    return {
      statusCode: safeCode,
      message: rawMsg || 'Временная ошибка ИИ-сервиса. Повторите попытку через пару секунд.',
    };
  }
  const classified = classifyGeminiError(err);

  if (classified.kind === 'auth') {
    return {
      statusCode: 403,
      message:
        'Все настроенные API-ключи Gemini отклонены или недействительны. Проверьте ключи в разделе Settings > Secrets.',
    };
  }
  if (classified.kind === 'rate_limit') {
    return {
      statusCode: 429,
      message:
        'Лимит запросов исчерпан на всех доступных API-ключах Gemini. Повторите попытку через минуту или добавьте дополнительный ключ (GEMINI_API_KEY_2).',
    };
  }
  if (classified.kind === 'timeout') {
    return {
      statusCode: 504,
      message:
        'Gemini не успел сформировать такой большой ответ вовремя. Повторите запрос или немного уменьшите количество шагов/уроков.',
    };
  }
  if (classified.kind === 'bad_request') {
    return {
      statusCode: 400,
      message: `Некорректный запрос к Gemini API: ${classified.message || 'проверьте параметры запроса.'}`,
    };
  }
  return {
    statusCode: 502,
    message: `Не удалось получить ответ от Gemini: ${classified.message || 'временная ошибка сервиса.'}`,
  };
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Таймаут запроса (${label}, ${Math.round(ms / 1000)}с).`));
    }, ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export type RequestedThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export function resolveThinkingLevelForModel(
  modelName: string,
  requested?: RequestedThinkingLevel
): 'minimal' | 'low' | 'medium' | 'high' | undefined {
  // Gemini 4 models (gemini-4-hydrogen, etc.) do not support THINKING_LEVEL_MINIMAL;
  // map 'minimal' -> 'low' so low-latency intent stays valid across all models.
  if (modelName === PRIMARY_MODEL || modelName.startsWith('gemini-4')) {
    if (!requested) return 'medium';
    return requested === 'minimal' ? 'low' : requested;
  }
  return undefined;
}

async function callGeminiJsonWithMeta<T>(params: {
  input: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
  thinkingLevel?: RequestedThinkingLevel;
  primaryTimeoutMs?: number;
  fallbackTimeoutMs?: number;
  preferFastModel?: boolean;
  deadlineAt?: number;
}): Promise<{data: T; meta: AiExecutionMeta}> {
  const slots = getKeySlots();
  if (slots.length === 0) {
    const err = new Error(
      'API-ключ Gemini (GEMINI_API_KEY) не настроен на сервере. Укажите один или несколько ключей в Settings > Secrets.'
    ) as Error & {statusCode?: number};
    err.statusCode = 503;
    throw err;
  }

  const now = Date.now();
  const readySlots = slots.filter((s) => s.cooldownUntil <= now);
  const coolingSlots = slots
    .filter((s) => s.cooldownUntil > now)
    .sort((a, b) => a.cooldownUntil - b.cooldownUntil);
  const orderedSlots = [...readySlots, ...coolingSlots];

  const modelsToTry = params.preferFastModel
    ? ([FALLBACK_MODEL, PRIMARY_MODEL] as const)
    : ([PRIMARY_MODEL, FALLBACK_MODEL] as const);
  let lastError: unknown = null;
  let attempts = 0;

  for (const modelName of modelsToTry) {
    let sawOnlyRateOrTransient = true;
    let transientFailuresOnModel = 0;
    const baseModelTimeoutMs =
      modelName === PRIMARY_MODEL
        ? (params.primaryTimeoutMs ?? 24_000)
        : (params.fallbackTimeoutMs ?? 18_000);

    for (const slot of orderedSlots) {
      const remainingBudget = params.deadlineAt ? params.deadlineAt - Date.now() : baseModelTimeoutMs;
      if (remainingBudget < 3_500) {
        if (!lastError) {
          lastError = new Error(`Таймаут запроса (${modelName}, 46с).`);
        }
        throw lastError;
      }
      const perCallTimeoutMs = Math.max(
        3_000,
        Math.min(baseModelTimeoutMs, remainingBudget - 400)
      );

      attempts += 1;
      try {
        const resolvedThinkingLevel = resolveThinkingLevelForModel(
          modelName,
          params.thinkingLevel
        );
        const interaction = await withTimeout(
          slot.client.interactions.create({
            model: modelName,
            input: params.input,
            system_instruction: params.systemInstruction,
            ...(resolvedThinkingLevel
              ? {
                  generation_config: {
                    thinking_level: resolvedThinkingLevel,
                  },
                }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: params.schema,
            },
            store: false,
          }),
          perCallTimeoutMs,
          modelName
        );

        const rawText = interaction.output_text?.trim() ?? '';
        const text = rawText
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        if (!text) {
          throw new SyntaxError('Модель вернула пустой ответ.');
        }

        const parsed = JSON.parse(text) as T;

        // Clear cooldown on successful response
        slot.cooldownUntil = 0;
        slot.lastReason = null;

        return {
          data: parsed,
          meta: {
            slotIndex: slot.slotIndex,
            totalSlots: slots.length,
            modelUsed: modelName,
            failovers: attempts - 1,
          },
        };
      } catch (err) {
        lastError = err;
        const classified = classifyGeminiError(err);

        if (classified.kind === 'rate_limit') {
          slot.cooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
          slot.lastReason = 'rate_limit';
          continue;
        }
        if (classified.kind === 'auth') {
          slot.cooldownUntil = Date.now() + INVALID_KEY_COOLDOWN_MS;
          slot.lastReason = 'auth';
          continue;
        }
        if (classified.kind === 'timeout') {
          // Latency timeout belongs to model complexity, not API key slot: immediately switch model.
          break;
        }
        if (err instanceof SyntaxError) {
          // Malformed/empty JSON output: allow failing over to the next model instead of aborting.
          break;
        }
        if (classified.kind === 'transient') {
          slot.cooldownUntil = Date.now() + TRANSIENT_COOLDOWN_MS;
          slot.lastReason = 'transient';
          transientFailuresOnModel += 1;
          if (modelName === PRIMARY_MODEL && transientFailuresOnModel >= 2) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 150));
          continue;
        }

        // If there is still another model to try (e.g. preferFastModel falling back to PRIMARY_MODEL), keep trying
        if (modelName === modelsToTry[modelsToTry.length - 1]) {
          sawOnlyRateOrTransient = false;
        }
        break;
      }
    }

    if (!sawOnlyRateOrTransient) {
      break;
    }
  }

  throw lastError;
}

function clampRating(raw: unknown, fallback = 1250): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(400, Math.min(3200, Math.round(n)));
}

function cleanText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function hasBothKings(chess: Chess): boolean {
  const board = chess.board();
  let whiteKings = 0;
  let blackKings = 0;
  for (const row of board) {
    for (const sq of row) {
      if (sq?.type === 'k') {
        if (sq.color === 'w') whiteKings += 1;
        else blackKings += 1;
      }
    }
  }
  return whiteKings === 1 && blackKings === 1;
}

function validatePuzzleDraft(
  raw: Record<string, unknown>,
  forcedFen?: string
): {ok: true; puzzle: GeneratedPuzzleDraft} | {ok: false; error: string; legalMovesHint?: string} {
  const fenRaw = forcedFen ?? (typeof raw.fen === 'string' ? raw.fen.trim() : '');
  if (!fenRaw) {
    return {ok: false, error: 'Отсутствует FEN позиции.'};
  }

  let chess: Chess;
  try {
    chess = new Chess(fenRaw);
  } catch (e) {
    return {
      ok: false,
      error: `Некорректный FEN "${fenRaw}": ${e instanceof Error ? e.message : 'ошибка формата'}`,
    };
  }

  if (!hasBothKings(chess)) {
    return {
      ok: false,
      error: `В позиции "${fenRaw}" должны присутствовать ровно один белый и один чёрный король.`,
    };
  }

  const rawMoves = Array.isArray(raw.solutionMoves)
    ? raw.solutionMoves.map((m) => String(m).trim()).filter(Boolean)
    : [];
  if (rawMoves.length === 0) {
    const legal = chess.moves().slice(0, 12).join(', ');
    return {
      ok: false,
      error: 'Массив solutionMoves пуст.',
      legalMovesHint: `Легальные ходы в FEN: ${legal}`,
    };
  }

  // Ensure odd number of plies so puzzle ends on solver's move
  const trimmedMoves = rawMoves.length % 2 === 0 ? rawMoves.slice(0, -1) : rawMoves;
  if (trimmedMoves.length === 0 || trimmedMoves.length > 11) {
    return {
      ok: false,
      error: 'solutionMoves должен содержать от 1 до 11 полуходов (нечётное число).',
    };
  }

  const canonicalMoves: string[] = [];
  for (let i = 0; i < trimmedMoves.length; i += 1) {
    const moveStr = trimmedMoves[i];
    const legalVerbose = chess.moves({verbose: true});
    const matched = legalVerbose.find(
      (m) =>
        m.san === moveStr ||
        m.san.replace(/[+#]/g, '') === moveStr.replace(/[+#]/g, '') ||
        `${m.from}${m.to}${m.promotion ?? ''}` === moveStr
    );
    if (!matched) {
      const legalSample = legalVerbose.map((m) => m.san).slice(0, 14).join(', ');
      return {
        ok: false,
        error: `Ход #${i + 1} "${moveStr}" нелегален в позиции "${chess.fen()}".`,
        legalMovesHint: `Допустимые ходы на этом шаге: ${legalSample}`,
      };
    }
    const executed = chess.move(matched.san);
    canonicalMoves.push(executed.san);
  }

  const rawCategory = String(raw.category ?? 'tactics').trim() as PuzzleTopicCategory;
  let category: PuzzleTopicCategory = VALID_PUZZLE_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'tactics';
  if (chess.isCheckmate()) {
    const fullMoves = Math.ceil(canonicalMoves.length / 2);
    if (fullMoves === 1) category = 'mate1';
    else if (fullMoves === 2) category = 'mate2';
    else if (fullMoves === 3) category = 'mate3';
  }

  const rawDiff = String(raw.difficulty ?? 'medium').trim() as PuzzleDifficulty;
  const difficulty: PuzzleDifficulty = VALID_PUZZLE_DIFFICULTIES.has(rawDiff)
    ? rawDiff
    : 'medium';

  const title = cleanText(raw.title, 92, 'Тактическая задача');
  const description = cleanText(
    raw.description,
    480,
    'Найдите сильнейшее продолжение за активную сторону.'
  );
  const themes = Array.isArray(raw.themes)
    ? Array.from(
        new Set(
          raw.themes
            .map((t) => cleanText(t, 40))
            .filter(Boolean)
            .slice(0, 6)
        )
      )
    : ['Тактика'];

  const hintTheme = cleanText(
    raw.hintTheme,
    240,
    'Ищите форсирующий ход с созданием двойной угрозы или атаки на короля.'
  );
  const hintPiece = cleanText(
    raw.hintPiece,
    240,
    'Обратите внимание на самую активную фигуру вашей стороны.'
  );

  const normalizedInitialFen = new Chess(fenRaw).fen();

  return {
    ok: true,
    puzzle: {
      title: title.length >= 3 ? title : 'Тактическая задача',
      description,
      fen: normalizedInitialFen,
      solutionMoves: canonicalMoves,
      category,
      difficulty,
      rating: clampRating(raw.rating, 1300),
      themes: themes.length > 0 ? themes : ['Тактика'],
      hintTheme,
      hintPiece,
    },
  };
}

interface StepValidationFailure {
  index: number;
  error: string;
}

interface LessonDraftPartialValidation {
  category: LearnCategoryId;
  title: string;
  summary: string;
  orientation: 'w' | 'b';
  stepsByIndex: Array<GeneratedLessonStepDraft | null>;
  failedSteps: StepValidationFailure[];
  warnings: string[];
}

export function validateSingleLessonStep(
  rawStep: Record<string, unknown>,
  stepNumber: number,
  lessonTitle: string,
  prevValidatedStep: GeneratedLessonStepDraft | null
):
  | {ok: true; step: GeneratedLessonStepDraft; warning?: string}
  | {ok: false; error: string} {
  const rawFenInput = typeof rawStep.fen === 'string' ? rawStep.fen.trim() : '';

  let seqFen: string | null = null;
  if (prevValidatedStep && prevValidatedStep.expectedMoves[0]) {
    try {
      const seqChess = new Chess(prevValidatedStep.fen);
      const mv1 = seqChess.move(prevValidatedStep.expectedMoves[0]);
      if (mv1) {
        if (prevValidatedStep.opponentReplySan) {
          seqChess.move(prevValidatedStep.opponentReplySan);
        }
        seqFen = seqChess.fen();
      }
    } catch {
      seqFen = null;
    }
  }

  const rawExpected = Array.isArray(rawStep.expectedMoves)
    ? rawStep.expectedMoves.map((m) => String(m).trim()).filter(Boolean)
    : [];
  if (rawExpected.length === 0) {
    return {
      ok: false,
      error: `Урок "${lessonTitle}", шаг ${stepNumber}: не указан expectedMoves.`,
    };
  }

  const candidateFens: string[] = [];
  if (rawStep.sequentialFromPreviousStep === true && seqFen) {
    candidateFens.push(seqFen);
  }
  if (rawFenInput) {
    candidateFens.push(rawFenInput);
  }
  if (seqFen && !candidateFens.includes(seqFen)) {
    candidateFens.push(seqFen);
  }

  let chess: Chess | null = null;
  let canonicalExpected: string[] = [];
  let primaryVerbose: {from: string; to: string; san: string; promotion?: string} | null = null;
  let lastAttemptError = '';

  for (const candidateFen of candidateFens) {
    let probe: Chess;
    try {
      probe = new Chess(candidateFen);
    } catch {
      lastAttemptError = `некорректный FEN "${candidateFen}"`;
      continue;
    }

    if (!hasBothKings(probe)) {
      lastAttemptError = `в FEN "${candidateFen}" должны быть оба короля`;
      continue;
    }

    const movesVerbose = probe.moves({verbose: true});
    const matchedExpected: string[] = [];
    let firstMatched: (typeof movesVerbose)[number] | null = null;
    let missingCandidate: string | null = null;

    for (const candidate of rawExpected) {
      const matched = movesVerbose.find(
        (m) =>
          m.san === candidate ||
          m.san.replace(/[+#]/g, '') === candidate.replace(/[+#]/g, '') ||
          `${m.from}${m.to}${m.promotion ?? ''}` === candidate
      );
      if (!matched) {
        missingCandidate = candidate;
        break;
      }
      if (!firstMatched) firstMatched = matched;
      if (!matchedExpected.includes(matched.san)) {
        matchedExpected.push(matched.san);
      }
    }

    if (missingCandidate || matchedExpected.length === 0 || !firstMatched) {
      const legalSample = movesVerbose.map((m) => m.san).slice(0, 12).join(', ');
      lastAttemptError = `ход "${missingCandidate ?? rawExpected[0]}" нелегален в FEN "${probe.fen()}". Допустимые ходы: ${legalSample}`;
      continue;
    }

    chess = probe;
    canonicalExpected = matchedExpected;
    primaryVerbose = firstMatched;
    break;
  }

  if (!chess || !primaryVerbose || canonicalExpected.length === 0) {
    return {
      ok: false,
      error: `Урок "${lessonTitle}", шаг ${stepNumber}: ${lastAttemptError || `некорректный FEN "${rawFenInput}".`}`,
    };
  }

  let canonicalReply: string | undefined;
  let warning: string | undefined;
  const replyRaw =
    typeof rawStep.opponentReplySan === 'string' ? rawStep.opponentReplySan.trim() : '';
  if (replyRaw && primaryVerbose) {
    const afterPlayer = new Chess(chess.fen());
    afterPlayer.move(primaryVerbose.san);
    if (!afterPlayer.isGameOver()) {
      const replyLegal = afterPlayer.moves({verbose: true});
      const matchedReply = replyLegal.find(
        (m) =>
          m.san === replyRaw ||
          m.san.replace(/[+#]/g, '') === replyRaw.replace(/[+#]/g, '') ||
          `${m.from}${m.to}${m.promotion ?? ''}` === replyRaw
      );
      if (matchedReply) {
        canonicalReply = matchedReply.san;
      } else {
        // Keep valid player move instead of throwing away the whole step when optional reply is slightly off
        warning = `Урок "${lessonTitle}", шаг ${stepNumber}: ответ соперника "${replyRaw}" пропущен (нелегален после ${primaryVerbose.san}).`;
      }
    }
  }

  return {
    ok: true,
    step: {
      fen: chess.fen(),
      instruction: cleanText(
        rawStep.instruction,
        380,
        'Найдите сильнейший ход в текущей позиции.'
      ),
      hintText: cleanText(
        rawStep.hintText,
        280,
        primaryVerbose
          ? `Обратите внимание на ход фигурой с поля ${primaryVerbose.from}.`
          : 'Оцените активные возможности ваших фигур.'
      ),
      expectedMoves: canonicalExpected,
      ...(canonicalReply ? {opponentReplySan: canonicalReply} : {}),
      successNote: cleanText(
        rawStep.successNote,
        280,
        `Отлично! Точный ход — ${canonicalExpected[0]}.`
      ),
      ...(primaryVerbose
        ? {hintArrows: [{from: primaryVerbose.from, to: primaryVerbose.to, color: '#66B85A'}]}
        : {}),
    },
    ...(warning ? {warning} : {}),
  };
}

export function validateLessonDraftPartial(
  raw: Record<string, unknown>,
  fallbackCategory: LearnCategoryId = 'tactics'
): LessonDraftPartialValidation {
  const rawCategory = String(raw.category ?? fallbackCategory).trim() as LearnCategoryId;
  const category: LearnCategoryId = VALID_LEARN_CATEGORIES.has(rawCategory)
    ? rawCategory
    : fallbackCategory;
  const orientation: 'w' | 'b' = raw.orientation === 'b' ? 'b' : 'w';
  const title = cleanText(raw.title, 115, 'Интерактивный урок');
  const summary = cleanText(
    raw.summary,
    380,
    'Практический урок по отработке ключевого приёма на доске.'
  );

  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const stepsByIndex: Array<GeneratedLessonStepDraft | null> = [];
  const failedSteps: StepValidationFailure[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < rawSteps.length; i += 1) {
    const prevValid = i > 0 ? (stepsByIndex[i - 1] ?? null) : null;
    const res = validateSingleLessonStep(
      ((rawSteps[i] ?? {}) as Record<string, unknown>),
      i + 1,
      title,
      prevValid
    );
    if (res.ok) {
      stepsByIndex.push(res.step);
      if (res.warning) warnings.push(res.warning);
    } else {
      stepsByIndex.push(null);
      failedSteps.push({index: i, error: res.error});
    }
  }

  return {
    category,
    title: title.length >= 2 ? title : 'Интерактивный урок',
    summary,
    orientation,
    stepsByIndex,
    failedSteps,
    warnings,
  };
}

export function validateLessonDraft(
  raw: Record<string, unknown>,
  fallbackCategory: LearnCategoryId = 'tactics'
): {ok: true; lesson: GeneratedLessonDraft; warnings: string[]} | {ok: false; error: string} {
  const partial = validateLessonDraftPartial(raw, fallbackCategory);
  if (partial.stepsByIndex.length === 0) {
    return {ok: false, error: `Урок "${partial.title}" не содержит шагов.`};
  }
  if (partial.failedSteps.length > 0) {
    return {ok: false, error: partial.failedSteps[0].error};
  }
  return {
    ok: true,
    lesson: {
      category: partial.category,
      title: partial.title,
      summary: partial.summary,
      orientation: partial.orientation,
      steps: partial.stepsByIndex.filter((s): s is GeneratedLessonStepDraft => s !== null),
    },
    warnings: partial.warnings,
  };
}

const PUZZLE_OBJECT_SCHEMA = {
  type: 'object',
  properties: {
    title: {type: 'string', description: 'Короткое понятное название задачи на русском (3-80 символов).'},
    description: {type: 'string', description: 'Задание ученику на русском (что нужно найти в позиции).'},
    fen: {type: 'string', description: 'Валидная FEN-строка с обоими королями и корректной очередью хода.'},
    solutionMoves: {
      type: 'array',
      items: {type: 'string'},
      description: 'Точная линия решения в стандартной нотации SAN (нечётная длина: 1, 3 или 5 полуходов; ход решающего, ответ соперника, ход решающего...).',
    },
    category: {
      type: 'string',
      enum: ['tactics', 'mate1', 'mate2', 'mate3', 'fork', 'pin', 'discovered_attack', 'defense', 'endgame'],
    },
    difficulty: {
      type: 'string',
      enum: ['beginner', 'easy', 'medium', 'hard', 'expert'],
    },
    rating: {type: 'integer', description: 'Рейтинг сложности от 600 до 2600.'},
    themes: {
      type: 'array',
      items: {type: 'string'},
      description: '2-4 коротких тега на русском (например: Вилка, Слабость 8-й горизонтали).',
    },
    hintTheme: {type: 'string', description: 'Подсказка 1 уровня — тактическая идея без прямого ответа.'},
    hintPiece: {type: 'string', description: 'Подсказка 2 уровня — какая фигура или направление ключевые.'},
  },
  required: [
    'title',
    'description',
    'fen',
    'solutionMoves',
    'category',
    'difficulty',
    'rating',
    'themes',
    'hintTheme',
    'hintPiece',
  ],
};

const LESSON_OBJECT_SCHEMA = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: ['basics', 'tactics', 'openings', 'endgame'],
      description: 'Раздел обучения: basics, tactics, openings или endgame.',
    },
    title: {type: 'string', description: 'Название урока на русском.'},
    summary: {type: 'string', description: 'Краткая теория/описание урока на русском (1-2 предложения).'},
    orientation: {type: 'string', enum: ['w', 'b']},
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sequentialFromPreviousStep: {
            type: 'boolean',
            description:
              'Укажи true для шагов 2, 3, ..., если позиция получается сразу после expectedMoves[0] и opponentReplySan предыдущего шага.',
          },
          fen: {
            type: 'string',
            description:
              'Валидная FEN-позиция для шага. Для шагов 2+ с sequentialFromPreviousStep: true можно оставить "" — сервер вычислит её сам.',
          },
          instruction: {type: 'string', description: 'Понятное задание ученику на русском.'},
          hintText: {type: 'string', description: 'Подсказка для ученика без спойлера точной нотации.'},
          expectedMoves: {
            type: 'array',
            items: {type: 'string'},
            description: 'Правильный ход (или ходы) в стандартной нотации SAN, легальные в данной FEN.',
          },
          opponentReplySan: {
            type: 'string',
            description: 'Опциональный ответ соперника в SAN после expectedMoves[0] (пустая строка если не нужен).',
          },
          successNote: {type: 'string', description: 'Короткий комментарий после верного хода.'},
        },
        required: ['instruction', 'hintText', 'expectedMoves', 'successNote'],
      },
    },
  },
  required: ['category', 'title', 'summary', 'orientation', 'steps'],
};

const PUZZLE_SYSTEM_INSTRUCTION = `Ты — опытный шахматный тренер и методист платформы Chessium.
Твоя задача — создавать достоверные, 100% легальные по правилам шахмат учебные задачи и тактические позиции.
Критические правила для шахматной точности:
1. Всегда проверяй мысленно легальность каждого хода в FEN: наличие обоих королей (ровно 1 белый 'K' и 1 чёрный 'k'), корректный счётчик полей FEN (ровно 6 полей: доска, очередь хода w/b, рокировки, взятие на проходе, полуходы, номер хода), отсутствие невозможных шахов или взятий.
2. Поле solutionMoves ДОЛЖНО содержать НЕЧЁТНОЕ количество полуходов (1, 3 или 5), чтобы задача заканчивалась ходом решающей стороны.
3. Все ходы в solutionMoves — в стандартной английской алгебраической нотации SAN (например: Nf3, Qxc7+, O-O, e8=Q#, Qxf7#).
4. Для тактической задачи делай решение однозначным и форсированным (например, явный мат, выигрыш фигуры вилкой/связкой/рентгеном, прорыв пешки в эндшпиле).
5. Все тексты для пользователя (title, description, themes, hintTheme, hintPiece) пиши грамотно и живо на русском языке.`;

const LESSON_SYSTEM_INSTRUCTION = `Ты — опытный шахматный тренер-методист платформы Chessium.
Создавай интерактивные пошаговые шахматные уроки на русском языке.
Критические правила:
1. Первый шаг и любой независимый шаг (sequentialFromPreviousStep: false) обязаны содержать валидный FEN (ровно 6 полей, оба короля 'K' и 'k' присутствуют, очередь хода соответствует стороне ученика).
2. Для дебютных уроков и последовательных комбинаций начинай с точного FEN (для начальной позиции: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1") и ставь sequentialFromPreviousStep: true на шагах 2, 3, 4... — в них поле fen можно оставлять пустым "", чтобы сервер сам точно обновил позицию после expectedMoves[0] и opponentReplySan предыдущего шага.
3. Если шаги — отдельные учебные позиции (например, демонстрация ходов разных фигур или независимые упражнения), ставь sequentialFromPreviousStep: false и указывай для каждого шага свой корректный FEN с обоими королями ('K' и 'k').
4. Ход в expectedMoves должен быть 100% легальным в указанной (или следующей из предыдущего шага) позиции и записан в стандартной английской нотации SAN (e4, Nf3, Bc4, Nc3, Bb5, O-O, Qxf7#).
5. Если указан opponentReplySan, он обязан быть легальным ответом сразу после expectedMoves[0] (если позиция учебная без ответа соперника, оставь пустую строку "").
6. Объяснения, инструкции, подсказки и комментарии пиши ясно, методично и ёмко на русском языке.`;

const AUTOFILL_LESSON_TEXT_INSTRUCTION = `Ты — опытный шахматный тренер платформы Chessium.
Позиции и ходы урока уже заданы и проверены на доске. Твоя задача — только написать понятные, живые учебные тексты на русском языке.
Требования к стилю:
1. instruction — 1 короткое чёткое предложение: какая цель на этом шаге (не пиши сухую нотацию вроде "Сделайте Nf3", опиши задачу фигурой или идеей).
2. hintText — 1 короткая подсказка (какая фигура, диагональ, вертикаль или тактическая идея работает, без прямого спойлера точного хода).
3. successNote — 1 короткая фраза после верного хода (почему этот ход силён).
4. Соблюдай точное количество и порядок шагов.`;

export async function generatePuzzlesWithAi(params: {
  prompt: string;
  count?: number;
  difficulty?: PuzzleDifficulty | string;
  category?: PuzzleTopicCategory | 'auto' | string;
  currentFen?: string;
  useCurrentPosition?: boolean;
}): Promise<{puzzles: GeneratedPuzzleDraft[]; warnings: string[]; meta: AiExecutionMeta}> {
  const count = Math.max(1, Math.min(5, Math.floor(params.count ?? 1)));
  const useCurrentFen = Boolean(params.useCurrentPosition && params.currentFen?.trim());
  const forcedFen = useCurrentFen ? new Chess(params.currentFen!.trim()).fen() : undefined;

  const userPromptLines = [
    `Запрос администратора: "${params.prompt.trim()}"`,
    `Количество задач: ${forcedFen ? 1 : count}.`,
    params.difficulty ? `Целевая сложность: ${params.difficulty}.` : '',
    params.category && params.category !== 'auto'
      ? `Целевая категория: ${params.category}.`
      : 'Категорию подбери автоматически по сути комбинации.',
    forcedFen
      ? `ОБЯЗАТЕЛЬНО используй точную стартовую позицию FEN: "${forcedFen}". Найди в ней сильнейшую тактическую линию или мат.`
      : 'Создай интересные, чистые, нетривиальные (но корректные) шахматные позиции с чётким форсированным решением.',
  ]
    .filter(Boolean)
    .join('\n');

  const responseSchema = {
    type: 'object',
    properties: {
      puzzles: {
        type: 'array',
        items: PUZZLE_OBJECT_SCHEMA,
      },
    },
    required: ['puzzles'],
  };

  let callRes = await callGeminiJsonWithMeta<{puzzles?: Array<Record<string, unknown>>}>({
    input: userPromptLines,
    systemInstruction: PUZZLE_SYSTEM_INSTRUCTION,
    schema: responseSchema,
    thinkingLevel: 'medium',
  });
  let rawResponse = callRes.data;
  let lastMeta = callRes.meta;

  const validated: GeneratedPuzzleDraft[] = [];
  const warnings: string[] = [];
  let candidates = Array.isArray(rawResponse.puzzles) ? rawResponse.puzzles : [];

  for (let round = 0; round < 2; round += 1) {
    const failedFeedback: string[] = [];
    const roundValid: GeneratedPuzzleDraft[] = [];

    for (let i = 0; i < candidates.length; i += 1) {
      const check = validatePuzzleDraft(candidates[i] ?? {}, forcedFen);
      if (check.ok) {
        roundValid.push(check.puzzle);
      } else {
        failedFeedback.push(
          `Задача #${i + 1}: ${check.error}${check.legalMovesHint ? ` (${check.legalMovesHint})` : ''}`
        );
      }
    }

    validated.push(...roundValid);
    const remainingNeeded = (forcedFen ? 1 : count) - validated.length;
    if (remainingNeeded <= 0 || failedFeedback.length === 0 || round === 1) {
      if (failedFeedback.length > 0 && round === 1) {
        warnings.push(...failedFeedback);
      }
      break;
    }

    // Self-healing repair pass with exact chess.js diagnostics
    callRes = await callGeminiJsonWithMeta<{puzzles?: Array<Record<string, unknown>>}>({
      input: [
        `Нужно исправить и пересоздать ${remainingNeeded} задач(и) по запросу: "${params.prompt.trim()}".`,
        forcedFen ? `Используй FEN: "${forcedFen}".` : '',
        'Предыдущие варианты не прошли строгую шахматную проверку chess.js:',
        ...failedFeedback,
        'Пожалуйста, верни новые корректные задачи без ошибок нотации и с легальными ходами.',
      ]
        .filter(Boolean)
        .join('\n'),
      systemInstruction: PUZZLE_SYSTEM_INSTRUCTION,
      schema: responseSchema,
      thinkingLevel: 'low',
    });
    rawResponse = callRes.data;
    lastMeta = callRes.meta;
    candidates = Array.isArray(rawResponse.puzzles) ? rawResponse.puzzles : [];
  }

  if (validated.length === 0) {
    throw new Error(
      `ИИ сгенерировал позиции с ошибками шахматной валидации: ${warnings[0] ?? 'попробуйте уточнить запрос.'}`
    );
  }

  return {
    puzzles: validated.slice(0, forcedFen ? 1 : count),
    warnings,
    meta: lastMeta,
  };
}

export async function autofillPuzzleWithAi(params: {
  fen: string;
  solutionMoves?: string[];
  pgnContext?: string;
  notes?: string;
}): Promise<{puzzle: GeneratedPuzzleDraft; meta: AiExecutionMeta}> {
  const normalizedFen = new Chess(params.fen.trim()).fen();
  const hasMoves = Array.isArray(params.solutionMoves) && params.solutionMoves.length > 0;
  const chessProbe = new Chess(normalizedFen);
  const legalFirstMoves = chessProbe.moves().slice(0, 20).join(', ');

  const input = [
    `Позиция FEN: "${normalizedFen}"`,
    hasMoves
      ? `Уже записанное решение (не меняй его, используй точно эти ходы): ${JSON.stringify(params.solutionMoves)}`
      : `Ходы решения ещё не записаны — найди сильнейшую форсированную линию (нечётное число полуходов: 1, 3 или 5). Легальные первые ходы: ${legalFirstMoves}`,
    params.pgnContext ? `Контекст PGN: ${params.pgnContext.slice(0, 800)}` : '',
    params.notes ? `Пожелание администратора: ${params.notes}` : '',
    'Заполни название, описание задания, категорию, сложность, рейтинг, темы и 2 подсказки на русском языке.',
  ]
    .filter(Boolean)
    .join('\n');

  const firstCall = await callGeminiJsonWithMeta<Record<string, unknown>>({
    input,
    systemInstruction: PUZZLE_SYSTEM_INSTRUCTION,
    schema: PUZZLE_OBJECT_SCHEMA,
    thinkingLevel: hasMoves ? 'medium' : 'high',
  });
  const raw = firstCall.data;

  if (hasMoves) {
    raw.solutionMoves = params.solutionMoves;
  }

  const check = validatePuzzleDraft(raw, normalizedFen);
  if (check.ok) {
    return {puzzle: check.puzzle, meta: firstCall.meta};
  }

  // Repair once if Gemini guessed an illegal line when moves weren't pre-recorded
  const repairCall = await callGeminiJsonWithMeta<Record<string, unknown>>({
    input: [
      input,
      `Ошибка проверки предыдущего ответа: ${check.error}`,
      check.legalMovesHint ?? '',
      'Исправь solutionMoves, чтобы каждый ход был строго легальным.',
    ]
      .filter(Boolean)
      .join('\n'),
    systemInstruction: PUZZLE_SYSTEM_INSTRUCTION,
    schema: PUZZLE_OBJECT_SCHEMA,
    thinkingLevel: 'high',
  });
  const repaired = repairCall.data;

  if (hasMoves) {
    repaired.solutionMoves = params.solutionMoves;
  }

  const recheck = validatePuzzleDraft(repaired, normalizedFen);
  if (!recheck.ok) {
    throw new Error(recheck.error);
  }
  return {puzzle: recheck.puzzle, meta: repairCall.meta};
}

async function repairFailedStepsInLesson(params: {
  prompt: string;
  partial: LessonDraftPartialValidation;
  deadlineAt?: number;
}): Promise<{
  lesson: GeneratedLessonDraft | null;
  warnings: string[];
  meta?: AiExecutionMeta;
}> {
  const {partial} = params;
  const repairSchema = {
    type: 'object',
    properties: {
      steps: LESSON_OBJECT_SCHEMA.properties.steps,
    },
    required: ['steps'],
  };

  const failedDescription = partial.failedSteps
    .map((f) => {
      const prevStep = f.index > 0 ? partial.stepsByIndex[f.index - 1] : null;
      let prevHint = '';
      if (prevStep && prevStep.expectedMoves[0]) {
        try {
          const seq = new Chess(prevStep.fen);
          const mv = seq.move(prevStep.expectedMoves[0]);
          if (mv) {
            if (prevStep.opponentReplySan) seq.move(prevStep.opponentReplySan);
            prevHint = ` | Если шаг последовательный после шага #${f.index} (${prevStep.expectedMoves[0]}${prevStep.opponentReplySan ? ` ${prevStep.opponentReplySan}` : ''}), точный FEN: "${seq.fen()}", легальные ходы: ${seq.moves().slice(0, 14).join(', ')}`;
          }
        } catch {
          prevHint = '';
        }
      }
      return `- Шаг #${f.index + 1}: ${f.error}${prevHint}`;
    })
    .join('\n');

  const validContext = partial.stepsByIndex
    .map((s, idx) =>
      s
        ? `Шаг #${idx + 1} (уже валиден): ход=${s.expectedMoves[0]}${s.opponentReplySan ? `, ответ=${s.opponentReplySan}` : ''}, тема="${s.instruction}"`
        : null
    )
    .filter(Boolean)
    .join('\n');

  const repairCall = await callGeminiJsonWithMeta<{steps?: Array<Record<string, unknown>>}>({
    input: [
      `Исходный запрос урока "${partial.title}": "${params.prompt.trim()}"`,
      validContext ? `Успешные шаги урока (для сохранения контекста):\n${validContext}` : '',
      `Пересоздай ТОЛЬКО ${partial.failedSteps.length} проблемных шага(ов) вместо всего урока:`,
      failedDescription,
      `Верни массив steps ровно из ${partial.failedSteps.length} корректных шагов в том же порядке (100% валидный FEN с обоими королями K и k или sequentialFromPreviousStep: true, и легальный ход SAN). Формулируй тексты кратко (1 предложение).`,
    ]
      .filter(Boolean)
      .join('\n'),
    systemInstruction: LESSON_SYSTEM_INSTRUCTION,
    schema: repairSchema,
    thinkingLevel: 'low',
    primaryTimeoutMs: 14_000,
    fallbackTimeoutMs: 12_000,
    deadlineAt: params.deadlineAt,
  });

  const replacementRaw = Array.isArray(repairCall.data.steps) ? repairCall.data.steps : [];
  const mergedSteps = [...partial.stepsByIndex];
  const warnings = [...partial.warnings];

  for (let i = 0; i < partial.failedSteps.length; i += 1) {
    const failedInfo = partial.failedSteps[i];
    const candidateRaw = replacementRaw[i];
    if (!candidateRaw) {
      warnings.push(failedInfo.error);
      continue;
    }
    const prevValid = failedInfo.index > 0 ? (mergedSteps[failedInfo.index - 1] ?? null) : null;
    const check = validateSingleLessonStep(
      candidateRaw,
      failedInfo.index + 1,
      partial.title,
      prevValid
    );
    if (check.ok) {
      mergedSteps[failedInfo.index] = check.step;
      if (check.warning) warnings.push(check.warning);
    } else {
      warnings.push(check.error);
    }
  }

  const finalSteps = mergedSteps.filter((s): s is GeneratedLessonStepDraft => s !== null);
  const minAcceptableSteps =
    partial.stepsByIndex.length <= 1 ? 1 : Math.max(2, Math.ceil(partial.stepsByIndex.length * 0.6));
  if (finalSteps.length < minAcceptableSteps) {
    return {lesson: null, warnings, meta: repairCall.meta};
  }

  return {
    lesson: {
      category: partial.category,
      title: partial.title,
      summary: partial.summary,
      orientation: partial.orientation,
      steps: finalSteps,
    },
    warnings,
    meta: repairCall.meta,
  };
}

export async function generateLessonsWithAi(params: {
  prompt: string;
  courseTitle?: string;
  courseCategory?: LearnCategoryId | string;
  courseLevel?: string;
  existingLessonTitles?: string[];
  lessonCount?: number;
  stepsPerLesson?: number;
  deadlineAt?: number;
}): Promise<{lessons: GeneratedLessonDraft[]; warnings: string[]; meta: AiExecutionMeta}> {
  const deadlineAt = params.deadlineAt ?? Date.now() + 46_000;
  const lessonCount = Math.max(1, Math.min(4, Math.floor(params.lessonCount ?? 1)));
  const stepsPerLesson = Math.max(1, Math.min(10, Math.floor(params.stepsPerLesson ?? 3)));
  const totalSteps = lessonCount * stepsPerLesson;
  const explicitCourseCategory: LearnCategoryId | null =
    params.courseCategory && VALID_LEARN_CATEGORIES.has(params.courseCategory as LearnCategoryId)
      ? (params.courseCategory as LearnCategoryId)
      : null;
  const courseCategory: LearnCategoryId = explicitCourseCategory ?? 'tactics';

  const schema = {
    type: 'object',
    properties: {
      lessons: {
        type: 'array',
        items: LESSON_OBJECT_SCHEMA,
      },
    },
    required: ['lessons'],
  };

  const baseInput = [
    `Запрос администратора: "${params.prompt.trim()}"`,
    params.courseTitle
      ? `Курс: "${params.courseTitle}" (категория: ${courseCategory}, уровень: ${params.courseLevel || 'не указан'})`
      : explicitCourseCategory
        ? `Категория: ${explicitCourseCategory}`
        : 'Выбери подходящую категорию урока: basics, tactics, openings или endgame.',
    params.existingLessonTitles && params.existingLessonTitles.length > 0
      ? `В курсе уже есть уроки (не дублируй их): ${params.existingLessonTitles.join('; ')}`
      : '',
    `Создай ровно ${lessonCount} интерактивных урока(ов), в каждом по ${stepsPerLesson} шага(ов).`,
    totalSteps >= 4
      ? 'Пиши instruction, hintText и successNote кратко (1 короткое предложение до 120 символов), строго проверяя FEN и expectedMoves. Для последовательных шагов 2+ ставь sequentialFromPreviousStep: true и fen: "".'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  let callRes = await callGeminiJsonWithMeta<{lessons?: Array<Record<string, unknown>>}>({
    input: baseInput,
    systemInstruction: LESSON_SYSTEM_INSTRUCTION,
    schema,
    thinkingLevel: totalSteps <= 3 ? 'medium' : 'low',
    primaryTimeoutMs: totalSteps <= 3 ? 18_000 : 21_000,
    fallbackTimeoutMs: 16_000,
    deadlineAt,
  });
  let rawResponse = callRes.data;
  let lastMeta = callRes.meta;

  const validated: GeneratedLessonDraft[] = [];
  const warnings: string[] = [];
  const candidates = Array.isArray(rawResponse.lessons) ? rawResponse.lessons : [];
  const fullyFailedFeedback: string[] = [];

  for (const candidate of candidates) {
    const partial = validateLessonDraftPartial(candidate ?? {}, courseCategory);
    if (partial.stepsByIndex.length === 0) {
      fullyFailedFeedback.push(`Урок "${partial.title}" не содержит шагов.`);
      continue;
    }
    if (partial.failedSteps.length === 0) {
      validated.push({
        category: partial.category,
        title: partial.title,
        summary: partial.summary,
        orientation: partial.orientation,
        steps: partial.stepsByIndex.filter((s): s is GeneratedLessonStepDraft => s !== null),
      });
      warnings.push(...partial.warnings);
      continue;
    }

    const validCount = partial.stepsByIndex.filter(Boolean).length;
    const hasEnoughValidAsFallback =
      validCount >= Math.max(2, Math.floor(stepsPerLesson * 0.6));

    if (validCount > 0 && deadlineAt - Date.now() >= 9_000) {
      try {
        const repaired = await repairFailedStepsInLesson({
          prompt: params.prompt,
          partial,
          deadlineAt,
        });
        if (repaired.lesson) {
          validated.push(repaired.lesson);
          warnings.push(...repaired.warnings);
          if (repaired.meta) lastMeta = repaired.meta;
          continue;
        }
      } catch {
        // Fallback below preserves valid steps if enough passed
      }
    }

    if (hasEnoughValidAsFallback) {
      validated.push({
        category: partial.category,
        title: partial.title,
        summary: partial.summary,
        orientation: partial.orientation,
        steps: partial.stepsByIndex.filter((s): s is GeneratedLessonStepDraft => s !== null),
      });
      warnings.push(...partial.warnings, ...partial.failedSteps.map((f) => f.error));
      continue;
    }

    fullyFailedFeedback.push(partial.failedSteps[0]?.error ?? `Урок "${partial.title}" не прошёл проверку.`);
  }

  const remaining = lessonCount - validated.length;
  if (remaining > 0 && fullyFailedFeedback.length > 0 && deadlineAt - Date.now() >= 12_000) {
    callRes = await callGeminiJsonWithMeta<{lessons?: Array<Record<string, unknown>>}>({
      input: [
        `Нужно пересоздать ${remaining} урока(ов) по запросу "${params.prompt.trim()}" (по ${stepsPerLesson} шага).`,
        'Ошибки шахматной проверки chess.js в предыдущем ответе:',
        ...fullyFailedFeedback,
        'Сгенерируй новые уроки со 100% валидными FEN (оба короля K и k; для последовательных шагов 2+ можно использовать sequentialFromPreviousStep: true и fen: "") и легальными ходами SAN. Тексты пиши кратко (1 предложение).',
      ].join('\n'),
      systemInstruction: LESSON_SYSTEM_INSTRUCTION,
      schema,
      thinkingLevel: 'low',
      primaryTimeoutMs: 16_000,
      fallbackTimeoutMs: 14_000,
      deadlineAt,
    });
    rawResponse = callRes.data;
    lastMeta = callRes.meta;
    const retryCandidates = Array.isArray(rawResponse.lessons) ? rawResponse.lessons : [];
    for (const candidate of retryCandidates) {
      const partial = validateLessonDraftPartial(candidate ?? {}, courseCategory);
      const validSteps = partial.stepsByIndex.filter(
        (s): s is GeneratedLessonStepDraft => s !== null
      );
      if (validSteps.length > 0) {
        validated.push({
          category: partial.category,
          title: partial.title,
          summary: partial.summary,
          orientation: partial.orientation,
          steps: validSteps,
        });
        warnings.push(...partial.warnings, ...partial.failedSteps.map((f) => f.error));
      } else if (partial.failedSteps[0]) {
        warnings.push(partial.failedSteps[0].error);
      }
    }
  }

  if (validated.length === 0) {
    throw new Error(
      `ИИ не смог пройти шахматную проверку для шагов урока: ${warnings[0] ?? fullyFailedFeedback[0] ?? 'уточните запрос.'}`
    );
  }

  return {
    lessons: validated.slice(0, lessonCount),
    warnings,
    meta: lastMeta,
  };
}

export async function generateCourseWithAi(params: {
  prompt: string;
  category?: LearnCategoryId | 'auto' | string;
  lessonCount?: number;
  stepsPerLesson?: number;
}): Promise<{course: GeneratedCourseDraft; warnings: string[]; meta: AiExecutionMeta}> {
  const deadlineAt = Date.now() + 46_000;
  const lessonCount = Math.max(2, Math.min(5, Math.floor(params.lessonCount ?? 3)));
  const stepsPerLesson = Math.max(1, Math.min(10, Math.floor(params.stepsPerLesson ?? 3)));
  const totalSteps = lessonCount * stepsPerLesson;

  const schema = {
    type: 'object',
    properties: {
      title: {type: 'string', description: 'Название курса на русском.'},
      description: {type: 'string', description: 'Краткое описание курса на русском.'},
      category: {type: 'string', enum: ['basics', 'tactics', 'openings', 'endgame']},
      levelLabel: {type: 'string', description: 'Уровень курса, например: Начальный, Средний, 1100–1500.'},
      lessons: {
        type: 'array',
        items: LESSON_OBJECT_SCHEMA,
      },
    },
    required: ['title', 'description', 'category', 'levelLabel', 'lessons'],
  };

  const baseInput = [
    `Запрос администратора на создание учебного курса: "${params.prompt.trim()}"`,
    params.category && params.category !== 'auto'
      ? `Категория курса: ${params.category}`
      : 'Выбери подходящую категорию: basics, tactics, openings или endgame.',
    `Курс должен содержать ${lessonCount} последовательных интерактивных урока(ов), в каждом по ${stepsPerLesson} шага(ов).`,
    totalSteps >= 4
      ? 'Формулируй тексты шагов кратко (1 предложение до 120 символов), строго проверяя FEN (оба короля K и k) и SAN. Для последовательных шагов 2+ можно использовать sequentialFromPreviousStep: true и fen: "".'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const courseCall = await callGeminiJsonWithMeta<Record<string, unknown>>({
    input: baseInput,
    systemInstruction: LESSON_SYSTEM_INSTRUCTION,
    schema,
    thinkingLevel: 'low',
    primaryTimeoutMs: 22_000,
    fallbackTimeoutMs: 16_000,
    deadlineAt,
  });
  const rawCourse = courseCall.data;
  let lastMeta = courseCall.meta;

  const rawCategory = String(rawCourse.category ?? 'tactics').trim() as LearnCategoryId;
  const requestedCategory =
    params.category && VALID_LEARN_CATEGORIES.has(params.category as LearnCategoryId)
      ? (params.category as LearnCategoryId)
      : null;
  const resolvedCategory: LearnCategoryId = requestedCategory
    ? requestedCategory
    : VALID_LEARN_CATEGORIES.has(rawCategory)
      ? rawCategory
      : 'tactics';

  const validatedLessons: GeneratedLessonDraft[] = [];
  const warnings: string[] = [];
  const failedFeedback: string[] = [];

  const rawLessons = Array.isArray(rawCourse.lessons) ? rawCourse.lessons : [];
  for (const l of rawLessons) {
    const partial = validateLessonDraftPartial(
      (l ?? {}) as Record<string, unknown>,
      resolvedCategory
    );
    const validSteps = partial.stepsByIndex.filter(
      (s): s is GeneratedLessonStepDraft => s !== null
    );
    if (partial.failedSteps.length === 0 && validSteps.length > 0) {
      validatedLessons.push({
        category: partial.category,
        title: partial.title,
        summary: partial.summary,
        orientation: partial.orientation,
        steps: validSteps,
      });
      warnings.push(...partial.warnings);
    } else if (validSteps.length >= Math.max(1, Math.floor(stepsPerLesson * 0.6))) {
      validatedLessons.push({
        category: partial.category,
        title: partial.title,
        summary: partial.summary,
        orientation: partial.orientation,
        steps: validSteps,
      });
      warnings.push(...partial.warnings, ...partial.failedSteps.map((f) => f.error));
    } else {
      failedFeedback.push(partial.failedSteps[0]?.error ?? `Урок "${partial.title}" не прошёл проверку.`);
    }
  }

  if (validatedLessons.length < lessonCount && failedFeedback.length > 0 && deadlineAt - Date.now() >= 12_000) {
    const missing = lessonCount - validatedLessons.length;
    try {
      const repairRes = await generateLessonsWithAi({
        prompt: `${params.prompt.trim()}. Исправь ошибки: ${failedFeedback.join('; ')}`,
        courseTitle: cleanText(rawCourse.title, 95, 'Учебный курс'),
        courseCategory: resolvedCategory,
        courseLevel: cleanText(rawCourse.levelLabel, 50, 'Начальный'),
        existingLessonTitles: validatedLessons.map((l) => l.title),
        lessonCount: missing,
        stepsPerLesson,
        deadlineAt,
      });
      validatedLessons.push(...repairRes.lessons);
      warnings.push(...repairRes.warnings);
      lastMeta = repairRes.meta;
    } catch (e) {
      warnings.push(e instanceof Error ? e.message : 'Не все уроки прошли проверку.');
    }
  }

  if (validatedLessons.length === 0) {
    throw new Error(
      `Не удалось сгенерировать валидные уроки для курса: ${warnings[0] ?? failedFeedback[0] ?? 'попробуйте уточнить тему.'}`
    );
  }

  return {
    course: {
      title: cleanText(rawCourse.title, 95, 'Новый учебный курс'),
      description: cleanText(
        rawCourse.description,
        380,
        'Практический интерактивный курс для отработки ключевых шахматных приёмов.'
      ),
      category: resolvedCategory,
      levelLabel: cleanText(rawCourse.levelLabel, 55, 'Начальный'),
      lessons: validatedLessons.slice(0, lessonCount),
    },
    warnings,
    meta: lastMeta,
  };
}

export function chunkStepsForAutofill<T>(items: T[], chunkSize = 6): T[][] {
  const safeSize = Math.max(1, Math.floor(chunkSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

function isStepSequentialFromPrev(
  prev: {fen: string; expectedMoves: string[]; opponentReplySan?: string} | undefined,
  curr: {fen: string}
): boolean {
  if (!prev || !prev.expectedMoves[0]) return false;
  try {
    const chess = new Chess(prev.fen);
    const mv = chess.move(prev.expectedMoves[0]);
    if (!mv) return false;
    if (prev.opponentReplySan?.trim()) {
      const reply = chess.move(prev.opponentReplySan.trim());
      if (!reply) return false;
    }
    return chess.fen().split(' ')[0] === curr.fen.split(' ')[0];
  } catch {
    return false;
  }
}

export async function autofillLessonTextsWithAi(params: {
  courseTitle?: string;
  courseCategory?: LearnCategoryId | string;
  orientation: 'w' | 'b';
  steps: Array<{
    fen: string;
    expectedMoves: string[];
    opponentReplySan?: string;
    instruction?: string;
  }>;
  notes?: string;
}): Promise<{
  title: string;
  summary: string;
  steps: Array<{instruction: string; hintText: string; successNote: string}>;
  meta: AiExecutionMeta;
}> {
  if (!Array.isArray(params.steps) || params.steps.length === 0) {
    throw new Error('Добавьте хотя бы один шаг с позицией и ходом на доске.');
  }

  const deadlineAt = Date.now() + 48_000;
  const CHUNK_SIZE = 6;
  const indexedSteps = params.steps.map((step, index) => ({step, index}));
  const chunks = chunkStepsForAutofill(indexedSteps, CHUNK_SIZE);

  const stepItemSchema = {
    type: 'object',
    properties: {
      instruction: {type: 'string', description: 'Задание ученику (1 короткое предложение).'},
      hintText: {type: 'string', description: 'Короткая подсказка без спойлера SAN.'},
      successNote: {type: 'string', description: 'Короткий комментарий после верного хода.'},
    },
    required: ['instruction', 'hintText', 'successNote'],
  };

  const fullSchema = {
    type: 'object',
    properties: {
      title: {type: 'string', description: 'Название урока на русском.'},
      summary: {type: 'string', description: 'Краткая теория/описание урока (1-2 предложения).'},
      steps: {
        type: 'array',
        items: stepItemSchema,
      },
    },
    required: ['title', 'summary', 'steps'],
  };

  const chunkOnlySchema = {
    type: 'object',
    properties: {
      steps: {
        type: 'array',
        items: stepItemSchema,
      },
    },
    required: ['steps'],
  };

  const formatChunkPrompt = (
    chunk: Array<{
      step: {fen: string; expectedMoves: string[]; opponentReplySan?: string; instruction?: string};
      index: number;
    }>,
    includeLessonMeta: boolean
  ): string => {
    const firstIdx = chunk[0]?.index ?? 0;
    const priorMovesSummary =
      firstIdx > 0
        ? params.steps
            .slice(Math.max(0, firstIdx - 8), firstIdx)
            .map((s) =>
              s.opponentReplySan
                ? `${s.expectedMoves[0] ?? '?'} ${s.opponentReplySan}`
                : s.expectedMoves[0] ?? '?'
            )
            .join(' | ')
        : '';

    const stepLines = chunk.map(({step, index}, localIdx) => {
      const prevGlobal = index > 0 ? params.steps[index - 1] : undefined;
      const includeFen = localIdx === 0 || !isStepSequentialFromPrev(prevGlobal, step);
      const replyPart = step.opponentReplySan ? `, ответ соперника="${step.opponentReplySan}"` : '';
      const draftPart = step.instruction?.trim()
        ? `, черновик="${step.instruction.trim().slice(0, 120)}"`
        : '';
      const fenPart = includeFen ? `, FEN="${step.fen}"` : '';
      return `Шаг ${index + 1}: ход=${JSON.stringify(step.expectedMoves)}${replyPart}${fenPart}${draftPart}`;
    });

    return [
      params.courseTitle ? `Курс: "${params.courseTitle}" (${params.courseCategory ?? 'tactics'})` : '',
      `Сторона ученика: ${params.orientation === 'w' ? 'белые' : 'чёрные'}.`,
      params.notes ? `Тема / пожелание: ${params.notes}` : '',
      priorMovesSummary ? `Предыдущие ходы линии: ${priorMovesSummary}` : '',
      ...stepLines,
      includeLessonMeta
        ? `Сгенерируй название урока, краткую теорию и тексты ровно для ${chunk.length} шагов.`
        : `Сгенерируй тексты ровно для ${chunk.length} шагов (в том же порядке, начиная с шага ${firstIdx + 1}).`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  let resolvedTitle = 'Урок по шахматам';
  let resolvedSummary = 'Отработка точных ходов в типовой позиции.';
  const filledSteps: Array<{instruction: string; hintText: string; successNote: string}> = new Array(
    params.steps.length
  );
  let lastMeta: AiExecutionMeta = {
    slotIndex: 1,
    totalSlots: 1,
    modelUsed: FALLBACK_MODEL,
    failovers: 0,
  };

  const runChunk = async (
    chunk: Array<{
      step: {fen: string; expectedMoves: string[]; opponentReplySan?: string; instruction?: string};
      index: number;
    }>,
    chunkIndex: number
  ) => {
    const includeMeta = chunkIndex === 0;
    const callRes = await callGeminiJsonWithMeta<{
      title?: string;
      summary?: string;
      steps?: Array<{instruction?: string; hintText?: string; successNote?: string}>;
    }>({
      input: formatChunkPrompt(chunk, includeMeta),
      systemInstruction: AUTOFILL_LESSON_TEXT_INSTRUCTION,
      schema: includeMeta ? fullSchema : chunkOnlySchema,
      thinkingLevel: 'low',
      preferFastModel: true,
      primaryTimeoutMs: 22_000,
      fallbackTimeoutMs: 20_000,
      deadlineAt,
    });

    lastMeta = callRes.meta;
    if (includeMeta) {
      resolvedTitle = cleanText(callRes.data.title, 115, 'Урок по тактике');
      resolvedSummary = cleanText(
        callRes.data.summary,
        380,
        'Отработка точных ходов в типовой позиции.'
      );
    }

    chunk.forEach(({index}, localIdx) => {
      const item = callRes.data.steps?.[localIdx];
      filledSteps[index] = {
        instruction: cleanText(
          item?.instruction,
          380,
          'Найдите сильнейший ход в позиции.'
        ),
        hintText: cleanText(
          item?.hintText,
          280,
          'Обратите внимание на активные фигуры и незащищённые цели.'
        ),
        successNote: cleanText(
          item?.successNote,
          280,
          'Верно! Это сильнейшее продолжение.'
        ),
      };
    });
  };

  // Run chunks in parallel batches of 2 so 12-18 step lessons finish in ~3-6s
  for (let i = 0; i < chunks.length; i += 2) {
    const batch = chunks.slice(i, i + 2);
    await Promise.all(batch.map((chunk, offset) => runChunk(chunk, i + offset)));
  }

  return {
    title: resolvedTitle,
    summary: resolvedSummary,
    steps: filledSteps,
    meta: lastMeta,
  };
}

export {mapGeminiError};
