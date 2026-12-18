import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Chess} from 'chess.js';
import {
  BOT_DIFFICULTY_LEVELS,
  BoardOrientation,
  BotDifficultyConfig,
  BotDifficultyId,
  ChessGameState,
  PieceColor,
  STANDARD_INITIAL_FEN,
  TimeControlConfig,
  applyLocalMove,
  computeLiveClock,
  createInitialGameState,
  getLegalMoveTargets,
  isTerminalStatus,
  loadSettings,
  parseFenPosition,
  resignLocalMatch,
  resolveTimeoutState,
  startLocalMatch,
  stockfishWasm,
} from '../chess';
import {ChessMovePayload, LastMoveHighlight} from '../components/chess';
import {playChessSound} from '../utils/chessAudio';
import {useChessiumSettings} from './useChessiumSettings';
import type {PreferredColor} from './useLocalChessGame';

export type BotMatchPhase = 'lobby' | 'playing' | 'finished';

export interface StartBotMatchOptions {
  difficultyId: BotDifficultyId;
  timeControl: TimeControlConfig;
  preferredColor: PreferredColor;
  humanPlayerName?: string;
  humanAvatarUrl?: string;
}

function getBotDifficultyConfig(id: BotDifficultyId): BotDifficultyConfig {
  return (
    BOT_DIFFICULTY_LEVELS.find((item) => item.id === id) ??
    BOT_DIFFICULTY_LEVELS[2]
  );
}

function pickFallbackLegalMove(fen: string): ChessMovePayload | null {
  try {
    const chess = new Chess(fen);
    const legal = chess.moves({verbose: true});
    if (legal.length === 0) return null;
    const chosen = legal[Math.floor(Math.random() * legal.length)];
    return {
      from: chosen.from,
      to: chosen.to,
      promotion:
        chosen.promotion === 'q' ||
        chosen.promotion === 'r' ||
        chosen.promotion === 'b' ||
        chosen.promotion === 'n'
          ? chosen.promotion
          : undefined,
    };
  } catch {
    return null;
  }
}

export function useBotChessGame() {
  const {settings, updateSetting} = useChessiumSettings();
  const soundEnabled = settings.soundEnabled;

  const setSoundEnabled = useCallback(
    (nextOrUpdater: boolean | ((prev: boolean) => boolean)) => {
      const current = loadSettings().soundEnabled;
      const next =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(current)
          : nextOrUpdater;
      updateSetting('soundEnabled', next);
    },
    [updateSetting]
  );

  const [matchPhase, setMatchPhase] = useState<BotMatchPhase>('lobby');
  const [game, setGame] = useState<ChessGameState | null>(null);
  const [humanColor, setHumanColor] = useState<PieceColor>('w');
  const [orientation, setOrientation] = useState<BoardOrientation>('w');
  const [difficulty, setDifficulty] = useState<BotDifficultyConfig>(
    BOT_DIFFICULTY_LEVELS[2]
  );
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [viewPly, setViewPlyState] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [liveClock, setLiveClock] = useState({whiteMs: 0, blackMs: 0});
  const [queuedPremove, setQueuedPremoveState] = useState<ChessMovePayload | null>(null);

  const gameRef = useRef<ChessGameState | null>(null);
  const humanColorRef = useRef<PieceColor>('w');
  const difficultyRef = useRef<BotDifficultyConfig>(BOT_DIFFICULTY_LEVELS[2]);
  const lastStartOptionsRef = useRef<StartBotMatchOptions | null>(null);
  const intervalRef = useRef<number | null>(null);
  const botAbortRef = useRef<AbortController | null>(null);
  const queuedPremoveRef = useRef<ChessMovePayload | null>(null);
  const premoveTimerRef = useRef<number | null>(null);

  gameRef.current = game;
  humanColorRef.current = humanColor;
  difficultyRef.current = difficulty;

  const setQueuedPremove = useCallback((next: ChessMovePayload | null) => {
    if (next) {
      const current = gameRef.current;
      if (
        !current ||
        current.status !== 'in_progress' ||
        current.turn === humanColorRef.current
      ) {
        queuedPremoveRef.current = null;
        setQueuedPremoveState(null);
        return;
      }
    }
    queuedPremoveRef.current = next;
    setQueuedPremoveState(next);
  }, []);

  const clearQueuedPremove = useCallback(() => {
    if (premoveTimerRef.current !== null) {
      window.clearTimeout(premoveTimerRef.current);
      premoveTimerRef.current = null;
    }
    queuedPremoveRef.current = null;
    setQueuedPremoveState(null);
  }, []);

  const cancelBotTurn = useCallback(() => {
    botAbortRef.current?.abort();
    botAbortRef.current = null;
    setIsBotThinking(false);
  }, []);

  useEffect(() => {
    return () => {
      botAbortRef.current?.abort();
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
      }
      if (premoveTimerRef.current !== null) {
        window.clearTimeout(premoveTimerRef.current);
      }
    };
  }, []);

  const playSoundForState = useCallback(
    (nextState: ChessGameState, isCheck: boolean, isCapture: boolean) => {
      if (isTerminalStatus(nextState.status)) {
        playChessSound('end', soundEnabled);
      } else if (isCheck) {
        playChessSound('check', soundEnabled);
      } else if (isCapture) {
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('move', soundEnabled);
      }
    },
    [soundEnabled]
  );

  const startBotMatch = useCallback(
    (options: StartBotMatchOptions) => {
      cancelBotTurn();
      clearQueuedPremove();
      const diff = getBotDifficultyConfig(options.difficultyId);
      const resolvedColor: PieceColor =
        options.preferredColor === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : options.preferredColor;

      const humanName = options.humanPlayerName?.trim() || 'Вы';
      const botName = `Stockfish · ${diff.label}`;
      const botColor: PieceColor = resolvedColor === 'w' ? 'b' : 'w';

      const initial = createInitialGameState({
        id: `bot-${Date.now()}`,
        mode: 'bot',
        timeControl: options.timeControl,
        white: {
          id: resolvedColor === 'w' ? 'human' : `bot-${diff.id}`,
          username: resolvedColor === 'w' ? humanName : botName,
          rating: resolvedColor === 'w' ? null : diff.rating,
          isBot: botColor === 'w',
          avatarUrl: resolvedColor === 'w' ? options.humanAvatarUrl : undefined,
        },
        black: {
          id: resolvedColor === 'b' ? 'human' : `bot-${diff.id}`,
          username: resolvedColor === 'b' ? humanName : botName,
          rating: resolvedColor === 'b' ? null : diff.rating,
          isBot: botColor === 'b',
          avatarUrl: resolvedColor === 'b' ? options.humanAvatarUrl : undefined,
        },
      });

      const started = startLocalMatch(initial, Date.now());
      lastStartOptionsRef.current = options;
      gameRef.current = started;
      humanColorRef.current = resolvedColor;
      difficultyRef.current = diff;

      setDifficulty(diff);
      setHumanColor(resolvedColor);
      setOrientation(resolvedColor);
      setGame(started);
      setLiveClock({
        whiteMs: started.clock.whiteMs,
        blackMs: started.clock.blackMs,
      });
      setViewPlyState(null);
      setErrorMessage(null);
      setMatchPhase('playing');
      void stockfishWasm.newGame().catch(() => undefined);
    },
    [cancelBotTurn]
  );

  // Clock tick effect
  useEffect(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (!game) return;

    setLiveClock({
      whiteMs: game.clock.whiteMs,
      blackMs: game.clock.blackMs,
    });

    if (
      game.status !== 'in_progress' ||
      game.isPaused ||
      game.clock.activeColor === null ||
      game.clock.lastTickAt === null
    ) {
      return;
    }

    const syncClock = () => {
      const current = gameRef.current;
      if (!current) return;
      const live = computeLiveClock(current, Date.now());
      setLiveClock({whiteMs: live.whiteMs, blackMs: live.blackMs});

      if (live.expiredColor) {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        cancelBotTurn();
        clearQueuedPremove();
        const ended = resolveTimeoutState(current, live.expiredColor);
        gameRef.current = ended;
        setGame(ended);
        setMatchPhase('finished');
        playChessSound('end', soundEnabled);
      }
    };

    syncClock();
    intervalRef.current = window.setInterval(syncClock, 100);
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [
    game?.id,
    game?.status,
    game?.isPaused,
    game?.clock.activeColor,
    game?.clock.lastTickAt,
    game?.clock.whiteMs,
    game?.clock.blackMs,
    cancelBotTurn,
    soundEnabled,
  ]);

  // Bot turn execution effect
  useEffect(() => {
    if (!game || matchPhase !== 'playing' || game.status !== 'in_progress') {
      return;
    }

    const botColor: PieceColor = humanColor === 'w' ? 'b' : 'w';
    if (game.turn !== botColor) {
      return;
    }

    const controller = new AbortController();
    botAbortRef.current?.abort();
    botAbortRef.current = controller;
    setIsBotThinking(true);

    const fenToSearch = game.fen;
    const activeDifficulty = difficultyRef.current;
    const minDelayMs = 320;
    const startedAt = Date.now();

    const runBotMove = async () => {
      let chosenMove: ChessMovePayload | null = null;
      try {
        chosenMove = await stockfishWasm.findBotMove(fenToSearch, {
          skillLevel: activeDifficulty.skillLevel,
          depth: activeDifficulty.depth,
          movetimeMs: activeDifficulty.movetimeMs,
          signal: controller.signal,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        chosenMove = pickFallbackLegalMove(fenToSearch);
      }

      if (controller.signal.aborted) return;

      const elapsed = Date.now() - startedAt;
      if (elapsed < minDelayMs) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, minDelayMs - elapsed);
          controller.signal.addEventListener(
            'abort',
            () => {
              window.clearTimeout(timer);
              resolve();
            },
            {once: true}
          );
        });
      }

      if (controller.signal.aborted) return;
      const latest = gameRef.current;
      if (
        !latest ||
        latest.status !== 'in_progress' ||
        latest.turn !== botColor ||
        latest.fen !== fenToSearch
      ) {
        setIsBotThinking(false);
        return;
      }

      const candidate = chosenMove ?? pickFallbackLegalMove(fenToSearch);
      if (!candidate) {
        setIsBotThinking(false);
        return;
      }

      const res = applyLocalMove(latest, candidate, Date.now());
      setIsBotThinking(false);
      let appliedResult = res;
      if (!appliedResult.ok) {
        const fallback = pickFallbackLegalMove(fenToSearch);
        if (!fallback) return;
        const retryRes = applyLocalMove(latest, fallback, Date.now());
        if (!retryRes.ok) return;
        appliedResult = retryRes;
      }

      const nextState = appliedResult.state;
      gameRef.current = nextState;
      setGame(nextState);
      setLiveClock({
        whiteMs: nextState.clock.whiteMs,
        blackMs: nextState.clock.blackMs,
      });
      setViewPlyState(null);
      if (isTerminalStatus(nextState.status)) {
        clearQueuedPremove();
        setMatchPhase('finished');
      }
      playSoundForState(
        nextState,
        appliedResult.move.isCheck,
        Boolean(appliedResult.move.captured)
      );

      if (
        nextState.status === 'in_progress' &&
        nextState.turn === humanColorRef.current &&
        queuedPremoveRef.current
      ) {
        const pendingPremove = queuedPremoveRef.current;
        queuedPremoveRef.current = null;
        setQueuedPremoveState(null);

        const legalMatch = getLegalMoveTargets(nextState.fen, pendingPremove.from).find(
          (t) => t.to === pendingPremove.to
        );
        if (legalMatch) {
          const resolvedMove: ChessMovePayload = legalMatch.isPromotion
            ? {
                from: pendingPremove.from,
                to: pendingPremove.to,
                promotion: pendingPremove.promotion ?? 'q',
              }
            : {from: pendingPremove.from, to: pendingPremove.to};

          if (premoveTimerRef.current !== null) {
            window.clearTimeout(premoveTimerRef.current);
          }
          premoveTimerRef.current = window.setTimeout(() => {
            premoveTimerRef.current = null;
            const current = gameRef.current;
            if (
              !current ||
              current !== nextState ||
              current.status !== 'in_progress' ||
              current.turn !== humanColorRef.current
            ) {
              return;
            }
            const premoveRes = applyLocalMove(current, resolvedMove, Date.now());
            if (!premoveRes.ok) return;
            gameRef.current = premoveRes.state;
            setGame(premoveRes.state);
            setLiveClock({
              whiteMs: premoveRes.state.clock.whiteMs,
              blackMs: premoveRes.state.clock.blackMs,
            });
            setViewPlyState(null);
            setErrorMessage(null);
            if (isTerminalStatus(premoveRes.state.status)) {
              setMatchPhase('finished');
            }
            playSoundForState(
              premoveRes.state,
              premoveRes.move.isCheck,
              Boolean(premoveRes.move.captured)
            );
          }, 45);
        }
      }
    };

    void runBotMove();

    return () => {
      controller.abort();
      if (botAbortRef.current === controller) {
        botAbortRef.current = null;
      }
    };
  }, [
    game?.id,
    game?.fen,
    game?.turn,
    game?.status,
    humanColor,
    matchPhase,
    playSoundForState,
    clearQueuedPremove,
  ]);

  const makeMove = useCallback(
    (move: ChessMovePayload) => {
      const current = gameRef.current;
      if (!current || current.status !== 'in_progress') return;
      if (current.turn !== humanColorRef.current) return;

      clearQueuedPremove();
      const res = applyLocalMove(current, move, Date.now());
      if (!res.ok) {
        setErrorMessage(res.error);
        return;
      }

      gameRef.current = res.state;
      setGame(res.state);
      setLiveClock({
        whiteMs: res.state.clock.whiteMs,
        blackMs: res.state.clock.blackMs,
      });
      setViewPlyState(null);
      setErrorMessage(null);

      if (isTerminalStatus(res.state.status)) {
        setMatchPhase('finished');
      }
      playSoundForState(res.state, res.move.isCheck, Boolean(res.move.captured));
    },
    [playSoundForState, clearQueuedPremove]
  );

  const undoLastMove = useCallback(() => {
    const current = gameRef.current;
    if (!current || current.status !== 'in_progress') return;
    if (isBotThinking) return;

    // Undo back to human's previous turn (2 plies if human already received bot reply, or 1 if somehow bot hasn't moved)
    const targetMoveCount =
      current.turn === humanColorRef.current
        ? Math.max(0, current.moves.length - 2)
        : Math.max(0, current.moves.length - 1);

    if (targetMoveCount === current.moves.length) return;

    cancelBotTurn();
    clearQueuedPremove();

    const keptMoves = current.moves.slice(0, targetMoveCount);
    const nextFen =
      keptMoves.length > 0
        ? keptMoves[keptMoves.length - 1].fenAfter
        : current.initialFen ?? STANDARD_INITIAL_FEN;
    const chess = new Chess(nextFen);
    const nowMs = Date.now();

    const updated: ChessGameState = {
      ...current,
      fen: chess.fen(),
      turn: chess.turn(),
      moves: keptMoves,
      clock: {
        ...current.clock,
        activeColor: chess.turn(),
        lastTickAt: nowMs,
      },
    };

    gameRef.current = updated;
    setGame(updated);
    setViewPlyState(null);
    setErrorMessage(null);
  }, [cancelBotTurn, clearQueuedPremove, isBotThinking]);

  const resign = useCallback(() => {
    const current = gameRef.current;
    if (!current || isTerminalStatus(current.status)) return;
    cancelBotTurn();
    clearQueuedPremove();
    const resigned = resignLocalMatch(current, humanColorRef.current, Date.now());
    gameRef.current = resigned;
    setGame(resigned);
    setViewPlyState(null);
    setMatchPhase('finished');
    playChessSound('end', soundEnabled);
  }, [cancelBotTurn, clearQueuedPremove, soundEnabled]);

  const rematch = useCallback(() => {
    const prev = lastStartOptionsRef.current;
    if (!prev) return;
    const nextColor: PieceColor = humanColorRef.current === 'w' ? 'b' : 'w';
    startBotMatch({
      ...prev,
      preferredColor: nextColor,
    });
  }, [startBotMatch]);

  const leaveToLobby = useCallback(() => {
    cancelBotTurn();
    clearQueuedPremove();
    gameRef.current = null;
    setGame(null);
    setViewPlyState(null);
    setErrorMessage(null);
    setMatchPhase('lobby');
  }, [cancelBotTurn, clearQueuedPremove]);

  const flipBoard = useCallback(() => {
    setOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
  }, []);

  const setViewPly = useCallback((ply: number | null) => {
    const current = gameRef.current;
    if (!current) return;
    const total = current.moves.length;
    if (ply === null || ply >= total) {
      setViewPlyState(null);
      return;
    }
    setViewPlyState(Math.max(0, ply));
  }, []);

  const activePly = game
    ? viewPly === null
      ? game.moves.length
      : viewPly
    : 0;
  const isViewingHistory = Boolean(
    game && viewPly !== null && viewPly < game.moves.length
  );

  const displayedFen = useMemo(() => {
    if (!game) return STANDARD_INITIAL_FEN;
    if (!isViewingHistory) return game.fen;
    if (activePly === 0) return game.initialFen ?? STANDARD_INITIAL_FEN;
    return game.moves[activePly - 1]?.fenAfter ?? game.fen;
  }, [game, isViewingHistory, activePly]);

  const displayedLastMove = useMemo<LastMoveHighlight | null>(() => {
    if (!game || activePly === 0) return null;
    const targetMove = game.moves[activePly - 1];
    return targetMove ? {from: targetMove.from, to: targetMove.to} : null;
  }, [game, activePly]);

  const positionInfo = useMemo(
    () => parseFenPosition(displayedFen),
    [displayedFen]
  );

  const canUndo = Boolean(
    game &&
      matchPhase === 'playing' &&
      !isBotThinking &&
      game.turn === humanColor &&
      (humanColor === 'w' ? game.moves.length >= 2 : game.moves.length >= 1)
  );

  return {
    matchPhase,
    game,
    humanColor,
    orientation,
    difficulty,
    isBotThinking,
    queuedPremove,
    setQueuedPremove,
    liveClock,
    viewPly,
    activePly,
    isViewingHistory,
    displayedFen,
    displayedLastMove,
    positionInfo,
    canUndo,
    errorMessage,
    clearError: () => setErrorMessage(null),
    soundEnabled,
    setSoundEnabled,
    startBotMatch,
    makeMove,
    undoLastMove,
    resign,
    rematch,
    leaveToLobby,
    flipBoard,
    setViewPly,
  };
}
