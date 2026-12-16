import {Chess} from 'chess.js';
import {STANDARD_INITIAL_FEN} from './boardHelpers';
import {
  EngineCandidateLine,
  PositionEvaluation,
  formatEvalLabel,
} from './analysisEvaluator';
import {PieceColor, PromotionPieceType} from './types';

export type BotDifficultyId = 'beginner' | 'casual' | 'club' | 'strong' | 'master';

export interface BotDifficultyConfig {
  id: BotDifficultyId;
  label: string;
  rating: number;
  skillLevel: number;
  depth: number;
  movetimeMs: number;
  description: string;
}

export const BOT_DIFFICULTY_LEVELS: BotDifficultyConfig[] = [
  {
    id: 'beginner',
    label: 'Новичок',
    rating: 800,
    skillLevel: 1,
    depth: 4,
    movetimeMs: 180,
    description: 'Прощает ошибки, для первых партий',
  },
  {
    id: 'casual',
    label: 'Любитель',
    rating: 1150,
    skillLevel: 5,
    depth: 7,
    movetimeMs: 280,
    description: 'Уверенная базовая игра без жёсткого счёта',
  },
  {
    id: 'club',
    label: 'Клубный',
    rating: 1450,
    skillLevel: 10,
    depth: 10,
    movetimeMs: 420,
    description: 'Находит тактику и наказывает за зевки',
  },
  {
    id: 'strong',
    label: 'Сильный',
    rating: 1800,
    skillLevel: 15,
    depth: 13,
    movetimeMs: 650,
    description: 'Плотная позиция и глубокий расчёт вариантов',
  },
  {
    id: 'master',
    label: 'Мастер',
    rating: 2200,
    skillLevel: 20,
    depth: 16,
    movetimeMs: 950,
    description: 'Полная сила Stockfish в браузере',
  },
];

export type EngineSourceMode = 'auto' | 'server' | 'wasm';
export type ActiveEngineBackend = 'local_preview' | 'wasm' | 'server';

export function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (
    err !== null &&
    typeof err === 'object' &&
    'name' in err &&
    (err as {name?: unknown}).name === 'AbortError'
  ) {
    return true;
  }
  return false;
}

export type MoveClassification =
  | 'great'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface ParsedUciLine {
  depth: number;
  multiPv: number;
  scoreCpWhite: number; // White-perspective centipawns (clipped for mate)
  mateWhite: number | null; // +N White mates in N, -N Black mates in N
  pvUci: string[];
}

export interface EnginePositionResult {
  evaluation: PositionEvaluation;
  depth: number;
  source: ActiveEngineBackend;
}

export interface RemoteStockfishStatus {
  configured: boolean;
  online: boolean;
  queueLength: number;
  activeJobs: number;
  estimatedWaitSeconds: number;
  overloaded: boolean;
  engineName?: string;
}

export interface GameMoveAnalysis {
  ply: number;
  fen: string;
  san: string;
  color: PieceColor;
  evaluation: PositionEvaluation;
  depth: number;
  bestMoveSan?: string;
  cpLoss: number;
  classification: MoveClassification;
  reason?: string;
}

export interface FullGameAnalysisReport {
  totalPlies: number;
  completedPlies: number;
  whiteAccuracy: number;
  blackAccuracy: number;
  counts: {
    w: Record<MoveClassification, number>;
    b: Record<MoveClassification, number>;
  };
  byPly: Record<number, GameMoveAnalysis>;
  source: 'server' | 'wasm';
}

export type AnalysisDepthOption = 14 | 16 | 18;

export const SERVER_BUSY_QUEUE_THRESHOLD = 2;
export const SERVER_BUSY_WAIT_SECONDS_THRESHOLD = 10;

// Shared analysis targets kept consistent across live position view and full-game review.
export const POSITION_ANALYSIS_DEPTH = 16;
export const POSITION_SERVER_MOVETIME_MS = 2800;
export const GAME_ANALYSIS_DEPTH = 16;
export const GAME_ANALYSIS_MULTIPV = 3;
export const GAME_ANALYSIS_SERVER_MOVETIME_MS = 400;
export const POSITION_WASM_SAFETY_MS = 20000;
export const GAME_WASM_SAFETY_MS = 28000;

export function getGamePlyMovetimeBudget(
  depth: AnalysisDepthOption,
  totalPlies: number,
  source: 'server' | 'wasm'
): number {
  const baseMs =
    source === 'server'
      ? depth >= 18
        ? 1100
        : depth >= 16
          ? 650
          : 380
      : depth >= 18
        ? 1400
        : depth >= 16
          ? 850
          : 500;
  const scale = totalPlies > 100 ? Math.max(0.55, 100 / totalPlies) : 1;
  return Math.max(250, Math.round(baseMs * scale));
}

export function getConfiguredStockfishServerUrl(): string | null {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_STOCKFISH_SERVER_URL as string | undefined)
      : undefined;
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function centipawnsToWhiteAdvantagePct(
  scoreCpWhite: number,
  mateWhite: number | null
): number {
  if (mateWhite !== null) {
    return mateWhite > 0 ? 100 : 0;
  }
  const pawns = scoreCpWhite / 100;
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.48 * pawns)) - 1);
  return Math.max(4, Math.min(96, Math.round(pct * 10) / 10));
}

export function formatMateOrCpLabel(
  scoreCpWhite: number,
  mateWhite: number | null
): {scorePawns: number; evalLabel: string; mateIn: number | null} {
  if (mateWhite !== null) {
    const absMate = Math.max(1, Math.abs(mateWhite));
    return {
      scorePawns: mateWhite > 0 ? 100 : -100,
      evalLabel: mateWhite > 0 ? `M${absMate}` : `-M${absMate}`,
      mateIn: mateWhite,
    };
  }
  return formatEvalLabel(scoreCpWhite);
}

/**
 * Parses a single UCI `info ...` line and normalizes scores to White's perspective.
 */
export function parseUciInfoLine(
  line: string,
  sideToMove: PieceColor
): ParsedUciLine | null {
  if (!line.startsWith('info ')) return null;
  if (line.includes('upperbound') || line.includes('lowerbound')) return null;

  const tokens = line.trim().split(/\s+/);
  let depth = 0;
  let multiPv = 1;
  let scoreCpWhite: number | null = null;
  let mateWhite: number | null = null;
  let pvUci: string[] = [];

  const sign = sideToMove === 'w' ? 1 : -1;

  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === 'depth' && i + 1 < tokens.length) {
      const parsed = Number(tokens[i + 1]);
      if (Number.isFinite(parsed)) depth = parsed;
      i += 1;
    } else if (token === 'multipv' && i + 1 < tokens.length) {
      const parsed = Number(tokens[i + 1]);
      if (Number.isFinite(parsed) && parsed >= 1) multiPv = parsed;
      i += 1;
    } else if (token === 'score' && i + 2 < tokens.length) {
      const kind = tokens[i + 1];
      const val = Number(tokens[i + 2]);
      if (Number.isFinite(val)) {
        if (kind === 'cp') {
          scoreCpWhite = val * sign;
          mateWhite = null;
        } else if (kind === 'mate') {
          const whiteMate = val * sign;
          mateWhite = whiteMate === 0 ? sign : whiteMate;
          scoreCpWhite = (mateWhite > 0 ? 1 : -1) * (10000 - Math.min(99, Math.abs(mateWhite)) * 10);
        }
      }
      i += 2;
    } else if (token === 'pv') {
      pvUci = tokens.slice(i + 1).filter((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m));
      break;
    }
  }

  if (depth <= 0 || scoreCpWhite === null || pvUci.length === 0) {
    return null;
  }

  return {
    depth,
    multiPv,
    scoreCpWhite,
    mateWhite,
    pvUci,
  };
}

export function uciPvToCandidateLine(
  fen: string,
  parsed: ParsedUciLine,
  maxSanMoves = 10
): EngineCandidateLine | null {
  try {
    const chess = new Chess(fen);
    const pvSan: string[] = [];
    let firstMove: {
      san: string;
      from: string;
      to: string;
      promotion?: string;
    } | null = null;

    for (let i = 0; i < Math.min(parsed.pvUci.length, maxSanMoves); i += 1) {
      const uci = parsed.pvUci[i];
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined;

      const applied = chess.move({
        from,
        to,
        promotion: promotion as 'q' | 'r' | 'b' | 'n' | undefined,
      });
      if (!applied) break;

      if (!firstMove) {
        firstMove = {
          san: applied.san,
          from: applied.from,
          to: applied.to,
          promotion: applied.promotion,
        };
      }
      pvSan.push(applied.san);
    }

    if (!firstMove) return null;

    const formatted = formatMateOrCpLabel(parsed.scoreCpWhite, parsed.mateWhite);
    return {
      san: firstMove.san,
      from: firstMove.from,
      to: firstMove.to,
      promotion: firstMove.promotion,
      evalLabel: formatted.evalLabel,
      scorePawns: formatted.scorePawns,
      pvSan,
    };
  } catch {
    return null;
  }
}

export function formatCandidateLineMoves(
  pvSan: string[],
  fen: string
): string {
  if (pvSan.length === 0) return '';
  const parts = (fen.trim() || STANDARD_INITIAL_FEN).split(/\s+/);
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const parsedMoveNum = Number.parseInt(parts[5] ?? '1', 10);
  let moveNumber = Number.isFinite(parsedMoveNum) && parsedMoveNum >= 1 ? parsedMoveNum : 1;
  let currentTurn: PieceColor = turn;

  const formatted: string[] = [];
  for (let i = 0; i < pvSan.length; i += 1) {
    const san = pvSan[i];
    if (currentTurn === 'w') {
      formatted.push(`${moveNumber}. ${san}`);
      currentTurn = 'b';
    } else {
      if (i === 0) {
        formatted.push(`${moveNumber}... ${san}`);
      } else {
        formatted.push(san);
      }
      currentTurn = 'w';
      moveNumber += 1;
    }
  }
  return formatted.join(' ');
}

export function buildPositionEvaluationFromUciMap(
  fen: string,
  linesByMultiPv: Map<number, ParsedUciLine>,
  maxSanMoves = 10
): {evaluation: PositionEvaluation; depth: number} | null {
  try {
    const chess = new Chess(fen.trim() || STANDARD_INITIAL_FEN);
    const turn = chess.turn();

    if (chess.isCheckmate()) {
      const whiteWins = turn === 'b';
      return {
        depth: 0,
        evaluation: {
          valid: true,
          turn,
          scorePawns: whiteWins ? 100 : -100,
          evalLabel: whiteWins ? '1-0' : '0-1',
          whiteAdvantagePct: whiteWins ? 100 : 0,
          mateIn: whiteWins ? 1 : -1,
          isGameOver: true,
          topLines: [],
        },
      };
    }

    if (chess.isDraw() || chess.isStalemate()) {
      return {
        depth: 0,
        evaluation: {
          valid: true,
          turn,
          scorePawns: 0,
          evalLabel: '0.0',
          whiteAdvantagePct: 50,
          mateIn: null,
          isGameOver: true,
          topLines: [],
        },
      };
    }

    const sorted = [...linesByMultiPv.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v);

    if (sorted.length === 0) return null;

    const primary = sorted[0];
    const formatted = formatMateOrCpLabel(primary.scoreCpWhite, primary.mateWhite);
    const topLines: EngineCandidateLine[] = [];

    for (const item of sorted.slice(0, 3)) {
      const candidate = uciPvToCandidateLine(fen, item, maxSanMoves);
      if (candidate) topLines.push(candidate);
    }

    return {
      depth: primary.depth,
      evaluation: {
        valid: true,
        turn,
        scorePawns: formatted.scorePawns,
        evalLabel: formatted.evalLabel,
        whiteAdvantagePct: centipawnsToWhiteAdvantagePct(
          primary.scoreCpWhite,
          primary.mateWhite
        ),
        mateIn: formatted.mateIn,
        isGameOver: false,
        topLines,
      },
    };
  } catch {
    return null;
  }
}

export function cpToWinPct(scoreCpWhite: number): number {
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * scoreCpWhite)) - 1);
  return Math.max(0, Math.min(100, pct));
}

/**
 * Recovers White-perspective centipawns without the 10-cp rounding applied to
 * `scorePawns` by inverting `whiteAdvantagePct` (computed on the engine from
 * raw unrounded centipawns using 0.48 * pawns) when not clamped to [4, 96].
 */
export function evalToWhiteCp(evalObj: PositionEvaluation): number {
  if (evalObj.mateIn !== null) {
    const absMate = Math.max(1, Math.abs(evalObj.mateIn));
    return (
      (evalObj.mateIn > 0 ? 1 : -1) *
      (10000 - Math.min(99, absMate) * 10)
    );
  }
  const pct = evalObj.whiteAdvantagePct;
  if (Number.isFinite(pct) && pct > 4 && pct < 96) {
    const y = (pct - 50) / 50;
    const pawns = Math.log((1 + y) / (1 - y)) / 0.48;
    if (Number.isFinite(pawns)) {
      return Math.round(pawns * 100);
    }
  }
  return Math.round(evalObj.scorePawns * 100);
}

/**
 * Converts a PositionEvaluation to White win probability (0..100).
 * Uses exact mate probability (100 / 0) and Lichess-calibrated sigmoid over
 * recovered unrounded centipawns so winning/losing margins (+6.5 -> +5.7,
 * M8 -> M9, M10 -> +9.0) are not distorted into false inaccuracies/blunders.
 */
export function evalToWhiteWinPct(evalObj: PositionEvaluation): number {
  if (evalObj.mateIn !== null) {
    return evalObj.mateIn > 0 ? 100 : 0;
  }
  if (evalObj.isGameOver) {
    return 50;
  }
  return cpToWinPct(evalToWhiteCp(evalObj));
}

export function classifyWinPctLoss(winPctLoss: number): MoveClassification {
  if (winPctLoss <= 0.35) return 'best';
  if (winPctLoss <= 4.5) return 'good';
  if (winPctLoss <= 9.5) return 'inaccuracy';
  if (winPctLoss <= 19.0) return 'mistake';
  return 'blunder';
}

export function computeAccuracyFromWinPctLosses(losses: number[]): number {
  if (losses.length === 0) return 100;
  const sum = losses.reduce((acc, loss) => {
    const clamped = Math.max(0, Math.min(100, loss));
    const moveScore = 103.1668 * Math.exp(-0.04354 * clamped) - 3.1669;
    return acc + Math.max(0, Math.min(100, moveScore));
  }, 0);
  return Math.max(0, Math.min(100, Math.round(sum / losses.length)));
}

export function classifyCpLoss(cpLoss: number): MoveClassification {
  if (cpLoss <= 20) return 'best';
  if (cpLoss <= 55) return 'good';
  if (cpLoss <= 115) return 'inaccuracy';
  if (cpLoss <= 240) return 'mistake';
  return 'blunder';
}

export function computeAccuracyFromCpLosses(losses: number[]): number {
  if (losses.length === 0) return 100;
  const sum = losses.reduce((acc, loss) => {
    const clamped = Math.max(0, Math.min(800, loss));
    const moveScore = 100 * Math.exp(-0.004 * clamped);
    return acc + moveScore;
  }, 0);
  return Math.max(0, Math.min(100, Math.round(sum / losses.length)));
}

export function createEmptyClassificationCounts(): Record<MoveClassification, number> {
  return {
    great: 0,
    best: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function parseMateFromEvalLabel(evalLabel?: string): number | null {
  if (!evalLabel) return null;
  const trimmed = evalLabel.trim();
  const match = /^([+-]?)M(\d+)$/i.exec(trimmed);
  if (!match) return null;
  const absVal = Number.parseInt(match[2], 10);
  if (!Number.isFinite(absVal) || absVal <= 0) return null;
  return match[1] === '-' ? -absVal : absVal;
}

function candidateLineToWhiteWinPct(
  line: EngineCandidateLine
): {winPct: number; cpWhite: number; mateWhite: number | null} {
  const mateWhite = parseMateFromEvalLabel(line.evalLabel);
  if (mateWhite !== null) {
    const absMate = Math.max(1, Math.abs(mateWhite));
    return {
      winPct: mateWhite > 0 ? 100 : 0,
      cpWhite: (mateWhite > 0 ? 1 : -1) * (10000 - Math.min(99, absMate) * 10),
      mateWhite,
    };
  }
  const cpWhite = Math.round(line.scorePawns * 100);
  return {
    winPct: cpToWinPct(cpWhite),
    cpWhite,
    mateWhite: null,
  };
}

function formatPawnLossRussian(cpLoss: number): string {
  const pawns = Math.max(0.1, Math.round(cpLoss / 10) / 10);
  return pawns.toFixed(1);
}

function buildMoveAnalysisReason(params: {
  classification: MoveClassification;
  color: PieceColor;
  evalBefore: PositionEvaluation;
  evalAfter: PositionEvaluation;
  beforeWinPctForMover: number;
  afterWinPctForMover: number;
  cpLoss: number;
  isOnlyMateLine: boolean;
}): string | undefined {
  const {
    classification,
    color,
    evalBefore,
    evalAfter,
    beforeWinPctForMover,
    afterWinPctForMover,
    cpLoss,
    isOnlyMateLine,
  } = params;

  const beforeMateForMover =
    evalBefore.mateIn !== null &&
    (color === 'w' ? evalBefore.mateIn > 0 : evalBefore.mateIn < 0)
      ? Math.abs(evalBefore.mateIn)
      : null;
  const afterMateForMover =
    evalAfter.mateIn !== null &&
    (color === 'w' ? evalAfter.mateIn > 0 : evalAfter.mateIn < 0)
      ? Math.abs(evalAfter.mateIn)
      : null;
  const beforeMateForOpponent =
    evalBefore.mateIn !== null &&
    (color === 'w' ? evalBefore.mateIn < 0 : evalBefore.mateIn > 0)
      ? Math.abs(evalBefore.mateIn)
      : null;
  const afterMateForOpponent =
    evalAfter.mateIn !== null &&
    (color === 'w' ? evalAfter.mateIn < 0 : evalAfter.mateIn > 0)
      ? Math.abs(evalAfter.mateIn)
      : null;

  if (classification === 'great') {
    if (isOnlyMateLine) return 'Единственный матующий ход';
    return 'Единственный сильный ход';
  }

  if (classification === 'best' || classification === 'good') {
    if (afterMateForMover !== null && beforeMateForMover === null) {
      return `Найден мат в ${afterMateForMover}`;
    }
    return undefined;
  }

  if (classification === 'miss') {
    if (beforeMateForMover !== null && afterMateForMover === null) {
      return `Упущен мат в ${beforeMateForMover}`;
    }
    if (beforeWinPctForMover >= 75 && afterWinPctForMover <= 68) {
      return 'Упущено решающее преимущество';
    }
    return 'Упущен сильный тактический шанс';
  }

  if (classification === 'blunder') {
    if (afterMateForOpponent !== null && beforeMateForOpponent === null) {
      return `Допущен мат в ${afterMateForOpponent}`;
    }
    if (beforeWinPctForMover >= 72 && afterWinPctForMover < 40) {
      return 'Переход из выигранной в проигранную';
    }
    if (cpLoss >= 100) {
      return `Потеря ~${formatPawnLossRussian(cpLoss)} п.`;
    }
    return 'Грубая ошибка';
  }

  if (classification === 'mistake') {
    if (afterMateForOpponent !== null && beforeMateForOpponent === null) {
      return `Допущен мат в ${afterMateForOpponent}`;
    }
    if (cpLoss >= 80) {
      return `Потеря ~${formatPawnLossRussian(cpLoss)} п.`;
    }
    return 'Заметное ухудшение позиции';
  }

  if (classification === 'inaccuracy') {
    if (cpLoss >= 40) {
      return `Потеря ~${formatPawnLossRussian(cpLoss)} п.`;
    }
    return 'Небольшое ухудшение позиции';
  }

  return undefined;
}

export function buildFullGameReportFromEvaluations(
  entries: Array<{
    ply: number;
    fenBefore: string;
    fenAfter: string;
    san: string;
    color: PieceColor;
    evalBefore: PositionEvaluation | null;
    evalAfter: PositionEvaluation | null;
    depthAfter: number;
    isBook?: boolean;
    openingName?: string;
  }>,
  totalPlies: number,
  source: 'server' | 'wasm'
): FullGameAnalysisReport {
  const byPly: Record<number, GameMoveAnalysis> = {};
  const counts = {
    w: createEmptyClassificationCounts(),
    b: createEmptyClassificationCounts(),
  };
  const winLosses = {
    w: [] as number[],
    b: [] as number[],
  };

  for (const item of entries) {
    // Do not fabricate classifications from missing evaluations or heuristic fallbacks
    if (!item.evalBefore || !item.evalAfter) {
      continue;
    }

    const beforeCp = evalToWhiteCp(item.evalBefore);
    const afterCp = evalToWhiteCp(item.evalAfter);
    const rawCpLoss =
      item.color === 'w' ? beforeCp - afterCp : afterCp - beforeCp;

    const beforeWinPct = evalToWhiteWinPct(item.evalBefore);
    const afterWinPct = evalToWhiteWinPct(item.evalAfter);
    const beforeWinPctForMover =
      item.color === 'w' ? beforeWinPct : 100 - beforeWinPct;
    const afterWinPctForMover =
      item.color === 'w' ? afterWinPct : 100 - afterWinPct;
    const rawWinLoss =
      item.color === 'w'
        ? beforeWinPct - afterWinPct
        : afterWinPct - beforeWinPct;

    const topLines = item.evalBefore.topLines;
    const bestMoveSan = topLines[0]?.san;
    const isBestPlayed = Boolean(bestMoveSan && bestMoveSan === item.san);
    const cpLoss = isBestPlayed ? 0 : Math.max(0, rawCpLoss);
    const winPctLoss = isBestPlayed ? 0 : Math.max(0, rawWinLoss);

    let isOnlyMateLine = false;
    let isGreatMove = false;
    if (isBestPlayed && topLines.length >= 2) {
      const firstLine = candidateLineToWhiteWinPct(topLines[0]);
      const secondLine = candidateLineToWhiteWinPct(topLines[1]);
      const firstWinForMover =
        item.color === 'w' ? firstLine.winPct : 100 - firstLine.winPct;
      const secondWinForMover =
        item.color === 'w' ? secondLine.winPct : 100 - secondLine.winPct;
      const winGap = firstWinForMover - secondWinForMover;
      const firstIsMoverMate =
        firstLine.mateWhite !== null &&
        (item.color === 'w' ? firstLine.mateWhite > 0 : firstLine.mateWhite < 0);
      const secondIsMoverMate =
        secondLine.mateWhite !== null &&
        (item.color === 'w' ? secondLine.mateWhite > 0 : secondLine.mateWhite < 0);

      isOnlyMateLine =
        firstIsMoverMate && !secondIsMoverMate && secondWinForMover < 88;
      isGreatMove =
        isOnlyMateLine || (!item.isBook && item.ply >= 6 && winGap >= 18);
    }

    const beforeMateForMover =
      item.evalBefore.mateIn !== null &&
      (item.color === 'w'
        ? item.evalBefore.mateIn > 0
        : item.evalBefore.mateIn < 0);
    const afterMateForMover =
      item.evalAfter.mateIn !== null &&
      (item.color === 'w'
        ? item.evalAfter.mateIn > 0
        : item.evalAfter.mateIn < 0);
    const afterMateForOpponent =
      item.evalAfter.mateIn !== null &&
      (item.color === 'w'
        ? item.evalAfter.mateIn < 0
        : item.evalAfter.mateIn > 0);

    const missedForcedMate =
      !isBestPlayed &&
      beforeMateForMover &&
      !afterMateForMover &&
      !afterMateForOpponent &&
      winPctLoss >= 10.5 &&
      afterWinPctForMover >= 45;

    const missedWinningChance =
      !isBestPlayed &&
      !afterMateForOpponent &&
      beforeWinPctForMover >= 75 &&
      winPctLoss >= 14 &&
      afterWinPctForMover >= 40 &&
      afterWinPctForMover <= 68;

    if (item.isBook && !afterMateForOpponent) {
      counts[item.color].book += 1;
      winLosses[item.color].push(0);
      byPly[item.ply] = {
        ply: item.ply,
        fen: item.fenAfter,
        san: item.san,
        color: item.color,
        evaluation: item.evalAfter,
        depth: item.depthAfter,
        bestMoveSan: item.san,
        cpLoss: 0,
        classification: 'book',
        reason: item.openingName
          ? `Теория: ${item.openingName}`
          : 'Теоретический ход',
      };
      continue;
    }

    let classification: MoveClassification;
    if (isBestPlayed) {
      classification = isGreatMove ? 'great' : 'best';
    } else if (missedForcedMate || missedWinningChance) {
      classification = 'miss';
    } else {
      classification = classifyWinPctLoss(winPctLoss);
    }

    const reason = buildMoveAnalysisReason({
      classification,
      color: item.color,
      evalBefore: item.evalBefore,
      evalAfter: item.evalAfter,
      beforeWinPctForMover,
      afterWinPctForMover,
      cpLoss,
      isOnlyMateLine,
    });

    counts[item.color][classification] += 1;
    winLosses[item.color].push(winPctLoss);

    byPly[item.ply] = {
      ply: item.ply,
      fen: item.fenAfter,
      san: item.san,
      color: item.color,
      evaluation: item.evalAfter,
      depth: item.depthAfter,
      bestMoveSan,
      cpLoss,
      classification,
      ...(reason ? {reason} : {}),
    };
  }

  return {
    totalPlies,
    completedPlies: Object.keys(byPly).length,
    whiteAccuracy: computeAccuracyFromWinPctLosses(winLosses.w),
    blackAccuracy: computeAccuracyFromWinPctLosses(winLosses.b),
    counts,
    byPly,
    source,
  };
}

interface SearchOptions {
  movetimeMs?: number;
  depth?: number;
  multiPv?: number;
  signal?: AbortSignal;
  onUpdate?: (result: EnginePositionResult) => void;
}

class StockfishWasmManager {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private readyReject: ((reason?: unknown) => void) | null = null;
  private readyTimeoutId: number | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private activeListener: ((line: string) => void) | null = null;
  private waitForStopBestmove: Promise<void> | null = null;
  private lastMultiPv: number | null = null;
  private lastSkillLevel: number | null = null;

  private clearReadyInitState(): void {
    if (this.readyTimeoutId !== null) {
      window.clearTimeout(this.readyTimeoutId);
      this.readyTimeoutId = null;
    }
    this.readyReject = null;
  }

  private waitForReadyOk(
    worker: Worker,
    timeoutMs = 5000,
    signal?: AbortSignal
  ): Promise<void> {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        if (this.activeListener === onLine) {
          this.activeListener = null;
        }
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };

      const onLine = (line: string) => {
        if (settled) return;
        if (line === 'readyok') {
          settled = true;
          cleanup();
          resolve();
        }
      };

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      }, timeoutMs);

      if (signal) {
        signal.addEventListener('abort', onAbort, {once: true});
      }
      this.activeListener = onLine;
      worker.postMessage('isready');
    });
  }

  private stopAndDrain(worker: Worker): Promise<void> {
    const drain = new Promise<void>((resolve) => {
      let settled = false;

      const finish = () => {
        if (settled) return;
        settled = true;
        if (this.activeListener === onLine) {
          this.activeListener = null;
        }
        window.clearTimeout(timer);
        resolve();
      };

      const onLine = (line: string) => {
        if (line.startsWith('bestmove')) {
          finish();
        }
      };

      const timer = window.setTimeout(finish, 1500);
      this.activeListener = onLine;
      try {
        worker.postMessage('stop');
      } catch {
        finish();
      }
    });

    this.waitForStopBestmove = drain;
    void drain.finally(() => {
      if (this.waitForStopBestmove === drain) {
        this.waitForStopBestmove = null;
      }
    });
    return drain;
  }

  private ensureWorkerReady(): Promise<void> {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      return Promise.reject(new Error('Web Worker недоступен в этом окружении.'));
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      this.readyReject = reject;
      try {
        const worker = new Worker('/engine/stockfish-19-lite-single.js');
        this.worker = worker;

        let uciOk = false;
        let settled = false;
        const timeout = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          this.clearReadyInitState();
          reject(new Error('Таймаут инициализации Stockfish WASM.'));
          this.terminate();
        }, 15000);
        this.readyTimeoutId = timeout;

        worker.onerror = () => {
          if (settled) return;
          settled = true;
          this.clearReadyInitState();
          reject(new Error('Не удалось загрузить движок Stockfish WASM.'));
          this.terminate();
        };

        worker.onmessage = (event: MessageEvent) => {
          const line = typeof event.data === 'string' ? event.data : String(event.data ?? '');
          if (!uciOk) {
            if (line === 'uciok') {
              uciOk = true;
              this.lastMultiPv = 3;
              this.lastSkillLevel = 20;
              worker.postMessage('setoption name MultiPV value 3');
              worker.postMessage('setoption name Skill Level value 20');
              worker.postMessage('isready');
            }
            return;
          }
          if (line === 'readyok') {
            if (settled) return;
            settled = true;
            this.clearReadyInitState();
            worker.onmessage = (ev: MessageEvent) => {
              const msg = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
              this.activeListener?.(msg);
            };
            resolve();
          }
        };

        worker.postMessage('uci');
      } catch (err) {
        this.clearReadyInitState();
        reject(err instanceof Error ? err : new Error('Ошибка запуска Stockfish WASM.'));
        this.terminate();
      }
    });

    return this.readyPromise;
  }

  public newGame(): Promise<void> {
    const run = async (): Promise<void> => {
      if (!this.worker || !this.readyPromise) return;
      if (this.waitForStopBestmove) {
        await this.waitForStopBestmove;
      }
      if (!this.worker) return;
      this.worker.postMessage('ucinewgame');
      await this.waitForReadyOk(this.worker, 5000);
    };

    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  public analyzeFen(
    fen: string,
    options: SearchOptions = {}
  ): Promise<EnginePositionResult> {
    const run = async (): Promise<EnginePositionResult> => {
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const chess = new Chess(fen.trim() || STANDARD_INITIAL_FEN);
      if (chess.isGameOver()) {
        const immediate = buildPositionEvaluationFromUciMap(fen, new Map());
        if (immediate) {
          return {
            evaluation: immediate.evaluation,
            depth: 0,
            source: 'wasm',
          };
        }
      }

      await this.ensureWorkerReady();
      if (options.signal?.aborted || !this.worker) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const worker = this.worker;
      if (this.waitForStopBestmove) {
        await this.waitForStopBestmove;
      }
      if (options.signal?.aborted || this.worker !== worker) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const sideToMove = chess.turn();
      const multiPv = Math.max(1, Math.min(3, options.multiPv ?? 3));
      const maxDepth = Math.max(6, Math.min(22, options.depth ?? POSITION_ANALYSIS_DEPTH));
      const useMovetime =
        typeof options.movetimeMs === 'number' &&
        Number.isFinite(options.movetimeMs) &&
        options.movetimeMs > 0;
      const movetimeMs = useMovetime
        ? Math.max(40, Math.min(15000, Math.floor(options.movetimeMs!)))
        : null;
      const safetyTimeoutMs =
        movetimeMs !== null
          ? movetimeMs + 2500
          : maxDepth >= 16
            ? GAME_WASM_SAFETY_MS
            : POSITION_WASM_SAFETY_MS;

      if (this.lastMultiPv !== multiPv) {
        worker.postMessage(`setoption name MultiPV value ${multiPv}`);
        this.lastMultiPv = multiPv;
      }
      if (this.lastSkillLevel !== 20) {
        worker.postMessage('setoption name Skill Level value 20');
        this.lastSkillLevel = 20;
      }
      await this.waitForReadyOk(worker, 5000, options.signal);
      if (options.signal?.aborted || this.worker !== worker) {
        throw new DOMException('Aborted', 'AbortError');
      }

      return await new Promise<EnginePositionResult>((resolve, reject) => {
        const linesByMultiPv = new Map<number, ParsedUciLine>();
        let bestDepth = 0;
        let settled = false;

        const cleanup = () => {
          if (this.activeListener === onLine) {
            this.activeListener = null;
          }
          options.signal?.removeEventListener('abort', onAbort);
          window.clearTimeout(safetyTimer);
        };

        const finishWithBest = () => {
          if (settled) return;
          settled = true;
          cleanup();
          const built = buildPositionEvaluationFromUciMap(fen, linesByMultiPv);
          if (built) {
            resolve({
              evaluation: built.evaluation,
              depth: Math.max(bestDepth, built.depth),
              source: 'wasm',
            });
          } else {
            reject(new Error('Stockfish не вернул оценку позиции.'));
          }
        };

        const onAbort = () => {
          if (settled) return;
          settled = true;
          cleanup();
          void this.stopAndDrain(worker);
          reject(new DOMException('Aborted', 'AbortError'));
        };

        const onLine = (line: string) => {
          if (settled) return;
          if (line.startsWith('info ')) {
            const parsed = parseUciInfoLine(line, sideToMove);
            if (!parsed || parsed.multiPv > multiPv) return;
            const prev = linesByMultiPv.get(parsed.multiPv);
            if (!prev || parsed.depth >= prev.depth) {
              linesByMultiPv.set(parsed.multiPv, parsed);
              if (parsed.depth > bestDepth) bestDepth = parsed.depth;
              if (
                parsed.depth >= 6 &&
                (parsed.multiPv === multiPv ||
                  (parsed.multiPv === 1 && linesByMultiPv.size === 1))
              ) {
                const built = buildPositionEvaluationFromUciMap(fen, linesByMultiPv);
                if (built) {
                  options.onUpdate?.({
                    evaluation: built.evaluation,
                    depth: Math.max(bestDepth, built.depth),
                    source: 'wasm',
                  });
                }
              }
            }
            return;
          }

          if (line.startsWith('bestmove')) {
            finishWithBest();
          }
        };

        const safetyTimer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          void this.stopAndDrain(worker);
          const built = buildPositionEvaluationFromUciMap(fen, linesByMultiPv);
          if (built) {
            resolve({
              evaluation: built.evaluation,
              depth: Math.max(bestDepth, built.depth),
              source: 'wasm',
            });
          } else {
            reject(new Error('Stockfish не вернул оценку позиции.'));
          }
        }, safetyTimeoutMs);

        if (options.signal) {
          options.signal.addEventListener('abort', onAbort, {once: true});
        }

        this.activeListener = onLine;
        worker.postMessage(`position fen ${chess.fen()}`);
        worker.postMessage(
          movetimeMs !== null
            ? `go movetime ${movetimeMs} depth ${maxDepth}`
            : `go depth ${maxDepth}`
        );
      });
    };

    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  public findBotMove(
    fen: string,
    options: {
      skillLevel: number;
      depth: number;
      movetimeMs: number;
      signal?: AbortSignal;
    }
  ): Promise<{from: string; to: string; promotion?: PromotionPieceType}> {
    const run = async (): Promise<{
      from: string;
      to: string;
      promotion?: PromotionPieceType;
    }> => {
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const chess = new Chess(fen.trim() || STANDARD_INITIAL_FEN);
      const legalMoves = chess.moves({verbose: true});
      if (legalMoves.length === 0) {
        throw new Error('В позиции нет доступных ходов.');
      }

      await this.ensureWorkerReady();
      if (options.signal?.aborted || !this.worker) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const worker = this.worker;
      if (this.waitForStopBestmove) {
        await this.waitForStopBestmove;
      }
      if (options.signal?.aborted || this.worker !== worker) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const skillLevel = Math.max(0, Math.min(20, Math.floor(options.skillLevel)));
      const depth = Math.max(1, Math.min(20, Math.floor(options.depth)));
      const movetimeMs = Math.max(60, Math.min(5000, Math.floor(options.movetimeMs)));

      if (this.lastMultiPv !== 1) {
        worker.postMessage('setoption name MultiPV value 1');
        this.lastMultiPv = 1;
      }
      if (this.lastSkillLevel !== skillLevel) {
        worker.postMessage(`setoption name Skill Level value ${skillLevel}`);
        this.lastSkillLevel = skillLevel;
      }
      await this.waitForReadyOk(worker, 5000, options.signal);
      if (options.signal?.aborted || this.worker !== worker) {
        throw new DOMException('Aborted', 'AbortError');
      }

      return await new Promise<{
        from: string;
        to: string;
        promotion?: PromotionPieceType;
      }>((resolve, reject) => {
        let settled = false;

        const cleanup = () => {
          if (this.activeListener === onLine) {
            this.activeListener = null;
          }
          options.signal?.removeEventListener('abort', onAbort);
          window.clearTimeout(safetyTimer);
        };

        const resolveUci = (uci: string | null) => {
          if (settled) return;
          settled = true;
          cleanup();
          if (uci && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
            const from = uci.slice(0, 2);
            const to = uci.slice(2, 4);
            const promoRaw = uci[4];
            const promotion =
              promoRaw === 'q' ||
              promoRaw === 'r' ||
              promoRaw === 'b' ||
              promoRaw === 'n'
                ? promoRaw
                : undefined;
            resolve(promotion ? {from, to, promotion} : {from, to});
            return;
          }
          const fallback = legalMoves[0];
          resolve({
            from: fallback.from,
            to: fallback.to,
            promotion:
              fallback.promotion === 'q' ||
              fallback.promotion === 'r' ||
              fallback.promotion === 'b' ||
              fallback.promotion === 'n'
                ? fallback.promotion
                : undefined,
          });
        };

        const onAbort = () => {
          if (settled) return;
          settled = true;
          cleanup();
          void this.stopAndDrain(worker);
          reject(new DOMException('Aborted', 'AbortError'));
        };

        const onLine = (line: string) => {
          if (settled) return;
          if (line.startsWith('bestmove ')) {
            const token = line.trim().split(/\s+/)[1] ?? null;
            resolveUci(token && token !== '(none)' ? token : null);
          }
        };

        const safetyTimer = window.setTimeout(() => {
          if (settled) return;
          void this.stopAndDrain(worker);
          resolveUci(null);
        }, movetimeMs + 2500);

        if (options.signal) {
          options.signal.addEventListener('abort', onAbort, {once: true});
        }

        this.activeListener = onLine;
        worker.postMessage(`position fen ${chess.fen()}`);
        worker.postMessage(`go movetime ${movetimeMs} depth ${depth}`);
      });
    };

    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  public terminate(): void {
    const pendingReject = this.readyReject;
    this.clearReadyInitState();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.activeListener = null;
    this.waitForStopBestmove = null;
    this.lastMultiPv = null;
    this.lastSkillLevel = null;
    this.readyPromise = null;
    pendingReject?.(new DOMException('Aborted', 'AbortError'));
  }
}

export const stockfishWasm = new StockfishWasmManager();

export async function fetchRemoteStockfishStatus(
  serverUrl: string,
  signal?: AbortSignal
): Promise<RemoteStockfishStatus> {
  const timeoutController = new AbortController();
  const timeoutId = globalThis.setTimeout(() => timeoutController.abort(), 3500);
  const onExternalAbort = () => timeoutController.abort();
  if (signal?.aborted) {
    timeoutController.abort();
  } else {
    signal?.addEventListener('abort', onExternalAbort, {once: true});
  }

  try {
    const res = await fetch(`${serverUrl}/status`, {
      method: 'GET',
      signal: timeoutController.signal,
    });
    if (!res.ok) {
      return {
        configured: true,
        online: false,
        queueLength: 0,
        activeJobs: 0,
        estimatedWaitSeconds: 0,
        overloaded: res.status === 429 || res.status === 503,
      };
    }
    const data = (await res.json()) as Partial<RemoteStockfishStatus>;
    const queueLength = Number(data.queueLength ?? 0);
    const activeJobs = Number(data.activeJobs ?? 0);
    const estimatedWaitSeconds = Number(data.estimatedWaitSeconds ?? queueLength * 8);
    const overloaded =
      Boolean(data.overloaded) ||
      queueLength >= SERVER_BUSY_QUEUE_THRESHOLD ||
      estimatedWaitSeconds >= SERVER_BUSY_WAIT_SECONDS_THRESHOLD;

    return {
      configured: true,
      online: true,
      queueLength,
      activeJobs,
      estimatedWaitSeconds,
      overloaded,
      engineName: data.engineName,
    };
  } catch {
    return {
      configured: true,
      online: false,
      queueLength: 0,
      activeJobs: 0,
      estimatedWaitSeconds: 0,
      overloaded: false,
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export type RemotePositionResult =
  | {ok: true; result: EnginePositionResult}
  | {
      ok: false;
      overloaded: boolean;
      queueLength?: number;
      estimatedWaitSeconds?: number;
      error: string;
    };

export async function analyzePositionOnServer(
  serverUrl: string,
  fen: string,
  options: {
    movetimeMs?: number;
    depth?: number;
    multiPv?: number;
    fixedDepth?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<RemotePositionResult> {
  try {
    const res = await fetch(`${serverUrl}/analyze-position`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        fen,
        movetimeMs: options.movetimeMs ?? POSITION_SERVER_MOVETIME_MS,
        depth: options.depth ?? POSITION_ANALYSIS_DEPTH,
        multiPv: options.multiPv ?? 3,
        fixedDepth: options.fixedDepth === true,
      }),
      signal: options.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.overloaded) {
      const queueLength =
        typeof data?.queueLength === 'number' ? data.queueLength : undefined;
      const estimatedWaitSeconds =
        typeof data?.estimatedWaitSeconds === 'number'
          ? data.estimatedWaitSeconds
          : undefined;
      return {
        ok: false,
        overloaded:
          res.status === 429 ||
          res.status === 503 ||
          Boolean(data?.overloaded) ||
          (typeof queueLength === 'number' &&
            queueLength >= SERVER_BUSY_QUEUE_THRESHOLD),
        queueLength,
        estimatedWaitSeconds,
        error: data?.error ?? 'Сервер анализа перегружен или недоступен.',
      };
    }

    if (!data?.evaluation) {
      return {
        ok: false,
        overloaded: false,
        error: 'Некорректный ответ от сервера анализа.',
      };
    }

    return {
      ok: true,
      result: {
        evaluation: data.evaluation as PositionEvaluation,
        depth: Number(data.depth ?? 14),
        source: 'server',
      },
    };
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    return {
      ok: false,
      overloaded: false,
      error: 'Нет связи с сервером Stockfish.',
    };
  }
}

export async function analyzeGameWithRemoteStream(
  serverUrl: string,
  fens: string[],
  callbacks: {
    onQueueStatus?: (info: {
      queuePosition: number;
      queueLength: number;
      estimatedWaitSeconds: number;
      overloaded: boolean;
    }) => void;
    onPlyEvaluated?: (item: {
      index: number;
      evaluation: PositionEvaluation;
      depth: number;
    }) => void;
    signal?: AbortSignal;
    movetimeMs?: number;
    depth?: number;
    multiPv?: number;
    fixedDepth?: boolean;
  }
): Promise<
  | {ok: true}
  | {
      ok: false;
      overloaded: boolean;
      queueLength?: number;
      estimatedWaitSeconds?: number;
      error: string;
    }
> {
  try {
    const res = await fetch(`${serverUrl}/analyze-game`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        fens,
        movetimeMs: callbacks.movetimeMs ?? GAME_ANALYSIS_SERVER_MOVETIME_MS,
        depth: callbacks.depth ?? GAME_ANALYSIS_DEPTH,
        multiPv: Math.max(1, Math.min(3, callbacks.multiPv ?? GAME_ANALYSIS_MULTIPV)),
        fixedDepth: callbacks.fixedDepth === true,
      }),
      signal: callbacks.signal,
    });

    if (res.status === 429 || res.status === 503) {
      const errBody = await res.json().catch(() => ({}));
      return {
        ok: false,
        overloaded: true,
        queueLength: errBody?.queueLength,
        estimatedWaitSeconds: errBody?.estimatedWaitSeconds,
        error: errBody?.error ?? 'Сервер нагружен, большая очередь.',
      };
    }

    if (!res.ok || !res.body) {
      return {
        ok: false,
        overloaded: false,
        error: 'Не удалось запустить анализ на сервере.',
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        try {
          const event = JSON.parse(trimmed);
          if (event.type === 'queue') {
            const queueLength = Number(event.queueLength ?? 0);
            const estimatedWaitSeconds = Number(event.estimatedWaitSeconds ?? 0);
            callbacks.onQueueStatus?.({
              queuePosition: Number(event.queuePosition ?? queueLength),
              queueLength,
              estimatedWaitSeconds,
              overloaded:
                Boolean(event.overloaded) ||
                queueLength >= SERVER_BUSY_QUEUE_THRESHOLD ||
                estimatedWaitSeconds >= SERVER_BUSY_WAIT_SECONDS_THRESHOLD,
            });
          } else if (event.type === 'ply' && event.evaluation) {
            callbacks.onPlyEvaluated?.({
              index: Number(event.index),
              evaluation: event.evaluation as PositionEvaluation,
              depth: Number(event.depth ?? 12),
            });
          } else if (event.type === 'error') {
            return {
              ok: false,
              overloaded: Boolean(event.overloaded),
              error: String(event.error ?? 'Ошибка серверного анализа.'),
            };
          }
        } catch {
          // ignore malformed stream line
        }
      }
    }

    return {ok: true};
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    return {
      ok: false,
      overloaded: false,
      error: 'Потеряно соединение с сервером анализа.',
    };
  }
}
