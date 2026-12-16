import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process';
import {Chess} from 'chess.js';
import express from 'express';
import {
  buildPositionEvaluationFromUciMap,
  parseUciInfoLine,
  type ParsedUciLine,
} from '../src/chess/stockfishEngine';

const PORT = Number(process.env.STOCKFISH_PORT ?? 4001);
const STOCKFISH_BIN = process.env.STOCKFISH_BIN || 'stockfish';
const STOCKFISH_THREADS = Number(process.env.STOCKFISH_THREADS ?? 1);
const STOCKFISH_HASH_MB = Number(process.env.STOCKFISH_HASH_MB ?? 128);
const QUEUE_BUSY_THRESHOLD = Number(process.env.STOCKFISH_BUSY_THRESHOLD ?? 2);
const MAX_QUEUE_LENGTH = Number(process.env.STOCKFISH_MAX_QUEUE ?? 25);
const ALLOWED_ORIGIN = process.env.STOCKFISH_CORS_ORIGIN || '*';
const STOCKFISH_WORKER_BUILD = '2026-12-16';

interface EngineAnalysisResult {
  evaluation: NonNullable<
    ReturnType<typeof buildPositionEvaluationFromUciMap>
  >['evaluation'];
  depth: number;
}

class NativeStockfishProcess {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private readyPromise: Promise<void> | null = null;
  private activeListener: ((line: string) => void) | null = null;
  private activeExitReject: ((err: Error) => void) | null = null;
  private stdoutBuffer = '';
  private lastMultiPv: number | null = null;

  private ensureReady(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    this.stdoutBuffer = '';

    this.readyPromise = new Promise<void>((resolve, reject) => {
      const child = spawn(STOCKFISH_BIN, [], {stdio: ['pipe', 'pipe', 'pipe']});
      this.proc = child;
      let uciOk = false;

      const timer = setTimeout(() => {
        this.readyPromise = null;
        this.proc = null;
        try {
          child.kill();
        } catch {
          // ignore
        }
        reject(new Error(`Timeout starting Stockfish binary "${STOCKFISH_BIN}"`));
      }, 10000);

      child.stdin.on('error', () => {
        // Prevent uncaught EPIPE crashes if child terminates mid-write
      });

      child.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8').trim();
        if (text) {
          console.error('[Chessium Stockfish Worker] engine stderr:', text);
        }
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        this.readyPromise = null;
        this.proc = null;
        this.activeListener = null;
        const exitReject = this.activeExitReject;
        this.activeExitReject = null;
        exitReject?.(err instanceof Error ? err : new Error(String(err)));
        console.error('[Chessium Stockfish Worker] spawn error:', err);
        reject(err);
      });

      child.on('exit', (code, signal) => {
        clearTimeout(timer);
        this.readyPromise = null;
        this.proc = null;
        this.activeListener = null;
        const err = new Error(`Stockfish exited early (code=${code}, signal=${signal})`);
        const exitReject = this.activeExitReject;
        this.activeExitReject = null;
        exitReject?.(err);
        if (!uciOk) {
          reject(err);
        }
      });

      child.stdout.on('data', (chunk: Buffer) => {
        this.stdoutBuffer += chunk.toString('utf8');
        const lines = this.stdoutBuffer.split(/\r?\n/);
        this.stdoutBuffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          if (!uciOk) {
            if (trimmed === 'uciok') {
              uciOk = true;
              const threads = Number.isFinite(STOCKFISH_THREADS) && STOCKFISH_THREADS >= 1 ? Math.floor(STOCKFISH_THREADS) : 1;
              const hashMb = Number.isFinite(STOCKFISH_HASH_MB) && STOCKFISH_HASH_MB >= 16 ? Math.floor(STOCKFISH_HASH_MB) : 64;
              this.lastMultiPv = 3;
              child.stdin.write(`setoption name Threads value ${threads}\n`);
              child.stdin.write(`setoption name Hash value ${hashMb}\n`);
              child.stdin.write('setoption name MultiPV value 3\n');
              child.stdin.write('isready\n');
            }
            continue;
          }

          if (trimmed === 'readyok' && this.activeListener === null) {
            clearTimeout(timer);
            resolve();
            continue;
          }

          this.activeListener?.(trimmed);
        }
      });

      child.stdin.write('uci\n');
    });

    return this.readyPromise;
  }

  private waitForReadyOk(
    proc: ChildProcessWithoutNullStreams,
    signal?: AbortSignal
  ): Promise<void> {
    if (signal?.aborted) {
      return Promise.reject(new Error('Aborted'));
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        this.activeListener = null;
        this.activeExitReject = null;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };

      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const onAbort = () => fail(new Error('Aborted'));

      const timer = setTimeout(() => {
        fail(new Error('Stockfish readyok timeout'));
      }, 5000);

      signal?.addEventListener('abort', onAbort, {once: true});

      this.activeExitReject = (err) => fail(err);
      this.activeListener = (line: string) => {
        if (settled) return;
        if (line === 'readyok') {
          settled = true;
          cleanup();
          resolve();
        }
      };

      proc.stdin.write('isready\n');
    });
  }

  public async newGame(signal?: AbortSignal): Promise<void> {
    await this.ensureReady();
    if (!this.proc) return;
    if (signal?.aborted) {
      throw new Error('Aborted');
    }
    this.proc.stdin.write('ucinewgame\n');
    await this.waitForReadyOk(this.proc, signal);
  }

  public async analyzeFen(
    fen: string,
    options: {
      movetimeMs?: number;
      depth: number;
      multiPv: number;
      fixedDepth?: boolean;
      signal?: AbortSignal;
    }
  ): Promise<EngineAnalysisResult> {
    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      const immediate = buildPositionEvaluationFromUciMap(fen, new Map());
      if (immediate) return immediate;
    }

    await this.ensureReady();
    if (!this.proc) throw new Error('Stockfish process is not running');
    if (options.signal?.aborted) {
      throw new Error('Aborted');
    }

    const proc = this.proc;
    const turn = chess.turn();
    const rawMultiPv = Number.isFinite(options.multiPv) ? Math.floor(options.multiPv) : 3;
    const rawDepth = Number.isFinite(options.depth) ? Math.floor(options.depth) : 14;
    const multiPv = Math.max(1, Math.min(3, rawMultiPv));
    const maxDepth = Math.max(6, Math.min(22, rawDepth));
    const useFixedDepth =
      options.fixedDepth === true ||
      !(typeof options.movetimeMs === 'number' && Number.isFinite(options.movetimeMs) && options.movetimeMs > 0);
    const movetimeMs = useFixedDepth
      ? null
      : Math.max(40, Math.min(3000, Math.floor(options.movetimeMs!)));
    const safetyTimeoutMs =
      movetimeMs !== null
        ? movetimeMs + 2500
        : maxDepth >= 18
          ? 45000
          : maxDepth >= 16
            ? 28000
            : 18000;

    // Apply MultiPV before isready/readyok so the engine synchronizes options cleanly
    if (this.lastMultiPv !== multiPv) {
      proc.stdin.write(`setoption name MultiPV value ${multiPv}\n`);
      this.lastMultiPv = multiPv;
    }
    await this.waitForReadyOk(proc, options.signal);

    return await new Promise<EngineAnalysisResult>((resolve, reject) => {
      const linesByMultiPv = new Map<number, ParsedUciLine>();
      let bestDepth = 0;
      let settled = false;

      const cleanup = () => {
        this.activeListener = null;
        this.activeExitReject = null;
        clearTimeout(safetyTimer);
        options.signal?.removeEventListener('abort', onAbort);
      };

      const finish = () => {
        if (settled) return;
        settled = true;
        cleanup();
        const built = buildPositionEvaluationFromUciMap(fen, linesByMultiPv);
        if (built) {
          resolve({
            evaluation: built.evaluation,
            depth: Math.max(bestDepth, built.depth),
          });
        } else {
          reject(new Error('No evaluation received from Stockfish'));
        }
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          proc.stdin.write('stop\n');
        } catch {
          // ignore
        }
        reject(new Error('Aborted'));
      };

      const safetyTimer = setTimeout(() => {
        try {
          proc.stdin.write('stop\n');
        } catch {
          // ignore
        }
        finish();
      }, safetyTimeoutMs);

      options.signal?.addEventListener('abort', onAbort, {once: true});

      this.activeExitReject = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      this.activeListener = (line: string) => {
        if (settled) return;
        if (line.startsWith('info ')) {
          const parsed = parseUciInfoLine(line, turn);
          if (!parsed || parsed.multiPv > multiPv) return;
          const prev = linesByMultiPv.get(parsed.multiPv);
          if (!prev || parsed.depth >= prev.depth) {
            linesByMultiPv.set(parsed.multiPv, parsed);
            if (parsed.depth > bestDepth) bestDepth = parsed.depth;
          }
          return;
        }
        if (line.startsWith('bestmove')) {
          finish();
        }
      };

      proc.stdin.write(`position fen ${chess.fen()}\n`);
      proc.stdin.write(
        movetimeMs !== null
          ? `go movetime ${movetimeMs} depth ${maxDepth}\n`
          : `go depth ${maxDepth}\n`
      );
    });
  }

  public shutdown(): void {
    const proc = this.proc;
    this.proc = null;
    this.readyPromise = null;
    this.activeListener = null;
    this.activeExitReject = null;
    if (!proc) return;
    try {
      proc.stdin.write('quit\n');
    } catch {
      // ignore
    }
    try {
      proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
}

interface QueuedJob {
  estimatedSeconds: number;
  aborted: boolean;
  run: () => Promise<void>;
}

const engine = new NativeStockfishProcess();
const jobQueue: QueuedJob[] = [];
let activeJobs = 0;

function estimateQueueWaitSeconds(): number {
  const queuedSeconds = jobQueue
    .filter((j) => !j.aborted)
    .reduce((acc, j) => acc + j.estimatedSeconds, 0);
  return Math.round(queuedSeconds + (activeJobs > 0 ? 6 : 0));
}

async function pumpQueue(): Promise<void> {
  if (activeJobs > 0) return;
  const next = jobQueue.shift();
  if (!next) return;
  if (next.aborted) {
    void pumpQueue();
    return;
  }
  activeJobs = 1;
  try {
    await next.run();
  } finally {
    activeJobs = 0;
    void pumpQueue();
  }
}

const app = express();
app.use(express.json({limit: '512kb'}));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

function buildStatusPayload() {
  const queueLength = jobQueue.filter((j) => !j.aborted).length;
  const estimatedWaitSeconds = estimateQueueWaitSeconds();
  return {
    online: true,
    queueLength,
    activeJobs,
    estimatedWaitSeconds,
    overloaded: queueLength >= QUEUE_BUSY_THRESHOLD,
    engineName: 'Stockfish Oracle Worker',
    build: STOCKFISH_WORKER_BUILD,
    threads: Number.isFinite(STOCKFISH_THREADS) && STOCKFISH_THREADS >= 1 ? Math.floor(STOCKFISH_THREADS) : 1,
    hashMb: Number.isFinite(STOCKFISH_HASH_MB) && STOCKFISH_HASH_MB >= 16 ? Math.floor(STOCKFISH_HASH_MB) : 128,
  };
}

app.get('/', (_req, res) => {
  res.json(buildStatusPayload());
});

app.get('/status', (_req, res) => {
  res.json(buildStatusPayload());
});

app.post('/analyze-position', (req, res) => {
  const fen = typeof req.body?.fen === 'string' ? req.body.fen.trim() : '';
  if (!fen) {
    res.status(400).json({error: 'Missing FEN'});
    return;
  }

  try {
    new Chess(fen);
  } catch {
    res.status(400).json({error: 'Invalid FEN'});
    return;
  }

  const queueLength = jobQueue.filter((j) => !j.aborted).length;
  const estimatedWaitSeconds = estimateQueueWaitSeconds();
  if (queueLength >= QUEUE_BUSY_THRESHOLD) {
    res.status(429).json({
      overloaded: true,
      queueLength,
      estimatedWaitSeconds,
      error: 'Сервер сейчас нагружен, большая очередь.',
    });
    return;
  }

  const movetimeMs = Number(req.body?.movetimeMs ?? 2800);
  const depth = Number(req.body?.depth ?? 14);
  const multiPv = Number(req.body?.multiPv ?? 3);
  const fixedDepth = req.body?.fixedDepth === true;

  const abortController = new AbortController();
  const job: QueuedJob = {
    estimatedSeconds: 1,
    aborted: false,
    run: async () => {
      try {
        const result = await engine.analyzeFen(fen, {
          movetimeMs: Number.isFinite(movetimeMs) ? movetimeMs : 2800,
          depth: Number.isFinite(depth) ? depth : 14,
          multiPv: Number.isFinite(multiPv) ? multiPv : 3,
          fixedDepth,
          signal: abortController.signal,
        });
        if (!res.writableEnded) {
          res.json(result);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Engine error';
        if (message !== 'Aborted') {
          console.error('[Chessium Stockfish Worker] /analyze-position error:', err);
        }
        if (!res.writableEnded) {
          res.status(500).json({
            error: message,
          });
        }
      }
    },
  };

  res.on('close', () => {
    if (!res.writableEnded) {
      job.aborted = true;
      abortController.abort();
    }
  });

  jobQueue.push(job);
  void pumpQueue();
});

app.post('/analyze-game', (req, res) => {
  const fens = Array.isArray(req.body?.fens)
    ? req.body.fens.filter((f: unknown): f is string => typeof f === 'string')
    : [];

  if (fens.length === 0 || fens.length > 400) {
    res.status(400).json({error: 'Invalid fens array (1..400)'});
    return;
  }

  const queueLength = jobQueue.filter((j) => !j.aborted).length;
  const estimatedWaitSeconds = estimateQueueWaitSeconds();
  if (queueLength >= MAX_QUEUE_LENGTH) {
    res.status(503).json({
      overloaded: true,
      queueLength,
      estimatedWaitSeconds,
      error: 'Очередь сервера переполнена.',
    });
    return;
  }

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');

  const fixedDepth = req.body?.fixedDepth === true;
  const rawDepth = Number(req.body?.depth ?? 16);
  const depth = Math.max(
    6,
    Math.min(20, Number.isFinite(rawDepth) ? Math.floor(rawDepth) : 16)
  );
  const rawMultiPv = Number(req.body?.multiPv ?? 3);
  const multiPv = Math.max(
    1,
    Math.min(3, Number.isFinite(rawMultiPv) ? Math.floor(rawMultiPv) : 3)
  );
  const rawMovetimeMs = Number(req.body?.movetimeMs ?? 400);
  const movetimeMs = Math.max(
    50,
    Math.min(2500, Number.isFinite(rawMovetimeMs) ? rawMovetimeMs : 400)
  );
  const abortController = new AbortController();
  const job: QueuedJob = {
    estimatedSeconds: fixedDepth
      ? Math.max(5, Math.round(fens.length * (depth >= 18 ? 1.8 : 1.0) * (multiPv / 2)))
      : Math.max(2, Math.round((fens.length * movetimeMs * 0.7) / 1000)),
    aborted: false,
    run: async () => {
      try {
        await engine.newGame(abortController.signal);
      } catch (err) {
        if (!job.aborted) {
          console.error('[Chessium Stockfish Worker] /analyze-game ucinewgame error:', err);
        }
      }

      // Analyze backwards from the final ply to the start so Stockfish reuses its TT Hash
      for (let i = fens.length - 1; i >= 0; i -= 1) {
        if (job.aborted || abortController.signal.aborted) break;
        try {
          const result = await engine.analyzeFen(fens[i], {
            movetimeMs: fixedDepth ? 0 : movetimeMs,
            depth,
            multiPv,
            fixedDepth,
            signal: abortController.signal,
          });
          if (!res.writableEnded) {
            res.write(
              `${JSON.stringify({
                type: 'ply',
                index: i,
                evaluation: result.evaluation,
                depth: result.depth,
              })}\n`
            );
          }
        } catch (err) {
          if (job.aborted) break;
          console.error('[Chessium Stockfish Worker] /analyze-game ply error:', err);
        }
      }
      if (!res.writableEnded) {
        res.end();
      }
    },
  };

  res.on('close', () => {
    if (!res.writableEnded) {
      job.aborted = true;
      abortController.abort();
    }
  });

  const positionInQueue = queueLength + (activeJobs > 0 ? 1 : 0);
  res.write(
    `${JSON.stringify({
      type: 'queue',
      queuePosition: positionInQueue,
      queueLength,
      estimatedWaitSeconds,
      overloaded: positionInQueue >= QUEUE_BUSY_THRESHOLD,
    })}\n`
  );

  jobQueue.push(job);
  void pumpQueue();
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[Chessium Stockfish Worker] Listening on 0.0.0.0:${PORT} (bin=${STOCKFISH_BIN}, threads=${STOCKFISH_THREADS}, hash=${STOCKFISH_HASH_MB}MB)`
  );
});

const handleShutdown = () => {
  engine.shutdown();
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
};

process.on('SIGTERM', handleShutdown);
process.on('SIGINT', handleShutdown);
