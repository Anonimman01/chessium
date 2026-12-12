import {Chess} from 'chess.js';
import {
  MoveInput,
  parsePgnToMoves,
  validateFenString,
} from './gameModel';
import {
  ApplyFenMoveResult,
  STANDARD_INITIAL_FEN,
  applyFenMove,
} from './boardHelpers';
import {
  ChessGameState,
  MoveRecord,
  PromotionPieceType,
} from './types';

export type AnalysisSourceKind =
  | 'empty'
  | 'board'
  | 'pgn'
  | 'fen'
  | 'local_game'
  | 'linked_record';

export interface AnalysisGameMetadata {
  white: string;
  black: string;
  result: string;
  date: string;
  event?: string;
  site?: string;
  timeControl: string;
  initialFen: string;
  sourceLabel: string;
}

export interface AnalysisVariation {
  id: string;
  basePly: number;
  initialFen: string;
  moves: MoveRecord[];
  currentPly: number; // 0..moves.length inside variation; >=1 when actively viewing a variation move
}

/**
 * Architectural boundary for future Stockfish engine integration (Stage 5.2+).
 * Currently holds no engine calculations and must not display synthetic scores.
 */
export interface AnalysisEngineSlot {
  status: 'not_connected';
  engineId: 'stockfish';
  targetFen: string;
  selectedPly: number;
  evaluation: null;
  bestMove: null;
  pv: [];
}

export interface AnalysisSessionState {
  source: AnalysisSourceKind;
  initialFen: string;
  moves: MoveRecord[];
  currentPly: number;
  variations: AnalysisVariation[];
  activeVariationId: string | null;
  metadata: AnalysisGameMetadata;
  headers: Record<string, string>;
}

export type AnalysisImportResult =
  | {ok: true; state: AnalysisSessionState}
  | {ok: false; error: string};

export type AnalysisKeyboardAction =
  | {type: 'first'}
  | {type: 'prev'}
  | {type: 'next'}
  | {type: 'last'}
  | null;

export interface AnalysisExportOptions {
  line?: 'active' | 'mainline';
  variationId?: string;
}

export const SAMPLE_ANALYSIS_PGN = `[Event "Дружеская партия Chessium"]
[Site "Chessium"]
[Date "2026.12.11"]
[White "ChessPlayer"]
[Black "KnightRider"]
[Result "1-0"]
[TimeControl "300+0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 1-0`;

function normalizeHeaderValue(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === '?' || trimmed === '????.??.??') {
    return fallback;
  }
  return trimmed;
}

function formatGameResultFromState(game: ChessGameState): string {
  if (game.winner === 'w') return '1-0';
  if (game.winner === 'b') return '0-1';
  if (game.winner === 'draw') return '1/2-1/2';
  return '*';
}

function formatIsoDateForDisplay(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Не указана';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

function parseFullmoveFromFen(fen: string): number {
  const raw = fen.trim().split(/\s+/)[5];
  const num = Number(raw);
  return Number.isInteger(num) && num >= 1 ? num : 1;
}

function buildMoveRecordFromFenApply(
  fenBefore: string,
  applied: Extract<ApplyFenMoveResult, {ok: true}>,
  ply: number
): MoveRecord {
  return {
    ply,
    moveNumber: parseFullmoveFromFen(fenBefore),
    color: applied.color,
    san: applied.san,
    from: applied.from,
    to: applied.to,
    promotion: applied.promotion,
    fenAfter: applied.fenAfter,
    captured: applied.captured,
    isCheck: applied.isCheck,
    isCheckmate: applied.isCheckmate,
  };
}

function sameMove(
  a: Pick<MoveRecord, 'from' | 'to' | 'fenAfter' | 'promotion'>,
  b: Pick<MoveRecord, 'from' | 'to' | 'fenAfter' | 'promotion'>
): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    a.fenAfter === b.fenAfter &&
    (a.promotion ?? undefined) === (b.promotion ?? undefined)
  );
}

function generateVariationId(existing: AnalysisVariation[]): string {
  let index = existing.length + 1;
  const used = new Set(existing.map((v) => v.id));
  while (used.has(`var-${index}`)) {
    index += 1;
  }
  return `var-${index}`;
}

function canExtendMainlineAtEnd(state: AnalysisSessionState): boolean {
  return (
    state.activeVariationId === null &&
    state.currentPly === state.moves.length &&
    (state.source === 'empty' ||
      state.source === 'board' ||
      state.source === 'fen' ||
      state.source === 'linked_record')
  );
}

function deriveLineResult(chess: Chess, preferredHeaderResult?: string): string {
  if (preferredHeaderResult && preferredHeaderResult !== '*') {
    return preferredHeaderResult;
  }
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? '0-1' : '1-0';
  }
  if (chess.isDraw()) {
    return '1/2-1/2';
  }
  return '*';
}

export function createEmptyAnalysisState(overrides?: {
  source?: AnalysisSourceKind;
  metadata?: Partial<AnalysisGameMetadata>;
}): AnalysisSessionState {
  const initialFen = overrides?.metadata?.initialFen ?? STANDARD_INITIAL_FEN;
  return {
    source: overrides?.source ?? 'empty',
    initialFen,
    moves: [],
    currentPly: 0,
    variations: [],
    activeVariationId: null,
    metadata: {
      white: overrides?.metadata?.white ?? 'Не указан',
      black: overrides?.metadata?.black ?? 'Не указан',
      result: overrides?.metadata?.result ?? 'Не определён',
      date: overrides?.metadata?.date ?? 'Не указана',
      event: overrides?.metadata?.event,
      site: overrides?.metadata?.site,
      timeControl: overrides?.metadata?.timeControl ?? 'Не указан',
      initialFen,
      sourceLabel: overrides?.metadata?.sourceLabel ?? 'Чистая доска',
    },
    headers: {},
  };
}

export function importPgnForAnalysis(rawPgn: string): AnalysisImportResult {
  const trimmed = rawPgn.trim();
  if (!trimmed) {
    return {ok: false, error: 'Введите текст PGN или выберите файл .pgn'};
  }

  try {
    const loader = new Chess();
    loader.loadPgn(trimmed);
    const headers = loader.getHeaders();
    const headerFen = headers.FEN?.trim();
    const initialFen = headerFen || STANDARD_INITIAL_FEN;

    if (headerFen) {
      const fenCheck = validateFenString(headerFen);
      if (!fenCheck.valid) {
        return {ok: false, error: 'Некорректный заголовок FEN внутри PGN'};
      }
    }

    const verboseMoves = loader.history({verbose: true});
    if (verboseMoves.length === 0 && !headerFen) {
      return {ok: false, error: 'В PGN не найдено ходов для разбора'};
    }

    let records: MoveRecord[];
    if (!headerFen) {
      const parsedMain = parsePgnToMoves(trimmed);
      if (!parsedMain.ok) {
        return {ok: false, error: parsedMain.error};
      }
      records = parsedMain.moves;
    } else {
      const replay = new Chess(initialFen);
      records = verboseMoves.map((m, index) => {
        const fenBefore = replay.fen();
        replay.move(m.san);
        const ply = index + 1;
        return {
          ply,
          moveNumber: parseFullmoveFromFen(fenBefore),
          color: m.color,
          san: m.san,
          from: m.from,
          to: m.to,
          promotion: m.promotion as PromotionPieceType | undefined,
          fenAfter: replay.fen(),
          captured: m.captured,
          isCheck: replay.inCheck(),
          isCheckmate: replay.isCheckmate(),
        };
      });
    }

    const resultHeader = normalizeHeaderValue(headers.Result, '*');
    const metadata: AnalysisGameMetadata = {
      white: normalizeHeaderValue(headers.White, 'Белые'),
      black: normalizeHeaderValue(headers.Black, 'Чёрные'),
      result: resultHeader === '*' ? 'Партия не завершена (*)' : resultHeader,
      date: normalizeHeaderValue(headers.Date, 'Не указана'),
      event: headers.Event && headers.Event !== '?' ? headers.Event : undefined,
      site: headers.Site && headers.Site !== '?' ? headers.Site : undefined,
      timeControl: normalizeHeaderValue(headers.TimeControl, 'Не указан'),
      initialFen,
      sourceLabel: 'Импортированный PGN',
    };

    return {
      ok: true,
      state: {
        source: 'pgn',
        initialFen,
        moves: records,
        currentPly: records.length,
        variations: [],
        activeVariationId: null,
        metadata,
        headers,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Не удалось разобрать PGN. Проверьте синтаксис ходов и заголовков.',
    };
  }
}

export function loadFenForAnalysis(fenInput: string): AnalysisImportResult {
  const trimmed = fenInput.trim();
  if (!trimmed) {
    return {ok: false, error: 'Введите строку FEN'};
  }

  const check = validateFenString(trimmed);
  if (!check.valid) {
    return {ok: false, error: check.error ?? 'Некорректная строка FEN'};
  }

  try {
    const canonicalFen = new Chess(trimmed).fen();
    return {
      ok: true,
      state: createEmptyAnalysisState({
        source: 'fen',
        metadata: {
          white: 'Белые',
          black: 'Чёрные',
          result: 'Позиционный разбор',
          date: 'Текущая сессия',
          timeControl: 'Без часов',
          initialFen: canonicalFen,
          sourceLabel: 'Загруженная позиция FEN',
        },
      }),
    };
  } catch {
    return {ok: false, error: 'Некорректная строка FEN'};
  }
}

export function createAnalysisFromLocalGame(
  game: ChessGameState
): AnalysisSessionState {
  const initialFen = game.initialFen ?? STANDARD_INITIAL_FEN;
  const resultToken = formatGameResultFromState(game);
  const dateToken = formatIsoDateForDisplay(game.createdAt);

  return {
    source: 'local_game',
    initialFen,
    moves: game.moves,
    currentPly: game.moves.length,
    variations: [],
    activeVariationId: null,
    metadata: {
      white: game.white.username,
      black: game.black.username,
      result: resultToken === '*' ? 'Партия продолжается (*)' : resultToken,
      date: dateToken,
      event: 'Локальная партия Chessium',
      site: 'Chessium',
      timeControl: `${game.timeControl.displayTime} (${game.timeControl.label})`,
      initialFen,
      sourceLabel: 'Локальная игра (/play)',
    },
    headers: {
      Event: 'Локальная партия Chessium',
      Site: 'Chessium',
      Date: dateToken,
      White: game.white.username,
      Black: game.black.username,
      Result: resultToken,
      TimeControl: `${game.timeControl.initialSeconds}+${game.timeControl.incrementSeconds}`,
    },
  };
}

export function getActiveAnalysisVariation(
  state: AnalysisSessionState
): AnalysisVariation | null {
  if (!state.activeVariationId) return null;
  return state.variations.find((v) => v.id === state.activeVariationId) ?? null;
}

export function getActiveAnalysisVariationIndex(
  state: AnalysisSessionState
): number {
  if (!state.activeVariationId) return -1;
  return state.variations.findIndex((v) => v.id === state.activeVariationId);
}

const CANONICAL_PGN_TIME_CONTROL_RE =
  /^(?:\?|-|\*\d+|\d+(?:\+\d+)?|\d+\/\d+(?:\+\d+)?)$/;
const UI_PRESET_TIME_CONTROL_RE =
  /^(\d+)\+(\d+)\s*\((?:Bullet|Blitz|Rapid|Classical)\)$/i;

function resolveNormalizedTimeControlHeader(
  headerValue: string | undefined,
  metadataValue: string | undefined
): string | null {
  const trimmedHeader = headerValue?.trim();
  if (trimmedHeader) {
    if (CANONICAL_PGN_TIME_CONTROL_RE.test(trimmedHeader)) {
      return trimmedHeader;
    }
    const uiHeaderMatch = UI_PRESET_TIME_CONTROL_RE.exec(trimmedHeader);
    if (uiHeaderMatch) {
      const minutes = Number(uiHeaderMatch[1]);
      const increment = Number(uiHeaderMatch[2]);
      return `${minutes * 60}+${increment}`;
    }
  }

  const trimmedMeta = metadataValue?.trim();
  if (
    !trimmedMeta ||
    trimmedMeta === 'Не указан' ||
    trimmedMeta === 'Без часов'
  ) {
    return null;
  }

  const uiMetaMatch = UI_PRESET_TIME_CONTROL_RE.exec(trimmedMeta);
  if (uiMetaMatch) {
    const minutes = Number(uiMetaMatch[1]);
    const increment = Number(uiMetaMatch[2]);
    return `${minutes * 60}+${increment}`;
  }

  return null;
}

export function exportAnalysisToPgn(
  state: AnalysisSessionState,
  options?: AnalysisExportOptions
): string {
  const chess =
    state.initialFen !== STANDARD_INITIAL_FEN
      ? new Chess(state.initialFen)
      : new Chess();

  let targetVariation: AnalysisVariation | null = null;
  if (options?.variationId) {
    targetVariation = state.variations.find((v) => v.id === options.variationId) ?? null;
  } else if (options?.line !== 'mainline') {
    targetVariation = getActiveAnalysisVariation(state);
  }

  const movesToExport: MoveRecord[] = targetVariation
    ? [...state.moves.slice(0, targetVariation.basePly), ...targetVariation.moves]
    : state.moves;

  for (const move of movesToExport) {
    chess.move(move.san);
  }

  const resultToken = targetVariation
    ? deriveLineResult(chess)
    : deriveLineResult(chess, state.headers.Result);

  const headersToApply: Record<string, string> = {
    Event: state.headers.Event || state.metadata.event || 'Разбор партии Chessium',
    Site: state.headers.Site || state.metadata.site || 'Chessium',
    Date:
      state.headers.Date ||
      (state.metadata.date !== 'Не указана' && state.metadata.date !== 'Текущая сессия'
        ? state.metadata.date
        : '????.??.??'),
    White:
      state.headers.White ||
      (state.metadata.white !== 'Не указан' ? state.metadata.white : '?'),
    Black:
      state.headers.Black ||
      (state.metadata.black !== 'Не указан' ? state.metadata.black : '?'),
    Result: resultToken,
  };

  const normalizedTimeControl = resolveNormalizedTimeControlHeader(
    state.headers.TimeControl,
    state.metadata.timeControl
  );
  if (normalizedTimeControl) {
    headersToApply.TimeControl = normalizedTimeControl;
  }

  for (const [key, value] of Object.entries(state.headers)) {
    if (
      key === 'FEN' ||
      key === 'SetUp' ||
      key === 'Result' ||
      key === 'TimeControl'
    ) {
      continue;
    }
    if (value && !(key in headersToApply)) {
      headersToApply[key] = value;
    }
  }

  for (const [key, value] of Object.entries(headersToApply)) {
    chess.setHeader(key, value);
  }

  return chess.pgn();
}

export function buildPgnExportFilename(
  metadata: AnalysisGameMetadata,
  variationIndex?: number | null
): string {
  const sanitize = (input: string) =>
    input
      .toLowerCase()
      .replace(/[^a-z0-9а-яё_-]+/gi, '-')
      .replace(/^-+|-+$/g, '');

  const w = sanitize(metadata.white);
  const b = sanitize(metadata.black);
  const varSuffix =
    typeof variationIndex === 'number' && variationIndex >= 0
      ? `-var${variationIndex + 1}`
      : '';

  if (w && b && metadata.white !== 'Не указан' && metadata.black !== 'Не указан') {
    return `chessium-${w}-vs-${b}${varSuffix}.pgn`;
  }
  return `chessium-analysis${varSuffix}.pgn`;
}

export function getMainLineFen(state: AnalysisSessionState): string {
  if (state.currentPly <= 0) {
    return state.initialFen;
  }
  return state.moves[state.currentPly - 1]?.fenAfter ?? state.initialFen;
}

export function getActiveAnalysisFen(state: AnalysisSessionState): string {
  const activeVariation = getActiveAnalysisVariation(state);
  if (activeVariation) {
    if (activeVariation.currentPly <= 0) {
      return activeVariation.initialFen;
    }
    const move = activeVariation.moves[activeVariation.currentPly - 1];
    if (move) return move.fenAfter;
    return activeVariation.initialFen;
  }
  return getMainLineFen(state);
}

export function getActiveAnalysisLastMove(
  state: AnalysisSessionState
): {from: string; to: string} | null {
  const activeVariation = getActiveAnalysisVariation(state);
  if (activeVariation) {
    if (activeVariation.currentPly > 0) {
      const move = activeVariation.moves[activeVariation.currentPly - 1];
      return move ? {from: move.from, to: move.to} : null;
    }
    if (activeVariation.basePly > 0) {
      const baseMove = state.moves[activeVariation.basePly - 1];
      return baseMove ? {from: baseMove.from, to: baseMove.to} : null;
    }
    return null;
  }
  if (state.currentPly <= 0) return null;
  const mainMove = state.moves[state.currentPly - 1];
  return mainMove ? {from: mainMove.from, to: mainMove.to} : null;
}

export function goToAnalysisPly(
  state: AnalysisSessionState,
  targetPly: number
): AnalysisSessionState {
  const clamped = Math.max(0, Math.min(state.moves.length, targetPly));
  return {
    ...state,
    currentPly: clamped,
    activeVariationId: null,
  };
}

export function selectAnalysisVariation(
  state: AnalysisSessionState,
  variationId: string
): AnalysisSessionState {
  const target = state.variations.find((v) => v.id === variationId);
  if (!target) return state;

  const restoredPly =
    target.moves.length > 0 && target.currentPly <= 0 ? 1 : target.currentPly;

  return {
    ...state,
    activeVariationId: target.id,
    variations:
      restoredPly === target.currentPly
        ? state.variations
        : state.variations.map((v) =>
            v.id === target.id ? {...v, currentPly: restoredPly} : v
          ),
  };
}

export function goToVariationPly(
  state: AnalysisSessionState,
  variationId: string,
  targetVarPly: number
): AnalysisSessionState {
  const target = state.variations.find((v) => v.id === variationId);
  if (!target) return state;

  const clamped = Math.max(0, Math.min(target.moves.length, targetVarPly));
  return {
    ...state,
    activeVariationId: target.id,
    variations: state.variations.map((v) =>
      v.id === target.id ? {...v, currentPly: clamped} : v
    ),
  };
}

export function goToActiveLineStart(
  state: AnalysisSessionState
): AnalysisSessionState {
  return goToAnalysisPly(state, 0);
}

export function goToActiveLineEnd(
  state: AnalysisSessionState
): AnalysisSessionState {
  const activeVariation = getActiveAnalysisVariation(state);
  if (activeVariation) {
    return goToVariationPly(
      state,
      activeVariation.id,
      activeVariation.moves.length
    );
  }
  return goToAnalysisPly(state, state.moves.length);
}

export function stepAnalysisPly(
  state: AnalysisSessionState,
  delta: -1 | 1
): AnalysisSessionState {
  const activeVariation = getActiveAnalysisVariation(state);
  if (activeVariation) {
    if (delta === -1) {
      if (activeVariation.currentPly > 1) {
        return goToVariationPly(
          state,
          activeVariation.id,
          activeVariation.currentPly - 1
        );
      }
      // Step back out of variation to its mainline branch point, preserving the variation
      return {
        ...state,
        currentPly: activeVariation.basePly,
        activeVariationId: null,
      };
    }

    if (activeVariation.currentPly < activeVariation.moves.length) {
      return goToVariationPly(
        state,
        activeVariation.id,
        activeVariation.currentPly + 1
      );
    }

    return state;
  }

  return goToAnalysisPly(state, state.currentPly + delta);
}

export function applyAnalysisBoardMove(
  state: AnalysisSessionState,
  input: MoveInput
): AnalysisSessionState | null {
  const activeFen = getActiveAnalysisFen(state);
  const result = applyFenMove(activeFen, input);
  if (!result.ok) {
    return null;
  }

  const activeVariation = getActiveAnalysisVariation(state);

  if (!activeVariation) {
    // 1. If move matches the next mainline move, advance along the mainline
    const nextMainMove = state.moves[state.currentPly];
    if (nextMainMove && sameMove(nextMainMove, result)) {
      return goToAnalysisPly(state, state.currentPly + 1);
    }

    // 2. If user is building a line from an empty/board/fen state at the end of mainline, extend mainline
    if (canExtendMainlineAtEnd(state)) {
      const ply = state.moves.length + 1;
      const moveRecord = buildMoveRecordFromFenApply(activeFen, result, ply);
      const nextMoves = [...state.moves, moveRecord];
      const nextSource: AnalysisSourceKind =
        state.source === 'empty' ? 'board' : state.source;

      return {
        ...state,
        source: nextSource,
        moves: nextMoves,
        currentPly: nextMoves.length,
        metadata:
          state.source === 'empty'
            ? {
                ...state.metadata,
                white: 'Белые',
                black: 'Чёрные',
                result: '*',
                date: 'Текущая сессия',
                timeControl: 'Без часов',
                sourceLabel: 'Разбор с доски',
              }
            : state.metadata,
      };
    }

    // 3. Reuse an existing variation if it already branches at this ply with the same first move
    const matchingExisting = state.variations.find(
      (v) =>
        v.basePly === state.currentPly &&
        v.moves[0] &&
        sameMove(v.moves[0], result)
    );
    if (matchingExisting) {
      return goToVariationPly(state, matchingExisting.id, 1);
    }

    // 4. Create a new independent exploration variation without modifying the mainline
    const ply = state.currentPly + 1;
    const moveRecord = buildMoveRecordFromFenApply(activeFen, result, ply);
    const newVariation: AnalysisVariation = {
      id: generateVariationId(state.variations),
      basePly: state.currentPly,
      initialFen: activeFen,
      moves: [moveRecord],
      currentPly: 1,
    };

    return {
      ...state,
      variations: [...state.variations, newVariation],
      activeVariationId: newVariation.id,
    };
  }

  // Inside an active variation:
  // 1. If move matches next move in this variation, advance along the variation
  const nextVarMove = activeVariation.moves[activeVariation.currentPly];
  if (nextVarMove && sameMove(nextVarMove, result)) {
    return goToVariationPly(
      state,
      activeVariation.id,
      activeVariation.currentPly + 1
    );
  }

  // 2. If at the end of this variation, append to this variation
  if (activeVariation.currentPly === activeVariation.moves.length) {
    const ply = activeVariation.basePly + activeVariation.moves.length + 1;
    const moveRecord = buildMoveRecordFromFenApply(activeFen, result, ply);
    const updatedMoves = [...activeVariation.moves, moveRecord];
    return {
      ...state,
      variations: state.variations.map((v) =>
        v.id === activeVariation.id
          ? {...v, moves: updatedMoves, currentPly: updatedMoves.length}
          : v
      ),
    };
  }

  // 3. Stepped back inside a variation and played a different move: preserve current variation and fork a new one
  const prefix = activeVariation.moves.slice(0, activeVariation.currentPly);
  const ply = activeVariation.basePly + prefix.length + 1;
  const moveRecord = buildMoveRecordFromFenApply(activeFen, result, ply);
  const forkedMoves = [...prefix, moveRecord];

  const matchingSibling = state.variations.find(
    (v) =>
      v.basePly === activeVariation.basePly &&
      v.moves.length >= forkedMoves.length &&
      forkedMoves.every((m, idx) => sameMove(v.moves[idx], m))
  );
  if (matchingSibling) {
    return goToVariationPly(state, matchingSibling.id, forkedMoves.length);
  }

  const forkedVariation: AnalysisVariation = {
    id: generateVariationId(state.variations),
    basePly: activeVariation.basePly,
    initialFen: activeVariation.initialFen,
    moves: forkedMoves,
    currentPly: forkedMoves.length,
  };

  return {
    ...state,
    variations: [...state.variations, forkedVariation],
    activeVariationId: forkedVariation.id,
  };
}

export function returnToMainLine(
  state: AnalysisSessionState
): AnalysisSessionState {
  if (!state.activeVariationId) return state;
  return {
    ...state,
    activeVariationId: null,
  };
}

export function removeAnalysisVariation(
  state: AnalysisSessionState,
  variationId: string
): AnalysisSessionState {
  const exists = state.variations.some((v) => v.id === variationId);
  if (!exists) return state;

  const remaining = state.variations.filter((v) => v.id !== variationId);
  const wasActive = state.activeVariationId === variationId;

  return {
    ...state,
    variations: remaining,
    activeVariationId: wasActive ? null : state.activeVariationId,
  };
}

export function formatVariationMoveLabel(move: MoveRecord): string {
  return move.color === 'w'
    ? `${move.moveNumber}. ${move.san}`
    : `${move.moveNumber}... ${move.san}`;
}

export function resolveAnalysisKeyboardAction(
  key: string,
  isTypingTarget: boolean
): AnalysisKeyboardAction {
  if (isTypingTarget) return null;
  switch (key) {
    case 'ArrowLeft':
      return {type: 'prev'};
    case 'ArrowRight':
      return {type: 'next'};
    case 'Home':
      return {type: 'first'};
    case 'End':
      return {type: 'last'};
    default:
      return null;
  }
}

export function buildEngineSlotPlaceholder(
  state: AnalysisSessionState
): AnalysisEngineSlot {
  const activeVariation = getActiveAnalysisVariation(state);
  return {
    status: 'not_connected',
    engineId: 'stockfish',
    targetFen: getActiveAnalysisFen(state),
    selectedPly: activeVariation
      ? activeVariation.basePly + activeVariation.currentPly
      : state.currentPly,
    evaluation: null,
    bestMove: null,
    pv: [],
  };
}
