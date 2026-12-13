import {Chess} from 'chess.js';
import {STANDARD_INITIAL_FEN} from './boardHelpers';
import {
  EngineCandidateLine,
  PositionEvaluation,
  formatEvalLabel,
} from './analysisEvaluator';
import {PieceColor} from './types';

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
  | 'best'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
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

export const SERVER_BUSY_QUEUE_THRESHOLD = 2;
export const SERVER_BUSY_WAIT_SECONDS_THRESHOLD = 10;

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

export function evalToWhiteCp(evalObj: PositionEvaluation): number {
  if (evalObj.mateIn !== null) {
    return evalObj.mateIn > 0 ? 1500 : -1500;
  }
  return Math.round(evalObj.scorePawns * 100);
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
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

export function buildFullGameReportFromEvaluations(
  entries: Array<{
    ply: number;
    fenBefore: string;
    fenAfter: string;
    san: string;
    color: PieceColor;
    evalBefore: PositionEvaluation;
    evalAfter: PositionEvaluation;
    depthAfter: number;
  }>,
  totalPlies: number,
  source: 'server' | 'wasm'
): FullGameAnalysisReport {
  const byPly: Record<number, GameMoveAnalysis> = {};
  const counts = {
    w: createEmptyClassificationCounts(),
    b: createEmptyClassificationCounts(),
  };
  const losses = {
    w: [] as number[],
    b: [] as number[],
  };

  for (const item of entries) {
    const beforeCp = evalToWhiteCp(item.evalBefore);
    const afterCp = evalToWhiteCp(item.evalAfter);
    const rawLoss =
      item.color === 'w' ? beforeCp - afterCp : afterCp - beforeCp;
    const bestMoveSan = item.evalBefore.topLines[0]?.san;
    const isBestPlayed = bestMoveSan === item.san;
    const cpLoss = isBestPlayed ? 0 : Math.max(0, rawLoss);
    const classification = isBestPlayed ? 'best' : classifyCpLoss(cpLoss);

    counts[item.color][classification] += 1;
    losses[item.color].push(cpLoss);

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
    };
  }

  return {
    totalPlies,
    completedPlies: entries.length,
    whiteAccuracy: computeAccuracyFromCpLosses(losses.w),
    blackAccuracy: computeAccuracyFromCpLosses(losses.b),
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

  private clearReadyInitState(): void {
    if (this.readyTimeoutId !== null) {
      window.clearTimeout(this.readyTimeoutId);
      this.readyTimeoutId = null;
    }
    this.readyReject = null;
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
              worker.postMessage('setoption name MultiPV value 3');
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
      const sideToMove = chess.turn();
      const multiPv = Math.max(1, Math.min(3, options.multiPv ?? 3));
      const movetimeMs = Math.max(40, Math.min(5000, options.movetimeMs ?? 1600));
      const maxDepth = options.depth ?? 18;

      return await new Promise<EnginePositionResult>((resolve, reject) => {
        const linesByMultiPv = new Map<number, ParsedUciLine>();
        let bestDepth = 0;
        let settled = false;

        const cleanup = () => {
          this.activeListener = null;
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
          try {
            worker.postMessage('stop');
          } catch {
            // ignore
          }
          reject(new DOMException('Aborted', 'AbortError'));
        };

        const safetyTimer = window.setTimeout(() => {
          try {
            worker.postMessage('stop');
          } catch {
            // ignore
          }
          finishWithBest();
        }, movetimeMs + 2500);

        if (options.signal) {
          options.signal.addEventListener('abort', onAbort, {once: true});
        }

        this.activeListener = (line: string) => {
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

        worker.postMessage(`setoption name MultiPV value ${multiPv}`);
        worker.postMessage(`position fen ${chess.fen()}`);
        worker.postMessage(`go movetime ${movetimeMs} depth ${maxDepth}`);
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
  options: {movetimeMs?: number; depth?: number; multiPv?: number; signal?: AbortSignal} = {}
): Promise<RemotePositionResult> {
  try {
    const res = await fetch(`${serverUrl}/analyze-position`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        fen,
        movetimeMs: options.movetimeMs ?? 450,
        depth: options.depth ?? 16,
        multiPv: options.multiPv ?? 3,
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
        movetimeMs: callbacks.movetimeMs ?? 110,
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
