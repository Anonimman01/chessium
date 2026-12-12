import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BoardOrientation,
  ChessGameState,
  GameMode,
  PieceColor,
  STANDARD_INITIAL_FEN,
  TimeControlConfig,
  acceptDrawAgreementState,
  applyLocalMove,
  clearSavedLocalGame,
  computeLiveClock,
  createInitialGameState,
  isTerminalStatus,
  loadPlayerProfile,
  loadSavedLocalGame,
  loadSettings,
  parseFenPosition,
  pauseLocalMatch,
  resignLocalMatch,
  resolveTimeoutState,
  restartLocalMatch,
  resumeLocalMatch,
  saveLocalGame,
  startLocalMatch,
} from '../chess';
import {ChessMovePayload, LastMoveHighlight} from '../components/chess';
import {playChessSound} from '../utils/chessAudio';
import {useChessiumSettings} from './useChessiumSettings';

export type PreferredColor = 'random' | 'w' | 'b';

export interface StartNewMatchOptions {
  timeControl: TimeControlConfig;
  mode: GameMode;
  preferredColor: PreferredColor;
}

export type RestoredSessionNotice = 'restored' | 'corrupted' | null;

function createSessionState(options: StartNewMatchOptions): {
  game: ChessGameState;
  orientation: BoardOrientation;
} {
  const resolvedColor: BoardOrientation =
    options.preferredColor === 'random'
      ? Math.random() < 0.5
        ? 'w'
        : 'b'
      : options.preferredColor;

  const profile = loadPlayerProfile();
  const playerName = profile.displayName || profile.username || 'ChessPlayer';

  return {
    orientation: resolvedColor,
    game: createInitialGameState({
      id: `local-${Date.now()}`,
      mode: options.mode,
      timeControl: options.timeControl,
      white: {
        id: resolvedColor === 'w' ? 'local-player' : 'guest-white',
        username: resolvedColor === 'w' ? playerName : 'Гость',
        avatarUrl: resolvedColor === 'w' ? profile.avatarUrl : undefined,
        rating: null,
      },
      black: {
        id: resolvedColor === 'b' ? 'local-player' : 'guest-black',
        username: resolvedColor === 'b' ? playerName : 'Гость',
        avatarUrl: resolvedColor === 'b' ? profile.avatarUrl : undefined,
        rating: null,
      },
    }),
  };
}

export function useLocalChessGame(initialPreset: TimeControlConfig) {
  const [bootstrap] = useState(() => {
    const saved = loadSavedLocalGame();
    if (saved.ok && saved.data.restoredFromActive) {
      return {
        game: saved.data.game,
        orientation: saved.data.orientation,
        notice: 'restored' as RestoredSessionNotice,
      };
    }

    const fresh = createSessionState({
      timeControl: initialPreset,
      mode: 'local',
      preferredColor: 'w',
    });

    return {
      game: fresh.game,
      orientation: fresh.orientation,
      notice: saved.ok ? null : saved.reason === 'corrupted' ? ('corrupted' as const) : null,
    };
  });

  const [game, setGame] = useState<ChessGameState>(bootstrap.game);
  const [orientation, setOrientation] = useState<BoardOrientation>(bootstrap.orientation);
  const [liveClock, setLiveClock] = useState(() => ({
    whiteMs: bootstrap.game.clock.whiteMs,
    blackMs: bootstrap.game.clock.blackMs,
  }));
  const [viewPly, setViewPlyState] = useState<number | null>(null);
  const [drawOfferBy, setDrawOfferBy] = useState<PieceColor | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [restoredNotice, setRestoredNotice] = useState<RestoredSessionNotice>(bootstrap.notice);
  const {settings: chessiumSettings, updateSetting} = useChessiumSettings();
  const soundEnabled = chessiumSettings.soundEnabled;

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

  const gameRef = useRef(game);
  const orientationRef = useRef(orientation);
  const intervalRef = useRef<number | null>(null);

  gameRef.current = game;
  orientationRef.current = orientation;

  const persistSnapshot = useCallback(
    (nextGame: ChessGameState, nextOrientation: BoardOrientation = orientationRef.current) => {
      if (nextGame.status === 'waiting' && nextGame.moves.length === 0) {
        clearSavedLocalGame();
        return;
      }
      saveLocalGame(nextGame, nextOrientation, Date.now());
    },
    []
  );

  const commitGameState = useCallback(
    (
      nextGame: ChessGameState,
      nextOrientation: BoardOrientation = orientationRef.current,
      shouldPersist = true
    ) => {
      gameRef.current = nextGame;
      orientationRef.current = nextOrientation;
      setGame(nextGame);
      if (shouldPersist) {
        persistSnapshot(nextGame, nextOrientation);
      }
    },
    [persistSnapshot]
  );

  // Sync restored paused state back to localStorage immediately on mount so storage reflects frozen clocks
  useEffect(() => {
    if (bootstrap.notice === 'restored') {
      persistSnapshot(bootstrap.game, bootstrap.orientation);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist active state on tab hide, pagehide, beforeunload, and SPA unmount
  useEffect(() => {
    const flushActiveSnapshot = () => {
      const current = gameRef.current;
      if (current.status === 'in_progress' || current.moves.length > 0) {
        persistSnapshot(current, orientationRef.current);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushActiveSnapshot();
      }
    };

    window.addEventListener('beforeunload', flushActiveSnapshot);
    window.addEventListener('pagehide', flushActiveSnapshot);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', flushActiveSnapshot);
      window.removeEventListener('pagehide', flushActiveSnapshot);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushActiveSnapshot();
    };
  }, [persistSnapshot]);

  // Sync live clock on single interval + focus
  useEffect(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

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
      const now = Date.now();
      const live = computeLiveClock(current, now);
      setLiveClock({whiteMs: live.whiteMs, blackMs: live.blackMs});

      if (live.expiredColor) {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        const ended = resolveTimeoutState(current, live.expiredColor);
        commitGameState(ended);
        setDrawOfferBy(null);
        playChessSound('end', soundEnabled);
      }
    };

    const handleVisibilityFocus = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };

    syncClock();
    intervalRef.current = window.setInterval(syncClock, 100);
    document.addEventListener('visibilitychange', handleVisibilityFocus);
    window.addEventListener('focus', syncClock);

    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityFocus);
      window.removeEventListener('focus', syncClock);
    };
  }, [
    game.status,
    game.isPaused,
    game.clock.activeColor,
    game.clock.lastTickAt,
    game.clock.whiteMs,
    game.clock.blackMs,
    commitGameState,
    soundEnabled,
  ]);

  const startMatch = useCallback(() => {
    const started = startLocalMatch(gameRef.current, Date.now());
    commitGameState(started);
    setRestoredNotice(null);
    setMoveError(null);
  }, [commitGameState]);

  const makeMove = useCallback(
    (move: ChessMovePayload) => {
      const current = gameRef.current;
      const result = applyLocalMove(current, move, Date.now());
      if (!result.ok) {
        setMoveError(result.error);
        const live = computeLiveClock(current, Date.now());
        if (live.expiredColor) {
          const ended = resolveTimeoutState(current, live.expiredColor);
          commitGameState(ended);
        }
        return;
      }

      commitGameState(result.state);
      setLiveClock({
        whiteMs: result.state.clock.whiteMs,
        blackMs: result.state.clock.blackMs,
      });
      setViewPlyState(null);
      setDrawOfferBy(null);
      setMoveError(null);
      setRestoredNotice(null);

      if (isTerminalStatus(result.state.status)) {
        playChessSound('end', soundEnabled);
      } else if (result.move.isCheck) {
        playChessSound('check', soundEnabled);
      } else if (result.move.captured) {
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('move', soundEnabled);
      }
    },
    [commitGameState, soundEnabled]
  );

  const pauseMatch = useCallback(() => {
    const paused = pauseLocalMatch(gameRef.current, Date.now());
    commitGameState(paused);
    setLiveClock({whiteMs: paused.clock.whiteMs, blackMs: paused.clock.blackMs});
  }, [commitGameState]);

  const resumeMatch = useCallback(() => {
    const resumed = resumeLocalMatch(gameRef.current, Date.now());
    commitGameState(resumed);
    setRestoredNotice(null);
  }, [commitGameState]);

  const resign = useCallback(
    (color: PieceColor) => {
      const resigned = resignLocalMatch(gameRef.current, color, Date.now());
      commitGameState(resigned);
      setDrawOfferBy(null);
      setViewPlyState(null);
      setRestoredNotice(null);
      playChessSound('end', soundEnabled);
    },
    [commitGameState, soundEnabled]
  );

  const offerDraw = useCallback((color: PieceColor) => {
    if (isTerminalStatus(gameRef.current.status)) return;
    setDrawOfferBy(color);
  }, []);

  const acceptDraw = useCallback(() => {
    const agreed = acceptDrawAgreementState(gameRef.current, Date.now());
    commitGameState(agreed);
    setDrawOfferBy(null);
    setViewPlyState(null);
    setRestoredNotice(null);
    playChessSound('end', soundEnabled);
  }, [commitGameState, soundEnabled]);

  const declineDraw = useCallback(() => {
    setDrawOfferBy(null);
  }, []);

  const restartMatch = useCallback(() => {
    const restarted = restartLocalMatch(gameRef.current);
    commitGameState(restarted, orientationRef.current, false);
    setLiveClock({
      whiteMs: restarted.clock.whiteMs,
      blackMs: restarted.clock.blackMs,
    });
    setViewPlyState(null);
    setDrawOfferBy(null);
    setMoveError(null);
    setRestoredNotice(null);
    clearSavedLocalGame();
  }, [commitGameState]);

  const startNewMatch = useCallback(
    (options: StartNewMatchOptions) => {
      const session = createSessionState(options);
      setOrientation(session.orientation);
      commitGameState(session.game, session.orientation, false);
      setLiveClock({
        whiteMs: session.game.clock.whiteMs,
        blackMs: session.game.clock.blackMs,
      });
      setViewPlyState(null);
      setDrawOfferBy(null);
      setMoveError(null);
      setRestoredNotice(null);
      clearSavedLocalGame();
    },
    [commitGameState]
  );

  const flipBoard = useCallback(() => {
    const next: BoardOrientation = orientationRef.current === 'w' ? 'b' : 'w';
    orientationRef.current = next;
    setOrientation(next);
    persistSnapshot(gameRef.current, next);
  }, [persistSnapshot]);

  const setViewPly = useCallback((ply: number | null) => {
    const total = gameRef.current.moves.length;
    if (ply === null || ply >= total) {
      setViewPlyState(null);
      return;
    }
    setViewPlyState(Math.max(0, ply));
  }, []);

  const activePly = viewPly === null ? game.moves.length : viewPly;
  const isViewingHistory = viewPly !== null && viewPly < game.moves.length;

  const displayedFen = useMemo(() => {
    if (!isViewingHistory) return game.fen;
    if (activePly === 0) return game.initialFen ?? STANDARD_INITIAL_FEN;
    return game.moves[activePly - 1]?.fenAfter ?? game.fen;
  }, [isViewingHistory, activePly, game.fen, game.initialFen, game.moves]);

  const displayedLastMove = useMemo<LastMoveHighlight | null>(() => {
    if (activePly === 0) return null;
    const targetMove = game.moves[activePly - 1];
    return targetMove ? {from: targetMove.from, to: targetMove.to} : null;
  }, [activePly, game.moves]);

  const positionInfo = useMemo(() => parseFenPosition(displayedFen), [displayedFen]);
  const isGameOver = isTerminalStatus(game.status);

  return {
    game,
    liveClock,
    orientation,
    viewPly,
    activePly,
    isViewingHistory,
    displayedFen,
    displayedLastMove,
    positionInfo,
    isGameOver,
    drawOfferBy,
    moveError,
    restoredNotice,
    soundEnabled,
    setSoundEnabled,
    dismissNotice: () => setRestoredNotice(null),
    startMatch,
    makeMove,
    pauseMatch,
    resumeMatch,
    resign,
    offerDraw,
    acceptDraw,
    declineDraw,
    restartMatch,
    startNewMatch,
    flipBoard,
    setViewPly,
  };
}
