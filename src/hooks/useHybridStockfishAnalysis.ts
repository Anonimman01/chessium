import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActiveEngineBackend,
  EnginePositionResult,
  EngineSourceMode,
  FullGameAnalysisReport,
  MoveRecord,
  PositionEvaluation,
  analyzeGameWithRemoteStream,
  analyzePositionOnServer,
  buildFullGameReportFromEvaluations,
  evaluatePosition,
  fetchRemoteStockfishStatus,
  getConfiguredStockfishServerUrl,
  isAbortError,
  stockfishWasm,
} from '../chess';

export interface ServerQueuePrompt {
  queueLength: number;
  estimatedWaitSeconds: number;
  context: 'position' | 'game';
}

export interface GameAnalysisProgress {
  running: boolean;
  completed: number;
  total: number;
  source: 'server' | 'wasm' | null;
}

export interface UseHybridStockfishAnalysisResult {
  evaluation: PositionEvaluation;
  engineDepth: number | null;
  engineSource: ActiveEngineBackend;
  isEvaluatingPosition: boolean;
  engineMode: EngineSourceMode;
  setEngineMode: (mode: EngineSourceMode) => void;
  hasRemoteServer: boolean;
  queuePrompt: ServerQueuePrompt | null;
  engineError: string | null;
  gameAnalysisProgress: GameAnalysisProgress;
  gameReport: FullGameAnalysisReport | null;
  runFullGameAnalysis: (
    initialFen: string,
    moves: MoveRecord[],
    forceSource?: 'server' | 'wasm'
  ) => Promise<void>;
  cancelGameAnalysis: () => void;
  clearGameReport: () => void;
  switchToFasterWasm: () => void;
}

export function useHybridStockfishAnalysis(
  targetFen: string,
  gameIdentityKey: string
): UseHybridStockfishAnalysisResult {
  const serverUrl = useMemo(() => getConfiguredStockfishServerUrl(), []);
  const hasRemoteServer = Boolean(serverUrl);

  const [engineMode, setEngineMode] = useState<EngineSourceMode>('auto');
  const [liveEval, setLiveEval] = useState<{
    fen: string;
    evaluation: PositionEvaluation;
    depth: number;
    source: ActiveEngineBackend;
  } | null>(null);
  const [isEvaluatingPosition, setIsEvaluatingPosition] = useState(false);
  const [queuePrompt, setQueuePrompt] = useState<ServerQueuePrompt | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);

  const [gameReport, setGameReport] = useState<FullGameAnalysisReport | null>(null);
  const [gameAnalysisProgress, setGameAnalysisProgress] = useState<GameAnalysisProgress>({
    running: false,
    completed: 0,
    total: 0,
    source: null,
  });

  const fenCacheRef = useRef<Map<string, EnginePositionResult>>(new Map());
  const posAbortRef = useRef<AbortController | null>(null);
  const gameAbortRef = useRef<AbortController | null>(null);
  const pendingGameInputRef = useRef<{
    initialFen: string;
    moves: MoveRecord[];
  } | null>(null);

  // Instant fallback preview while Stockfish computes
  const fallbackEvaluation = useMemo(() => evaluatePosition(targetFen), [targetFen]);

  // Reset full-game report when loading another game/session
  useEffect(() => {
    gameAbortRef.current?.abort();
    gameAbortRef.current = null;
    pendingGameInputRef.current = null;
    setGameReport(null);
    setGameAnalysisProgress({
      running: false,
      completed: 0,
      total: 0,
      source: null,
    });
    setQueuePrompt(null);
  }, [gameIdentityKey]);

  const cacheFenResult = useCallback((fen: string, result: EnginePositionResult) => {
    const cache = fenCacheRef.current;
    if (cache.size >= 300) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    cache.set(fen, result);
  }, []);

  // Evaluate current board position automatically
  useEffect(() => {
    if (!fallbackEvaluation.valid || fallbackEvaluation.isGameOver) {
      posAbortRef.current?.abort();
      setIsEvaluatingPosition(false);
      setLiveEval(null);
      return;
    }

    const cached = fenCacheRef.current.get(targetFen);
    if (
      cached &&
      (engineMode === 'auto' ||
        (engineMode === 'wasm' && cached.source === 'wasm') ||
        (engineMode === 'server' && cached.source === 'server'))
    ) {
      setLiveEval({
        fen: targetFen,
        evaluation: cached.evaluation,
        depth: cached.depth,
        source: cached.source,
      });
      setIsEvaluatingPosition(false);
      return;
    }

    posAbortRef.current?.abort();
    const controller = new AbortController();
    posAbortRef.current = controller;

    let cancelled = false;
    setIsEvaluatingPosition(true);
    setEngineError(null);

    const runWasmEvaluation = async () => {
      try {
        const res = await stockfishWasm.analyzeFen(targetFen, {
          movetimeMs: 1600,
          depth: 18,
          multiPv: 3,
          signal: controller.signal,
          onUpdate: (partial) => {
            if (cancelled || controller.signal.aborted) return;
            setLiveEval({
              fen: targetFen,
              evaluation: partial.evaluation,
              depth: partial.depth,
              source: 'wasm',
            });
          },
        });
        if (cancelled || controller.signal.aborted) return;
        cacheFenResult(targetFen, res);
        setLiveEval({
          fen: targetFen,
          evaluation: res.evaluation,
          depth: res.depth,
          source: 'wasm',
        });
        setQueuePrompt((prev) => (prev?.context === 'position' ? null : prev));
      } catch (err) {
        if (cancelled || controller.signal.aborted || isAbortError(err)) return;
        setEngineError(
          err instanceof Error ? err.message : 'Не удалось запустить Stockfish WASM.'
        );
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsEvaluatingPosition(false);
        }
      }
    };

    const runEvaluation = async () => {
      try {
        const shouldTryServer =
          Boolean(serverUrl) && (engineMode === 'auto' || engineMode === 'server');

        if (shouldTryServer && serverUrl) {
          const status = await fetchRemoteStockfishStatus(serverUrl, controller.signal);
          if (cancelled || controller.signal.aborted) return;

          if (status.online && status.overloaded) {
            setQueuePrompt({
              queueLength: status.queueLength,
              estimatedWaitSeconds: status.estimatedWaitSeconds,
              context: 'position',
            });
          }

          if (status.online) {
            const remoteRes = await analyzePositionOnServer(serverUrl, targetFen, {
              movetimeMs: 450,
              depth: 16,
              multiPv: 3,
              signal: controller.signal,
            });
            if (cancelled || controller.signal.aborted) return;

            if (remoteRes.ok) {
              cacheFenResult(targetFen, remoteRes.result);
              setLiveEval({
                fen: targetFen,
                evaluation: remoteRes.result.evaluation,
                depth: remoteRes.result.depth,
                source: 'server',
              });
              setQueuePrompt((prev) => (prev?.context === 'position' ? null : prev));
              setIsEvaluatingPosition(false);
              return;
            }

            if (remoteRes.overloaded) {
              setQueuePrompt({
                queueLength: remoteRes.queueLength ?? Math.max(2, status.queueLength),
                estimatedWaitSeconds: remoteRes.estimatedWaitSeconds ?? 15,
                context: 'position',
              });
              if (engineMode === 'server') {
                setIsEvaluatingPosition(false);
                return;
              }
            }
          } else if (engineMode === 'server') {
            setEngineError('Внешний сервер Stockfish сейчас недоступен.');
            setIsEvaluatingPosition(false);
            return;
          }
        }

        await runWasmEvaluation();
      } catch (err) {
        if (cancelled || controller.signal.aborted || isAbortError(err)) return;
        setEngineError(
          err instanceof Error ? err.message : 'Не удалось оценить позицию.'
        );
        setIsEvaluatingPosition(false);
      }
    };

    const timer = window.setTimeout(() => {
      void runEvaluation();
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [targetFen, fallbackEvaluation.valid, fallbackEvaluation.isGameOver, serverUrl, engineMode, cacheFenResult]);

  const runFullGameAnalysis = useCallback(
    async (
      initialFen: string,
      moves: MoveRecord[],
      forceSource?: 'server' | 'wasm'
    ) => {
      if (moves.length === 0) return;

      gameAbortRef.current?.abort();
      const controller = new AbortController();
      gameAbortRef.current = controller;
      pendingGameInputRef.current = {initialFen, moves};

      const targetSource: 'server' | 'wasm' =
        forceSource ??
        (serverUrl && engineMode !== 'wasm' ? 'server' : 'wasm');

      const fens = [initialFen, ...moves.map((m) => m.fenAfter)];
      setEngineError(null);
      setQueuePrompt(null);
      setGameAnalysisProgress({
        running: true,
        completed: 0,
        total: fens.length,
        source: targetSource,
      });

      const evaluations: Array<{evaluation: PositionEvaluation; depth: number} | null> =
        new Array(fens.length).fill(null);

      const finalizeReport = (sourceUsed: 'server' | 'wasm') => {
        const entries: Array<{
          ply: number;
          fenBefore: string;
          fenAfter: string;
          san: string;
          color: MoveRecord['color'];
          evalBefore: PositionEvaluation;
          evalAfter: PositionEvaluation;
          depthAfter: number;
        }> = [];

        for (let i = 0; i < moves.length; i += 1) {
          const evalBefore = evaluations[i]?.evaluation ?? evaluatePosition(fens[i]);
          const evalAfterObj = evaluations[i + 1];
          const evalAfter = evalAfterObj?.evaluation ?? evaluatePosition(fens[i + 1]);
          entries.push({
            ply: moves[i].ply,
            fenBefore: fens[i],
            fenAfter: fens[i + 1],
            san: moves[i].san,
            color: moves[i].color,
            evalBefore,
            evalAfter,
            depthAfter: evalAfterObj?.depth ?? 12,
          });
        }

        const report = buildFullGameReportFromEvaluations(
          entries,
          moves.length,
          sourceUsed
        );
        setGameReport(report);
        setGameAnalysisProgress({
          running: false,
          completed: fens.length,
          total: fens.length,
          source: sourceUsed,
        });
      };

      const runWasmGame = async () => {
        setGameAnalysisProgress({
          running: true,
          completed: 0,
          total: fens.length,
          source: 'wasm',
        });

        try {
          for (let i = 0; i < fens.length; i += 1) {
            if (controller.signal.aborted) return;

            const fen = fens[i];
            const cached = fenCacheRef.current.get(fen);
            if (cached && cached.source === 'wasm' && cached.depth >= 12) {
              evaluations[i] = {
                evaluation: cached.evaluation,
                depth: cached.depth,
              };
            } else {
              const res = await stockfishWasm.analyzeFen(fen, {
                movetimeMs: 120,
                depth: 14,
                multiPv: 1,
                signal: controller.signal,
              });
              if (controller.signal.aborted) return;
              evaluations[i] = {
                evaluation: res.evaluation,
                depth: res.depth,
              };
              cacheFenResult(fen, res);
            }

            setGameAnalysisProgress({
              running: true,
              completed: i + 1,
              total: fens.length,
              source: 'wasm',
            });
          }

          if (!controller.signal.aborted) {
            finalizeReport('wasm');
          }
        } catch (err) {
          if (controller.signal.aborted || isAbortError(err)) return;
          setEngineError(
            err instanceof Error
              ? err.message
              : 'Ошибка при анализе партии в Stockfish WASM.'
          );
          setGameAnalysisProgress({
            running: false,
            completed: 0,
            total: 0,
            source: null,
          });
        }
      };

      if (targetSource === 'server' && serverUrl) {
        try {
          const status = await fetchRemoteStockfishStatus(serverUrl, controller.signal);
          if (controller.signal.aborted) return;

          if (!status.online) {
            if (engineMode === 'server') {
              setEngineError('Сервер Stockfish недоступен.');
              setGameAnalysisProgress({
                running: false,
                completed: 0,
                total: 0,
                source: null,
              });
              return;
            }
            await runWasmGame();
            return;
          }

          if (status.overloaded) {
            setQueuePrompt({
              queueLength: status.queueLength,
              estimatedWaitSeconds: status.estimatedWaitSeconds,
              context: 'game',
            });
          }

          const streamRes = await analyzeGameWithRemoteStream(serverUrl, fens, {
            signal: controller.signal,
            movetimeMs: 110,
            onQueueStatus: (q) => {
              if (q.overloaded) {
                setQueuePrompt({
                  queueLength: q.queueLength,
                  estimatedWaitSeconds: q.estimatedWaitSeconds,
                  context: 'game',
                });
              } else {
                setQueuePrompt((prev) => (prev?.context === 'game' ? null : prev));
              }
            },
            onPlyEvaluated: (item) => {
              evaluations[item.index] = {
                evaluation: item.evaluation,
                depth: item.depth,
              };
              const fen = fens[item.index];
              if (fen) {
                cacheFenResult(fen, {
                  evaluation: item.evaluation,
                  depth: item.depth,
                  source: 'server',
                });
              }
              setGameAnalysisProgress({
                running: true,
                completed: evaluations.filter(Boolean).length,
                total: fens.length,
                source: 'server',
              });
            },
          });

          if (controller.signal.aborted) return;

          if (streamRes.ok) {
            setQueuePrompt(null);
            finalizeReport('server');
            return;
          }

          if (streamRes.overloaded) {
            setQueuePrompt({
              queueLength: streamRes.queueLength ?? Math.max(2, status.queueLength),
              estimatedWaitSeconds: streamRes.estimatedWaitSeconds ?? 20,
              context: 'game',
            });
            setGameAnalysisProgress({
              running: false,
              completed: 0,
              total: 0,
              source: null,
            });
            return;
          }

          if (engineMode === 'auto') {
            await runWasmGame();
            return;
          }

          setEngineError(streamRes.error);
          setGameAnalysisProgress({
            running: false,
            completed: 0,
            total: 0,
            source: null,
          });
          return;
        } catch (err) {
          if (controller.signal.aborted || isAbortError(err)) return;
          if (engineMode === 'auto') {
            await runWasmGame();
            return;
          }
          setEngineError('Сбой при обращении к серверу анализа.');
          setGameAnalysisProgress({
            running: false,
            completed: 0,
            total: 0,
            source: null,
          });
          return;
        }
      }

      await runWasmGame();
    },
    [serverUrl, engineMode, cacheFenResult]
  );

  const cancelGameAnalysis = useCallback(() => {
    gameAbortRef.current?.abort();
    gameAbortRef.current = null;
    setGameAnalysisProgress({
      running: false,
      completed: 0,
      total: 0,
      source: null,
    });
  }, []);

  const clearGameReport = useCallback(() => {
    setGameReport(null);
  }, []);

  const switchToFasterWasm = useCallback(() => {
    const pendingGame = pendingGameInputRef.current;
    const wasGameQueue =
      queuePrompt?.context === 'game' ||
      (gameAnalysisProgress.running && gameAnalysisProgress.source === 'server');

    gameAbortRef.current?.abort();
    posAbortRef.current?.abort();
    setQueuePrompt(null);
    setEngineError(null);
    setEngineMode('wasm');

    if (wasGameQueue && pendingGame && pendingGame.moves.length > 0) {
      void runFullGameAnalysis(pendingGame.initialFen, pendingGame.moves, 'wasm');
    }
  }, [
    queuePrompt?.context,
    gameAnalysisProgress.running,
    gameAnalysisProgress.source,
    runFullGameAnalysis,
  ]);

  // Terminate worker when leaving analysis page
  useEffect(() => {
    return () => {
      posAbortRef.current?.abort();
      gameAbortRef.current?.abort();
      stockfishWasm.terminate();
    };
  }, []);

  const activeEvalMatchesTarget = liveEval && liveEval.fen === targetFen;
  const evaluation = activeEvalMatchesTarget ? liveEval.evaluation : fallbackEvaluation;
  const engineDepth = activeEvalMatchesTarget ? liveEval.depth : null;
  const engineSource: ActiveEngineBackend = activeEvalMatchesTarget
    ? liveEval.source
    : 'local_preview';

  return {
    evaluation,
    engineDepth,
    engineSource,
    isEvaluatingPosition,
    engineMode,
    setEngineMode,
    hasRemoteServer,
    queuePrompt,
    engineError,
    gameAnalysisProgress,
    gameReport,
    runFullGameAnalysis,
    cancelGameAnalysis,
    clearGameReport,
    switchToFasterWasm,
  };
}
