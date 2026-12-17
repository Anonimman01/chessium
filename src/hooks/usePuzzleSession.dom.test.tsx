import {afterEach, beforeEach, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import React, {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import type {SupabaseClient, User} from '@supabase/supabase-js';
import {JSDOM} from 'jsdom';
import {
  PUZZLE_DATASET,
  PUZZLE_DRAFT_STORAGE_KEY,
  PUZZLE_STATS_STORAGE_KEY,
  createEmptyPuzzleStats,
  createPuzzleAttemptDraft,
  createPuzzleSession,
  savePuzzleStats,
  advancePuzzleHint,
} from '../chess';
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
} from '../contexts/AuthContext';
import type {
  Database,
  Json,
  PuzzleAttemptRow,
  PuzzleStatsRow,
} from '../lib/supabase/database.types';
import {
  PUZZLE_SYNC_QUEUE_KEY,
  createClientAttemptPayload,
  enqueuePendingPuzzleAttempt,
  isTimestampAtOrBeforeReset,
  loadPendingPuzzleAttempts,
} from '../lib/supabase/puzzleService';
import {PuzzlesPage} from '../pages/PuzzlesPage';
import {ProfilePage} from '../pages/ProfilePage';
import {usePuzzleSession} from './usePuzzleSession';

interface DomMockDb {
  puzzleStatsByUser: Map<string, PuzzleStatsRow>;
  puzzleAttemptsByUser: Map<string, PuzzleAttemptRow[]>;
  rpcCalls: Array<{fn: string; args: Record<string, unknown>}>;
  currentUserId: string | null;
}

function createDomMockSupabase(initialUserId: string | null = 'user-1'): {
  client: SupabaseClient<Database>;
  db: DomMockDb;
} {
  const db: DomMockDb = {
    puzzleStatsByUser: new Map(),
    puzzleAttemptsByUser: new Map(),
    rpcCalls: [],
    currentUserId: initialUserId,
  };

  const getOrCreateStats = (userId: string): PuzzleStatsRow => {
    const existing = db.puzzleStatsByUser.get(userId);
    if (existing) return existing;
    const fresh: PuzzleStatsRow = {
      user_id: userId,
      solved_count: 0,
      correct_solutions: 0,
      attempted_count: 0,
      errors_count: 0,
      current_streak: 0,
      best_streak: 0,
      hints_used: 0,
      session_points: 0,
      solved_ids: [],
      active_draft: null,
      last_reset_at: null,
      updated_at: new Date().toISOString(),
    };
    db.puzzleStatsByUser.set(userId, fresh);
    return fresh;
  };

  const client = {
    from(table: string) {
      if (table === 'puzzle_stats') {
        return {
          select() {
            return {
              eq(_col: string, userId: string) {
                return {
                  async maybeSingle() {
                    return {
                      data: db.puzzleStatsByUser.get(userId) ?? null,
                      error: null,
                    };
                  },
                };
              },
            };
          },
        };
      }
      if (table === 'puzzle_attempts') {
        return {
          select() {
            return {
              eq(_col: string, userId: string) {
                return {
                  order() {
                    return {
                      async limit(count: number) {
                        const list = [
                          ...(db.puzzleAttemptsByUser.get(userId) ?? []),
                        ]
                          .sort(
                            (a, b) =>
                              Date.parse(b.completed_at) -
                              Date.parse(a.completed_at)
                          )
                          .slice(0, count);
                        return {data: list, error: null};
                      },
                    };
                  },
                };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table in DOM mock: ${table}`);
    },
    async rpc(fnName: string, args: Record<string, unknown> = {}) {
      db.rpcCalls.push({fn: fnName, args});
      const userId = db.currentUserId;
      if (!userId) {
        return {data: null, error: {message: 'Authentication required'}};
      }

      if (fnName === 'save_active_puzzle_draft') {
        const base = getOrCreateStats(userId);
        const incoming = (args.p_draft ?? null) as Record<
          string,
          unknown
        > | null;
        if (!incoming) {
          const cleared: PuzzleStatsRow = {
            ...base,
            active_draft: null,
            updated_at: new Date().toISOString(),
          };
          db.puzzleStatsByUser.set(userId, cleared);
          return {data: cleared, error: null};
        }
        const incomingUpdatedAt =
          typeof incoming.updatedAt === 'string'
            ? incoming.updatedAt
            : new Date().toISOString();
        if (isTimestampAtOrBeforeReset(incomingUpdatedAt, base.last_reset_at)) {
          return {data: base, error: null};
        }
        const next: PuzzleStatsRow = {
          ...base,
          active_draft:
            incoming as Database['public']['Tables']['puzzle_stats']['Row']['active_draft'],
          updated_at: new Date().toISOString(),
        };
        db.puzzleStatsByUser.set(userId, next);
        return {data: next, error: null};
      }

      if (fnName === 'record_puzzle_attempt') {
        const base = getOrCreateStats(userId);
        const completedAt = String(
          args.p_completed_at ?? new Date().toISOString()
        );
        if (isTimestampAtOrBeforeReset(completedAt, base.last_reset_at)) {
          return {data: base, error: null};
        }
        const attemptsList = db.puzzleAttemptsByUser.get(userId) ?? [];
        const attemptId = String(args.p_client_attempt_id);
        if (attemptsList.some((a) => a.client_attempt_id === attemptId)) {
          return {data: base, error: null};
        }

        const outcome = String(args.p_outcome) as
          | 'solved'
          | 'failed'
          | 'revealed';
        const isSolved = outcome === 'solved';
        const wrongMoves = Number(args.p_wrong_moves_count ?? 0);
        const hintsUsed = Number(args.p_hints_used ?? 0);
        const rating = Number(args.p_puzzle_rating ?? 1200);
        const points = isSolved
          ? Math.max(
              5,
              Math.max(10, Math.round(rating / 40)) -
                (wrongMoves * 6 + hintsUsed * 5)
            )
          : 0;

        attemptsList.push({
          id: `dom-att-${attemptsList.length + 1}`,
          user_id: userId,
          client_attempt_id: attemptId,
          puzzle_id: String(args.p_puzzle_id),
          puzzle_title: String(args.p_puzzle_title ?? ''),
          category: String(args.p_category ?? 'tactics'),
          puzzle_rating: rating,
          outcome,
          is_solved: isSolved,
          attempts_count: Number(args.p_attempts_count ?? 0),
          wrong_moves_count: wrongMoves,
          hints_used: hintsUsed,
          time_spent_seconds: Number(args.p_time_spent_seconds ?? 0),
          points_awarded: points,
          completed_at: completedAt,
          created_at: new Date().toISOString(),
        });
        db.puzzleAttemptsByUser.set(userId, attemptsList);

        const nextStreak =
          isSolved && wrongMoves === 0
            ? base.current_streak + 1
            : isSolved
              ? 1
              : 0;
        const nextBest = Math.max(base.best_streak, nextStreak);
        const nextSolvedIds = isSolved
          ? [...new Set([...base.solved_ids, String(args.p_puzzle_id)])]
          : base.solved_ids;

        const nextRow: PuzzleStatsRow = {
          ...base,
          solved_count: nextSolvedIds.length,
          correct_solutions: base.correct_solutions + (isSolved ? 1 : 0),
          attempted_count: base.attempted_count + 1,
          errors_count: base.errors_count + wrongMoves + (isSolved ? 0 : 1),
          current_streak: nextStreak,
          best_streak: nextBest,
          hints_used: base.hints_used + hintsUsed,
          session_points: base.session_points + points,
          solved_ids: nextSolvedIds,
          active_draft: null,
          updated_at: new Date().toISOString(),
        };
        db.puzzleStatsByUser.set(userId, nextRow);
        return {data: nextRow, error: null};
      }

      if (fnName === 'reset_own_puzzle_stats') {
        const nowIso = new Date().toISOString();
        db.puzzleAttemptsByUser.set(userId, []);
        const resetRow: PuzzleStatsRow = {
          user_id: userId,
          solved_count: 0,
          correct_solutions: 0,
          attempted_count: 0,
          errors_count: 0,
          current_streak: 0,
          best_streak: 0,
          hints_used: 0,
          session_points: 0,
          solved_ids: [],
          active_draft: null,
          last_reset_at: nowIso,
          updated_at: nowIso,
        };
        db.puzzleStatsByUser.set(userId, resetRow);
        return {data: resetRow, error: null};
      }

      return {data: null, error: null};
    },
  } as unknown as SupabaseClient<Database>;

  return {client, db};
}

function makeAuthValue(
  authStatus: AuthStatus,
  userId: string | null = null
): AuthContextValue {
  const user: User | null =
    authStatus === 'authenticated' && userId
      ? ({id: userId, email: `${userId}@example.com`} as User)
      : null;

  return {
    session: null,
    user,
    profile: null,
    authStatus,
    authError: null,
    isConfigured: true,
    isPasswordRecovery: false,
    signUp: async () => ({ok: false}),
    signIn: async () => ({ok: false}),
    signInWithGoogle: async () => ({ok: false}),
    signOut: async () => ({ok: true}),
    resetPassword: async () => ({ok: true}),
    updatePassword: async () => ({ok: true}),
    refreshProfile: async () => null,
    updateProfile: async () => ({ok: false}),
    applyProfileRow: () => {},
  };
}

async function flushEffects(ticks = 5): Promise<void> {
  for (let i = 0; i < ticks; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

describe('usePuzzleSession & Puzzle Pages — React DOM browser-lifecycle integration', () => {
  let dom: JSDOM;
  let container: HTMLDivElement;
  let root: Root | null = null;
  const prevGlobals: Partial<Record<string, unknown>> = {};

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
      url: 'https://chessium-uz.vercel.app/puzzles',
    });

    for (const key of [
      'window',
      'document',
      'localStorage',
      'Event',
      'CustomEvent',
      'IS_REACT_ACT_ENVIRONMENT',
    ]) {
      prevGlobals[key] = (globalThis as Record<string, unknown>)[key];
    }

    (globalThis as Record<string, unknown>).window = dom.window;
    (globalThis as Record<string, unknown>).document = dom.window.document;
    (globalThis as Record<string, unknown>).localStorage = dom.window.localStorage;
    (globalThis as Record<string, unknown>).Event = dom.window.Event;
    (globalThis as Record<string, unknown>).CustomEvent = dom.window.CustomEvent;
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

    container = dom.window.document.getElementById('root') as HTMLDivElement;
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root!.unmount();
      });
      root = null;
    }
    dom.window.close();
    for (const [key, value] of Object.entries(prevGlobals)) {
      if (value === undefined) {
        delete (globalThis as Record<string, unknown>)[key];
      } else {
        (globalThis as Record<string, unknown>)[key] = value;
      }
    }
  });

  it('persists unfinished errors & hints across reload in guest mode and preserves them across unfinished Retry', async () => {
    const hookRef: {current: ReturnType<typeof usePuzzleSession> | null} = {
      current: null,
    };

    const Harness: React.FC<{auth: AuthContextValue}> = ({auth}) => {
      const Inner = () => {
        hookRef.current = usePuzzleSession({client: null});
        return null;
      };
      return (
        <AuthContext.Provider value={auth}>
          <Inner />
        </AuthContext.Provider>
      );
    };

    root = createRoot(container);
    await act(async () => {
      root!.render(<Harness auth={makeAuthValue('unauthenticated')} />);
    });
    await flushEffects();

    assert.ok(hookRef.current?.session);
    const puzzleId = hookRef.current.session.puzzle.id;

    // Hint then wrong move (two sequential user interactions)
    await act(async () => {
      hookRef.current!.onHint();
    });
    await act(async () => {
      hookRef.current!.onBoardMove({from: 'h5', to: 'h4'});
    });
    await flushEffects();

    assert.equal(hookRef.current.stats.errors, 1);
    assert.equal(hookRef.current.stats.hintsUsed, 1);
    assert.equal(hookRef.current.stats.recentHistory.length, 0);

    // Unfinished Retry keeps wrongMoves & hintsUsed while resetting board
    const revisionBeforeRetry = hookRef.current.sessionRevision;
    await act(async () => {
      hookRef.current!.onRetry();
    });
    await flushEffects();

    assert.equal(hookRef.current.session!.wrongMoves, 1);
    assert.equal(hookRef.current.session!.hintsUsed, 1);
    assert.equal(hookRef.current.sessionRevision, revisionBeforeRetry);
    assert.equal(hookRef.current.stats.errors, 1);

    // Simulate browser page reload (unmount + remount sharing window.localStorage)
    await act(async () => {
      root!.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root!.render(<Harness auth={makeAuthValue('unauthenticated')} />);
    });
    await flushEffects();

    assert.equal(hookRef.current!.session!.puzzle.id, puzzleId);
    assert.equal(hookRef.current!.session!.wrongMoves, 1);
    assert.equal(hookRef.current!.session!.hintsUsed, 1);
    assert.equal(hookRef.current!.stats.errors, 1);
    assert.equal(hookRef.current!.stats.hintsUsed, 1);
    assert.equal(hookRef.current!.stats.recentHistory.length, 0);
  });

  it('keeps guest storage intact during auth loading, isolates user-1/user-2, and hydrates cross-device cloud active_draft', async () => {
    const guestStats = {
      ...createEmptyPuzzleStats(),
      totalSolved: 2,
      correctSolutions: 2,
      currentStreak: 2,
      bestStreak: 2,
      solvedIds: ['pz-01', 'pz-02'],
    };
    savePuzzleStats(guestStats, 1000, dom.window.localStorage);
    const rawGuestStatsBefore = dom.window.localStorage.getItem(
      PUZZLE_STATS_STORAGE_KEY
    );

    const {client, db} = createDomMockSupabase('user-1');

    // Seed user-1 with a cloud active_draft from Device A (pz-07 with 1 error & 1 hint)
    const pz07 = PUZZLE_DATASET.find((p) => p.id === 'pz-07')!;
    const draftSession = advancePuzzleHint(createPuzzleSession(pz07)).session;
    const cloudDraft = {
      ...createPuzzleAttemptDraft(
        draftSession,
        33,
        '2026-12-13T01:10:00.000Z'
      )!,
      wrongMoves: 1,
      attempts: 1,
    };
    db.puzzleStatsByUser.set('user-1', {
      user_id: 'user-1',
      solved_count: 1,
      correct_solutions: 1,
      attempted_count: 1,
      errors_count: 0,
      current_streak: 1,
      best_streak: 1,
      hints_used: 0,
      session_points: 20,
      solved_ids: ['pz-01'],
      active_draft: cloudDraft as unknown as Json,
      last_reset_at: null,
      updated_at: '2026-12-13T01:10:00.000Z',
    });

    const hookRef: {current: ReturnType<typeof usePuzzleSession> | null} = {
      current: null,
    };
    const Harness: React.FC<{auth: AuthContextValue}> = ({auth}) => {
      const Inner = () => {
        hookRef.current = usePuzzleSession({client});
        return null;
      };
      return (
        <AuthContext.Provider value={auth}>
          <Inner />
        </AuthContext.Provider>
      );
    };

    root = createRoot(container);

    // 1. Mount in 'loading' — must show 0 and never touch guest localStorage
    await act(async () => {
      root!.render(<Harness auth={makeAuthValue('loading')} />);
    });
    await flushEffects();
    assert.equal(hookRef.current!.stats.totalSolved, 0);
    assert.equal(
      dom.window.localStorage.getItem(PUZZLE_STATS_STORAGE_KEY),
      rawGuestStatsBefore
    );
    assert.equal(dom.window.localStorage.getItem(PUZZLE_DRAFT_STORAGE_KEY), null);

    // 2. Transition loading -> authenticated user-1 (fresh Device B): hydrates cloud active_draft!
    await act(async () => {
      root!.render(<Harness auth={makeAuthValue('authenticated', 'user-1')} />);
    });
    await flushEffects();

    assert.equal(hookRef.current!.session!.puzzle.id, 'pz-07');
    assert.equal(hookRef.current!.session!.wrongMoves, 1);
    assert.equal(hookRef.current!.session!.hintsUsed, 1);
    assert.equal(hookRef.current!.initialElapsedSeconds, 33);
    assert.equal(hookRef.current!.stats.totalSolved, 1);
    assert.equal(hookRef.current!.stats.errors, 1);
    assert.equal(hookRef.current!.stats.hintsUsed, 1);
    assert.equal(hookRef.current!.stats.currentStreak, 0);

    // 3. Switch account user-1 -> user-2: user-2 starts clean, user-1 & guest untouched
    db.currentUserId = 'user-2';
    await act(async () => {
      root!.render(<Harness auth={makeAuthValue('authenticated', 'user-2')} />);
    });
    await flushEffects();

    assert.equal(hookRef.current!.stats.totalSolved, 0);
    assert.equal(hookRef.current!.stats.errors, 0);
    assert.notEqual(hookRef.current!.session!.puzzle.id, 'pz-07');
    assert.equal(
      dom.window.localStorage.getItem(PUZZLE_STATS_STORAGE_KEY),
      rawGuestStatsBefore
    );

    // 4. Sign out to guest: guest stats return cleanly
    db.currentUserId = null;
    await act(async () => {
      root!.render(<Harness auth={makeAuthValue('unauthenticated')} />);
    });
    await flushEffects();
    assert.equal(hookRef.current!.stats.totalSolved, 2);
  });

  it('drops pre-reset offline attempts when window fires online after another device reset stats', async () => {
    const {client, db} = createDomMockSupabase('user-1');

    // Device A already reset stats at T2
    const resetAtMs = Date.parse('2026-12-13T01:20:00.000Z');
    db.puzzleStatsByUser.set('user-1', {
      user_id: 'user-1',
      solved_count: 0,
      correct_solutions: 0,
      attempted_count: 0,
      errors_count: 0,
      current_streak: 0,
      best_streak: 0,
      hints_used: 0,
      session_points: 0,
      solved_ids: [],
      active_draft: null,
      last_reset_at: new Date(resetAtMs).toISOString(),
      updated_at: new Date(resetAtMs).toISOString(),
    });

    // Device B had an old offline attempt queued at T1 < T2
    const staleAttempt = createClientAttemptPayload({
      userId: 'user-1',
      puzzle: PUZZLE_DATASET[0],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 10,
      completedAt: new Date(resetAtMs - 60_000).toISOString(),
    });
    enqueuePendingPuzzleAttempt(staleAttempt, dom.window.localStorage);

    const hookRef: {current: ReturnType<typeof usePuzzleSession> | null} = {
      current: null,
    };
    const Harness: React.FC<{auth: AuthContextValue}> = ({auth}) => {
      const Inner = () => {
        hookRef.current = usePuzzleSession({client});
        return null;
      };
      return (
        <AuthContext.Provider value={auth}>
          <Inner />
        </AuthContext.Provider>
      );
    };

    root = createRoot(container);
    await act(async () => {
      root!.render(<Harness auth={makeAuthValue('authenticated', 'user-1')} />);
    });
    await flushEffects();

    // Queue was scrubbed and stats stayed 0
    assert.equal(hookRef.current!.stats.totalSolved, 0);
    assert.equal(
      loadPendingPuzzleAttempts('user-1', dom.window.localStorage).length,
      0
    );

    // Enqueue another pre-reset item and trigger browser 'online' event
    enqueuePendingPuzzleAttempt(staleAttempt, dom.window.localStorage);
    assert.ok(dom.window.localStorage.getItem(PUZZLE_SYNC_QUEUE_KEY));

    await act(async () => {
      dom.window.dispatchEvent(new dom.window.Event('online'));
    });
    await flushEffects();

    assert.equal(hookRef.current!.stats.totalSolved, 0);
    assert.equal(
      loadPendingPuzzleAttempts('user-1', dom.window.localStorage).length,
      0
    );
  });

  it('renders PuzzlesPage and ProfilePage cleanly in DOM without leaking guest stats during auth loading', async () => {
    savePuzzleStats(
      {
        ...createEmptyPuzzleStats(),
        totalSolved: 4,
        correctSolutions: 4,
        solvedIds: ['pz-01', 'pz-02', 'pz-03', 'pz-04'],
      },
      1000,
      dom.window.localStorage
    );

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <MemoryRouter>
          <AuthContext.Provider value={makeAuthValue('loading')}>
            <PuzzlesPage />
          </AuthContext.Provider>
        </MemoryRouter>
      );
    });
    await flushEffects();

    assert.ok(container.textContent?.includes('Шахматные задачи'));
    // Guest totalSolved = 4 must NOT flash during loading
    assert.equal(container.textContent?.includes('4 /'), false);

    await act(async () => {
      root!.render(
        <MemoryRouter>
          <AuthContext.Provider value={makeAuthValue('loading')}>
            <ProfilePage />
          </AuthContext.Provider>
        </MemoryRouter>
      );
    });
    await flushEffects();

    assert.ok(container.textContent?.includes('Профиль игрока'));
  });
});
