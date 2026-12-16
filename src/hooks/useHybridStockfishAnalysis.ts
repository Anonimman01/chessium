import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActiveEngineBackend,
  AnalysisDepthOption,
  EnginePositionResult,
  EngineSourceMode,
  FullGameAnalysisReport,
  GAME_ANALYSIS_MULTIPV,
  MoveRecord,
  POSITION_SERVER_MOVETIME_MS,
  PositionEvaluation,
  analyzeGameWithRemoteStream,
  analyzePositionOnServer,
  buildFullGameReportFromEvaluations,
  evaluatePosition,
  fetchRemoteStockfishStatus,
  getConfiguredStockfishServerUrl,
  getGamePlyMovetimeBudget,
  getMatchedOpeningBookPlies,
  isAbortError,
  stockfishWasm,
} from '../chess';

function buildCacheKey(
  fen: string,
  source: 'server' | 'wasm',
  multiPv: number
): string {
  return `${fen}|src=${source}|pv=${multiPv}`;
}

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
  analysisDepth: AnalysisDepthOption;
  setAnalysisDepth: (depth: AnalysisDepthOption) => void;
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
  const [analysisDepth, setAnalysisDepth] = useState<AnalysisDepthOption>(() =>
    serverUrl ? 16 : 14
  );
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

  const cacheFenResult = useCallback(
    (fen: string, multiPv: number, result: EnginePositionResult) => {
      if (result.source !== 'server' && result.source !== 'wasm') return;
      const cache = fenCacheRef.current;
      const key = buildCacheKey(fen, result.source, multiPv);
      const existing = cache.get(key);
      // Never overwrite a deeper evaluation with a shallower one
      if (existing && existing.depth > result.depth) {
        return;
      }
      if (!existing && cache.size >= 600) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(key, result);
    },
    []
  );

  const getCachedPositionResult = useCallback(
    (
      fen: string,
      multiPv: number,
      mode: EngineSourceMode,
      preferredSource?: 'server' | 'wasm' | null
    ): EnginePositionResult | null => {
      const cache = fenCacheRef.current;
      if (mode === 'wasm' || mode === 'server') {
        return cache.get(buildCacheKey(fen, mode, multiPv)) ?? null;
      }
      const serverHit = cache.get(buildCacheKey(fen, 'server', multiPv));
      const wasmHit = cache.get(buildCacheKey(fen, 'wasm', multiPv));
      if (preferredSource === 'server' && serverHit) return serverHit;
      if (preferredSource === 'wasm' && wasmHit) return wasmHit;
      if (serverHit && wasmHit) {
        return serverHit.depth >= wasmHit.depth ? serverHit : wasmHit;
      }
      return serverHit ?? wasmHit ?? null;
    },
    []
  );

  const reportMatchForTarget = useMemo(() => {
    if (!gameReport) return null;
    for (const entry of Object.values(gameReport.byPly)) {
      if (entry.fen === targetFen && entry.depth > 0) {
        return {
          evaluation: entry.evaluation,
          depth: entry.depth,
          source: gameReport.source,
        };
      }
    }
    return null;
  }, [gameReport, targetFen]);

  // Evaluate current board position automatically (paused while full-game review runs)
  useEffect(() => {
    if (gameAnalysisProgress.running) {
      posAbortRef.current?.abort();
      setIsEvaluatingPosition(false);
      return;
    }

    if (!fallbackEvaluation.valid || fallbackEvaluation.isGameOver) {
      posAbortRef.current?.abort();
      setIsEvaluatingPosition(false);
      setLiveEval(null);
      return;
    }

    const cached = getCachedPositionResult(
      targetFen,
      GAME_ANALYSIS_MULTIPV,
      engineMode,
      gameReport?.source ?? null
    );
    if (cached && cached.depth >= analysisDepth) {
      setLiveEval({
        fen: targetFen,
        evaluation: cached.evaluation,
        depth: cached.depth,
        source: cached.source,
      });
      setIsEvaluatingPosition(false);
      return;
    }

    // If a full-game report already analyzed this exact position at target depth
    // and we are not forced onto another backend, keep that stable result instead
    // of spawning a competing live search with jumping depth.
    if (
      engineMode === 'auto' &&
      reportMatchForTarget &&
      reportMatchForTarget.depth >= analysisDepth
    ) {
      setLiveEval({
        fen: targetFen,
        evaluation: reportMatchForTarget.evaluation,
        depth: reportMatchForTarget.depth,
        source: reportMatchForTarget.source,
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
        // Fixed depth search (no short movetime cut-off) for stable, repeatable results
        const res = await stockfishWasm.analyzeFen(targetFen, {
          depth: analysisDepth,
          multiPv: GAME_ANALYSIS_MULTIPV,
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
        cacheFenResult(targetFen, 3, res);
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
              movetimeMs: POSITION_SERVER_MOVETIME_MS,
              depth: analysisDepth,
              multiPv: GAME_ANALYSIS_MULTIPV,
              fixedDepth: true,
              signal: controller.signal,
            });
            if (cancelled || controller.signal.aborted) return;

            if (remoteRes.ok) {
              cacheFenResult(targetFen, 3, remoteRes.result);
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
  }, [
    targetFen,
    fallbackEvaluation.valid,
    fallbackEvaluation.isGameOver,
    serverUrl,
    engineMode,
    analysisDepth,
    gameAnalysisProgress.running,
    gameReport?.source,
    reportMatchForTarget,
    cacheFenResult,
    getCachedPositionResult,
  ]);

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
      const bookMatch = getMatchedOpeningBookPlies(initialFen, moves);
      const skipBookPrefixCount = Math.min(moves.length, bookMatch.bookPlyCount);
      const fensToEvaluate = fens.slice(skipBookPrefixCount);

      setEngineError(null);
      setQueuePrompt(null);
      setGameAnalysisProgress({
        running: true,
        completed: skipBookPrefixCount,
        total: fens.length,
        source: targetSource,
      });

      const evaluations: Array<{evaluation: PositionEvaluation; depth: number} | null> =
        new Array(fens.length).fill(null);
      for (let i = 0; i < skipBookPrefixCount; i += 1) {
        evaluations[i] = {
          evaluation: evaluatePosition(fens[i]),
          depth: 0,
        };
      }

      const finalizeReport = (sourceUsed: 'server' | 'wasm') => {
        const entries: Array<{
          ply: number;
          fenBefore: string;
          fenAfter: string;
          san: string;
          color: MoveRecord['color'];
          evalBefore: PositionEvaluation | null;
          evalAfter: PositionEvaluation | null;
          depthAfter: number;
          isBook?: boolean;
          openingName?: string;
        }> = [];

        for (let i = 0; i < moves.length; i += 1) {
          const evalBeforeObj = evaluations[i];
          const evalAfterObj = evaluations[i + 1];
          const isBook = i < skipBookPrefixCount;
          entries.push({
            ply: moves[i].ply,
            fenBefore: fens[i],
            fenAfter: fens[i + 1],
            san: moves[i].san,
            color: moves[i].color,
            evalBefore: evalBeforeObj?.evaluation ?? null,
            evalAfter: evalAfterObj?.evaluation ?? null,
            depthAfter: evalAfterObj?.depth ?? 0,
            isBook,
            ...(isBook && bookMatch.opening?.name
              ? {openingName: bookMatch.opening.name}
              : {}),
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
          completed: skipBookPrefixCount,
          total: fens.length,
          source: 'wasm',
        });

        try {
          // Reset engine hash table once per full-game analysis for repeatable depth
          await stockfishWasm.newGame();
          if (controller.signal.aborted) return;

          const wasmPlyMovetimeMs = getGamePlyMovetimeBudget(
            analysisDepth,
            fensToEvaluate.length,
            'wasm'
          );

          // Evaluate backwards from post-book positions so Stockfish keeps TT entries warm
          for (let i = fens.length - 1; i >= skipBookPrefixCount; i -= 1) {
            if (controller.signal.aborted) return;

            const fen = fens[i];
            const cached = fenCacheRef.current.get(
              buildCacheKey(fen, 'wasm', GAME_ANALYSIS_MULTIPV)
            );
            if (cached && cached.depth >= analysisDepth) {
              evaluations[i] = {
                evaluation: cached.evaluation,
                depth: cached.depth,
              };
            } else {
              // Target depth with a per-ply time cap so long middlegames at depth 16-18 never stall
              const res = await stockfishWasm.analyzeFen(fen, {
                depth: analysisDepth,
                movetimeMs: wasmPlyMovetimeMs,
                multiPv: GAME_ANALYSIS_MULTIPV,
                signal: controller.signal,
              });
              if (controller.signal.aborted) return;
              evaluations[i] = {
                evaluation: res.evaluation,
                depth: res.depth,
              };
              cacheFenResult(fen, GAME_ANALYSIS_MULTIPV, res);
            }

            setGameAnalysisProgress({
              running: true,
              completed: evaluations.filter(Boolean).length,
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

          const serverPlyMovetimeMs = getGamePlyMovetimeBudget(
            analysisDepth,
            fensToEvaluate.length,
            'server'
          );

          const streamRes = await analyzeGameWithRemoteStream(serverUrl, fensToEvaluate, {
            signal: controller.signal,
            movetimeMs: serverPlyMovetimeMs,
            depth: analysisDepth,
            multiPv: GAME_ANALYSIS_MULTIPV,
            fixedDepth: false,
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
              const originalIndex = skipBookPrefixCount + item.index;
              evaluations[originalIndex] = {
                evaluation: item.evaluation,
                depth: item.depth,
              };
              const fen = fens[originalIndex];
              if (fen) {
                cacheFenResult(fen, GAME_ANALYSIS_MULTIPV, {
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
    [serverUrl, engineMode, analysisDepth, cacheFenResult]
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
    analysisDepth,
    setAnalysisDepth,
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
