import {Chess} from 'chess.js';
import {validateFenString} from './gameModel';
import {StorageLike} from './localGameStorage';
import {validatePuzzleDefinition} from './puzzleLogic';
import {
  PuzzleDefinition,
  PuzzleDifficulty,
  PuzzleTopicCategory,
} from './puzzleTypes';
import {PieceColor, PromotionPieceType} from './types';

export const CUSTOM_PUZZLES_STORAGE_KEY = 'chessium.custom_puzzles.v1';
export const CUSTOM_PUZZLES_UPDATED_EVENT = 'chessium:custom-puzzles-updated';

export const VALID_PUZZLE_TOPIC_CATEGORIES: readonly PuzzleTopicCategory[] = [
  'tactics',
  'mate1',
  'mate2',
  'mate3',
  'fork',
  'pin',
  'discovered_attack',
  'defense',
  'endgame',
];

export const VALID_PUZZLE_DIFFICULTIES: readonly PuzzleDifficulty[] = [
  'beginner',
  'easy',
  'medium',
  'hard',
  'expert',
];

export interface PgnTimelineMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  from: string;
  to: string;
  promotion?: PromotionPieceType;
  fenBefore: string;
  fenAfter: string;
  isCheck: boolean;
  isCheckmate: boolean;
}

export interface ParsedPgnTimeline {
  headers: Record<string, string>;
  title: string;
  initialFen: string;
  moves: PgnTimelineMove[];
  result: string;
}

export interface CustomPuzzleRecord extends PuzzleDefinition {
  isPublished: boolean;
  sourcePgn?: string | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomPuzzleBuildInput {
  id?: string;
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
  hintMoveNote?: string;
}

export function parseAlternativeMovesInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,;\n]+/)
        .map((m) => m.trim())
        .filter(Boolean)
    )
  ).slice(0, 10);
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function splitPgnGames(rawPgn: string): string[] {
  const normalized = rawPgn.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const games: string[] = [];
  let current: string[] = [];
  let sawMovetextInCurrent = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const isEventTag = /^\[\s*Event\s+"/.test(trimmed);

    if (isEventTag && sawMovetextInCurrent && current.length > 0) {
      const chunk = current.join('\n').trim();
      if (chunk) games.push(chunk);
      current = [line];
      sawMovetextInCurrent = false;
      continue;
    }

    if (trimmed.length > 0 && !trimmed.startsWith('[')) {
      sawMovetextInCurrent = true;
    }
    current.push(line);
  }

  const tail = current.join('\n').trim();
  if (tail) games.push(tail);
  return games;
}

export function parsePgnTimeline(
  pgnText: string
): {ok: true; timeline: ParsedPgnTimeline} | {ok: false; error: string} {
  const cleaned = pgnText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return {ok: false, error: 'Вставьте или загрузите PGN партии.'};
  }

  try {
    const loader = new Chess();
    loader.loadPgn(cleaned);
    const rawHeaders = loader.getHeaders();
    const headers: Record<string, string> = {};
    for (const [key, val] of Object.entries(rawHeaders)) {
      if (typeof val === 'string' && val.trim()) {
        headers[key] = val.trim();
      }
    }

    const customFen = headers.FEN;
    const initialFen = customFen
      ? new Chess(customFen).fen()
      : new Chess().fen();

    const history = loader.history({verbose: true});
    const replay = new Chess(initialFen);
    const moves: PgnTimelineMove[] = [];

    for (let i = 0; i < history.length; i += 1) {
      const fenBefore = replay.fen();
      const moveNumber = Number(fenBefore.split(/\s+/)[5]) || 1;
      const executed = replay.move(history[i].san);
      if (!executed) {
        return {
          ok: false,
          error: `Не удалось воспроизвести ход #${i + 1}: ${history[i].san}`,
        };
      }
      moves.push({
        ply: i + 1,
        moveNumber,
        color: executed.color,
        san: executed.san,
        from: executed.from,
        to: executed.to,
        promotion: executed.promotion as PromotionPieceType | undefined,
        fenBefore,
        fenAfter: replay.fen(),
        isCheck: replay.inCheck(),
        isCheckmate: replay.isCheckmate(),
      });
    }

    const white = headers.White && headers.White !== '?' ? headers.White : null;
    const black = headers.Black && headers.Black !== '?' ? headers.Black : null;
    const event = headers.Event && headers.Event !== '?' ? headers.Event : null;
    const title =
      white && black
        ? `${white} — ${black}`
        : event ?? `Партия (${moves.length} полуходов)`;

    return {
      ok: true,
      timeline: {
        headers,
        title,
        initialFen,
        moves,
        result: headers.Result ?? '*',
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Не удалось разобрать PGN. Проверьте корректность нотации и заголовков.',
    };
  }
}

export function createCustomPuzzleId(nowMs: number = Date.now()): string {
  const timePart = Math.max(1, Math.floor(nowMs)).toString(36);
  const randPart = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `crm-${timePart}-${randPart}`.slice(0, 64);
}

export function suggestPuzzleCategoryFromMoves(
  fen: string,
  solutionMoves: string[]
): PuzzleTopicCategory {
  if (solutionMoves.length === 0) return 'tactics';
  try {
    const chess = new Chess(fen);
    for (const san of solutionMoves) {
      const m = chess.move(san);
      if (!m) return 'tactics';
    }
    if (chess.isCheckmate()) {
      const fullMoves = Math.ceil(solutionMoves.length / 2);
      if (fullMoves === 1) return 'mate1';
      if (fullMoves === 2) return 'mate2';
      if (fullMoves === 3) return 'mate3';
    }
  } catch {
    return 'tactics';
  }
  return 'tactics';
}

export const MAX_CUSTOM_PUZZLE_DESCRIPTION_LENGTH = 500;
export const MAX_CUSTOM_PUZZLE_FEN_LENGTH = 160;
export const MAX_CUSTOM_PUZZLE_SOLUTION_PLIES = 21;
export const MAX_CUSTOM_PUZZLE_SOURCE_PGN_LENGTH = 32768;
export const MAX_CUSTOM_PUZZLE_HINTS_BYTES = 4096;

function utf8ByteLength(value: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).length;
  }
  return value.length * 3;
}

export function sanitizeSourcePgnForStorage(
  raw: string | null | undefined
): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.length <= MAX_CUSTOM_PUZZLE_SOURCE_PGN_LENGTH) {
    return trimmed;
  }

  // Strip PGN brace/line comments so long annotated games still fit safely.
  const stripped = trimmed
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/;[^\n]*/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (stripped.length > 0 && stripped.length <= MAX_CUSTOM_PUZZLE_SOURCE_PGN_LENGTH) {
    return stripped;
  }

  return null;
}

export function buildCustomPuzzleDefinition(
  input: CustomPuzzleBuildInput
): {ok: true; puzzle: PuzzleDefinition} | {ok: false; error: string} {
  const title = input.title.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (title.length < 3 || title.length > 96) {
    return {
      ok: false,
      error: 'Название задачи должно содержать от 3 до 96 символов.',
    };
  }

  const description = input.description.trim();
  if (description.length > MAX_CUSTOM_PUZZLE_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Описание задачи не должно превышать ${MAX_CUSTOM_PUZZLE_DESCRIPTION_LENGTH} символов.`,
    };
  }

  const fen = input.fen.trim();
  const fenCheck = validateFenString(fen);
  if (!fenCheck.valid || !fenCheck.turn) {
    return {
      ok: false,
      error: `Некорректный FEN позиции: ${fenCheck.error ?? 'ошибка формата'}.`,
    };
  }
  if (fen.length < 12 || fen.length > MAX_CUSTOM_PUZZLE_FEN_LENGTH) {
    return {
      ok: false,
      error: 'Длина FEN позиции выходит за допустимые пределы.',
    };
  }

  const solutionMoves = input.solutionMoves
    .map((m) => m.trim())
    .filter(Boolean);
  if (solutionMoves.length === 0) {
    return {
      ok: false,
      error: 'Сделайте на доске хотя бы один ход решения.',
    };
  }
  if (solutionMoves.length > MAX_CUSTOM_PUZZLE_SOLUTION_PLIES) {
    return {
      ok: false,
      error: `Линия решения слишком длинная: максимум ${MAX_CUSTOM_PUZZLE_SOLUTION_PLIES} полуходов.`,
    };
  }
  if (solutionMoves.length % 2 === 0) {
    return {
      ok: false,
      error:
        'Линия решения должна заканчиваться ходом решающей стороны (нечётное число полуходов). Сделайте ещё один ход или отмените последний ответ соперника.',
    };
  }

  const ratingNum = Number(input.rating);
  const rating = Number.isFinite(ratingNum)
    ? Math.max(400, Math.min(3200, Math.round(ratingNum)))
    : 1200;

  const id = (input.id?.trim() || createCustomPuzzleId()).slice(0, 64);
  if (!/^[a-zA-Z0-9_-]{3,64}$/.test(id)) {
    return {
      ok: false,
      error: 'Некорректный идентификатор задачи.',
    };
  }

  const themes = Array.from(
    new Set(
      input.themes
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
        .slice(0, 6)
    )
  );

  const hintTheme =
    input.hintTheme.trim() ||
    'Ищите форсирующий ход с угрозой королю или незащищённым фигурам.';
  const hintPiece =
    input.hintPiece.trim() ||
    'Обратите внимание на активность ваших фигур в выбранном секторе доски.';

  const hints = {
    theme: hintTheme,
    piece: hintPiece,
    ...(input.hintMoveNote?.trim()
      ? {moveNote: input.hintMoveNote.trim()}
      : {}),
  };

  if (utf8ByteLength(JSON.stringify(hints)) > MAX_CUSTOM_PUZZLE_HINTS_BYTES) {
    return {
      ok: false,
      error: 'Текст подсказок слишком длинный. Сократите формулировку подсказок.',
    };
  }

  let normalizedAlternativeMoves: Record<number, string[]> | undefined;
  if (input.alternativeMoves && typeof input.alternativeMoves === 'object') {
    const cleaned: Record<number, string[]> = {};
    for (const [rawPly, rawList] of Object.entries(input.alternativeMoves)) {
      const ply = Number(rawPly);
      if (!Number.isInteger(ply) || ply < 0 || ply >= solutionMoves.length) continue;
      if (!Array.isArray(rawList)) continue;
      const list = Array.from(
        new Set(rawList.map((m) => String(m).trim()).filter(Boolean))
      ).slice(0, 10);
      if (list.length === 0) continue;

      try {
        const probeBase = new Chess(fen);
        for (let i = 0; i < ply; i += 1) {
          probeBase.move(solutionMoves[i]);
        }
        const baseFen = probeBase.fen();
        for (const altSan of list) {
          const probe = new Chess(baseFen);
          const applied = probe.move(altSan);
          if (!applied) {
            return {
              ok: false,
              error: `Недопустимый альтернативный ход «${altSan}» на полуходе #${ply + 1}.`,
            };
          }
        }
      } catch {
        return {
          ok: false,
          error: `Не удалось проверить альтернативные ходы на полуходе #${ply + 1}.`,
        };
      }

      cleaned[ply] = list;
    }
    if (Object.keys(cleaned).length > 0) {
      normalizedAlternativeMoves = cleaned;
    }
  }

  const puzzle: PuzzleDefinition = {
    id,
    title,
    description:
      description || 'Найдите сильнейшее продолжение за выбранную сторону.',
    fen,
    sideToMove: fenCheck.turn,
    solutionMoves,
    ...(normalizedAlternativeMoves ? {alternativeMoves: normalizedAlternativeMoves} : {}),
    rating,
    category: input.category,
    difficulty: input.difficulty,
    themes: themes.length > 0 ? themes : ['Авторская задача'],
    hints,
  };

  const validation = validatePuzzleDefinition(puzzle);
  if (!validation.valid) {
    return {
      ok: false,
      error: validation.error ?? 'Ошибка проверки задачи.',
    };
  }

  return {ok: true, puzzle};
}

export function isValidCustomPuzzleRecord(
  value: unknown
): value is CustomPuzzleRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    typeof r.title !== 'string' ||
    typeof r.description !== 'string' ||
    typeof r.fen !== 'string' ||
    (r.sideToMove !== 'w' && r.sideToMove !== 'b') ||
    !Array.isArray(r.solutionMoves) ||
    typeof r.rating !== 'number' ||
    typeof r.category !== 'string' ||
    !VALID_PUZZLE_TOPIC_CATEGORIES.includes(r.category as PuzzleTopicCategory) ||
    typeof r.difficulty !== 'string' ||
    !VALID_PUZZLE_DIFFICULTIES.includes(r.difficulty as PuzzleDifficulty) ||
    !Array.isArray(r.themes) ||
    !r.hints ||
    typeof r.hints !== 'object' ||
    typeof r.isPublished !== 'boolean'
  ) {
    return false;
  }

  return validatePuzzleDefinition(value as PuzzleDefinition).valid;
}

export function loadLocalCustomPuzzles(
  storage: StorageLike | null = getDefaultStorage()
): CustomPuzzleRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(CUSTOM_PUZZLES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCustomPuzzleRecord);
  } catch {
    return [];
  }
}

export function saveLocalCustomPuzzles(
  puzzles: readonly CustomPuzzleRecord[],
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CUSTOM_PUZZLES_STORAGE_KEY, JSON.stringify(puzzles));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CUSTOM_PUZZLES_UPDATED_EVENT));
    }
    return true;
  } catch {
    return false;
  }
}

export function upsertLocalCustomPuzzle(
  record: CustomPuzzleRecord,
  storage: StorageLike | null = getDefaultStorage()
): CustomPuzzleRecord[] {
  const existing = loadLocalCustomPuzzles(storage);
  const idx = existing.findIndex((item) => item.id === record.id);
  const next =
    idx >= 0
      ? existing.map((item) => (item.id === record.id ? record : item))
      : [record, ...existing];
  saveLocalCustomPuzzles(next, storage);
  return next;
}

export function deleteLocalCustomPuzzle(
  puzzleId: string,
  storage: StorageLike | null = getDefaultStorage()
): CustomPuzzleRecord[] {
  const next = loadLocalCustomPuzzles(storage).filter(
    (item) => item.id !== puzzleId
  );
  saveLocalCustomPuzzles(next, storage);
  return next;
}
