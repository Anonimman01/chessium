import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  PUZZLE_DATASET,
  PuzzleCategory,
  PuzzleDifficulty,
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

const OPPONENT_REPLY_DELAY_MS = 420;

export function usePuzzleSession() {
  const validPuzzles = useMemo(() => getValidPuzzles(PUZZLE_DATASET), []);

  const [category, setCategory] = useState<PuzzleCategory>('all');
  const [difficulty, setDifficulty] = useState<PuzzleDifficulty | 'all'>('all');

  const filteredPuzzles = useMemo(
    () => filterPuzzles(validPuzzles, category, difficulty),
    [validPuzzles, category, difficulty]
  );

  const [stats, setStats] = useState<PuzzleStats>(() => loadPuzzleStats());
  const [session, setSession] = useState<PuzzleSessionState | null>(() =>
    validPuzzles.length > 0 ? createPuzzleSession(validPuzzles[0]) : null
  );

  const sessionTokenRef = useRef(0);
  const outcomeRecordedRef = useRef(false);
  const replyTimerRef = useRef<number | null>(null);

  const cancelPendingReply = useCallback(() => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  }, []);

  // Persist stats whenever they change
  useEffect(() => {
    savePuzzleStats(stats);
  }, [stats]);

  // Cleanup timer on unmount
  useEffect(() => cancelPendingReply, [cancelPendingReply]);

  const loadPuzzleById = useCallback(
    (puzzleId: string, pool: typeof validPuzzles = validPuzzles) => {
      cancelPendingReply();
      sessionTokenRef.current += 1;
      outcomeRecordedRef.current = false;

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
        }
        return;
      }

      if (result.outcome === 'correct_continue' && result.session.pendingOpponentMove) {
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
    [session, cancelPendingReply]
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
    }
  }, [session, cancelPendingReply]);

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
    }
  }, [session, cancelPendingReply]);

  const handleRetry = useCallback(() => {
    if (!session) return;
    cancelPendingReply();
    sessionTokenRef.current += 1;
    outcomeRecordedRef.current = false;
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
    clearPuzzleStats();
    setStats(createEmptyPuzzleStats());
  }, []);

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
