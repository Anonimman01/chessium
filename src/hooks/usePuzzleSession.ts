import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  PUZZLE_DATASET,
  PuzzleCategory,
  PuzzleDefinition,
  PuzzleDifficulty,
  PuzzleOutcome,
  PuzzleSessionState,
  PuzzleStats,
  advancePuzzleHint,
  applyPendingOpponentMove,
  clearPuzzleStats,
  createEmptyPuzzleStats,
  createPuzzleSession,
  filterPuzzles,
  getAdjacentPuzzle,
  getValidPuzzles,
  giveUpPuzzle,
  loadPuzzleStats,
  recordHintInStats,
  recordPuzzleOutcomeInStats,
  recordWrongMoveInStats,
  retryPuzzle,
  revealPuzzleSolution,
  savePuzzleStats,
  stepBackPuzzleView,
  stepForwardPuzzleView,
  submitPuzzlePlayerMove,
} from '../chess';
import {ChessMovePayload} from '../components/chess';
import {useAuth} from '../contexts/AuthContext';
import {supabase} from '../lib/supabase/client';
import {
  createClientAttemptPayload,
  enqueuePendingPuzzleAttempt,
  fetchCloudPuzzleState,
  flushPendingPuzzleAttempts,
  loadCloudPuzzleStatsCache,
  mapCloudPuzzleRowsToStats,
  recordCloudPuzzleAttempt,
  resetCloudPuzzleStats,
  saveCloudPuzzleStatsCache,
} from '../lib/supabase/puzzleService';

const OPPONENT_REPLY_DELAY_MS = 420;

export function usePuzzleSession() {
  const {authStatus, user} = useAuth();
  const isAuthenticated =
    authStatus === 'authenticated' && Boolean(user) && Boolean(supabase);

  const validPuzzles = useMemo(() => getValidPuzzles(PUZZLE_DATASET), []);

  const [category, setCategory] = useState<PuzzleCategory>('all');
  const [difficulty, setDifficulty] = useState<PuzzleDifficulty | 'all'>('all');

  const filteredPuzzles = useMemo(
    () => filterPuzzles(validPuzzles, category, difficulty),
    [validPuzzles, category, difficulty]
  );

  const [stats, setStats] = useState<PuzzleStats>(() => {
    if (authStatus === 'authenticated' && user) {
      return loadCloudPuzzleStatsCache(user.id) ?? createEmptyPuzzleStats();
    }
    return loadPuzzleStats();
  });
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [session, setSession] = useState<PuzzleSessionState | null>(() =>
    validPuzzles.length > 0 ? createPuzzleSession(validPuzzles[0]) : null
  );

  const sessionTokenRef = useRef(0);
  const outcomeRecordedRef = useRef(false);
  const replyTimerRef = useRef<number | null>(null);
  const puzzleStartedAtRef = useRef<number>(Date.now());
  const cloudLoadSeqRef = useRef(0);

  const cancelPendingReply = useCallback(() => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  }, []);

  // Guest/offline mode: persist stats to chessium.puzzles_stats.v1; authenticated mode uses isolated per-user cache
  useEffect(() => {
    if (isAuthenticated && user) {
      saveCloudPuzzleStatsCache(user.id, stats);
    } else {
      savePuzzleStats(stats);
    }
  }, [stats, isAuthenticated, user]);

  // Authenticated mode: flush offline queue and restore cloud puzzle stats/history
  useEffect(() => {
    if (!isAuthenticated || !user || !supabase) {
      setStats(loadPuzzleStats());
      setCloudSyncError(null);
      return;
    }

    const client = supabase;
    const userId = user.id;

    // Immediately show this user's own cached cloud stats rather than guest stats
    setStats(loadCloudPuzzleStatsCache(userId) ?? createEmptyPuzzleStats());

    const loadCloud = async () => {
      const seq = ++cloudLoadSeqRef.current;
      const flushRes = await flushPendingPuzzleAttempts(client, userId);
      const res = await fetchCloudPuzzleState(client, userId);
      if (seq !== cloudLoadSeqRef.current) return;

      if (res.ok) {
        setStats(res.stats);
        saveCloudPuzzleStatsCache(userId, res.stats);
        setCloudSyncError(flushRes.remainingCount > 0 ? flushRes.lastError ?? null : null);
      } else {
        setCloudSyncError(res.error);
      }
    };

    void loadCloud();

    const handleOnline = () => {
      void loadCloud();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isAuthenticated, user]);

  // Cleanup timer on unmount
  useEffect(() => cancelPendingReply, [cancelPendingReply]);

  const syncPuzzleOutcomeToCloud = useCallback(
    async (
      puzzle: PuzzleDefinition,
      outcome: PuzzleOutcome,
      attemptsCount: number,
      wrongMovesCount: number,
      hintsUsed: number
    ) => {
      if (!isAuthenticated || !user || !supabase) return;

      const elapsedSeconds = Math.max(
        0,
        Math.round((Date.now() - puzzleStartedAtRef.current) / 1000)
      );

      const payload = createClientAttemptPayload({
        userId: user.id,
        puzzle,
        outcome,
        attemptsCount,
        wrongMovesCount,
        hintsUsed,
        timeSpentSeconds: elapsedSeconds,
      });

      const res = await recordCloudPuzzleAttempt(supabase, payload);
      if (res.ok) {
        setCloudSyncError(null);
        setStats((prev) => {
          const updatedFromServer = mapCloudPuzzleRowsToStats(res.statsRow, []);
          return {
            ...updatedFromServer,
            recentHistory: prev.recentHistory,
          };
        });
      } else {
        enqueuePendingPuzzleAttempt(payload);
        setCloudSyncError(res.error);
      }
    },
    [isAuthenticated, user]
  );

  const loadPuzzleById = useCallback(
    (puzzleId: string, pool: typeof validPuzzles = validPuzzles) => {
      cancelPendingReply();
      sessionTokenRef.current += 1;
      outcomeRecordedRef.current = false;
      puzzleStartedAtRef.current = Date.now();

      const target = pool.find((p) => p.id === puzzleId) ?? pool[0] ?? null;
      setSession(target ? createPuzzleSession(target) : null);
    },
    [cancelPendingReply, validPuzzles]
  );

  const handleSelectCategory = useCallback(
    (nextCategory: PuzzleCategory) => {
      setCategory(nextCategory);
      const nextPool = filterPuzzles(validPuzzles, nextCategory, difficulty);
      if (nextPool.length === 0) {
        cancelPendingReply();
        sessionTokenRef.current += 1;
        outcomeRecordedRef.current = false;
        setSession(null);
        return;
      }
      if (!session || !nextPool.some((p) => p.id === session.puzzle.id)) {
        loadPuzzleById(nextPool[0].id, nextPool);
      }
    },
    [validPuzzles, difficulty, session, cancelPendingReply, loadPuzzleById]
  );

  const handleSelectDifficulty = useCallback(
    (nextDifficulty: PuzzleDifficulty | 'all') => {
      setDifficulty(nextDifficulty);
      const nextPool = filterPuzzles(validPuzzles, category, nextDifficulty);
      if (nextPool.length === 0) {
        cancelPendingReply();
        sessionTokenRef.current += 1;
        outcomeRecordedRef.current = false;
        setSession(null);
        return;
      }
      if (!session || !nextPool.some((p) => p.id === session.puzzle.id)) {
        loadPuzzleById(nextPool[0].id, nextPool);
      }
    },
    [validPuzzles, category, session, cancelPendingReply, loadPuzzleById]
  );

  const handleBoardMove = useCallback(
    (move: ChessMovePayload) => {
      if (!session) return;

      const result = submitPuzzlePlayerMove(session, move);
      if (result.outcome === 'ignored') return;

      setSession(result.session);

      if (result.outcome === 'incorrect') {
        setStats((prev) => recordWrongMoveInStats(prev));
        return;
      }

      if (result.outcome === 'solved') {
        if (!outcomeRecordedRef.current) {
          outcomeRecordedRef.current = true;
          const pts = result.session.pointsAwarded ?? 0;
          setStats((prev) =>
            recordPuzzleOutcomeInStats(
              prev,
              result.session.puzzle,
              'solved',
              result.session.attempts,
              result.session.hintsUsed,
              pts
            )
          );
          void syncPuzzleOutcomeToCloud(
            result.session.puzzle,
            'solved',
            result.session.attempts,
            result.session.wrongMoves,
            result.session.hintsUsed
          );
        }
        return;
      }

      if (
        result.outcome === 'correct_continue' &&
        result.session.pendingOpponentMove
      ) {
        cancelPendingReply();
        const scheduledToken = sessionTokenRef.current;
        const scheduledPuzzleId = result.session.puzzle.id;

        replyTimerRef.current = window.setTimeout(() => {
          replyTimerRef.current = null;
          setSession((prev) => {
            if (
              !prev ||
              sessionTokenRef.current !== scheduledToken ||
              prev.puzzle.id !== scheduledPuzzleId ||
              prev.status !== 'waiting_opponent'
            ) {
              return prev;
            }
            return applyPendingOpponentMove(prev);
          });
        }, OPPONENT_REPLY_DELAY_MS);
      }
    },
    [session, cancelPendingReply, syncPuzzleOutcomeToCloud]
  );

  const handleHint = useCallback(() => {
    if (!session) return;
    const {session: nextSession, hintAdded} = advancePuzzleHint(session);
    if (!hintAdded) return;
    setSession(nextSession);
    setStats((prev) => recordHintInStats(prev));
  }, [session]);

  const handleShowSolution = useCallback(() => {
    if (!session) return;
    cancelPendingReply();
    const nextSession = revealPuzzleSolution(session);
    setSession(nextSession);
    if (!outcomeRecordedRef.current && session.status !== 'solved') {
      outcomeRecordedRef.current = true;
      setStats((prev) =>
        recordPuzzleOutcomeInStats(
          prev,
          session.puzzle,
          'revealed',
          session.attempts,
          session.hintsUsed,
          0
        )
      );
      void syncPuzzleOutcomeToCloud(
        session.puzzle,
        'revealed',
        session.attempts,
        session.wrongMoves,
        session.hintsUsed
      );
    }
  }, [session, cancelPendingReply, syncPuzzleOutcomeToCloud]);

  const handleGiveUp = useCallback(() => {
    if (!session) return;
    cancelPendingReply();
    const nextSession = giveUpPuzzle(session);
    setSession(nextSession);
    if (!outcomeRecordedRef.current && session.status !== 'solved') {
      outcomeRecordedRef.current = true;
      setStats((prev) =>
        recordPuzzleOutcomeInStats(
          prev,
          session.puzzle,
          'failed',
          session.attempts,
          session.hintsUsed,
          0
        )
      );
      void syncPuzzleOutcomeToCloud(
        session.puzzle,
        'failed',
        session.attempts,
        session.wrongMoves,
        session.hintsUsed
      );
    }
  }, [session, cancelPendingReply, syncPuzzleOutcomeToCloud]);

  const handleRetry = useCallback(() => {
    if (!session) return;
    cancelPendingReply();
    sessionTokenRef.current += 1;
    outcomeRecordedRef.current = false;
    puzzleStartedAtRef.current = Date.now();
    setSession(retryPuzzle(session));
  }, [session, cancelPendingReply]);

  const handleFlipOrientation = useCallback(() => {
    setSession((prev) =>
      prev ? {...prev, orientation: prev.orientation === 'w' ? 'b' : 'w'} : prev
    );
  }, []);

  const handleStepBack = useCallback(() => {
    setSession((prev) => (prev ? stepBackPuzzleView(prev) : prev));
  }, []);

  const handleStepForward = useCallback(() => {
    setSession((prev) => (prev ? stepForwardPuzzleView(prev) : prev));
  }, []);

  const handleNextPuzzle = useCallback(() => {
    if (filteredPuzzles.length === 0) return;
    if (!session) {
      loadPuzzleById(filteredPuzzles[0].id, filteredPuzzles);
      return;
    }
    const next = getAdjacentPuzzle(filteredPuzzles, session.puzzle.id, 'next');
    if (next) loadPuzzleById(next.id, filteredPuzzles);
  }, [filteredPuzzles, session, loadPuzzleById]);

  const handlePrevPuzzle = useCallback(() => {
    if (filteredPuzzles.length === 0) return;
    if (!session) {
      loadPuzzleById(filteredPuzzles[0].id, filteredPuzzles);
      return;
    }
    const prev = getAdjacentPuzzle(filteredPuzzles, session.puzzle.id, 'prev');
    if (prev) loadPuzzleById(prev.id, filteredPuzzles);
  }, [filteredPuzzles, session, loadPuzzleById]);

  const handleResetStats = useCallback(() => {
    if (isAuthenticated && supabase) {
      void (async () => {
        const res = await resetCloudPuzzleStats(supabase!);
        if (res.ok) {
          setStats(res.stats);
          setCloudSyncError(null);
        } else {
          setCloudSyncError(res.error);
        }
      })();
      return;
    }

    clearPuzzleStats();
    setStats(createEmptyPuzzleStats());
  }, [isAuthenticated]);

  const currentIndex = useMemo(() => {
    if (!session) return -1;
    return filteredPuzzles.findIndex((p) => p.id === session.puzzle.id);
  }, [filteredPuzzles, session]);

  return {
    allPuzzles: validPuzzles,
    filteredPuzzles,
    currentIndex,
    category,
    difficulty,
    session,
    stats,
    cloudSyncError,
    onSelectCategory: handleSelectCategory,
    onSelectDifficulty: handleSelectDifficulty,
    onBoardMove: handleBoardMove,
    onHint: handleHint,
    onShowSolution: handleShowSolution,
    onGiveUp: handleGiveUp,
    onRetry: handleRetry,
    onFlipOrientation: handleFlipOrientation,
    onStepBack: handleStepBack,
    onStepForward: handleStepForward,
    onNextPuzzle: handleNextPuzzle,
    onPrevPuzzle: handlePrevPuzzle,
    onSelectPuzzleById: (id: string) => loadPuzzleById(id, filteredPuzzles),
    onResetStats: handleResetStats,
  };
}
