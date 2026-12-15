import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {
  CUSTOM_PUZZLES_STORAGE_KEY,
  CUSTOM_PUZZLES_UPDATED_EVENT,
  PUZZLE_DATASET,
  PuzzleAttemptDraft,
  PuzzleCategory,
  PuzzleDefinition,
  PuzzleDifficulty,
  PuzzleOutcome,
  PuzzleSessionState,
  PuzzleStats,
  advancePuzzleHint,
  applyPendingOpponentMove,
  applyPuzzleAttemptDraftToStats,
  clearGuestPuzzleDraft,
  clearPuzzleStats,
  commitPuzzleAttemptToStats,
  loadLocalCustomPuzzles,
  createEmptyPuzzleStats,
  createPuzzleAttemptDraft,
  createPuzzleSession,
  filterPuzzles,
  getAdjacentPuzzle,
  getValidPuzzles,
  giveUpPuzzle,
  restorePuzzleSessionFromDraft,
  retryPuzzle,
  revealPuzzleSolution,
  stepBackPuzzleView,
  stepForwardPuzzleView,
  submitPuzzlePlayerMove,
} from '../chess';
import {ChessMovePayload} from '../components/chess';
import {useAuth} from '../contexts/AuthContext';
import {fetchPublishedCustomPuzzles} from '../lib/supabase/adminService';
import {isSupabaseConfigured, supabase} from '../lib/supabase/client';
import type {Database} from '../lib/supabase/database.types';
import {
  createClientAttemptPayload,
  enqueuePendingPuzzleAttempt,
  fetchCloudPuzzleState,
  flushPendingPuzzleAttempts,
  getPuzzleScopeKey,
  isTimestampAtOrBeforeReset,
  loadCloudPuzzleDraft,
  loadInitialScopedPuzzleState,
  mapCloudPuzzleRowsToStats,
  persistScopedPuzzleDraft,
  persistScopedPuzzleStats,
  recordCloudPuzzleAttempt,
  resetCloudPuzzleStats,
  resolveCloudAndLocalDraft,
  saveCloudActivePuzzleDraft,
} from '../lib/supabase/puzzleService';

const OPPONENT_REPLY_DELAY_MS = 420;

export type PuzzleStatusFilter = 'all' | 'unsolved' | 'custom';

function applyPuzzleStatusFilter(
  puzzles: PuzzleDefinition[],
  statusFilter: PuzzleStatusFilter,
  solvedIds: string[]
): PuzzleDefinition[] {
  if (statusFilter === 'unsolved') {
    const solvedSet = new Set(solvedIds);
    return puzzles.filter((p) => !solvedSet.has(p.id));
  }
  if (statusFilter === 'custom') {
    return puzzles.filter((p) => p.id.startsWith('crm-'));
  }
  return puzzles;
}

export interface UsePuzzleSessionOptions {
  client?: SupabaseClient<Database> | null;
}

export function usePuzzleSession(options?: UsePuzzleSessionOptions) {
  const {authStatus, user} = useAuth();
  const activeClient =
    options && 'client' in options ? (options.client ?? null) : supabase;
  const isAuthenticated =
    authStatus === 'authenticated' && Boolean(user) && Boolean(activeClient);
  const scopeKey = getPuzzleScopeKey(authStatus, user?.id ?? null);

  const builtInPuzzles = useMemo(() => getValidPuzzles(PUZZLE_DATASET), []);
  const hasExplicitClientOption = Boolean(options && 'client' in options);
  const [customPuzzles, setCustomPuzzles] = useState<PuzzleDefinition[]>(() =>
    !isSupabaseConfigured || (hasExplicitClientOption && !activeClient)
      ? loadLocalCustomPuzzles().filter((p) => p.isPublished)
      : []
  );

  useEffect(() => {
    let cancelled = false;

    const refreshCustomPuzzles = async () => {
      if (activeClient && (isSupabaseConfigured || hasExplicitClientOption)) {
        const res = await fetchPublishedCustomPuzzles(activeClient);
        if (!cancelled && res.ok) {
          setCustomPuzzles(res.data);
        }
        return;
      }
      if (!cancelled) {
        setCustomPuzzles(loadLocalCustomPuzzles().filter((p) => p.isPublished));
      }
    };

    void refreshCustomPuzzles();

    const handleCustomUpdate = () => {
      void refreshCustomPuzzles();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === CUSTOM_PUZZLES_STORAGE_KEY) {
        void refreshCustomPuzzles();
      }
    };

    window.addEventListener(CUSTOM_PUZZLES_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      cancelled = true;
      window.removeEventListener(CUSTOM_PUZZLES_UPDATED_EVENT, handleCustomUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, [activeClient, hasExplicitClientOption]);

  const validPuzzles = useMemo(() => {
    const merged: PuzzleDefinition[] = [];
    const seen = new Set<string>();
    for (const p of [...customPuzzles, ...builtInPuzzles]) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      merged.push(p);
    }
    return merged;
  }, [customPuzzles, builtInPuzzles]);

  const [category, setCategory] = useState<PuzzleCategory>('all');
  const [difficulty, setDifficulty] = useState<PuzzleDifficulty | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PuzzleStatusFilter>('all');

  const initialScoped = useMemo(
    () => loadInitialScopedPuzzleState(scopeKey),
    // Initial mount snapshot only; transitions are handled in the scope effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const initialRestored = useMemo(() => {
    if (!initialScoped.draft) return null;
    const targetPuzzle = validPuzzles.find(
      (p) => p.id === initialScoped.draft!.puzzleId
    );
    if (!targetPuzzle) return null;
    const restored = restorePuzzleSessionFromDraft(
      targetPuzzle,
      initialScoped.draft
    );
    if (!restored) return null;
    return {
      session: restored,
      elapsedSeconds: initialScoped.draft.elapsedSeconds,
    };
  }, [initialScoped, validPuzzles]);

  const [committedState, setCommittedState] = useState<{
    scopeKey: string;
    stats: PuzzleStats;
  }>({
    scopeKey: initialScoped.scopeKey,
    stats: initialScoped.stats,
  });

  const [draftState, setDraftState] = useState<{
    scopeKey: string;
    draft: PuzzleAttemptDraft | null;
  }>({
    scopeKey: initialScoped.scopeKey,
    draft: initialRestored ? initialScoped.draft : null,
  });

  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [session, setSession] = useState<PuzzleSessionState | null>(() => {
    if (initialRestored) return initialRestored.session;
    return validPuzzles.length > 0 ? createPuzzleSession(validPuzzles[0]) : null;
  });
  const [sessionRevision, setSessionRevision] = useState(0);
  const [initialElapsedSeconds, setInitialElapsedSeconds] = useState(
    () => initialRestored?.elapsedSeconds ?? 0
  );

  const sessionTokenRef = useRef(0);
  const outcomeRecordedRef = useRef(false);
  const replyTimerRef = useRef<number | null>(null);
  const puzzleStartedAtRef = useRef<number>(
    Date.now() - (initialRestored?.elapsedSeconds ?? 0) * 1000
  );
  const cloudLoadSeqRef = useRef(0);
  const resetSeqRef = useRef(0);
  const draftSyncSeqRef = useRef(0);
  const activeScopeKeyRef = useRef(scopeKey);
  const prevScopeKeyRef = useRef(scopeKey);
  const userInteractedDuringLoadingRef = useRef(false);
  const restoredDraftPuzzleIdRef = useRef<string | null>(
    initialRestored ? initialScoped.draft?.puzzleId ?? null : null
  );

  activeScopeKeyRef.current = scopeKey;

  const stats = useMemo(
    () => applyPuzzleAttemptDraftToStats(committedState.stats, draftState.draft),
    [committedState.stats, draftState.draft]
  );

  const cancelPendingReply = useCallback(() => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  }, []);

  const syncDraftToCloud = useCallback(
    (draftToSync: PuzzleAttemptDraft | null) => {
      if (!isAuthenticated || !user || !activeClient) return;
      const targetUserId = user.id;
      const targetScopeKey = getPuzzleScopeKey('authenticated', targetUserId);
      const opSeq = ++draftSyncSeqRef.current;
      const opResetSeq = resetSeqRef.current;

      void saveCloudActivePuzzleDraft(activeClient, draftToSync).then(() => {
        if (
          opSeq !== draftSyncSeqRef.current ||
          opResetSeq !== resetSeqRef.current ||
          activeScopeKeyRef.current !== targetScopeKey
        ) {
          return;
        }
      });
    },
    [isAuthenticated, user, activeClient]
  );

  const updateActiveDraftFromSession = useCallback(
    (
      nextSession: PuzzleSessionState | null,
      targetScopeKey: string,
      options?: {syncCloud?: boolean}
    ) => {
      if (!nextSession) {
        setDraftState({scopeKey: targetScopeKey, draft: null});
        persistScopedPuzzleDraft(targetScopeKey, targetScopeKey, null);
        if (options?.syncCloud) {
          syncDraftToCloud(null);
        }
        return;
      }
      const elapsed = Math.max(
        0,
        Math.round((Date.now() - puzzleStartedAtRef.current) / 1000)
      );
      const nextDraft = createPuzzleAttemptDraft(nextSession, elapsed);
      setDraftState({scopeKey: targetScopeKey, draft: nextDraft});
      persistScopedPuzzleDraft(targetScopeKey, targetScopeKey, nextDraft);
      if (options?.syncCloud) {
        syncDraftToCloud(nextDraft);
      }
    },
    [syncDraftToCloud]
  );

  // Persist committed stats only when state scope matches the active auth scope
  useEffect(() => {
    persistScopedPuzzleStats(
      committedState.scopeKey,
      scopeKey,
      committedState.stats
    );
  }, [committedState, scopeKey]);

  // Persist unfinished attempt draft only when state scope matches the active auth scope
  useEffect(() => {
    persistScopedPuzzleDraft(draftState.scopeKey, scopeKey, draftState.draft);
  }, [draftState, scopeKey]);

  // Handle auth scope transitions (loading -> guest/user, sign-in, sign-out, account switch) and cloud sync
  useEffect(() => {
    const prevScope = prevScopeKeyRef.current;
    prevScopeKeyRef.current = scopeKey;
    const isScopeTransition = prevScope !== scopeKey;

    if (isScopeTransition) {
      cancelPendingReply();
    }

    if (scopeKey === 'loading' || scopeKey === 'error') {
      cloudLoadSeqRef.current += 1;
      draftSyncSeqRef.current += 1;
      restoredDraftPuzzleIdRef.current = null;
      setCommittedState({scopeKey, stats: createEmptyPuzzleStats()});
      setDraftState({scopeKey, draft: null});
      setCloudSyncError(null);
      return;
    }

    if (isScopeTransition) {
      const scoped = loadInitialScopedPuzzleState(scopeKey);
      setCommittedState({scopeKey, stats: scoped.stats});

      const keepLoadingSession =
        prevScope === 'loading' && userInteractedDuringLoadingRef.current;

      if (!keepLoadingSession) {
        const draftPuzzle = scoped.draft
          ? validPuzzles.find((p) => p.id === scoped.draft!.puzzleId)
          : null;
        const restored =
          draftPuzzle && scoped.draft
            ? restorePuzzleSessionFromDraft(draftPuzzle, scoped.draft)
            : null;

        if (restored && scoped.draft) {
          sessionTokenRef.current += 1;
          outcomeRecordedRef.current = false;
          restoredDraftPuzzleIdRef.current = scoped.draft.puzzleId;
          puzzleStartedAtRef.current =
            Date.now() - scoped.draft.elapsedSeconds * 1000;
          setCategory('all');
          setDifficulty('all');
          setStatusFilter('all');
          setSession(restored);
          setInitialElapsedSeconds(scoped.draft.elapsedSeconds);
          setSessionRevision((r) => r + 1);
          setDraftState({scopeKey, draft: scoped.draft});
        } else {
          if (scoped.draft) {
            persistScopedPuzzleDraft(scopeKey, scopeKey, null);
          }
          restoredDraftPuzzleIdRef.current = null;
          setDraftState({scopeKey, draft: null});
          if (prevScope !== 'loading') {
            sessionTokenRef.current += 1;
            outcomeRecordedRef.current = false;
            puzzleStartedAtRef.current = Date.now();
            setCategory('all');
            setDifficulty('all');
            setStatusFilter('all');
            setSession(
              validPuzzles.length > 0 ? createPuzzleSession(validPuzzles[0]) : null
            );
            setInitialElapsedSeconds(0);
            setSessionRevision((r) => r + 1);
          }
        }
      } else {
        setDraftState((prev) => ({scopeKey, draft: prev.draft}));
      }
    }

    if (!isAuthenticated || !user || !activeClient) {
      cloudLoadSeqRef.current += 1;
      setCloudSyncError(null);
      return;
    }

    const client = activeClient;
    const userId = user.id;

    const loadCloud = async () => {
      const seq = ++cloudLoadSeqRef.current;
      const startResetSeq = resetSeqRef.current;
      const flushRes = await flushPendingPuzzleAttempts(client, userId);
      const res = await fetchCloudPuzzleState(client, userId);

      if (
        seq !== cloudLoadSeqRef.current ||
        startResetSeq !== resetSeqRef.current ||
        activeScopeKeyRef.current !== scopeKey
      ) {
        return;
      }

      if (res.ok) {
        setCommittedState({scopeKey, stats: res.stats});
        setCloudSyncError(
          flushRes.remainingCount > 0 ? flushRes.lastError ?? null : null
        );

        const localDraft = loadCloudPuzzleDraft(userId);
        const draftResolution = resolveCloudAndLocalDraft({
          localDraft,
          cloudDraft: res.activeDraft,
          lastResetAt: res.lastResetAt,
          recentAttempts: res.recentAttempts,
          cloudUpdatedAt: res.cloudUpdatedAt,
          hasActiveDraftColumn: res.hasActiveDraftColumn,
        });

        if (draftResolution.shouldClearLocal) {
          persistScopedPuzzleDraft(scopeKey, scopeKey, null);
          setDraftState({scopeKey, draft: null});
          if (restoredDraftPuzzleIdRef.current) {
            restoredDraftPuzzleIdRef.current = null;
            cancelPendingReply();
            sessionTokenRef.current += 1;
            outcomeRecordedRef.current = false;
            puzzleStartedAtRef.current = Date.now();
            setSession(
              validPuzzles.length > 0 ? createPuzzleSession(validPuzzles[0]) : null
            );
            setInitialElapsedSeconds(0);
            setSessionRevision((r) => r + 1);
          }
        } else if (draftResolution.resolvedDraft) {
          const nextDraft = draftResolution.resolvedDraft;
          const isDifferentFromLocal =
            !localDraft ||
            localDraft.puzzleId !== nextDraft.puzzleId ||
            localDraft.updatedAt !== nextDraft.updatedAt;

          if (
            isDifferentFromLocal &&
            (!userInteractedDuringLoadingRef.current || Boolean(localDraft))
          ) {
            const draftPuzzle = validPuzzles.find(
              (p) => p.id === nextDraft.puzzleId
            );
            const restored = draftPuzzle
              ? restorePuzzleSessionFromDraft(draftPuzzle, nextDraft)
              : null;

            if (restored) {
              persistScopedPuzzleDraft(scopeKey, scopeKey, nextDraft);
              setDraftState({scopeKey, draft: nextDraft});
              cancelPendingReply();
              sessionTokenRef.current += 1;
              outcomeRecordedRef.current = false;
              restoredDraftPuzzleIdRef.current = nextDraft.puzzleId;
              puzzleStartedAtRef.current =
                Date.now() - nextDraft.elapsedSeconds * 1000;
              setCategory('all');
              setDifficulty('all');
              setStatusFilter('all');
              setSession(restored);
              setInitialElapsedSeconds(nextDraft.elapsedSeconds);
              setSessionRevision((r) => r + 1);
            }
          }

          if (draftResolution.needsCloudPush) {
            void saveCloudActivePuzzleDraft(client, nextDraft);
          }
        }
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
  }, [
    scopeKey,
    isAuthenticated,
    user,
    activeClient,
    validPuzzles,
    cancelPendingReply,
  ]);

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
      if (!isAuthenticated || !user || !activeClient) return;

      const targetUserId = user.id;
      const targetScopeKey = getPuzzleScopeKey('authenticated', targetUserId);
      const opResetSeq = resetSeqRef.current;

      const elapsedSeconds = Math.max(
        0,
        Math.round((Date.now() - puzzleStartedAtRef.current) / 1000)
      );

      const payload = createClientAttemptPayload({
        userId: targetUserId,
        puzzle,
        outcome,
        attemptsCount,
        wrongMovesCount,
        hintsUsed,
        timeSpentSeconds: elapsedSeconds,
      });

      const res = await recordCloudPuzzleAttempt(activeClient, payload);

      // If reset succeeded while RPC was in-flight, ignore stale response and do not re-queue
      if (resetSeqRef.current !== opResetSeq) {
        return;
      }

      if (res.ok) {
        const rowLastResetAt =
          typeof (res.statsRow as {last_reset_at?: unknown}).last_reset_at ===
          'string'
            ? (res.statsRow as {last_reset_at: string}).last_reset_at
            : null;
        if (isTimestampAtOrBeforeReset(payload.completedAt, rowLastResetAt)) {
          return;
        }
        if (activeScopeKeyRef.current === targetScopeKey) {
          setCloudSyncError(null);
          setCommittedState((prev) => {
            if (prev.scopeKey !== targetScopeKey) return prev;
            const updatedFromServer = mapCloudPuzzleRowsToStats(res.statsRow, []);
            return {
              scopeKey: targetScopeKey,
              stats: {
                ...updatedFromServer,
                recentHistory: prev.stats.recentHistory,
              },
            };
          });
        }
      } else {
        enqueuePendingPuzzleAttempt(payload);
        if (activeScopeKeyRef.current === targetScopeKey) {
          setCloudSyncError(res.error);
        }
      }
    },
    [isAuthenticated, user, activeClient]
  );

  const loadPuzzleById = useCallback(
    (puzzleId: string, pool: typeof validPuzzles = validPuzzles) => {
      if (activeScopeKeyRef.current === 'loading') {
        userInteractedDuringLoadingRef.current = true;
      }
      cancelPendingReply();
      sessionTokenRef.current += 1;
      outcomeRecordedRef.current = false;
      restoredDraftPuzzleIdRef.current = null;
      puzzleStartedAtRef.current = Date.now();

      const currentScope = activeScopeKeyRef.current;
      const hadDraft = draftState.draft !== null;
      setDraftState({scopeKey: currentScope, draft: null});
      persistScopedPuzzleDraft(currentScope, currentScope, null);
      if (hadDraft) {
        syncDraftToCloud(null);
      }

      const target = pool.find((p) => p.id === puzzleId) ?? pool[0] ?? null;
      setSession(target ? createPuzzleSession(target) : null);
      setInitialElapsedSeconds(0);
      setSessionRevision((r) => r + 1);
    },
    [cancelPendingReply, validPuzzles, draftState.draft, syncDraftToCloud]
  );

  const filteredPuzzles = useMemo(() => {
    const byCategoryAndDiff = filterPuzzles(validPuzzles, category, difficulty);
    const byStatus = applyPuzzleStatusFilter(
      byCategoryAndDiff,
      statusFilter,
      stats.solvedIds
    );
    // Keep the just-solved puzzle in view until the user navigates next
    if (
      statusFilter === 'unsolved' &&
      session &&
      !byStatus.some((p) => p.id === session.puzzle.id) &&
      byCategoryAndDiff.some((p) => p.id === session.puzzle.id)
    ) {
      return byCategoryAndDiff.filter(
        (p) => p.id === session.puzzle.id || !stats.solvedIds.includes(p.id)
      );
    }
    return byStatus;
  }, [validPuzzles, category, difficulty, statusFilter, stats.solvedIds, session]);

  const unsolvedCount = useMemo(() => {
    const solvedSet = new Set(stats.solvedIds);
    return validPuzzles.filter((p) => !solvedSet.has(p.id)).length;
  }, [validPuzzles, stats.solvedIds]);

  const customCount = useMemo(
    () => validPuzzles.filter((p) => p.id.startsWith('crm-')).length,
    [validPuzzles]
  );

  const applyFilterChange = useCallback(
    (
      nextCategory: PuzzleCategory,
      nextDifficulty: PuzzleDifficulty | 'all',
      nextStatus: PuzzleStatusFilter
    ) => {
      if (activeScopeKeyRef.current === 'loading') {
        userInteractedDuringLoadingRef.current = true;
      }
      setCategory(nextCategory);
      setDifficulty(nextDifficulty);
      setStatusFilter(nextStatus);

      const nextPool = applyPuzzleStatusFilter(
        filterPuzzles(validPuzzles, nextCategory, nextDifficulty),
        nextStatus,
        stats.solvedIds
      );
      if (nextPool.length === 0) {
        cancelPendingReply();
        sessionTokenRef.current += 1;
        outcomeRecordedRef.current = false;
        restoredDraftPuzzleIdRef.current = null;
        const currentScope = activeScopeKeyRef.current;
        const hadDraft = draftState.draft !== null;
        setDraftState({scopeKey: currentScope, draft: null});
        persistScopedPuzzleDraft(currentScope, currentScope, null);
        if (hadDraft) {
          syncDraftToCloud(null);
        }
        setSession(null);
        return;
      }
      if (!session || !nextPool.some((p) => p.id === session.puzzle.id)) {
        loadPuzzleById(nextPool[0].id, nextPool);
      }
    },
    [
      validPuzzles,
      stats.solvedIds,
      session,
      cancelPendingReply,
      loadPuzzleById,
      draftState.draft,
      syncDraftToCloud,
    ]
  );

  const handleSelectCategory = useCallback(
    (nextCategory: PuzzleCategory) => {
      applyFilterChange(nextCategory, difficulty, statusFilter);
    },
    [applyFilterChange, difficulty, statusFilter]
  );

  const handleSelectDifficulty = useCallback(
    (nextDifficulty: PuzzleDifficulty | 'all') => {
      applyFilterChange(category, nextDifficulty, statusFilter);
    },
    [applyFilterChange, category, statusFilter]
  );

  const handleSelectStatusFilter = useCallback(
    (nextStatus: PuzzleStatusFilter) => {
      applyFilterChange(category, difficulty, nextStatus);
    },
    [applyFilterChange, category, difficulty]
  );

  const handleBoardMove = useCallback(
    (move: ChessMovePayload) => {
      if (!session) return;
      if (activeScopeKeyRef.current === 'loading') {
        userInteractedDuringLoadingRef.current = true;
      }

      const result = submitPuzzlePlayerMove(session, move);
      if (result.outcome === 'ignored') return;

      setSession(result.session);
      const currentScope = activeScopeKeyRef.current;

      if (result.outcome === 'incorrect') {
        updateActiveDraftFromSession(result.session, currentScope, {
          syncCloud: true,
        });
        return;
      }

      if (result.outcome === 'solved') {
        if (!outcomeRecordedRef.current) {
          outcomeRecordedRef.current = true;
          draftSyncSeqRef.current += 1;
          restoredDraftPuzzleIdRef.current = null;
          const pts = result.session.pointsAwarded ?? 0;

          setDraftState({scopeKey: currentScope, draft: null});
          persistScopedPuzzleDraft(currentScope, currentScope, null);

          setCommittedState((prev) => ({
            scopeKey: currentScope,
            stats: commitPuzzleAttemptToStats(
              prev.stats,
              result.session.puzzle,
              'solved',
              result.session.attempts,
              result.session.wrongMoves,
              result.session.hintsUsed,
              pts
            ),
          }));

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
        updateActiveDraftFromSession(result.session, currentScope, {
          syncCloud: true,
        });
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
            const nextAfterReply = applyPendingOpponentMove(prev);
            updateActiveDraftFromSession(
              nextAfterReply,
              activeScopeKeyRef.current,
              {syncCloud: true}
            );
            return nextAfterReply;
          });
        }, OPPONENT_REPLY_DELAY_MS);
      }
    },
    [
      session,
      cancelPendingReply,
      syncPuzzleOutcomeToCloud,
      updateActiveDraftFromSession,
    ]
  );

  const handleHint = useCallback(() => {
    if (!session) return;
    if (activeScopeKeyRef.current === 'loading') {
      userInteractedDuringLoadingRef.current = true;
    }
    const {session: nextSession, hintAdded} = advancePuzzleHint(session);
    if (!hintAdded) return;
    setSession(nextSession);
    updateActiveDraftFromSession(nextSession, activeScopeKeyRef.current, {
      syncCloud: true,
    });
  }, [session, updateActiveDraftFromSession]);

  const handleShowSolution = useCallback(() => {
    if (!session) return;
    if (activeScopeKeyRef.current === 'loading') {
      userInteractedDuringLoadingRef.current = true;
    }
    cancelPendingReply();
    const nextSession = revealPuzzleSolution(session);
    setSession(nextSession);

    if (!outcomeRecordedRef.current && session.status !== 'solved') {
      outcomeRecordedRef.current = true;
      draftSyncSeqRef.current += 1;
      restoredDraftPuzzleIdRef.current = null;
      const currentScope = activeScopeKeyRef.current;

      setDraftState({scopeKey: currentScope, draft: null});
      persistScopedPuzzleDraft(currentScope, currentScope, null);

      setCommittedState((prev) => ({
        scopeKey: currentScope,
        stats: commitPuzzleAttemptToStats(
          prev.stats,
          session.puzzle,
          'revealed',
          session.attempts,
          session.wrongMoves,
          session.hintsUsed,
          0
        ),
      }));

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
    if (activeScopeKeyRef.current === 'loading') {
      userInteractedDuringLoadingRef.current = true;
    }
    cancelPendingReply();
    const nextSession = giveUpPuzzle(session);
    setSession(nextSession);

    if (!outcomeRecordedRef.current && session.status !== 'solved') {
      outcomeRecordedRef.current = true;
      draftSyncSeqRef.current += 1;
      restoredDraftPuzzleIdRef.current = null;
      const currentScope = activeScopeKeyRef.current;

      setDraftState({scopeKey: currentScope, draft: null});
      persistScopedPuzzleDraft(currentScope, currentScope, null);

      setCommittedState((prev) => ({
        scopeKey: currentScope,
        stats: commitPuzzleAttemptToStats(
          prev.stats,
          session.puzzle,
          'failed',
          session.attempts,
          session.wrongMoves,
          session.hintsUsed,
          0
        ),
      }));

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
    if (activeScopeKeyRef.current === 'loading') {
      userInteractedDuringLoadingRef.current = true;
    }
    cancelPendingReply();
    sessionTokenRef.current += 1;

    const wasFinished =
      session.status === 'solved' ||
      session.status === 'revealed' ||
      session.status === 'failed';

    outcomeRecordedRef.current = false;
    const nextSession = retryPuzzle(session);
    setSession(nextSession);

    const currentScope = activeScopeKeyRef.current;
    if (wasFinished) {
      restoredDraftPuzzleIdRef.current = null;
      puzzleStartedAtRef.current = Date.now();
      const hadDraft = draftState.draft !== null;
      setDraftState({scopeKey: currentScope, draft: null});
      persistScopedPuzzleDraft(currentScope, currentScope, null);
      if (hadDraft) {
        syncDraftToCloud(null);
      }
      setInitialElapsedSeconds(0);
      setSessionRevision((r) => r + 1);
    } else {
      updateActiveDraftFromSession(nextSession, currentScope, {
        syncCloud: true,
      });
    }
  }, [
    session,
    cancelPendingReply,
    updateActiveDraftFromSession,
    draftState.draft,
    syncDraftToCloud,
  ]);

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
    const currentScope = activeScopeKeyRef.current;

    if (currentScope === 'loading' || currentScope === 'error') {
      return;
    }

    if (isAuthenticated && user && activeClient) {
      const targetUserId = user.id;
      const targetScopeKey = getPuzzleScopeKey('authenticated', targetUserId);
      const client = activeClient;

      void (async () => {
        const res = await resetCloudPuzzleStats(client, targetUserId);
        if (res.ok) {
          resetSeqRef.current += 1;
          cloudLoadSeqRef.current += 1;
          draftSyncSeqRef.current += 1;
          restoredDraftPuzzleIdRef.current = null;
          if (activeScopeKeyRef.current === targetScopeKey) {
            setCommittedState({scopeKey: targetScopeKey, stats: res.stats});
            setDraftState({scopeKey: targetScopeKey, draft: null});
            setCloudSyncError(null);
            cancelPendingReply();
            sessionTokenRef.current += 1;
            outcomeRecordedRef.current = false;
            puzzleStartedAtRef.current = Date.now();
            setSession((prev) =>
              prev ? createPuzzleSession(prev.puzzle) : prev
            );
            setInitialElapsedSeconds(0);
            setSessionRevision((r) => r + 1);
          }
        } else if (activeScopeKeyRef.current === targetScopeKey) {
          setCloudSyncError(res.error);
        }
      })();
      return;
    }

    if (currentScope === 'guest') {
      clearPuzzleStats();
      clearGuestPuzzleDraft();
      restoredDraftPuzzleIdRef.current = null;
      setCommittedState({scopeKey: 'guest', stats: createEmptyPuzzleStats()});
      setDraftState({scopeKey: 'guest', draft: null});
      cancelPendingReply();
      sessionTokenRef.current += 1;
      outcomeRecordedRef.current = false;
      puzzleStartedAtRef.current = Date.now();
      setSession((prev) => (prev ? createPuzzleSession(prev.puzzle) : prev));
      setInitialElapsedSeconds(0);
      setSessionRevision((r) => r + 1);
    }
  }, [isAuthenticated, user, activeClient, cancelPendingReply]);

  const nextUnsolvedTarget = useMemo(() => {
    const solvedSet = new Set(stats.solvedIds);
    const currentId = session?.puzzle.id ?? null;

    const findInPool = (pool: PuzzleDefinition[]) => {
      if (pool.length === 0) return null;
      const startIdx = currentId
        ? Math.max(0, pool.findIndex((p) => p.id === currentId) + 1)
        : 0;
      for (let offset = 0; offset < pool.length; offset += 1) {
        const candidate = pool[(startIdx + offset) % pool.length];
        if (!solvedSet.has(candidate.id) && candidate.id !== currentId) {
          return {puzzle: candidate, inFiltered: pool === filteredPuzzles};
        }
      }
      return null;
    };

    return findInPool(filteredPuzzles) ?? findInPool(validPuzzles);
  }, [stats.solvedIds, session, filteredPuzzles, validPuzzles]);

  const handleNextUnsolvedPuzzle = useCallback(() => {
    if (!nextUnsolvedTarget) return;
    if (!nextUnsolvedTarget.inFiltered) {
      setCategory('all');
      setDifficulty('all');
      setStatusFilter('unsolved');
      loadPuzzleById(nextUnsolvedTarget.puzzle.id, validPuzzles);
      return;
    }
    loadPuzzleById(nextUnsolvedTarget.puzzle.id, filteredPuzzles);
  }, [nextUnsolvedTarget, loadPuzzleById, validPuzzles, filteredPuzzles]);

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
    statusFilter,
    unsolvedCount,
    customCount,
    hasNextUnsolved: Boolean(nextUnsolvedTarget),
    session,
    sessionRevision,
    initialElapsedSeconds,
    stats,
    cloudSyncError,
    onSelectCategory: handleSelectCategory,
    onSelectDifficulty: handleSelectDifficulty,
    onSelectStatusFilter: handleSelectStatusFilter,
    onBoardMove: handleBoardMove,
    onHint: handleHint,
    onShowSolution: handleShowSolution,
    onGiveUp: handleGiveUp,
    onRetry: handleRetry,
    onFlipOrientation: handleFlipOrientation,
    onStepBack: handleStepBack,
    onStepForward: handleStepForward,
    onNextPuzzle: handleNextPuzzle,
    onNextUnsolvedPuzzle: handleNextUnsolvedPuzzle,
    onPrevPuzzle: handlePrevPuzzle,
    onSelectPuzzleById: (id: string) => loadPuzzleById(id, filteredPuzzles),
    onResetStats: handleResetStats,
  };
}
