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
const STOCKFISH_HASH_MB = Number(process.env.STOCKFISH_HASH_MB ?? 64);
const QUEUE_BUSY_THRESHOLD = Number(process.env.STOCKFISH_BUSY_THRESHOLD ?? 2);
const MAX_QUEUE_LENGTH = Number(process.env.STOCKFISH_MAX_QUEUE ?? 25);
const ALLOWED_ORIGIN = process.env.STOCKFISH_CORS_ORIGIN || '*';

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
  private stdoutBuffer = '';

  private ensureReady(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      const child = spawn(STOCKFISH_BIN, [], {stdio: ['pipe', 'pipe', 'pipe']});
      this.proc = child;
      let uciOk = false;

      const timer = setTimeout(() => {
        reject(new Error(`Timeout starting Stockfish binary "${STOCKFISH_BIN}"`));
      }, 10000);

      child.on('error', (err) => {
        clearTimeout(timer);
        this.readyPromise = null;
        this.proc = null;
        reject(err);
      });

      child.on('exit', () => {
        this.readyPromise = null;
        this.proc = null;
        this.activeListener = null;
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
              child.stdin.write(`setoption name Threads value ${STOCKFISH_THREADS}\n`);
              child.stdin.write(`setoption name Hash value ${STOCKFISH_HASH_MB}\n`);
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

  public async analyzeFen(
    fen: string,
    options: {movetimeMs: number; depth: number; multiPv: number; signal?: AbortSignal}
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
    const multiPv = Math.max(1, Math.min(3, options.multiPv));
    const movetimeMs = Math.max(40, Math.min(3000, options.movetimeMs));
    const maxDepth = Math.max(6, Math.min(22, options.depth));

    return await new Promise<EngineAnalysisResult>((resolve, reject) => {
      const linesByMultiPv = new Map<number, ParsedUciLine>();
      let bestDepth = 0;
      let settled = false;

      const cleanup = () => {
        this.activeListener = null;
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
      }, movetimeMs + 2500);

      options.signal?.addEventListener('abort', onAbort, {once: true});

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

      proc.stdin.write(`setoption name MultiPV value ${multiPv}\n`);
      proc.stdin.write(`position fen ${chess.fen()}\n`);
      proc.stdin.write(`go movetime ${movetimeMs} depth ${maxDepth}\n`);
    });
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

app.get('/status', (_req, res) => {
  const queueLength = jobQueue.filter((j) => !j.aborted).length;
  const estimatedWaitSeconds = estimateQueueWaitSeconds();
  res.json({
    online: true,
    queueLength,
    activeJobs,
    estimatedWaitSeconds,
    overloaded: queueLength >= QUEUE_BUSY_THRESHOLD,
    engineName: 'Stockfish 16 Oracle Worker',
  });
});

app.post('/analyze-position', (req, res) => {
  const fen = typeof req.body?.fen === 'string' ? req.body.fen.trim() : '';
  if (!fen) {
    res.status(400).json({error: 'Missing FEN'});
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

  const abortController = new AbortController();
  const job: QueuedJob = {
    estimatedSeconds: 1,
    aborted: false,
    run: async () => {
      try {
        const result = await engine.analyzeFen(fen, {
          movetimeMs: Number(req.body?.movetimeMs ?? 450),
          depth: Number(req.body?.depth ?? 16),
          multiPv: Number(req.body?.multiPv ?? 3),
          signal: abortController.signal,
        });
        if (!res.writableEnded) {
          res.json(result);
        }
      } catch (err) {
        if (!res.writableEnded) {
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Engine error',
          });
        }
      }
    },
  };

  req.on('close', () => {
    job.aborted = true;
    abortController.abort();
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

  const movetimeMs = Math.max(50, Math.min(400, Number(req.body?.movetimeMs ?? 110)));
  const abortController = new AbortController();
  const job: QueuedJob = {
    estimatedSeconds: Math.max(2, Math.round((fens.length * movetimeMs) / 1000)),
    aborted: false,
    run: async () => {
      for (let i = 0; i < fens.length; i += 1) {
        if (job.aborted || abortController.signal.aborted) break;
        try {
          const result = await engine.analyzeFen(fens[i], {
            movetimeMs,
            depth: 14,
            multiPv: 1,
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
        } catch {
          if (job.aborted) break;
        }
      }
      if (!res.writableEnded) {
        res.end();
      }
    },
  };

  req.on('close', () => {
    job.aborted = true;
    abortController.abort();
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

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[Chessium Stockfish Worker] Listening on 0.0.0.0:${PORT} (bin=${STOCKFISH_BIN}, threads=${STOCKFISH_THREADS}, hash=${STOCKFISH_HASH_MB}MB)`
  );
});
