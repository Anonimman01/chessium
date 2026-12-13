import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import type {SupabaseClient} from '@supabase/supabase-js';
import {
  ANALYSIS_SAVED_LIST_KEY,
  PROFILE_STORAGE_KEY,
  PUZZLE_DATASET,
  PUZZLE_DRAFT_STORAGE_KEY,
  PUZZLE_STATS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  type ChessiumSettings,
  type PuzzleStats,
  type SavedAnalysisEntry,
  type StorageLike,
  advancePuzzleHint,
  applyPendingOpponentMove,
  applyRatedGameResult,
  commitPuzzleAttemptToStats,
  createDefaultProfile,
  createDefaultSettings,
  createEmptyAnalysisState,
  createEmptyPuzzleStats,
  createEmptyRatingStore,
  createLocalTournament,
  createPuzzleAttemptDraft,
  createPuzzleSession,
  getLastAnalysisKey,
  getRatingStorageKey,
  getTournamentsStorageKey,
  loadGuestPuzzleDraft,
  loadLastAnalysisSession,
  loadPlayerProfile,
  loadPuzzleStats,
  loadRatingStore,
  loadSettings,
  loadTournaments,
  retryPuzzle,
  saveGuestPuzzleDraft,
  saveLastAnalysisSession,
  savePlayerProfile,
  savePuzzleStats,
  saveRatingStore,
  saveSettings,
  saveTournaments,
  submitPuzzlePlayerMove,
} from '../../chess';
import {
  ANALYSIS_SYNC_QUEUE_KEY,
  enqueueAnalysisOp,
  flushPendingAnalysisOps,
  loadAnalysisSyncQueue,
  loadCloudAnalysesCache,
  mapSavedAnalysisRowToEntry,
  mergeSavedAnalysesLists,
  saveCloudAnalysesCache,
  serializeAnalysisEntryForCloud,
} from './analysisService';
import type {Database, ProfileRow, PuzzleAttemptRow, PuzzleStatsRow, SavedAnalysisRow} from './database.types';
import {
  runLocalToCloudMigration,
  shouldPromptLocalMigration,
} from './migrationService';
import {
  areChessiumSettingsEqual,
  extractSettingsFromPreferences,
  loadAndReconcileCloudPreferences,
  loadCloudCachedSettings,
  mergePreferencesJson,
  resolvePreferencesConflict,
  saveCloudCachedSettings,
  savePreferencesSyncMeta,
} from './preferencesService';
import {
  CLOUD_PUZZLES_CACHE_KEY,
  CLOUD_PUZZLES_DRAFT_KEY,
  PUZZLE_SYNC_QUEUE_KEY,
  clearCloudPuzzleDraft,
  clearPendingPuzzleAttemptsForUser,
  createClientAttemptPayload,
  enqueuePendingPuzzleAttempt,
  fetchCloudPuzzleState,
  flushPendingPuzzleAttempts,
  getPuzzleScopeKey,
  isTimestampAtOrBeforeReset,
  loadCloudPuzzleDraft,
  loadCloudPuzzleStatsCache,
  loadInitialScopedPuzzleState,
  loadPendingPuzzleAttempts,
  mapCloudPuzzleRowsToStats,
  persistScopedPuzzleDraft,
  persistScopedPuzzleStats,
  recordCloudPuzzleAttempt,
  resetCloudPuzzleStats,
  resolveCloudAndLocalDraft,
  saveCloudActivePuzzleDraft,
  saveCloudPuzzleDraft,
  saveCloudPuzzleStatsCache,
} from './puzzleService';

function createMemoryStorage(
  seed: Record<string, string> = {}
): StorageLike & {dump: () => Record<string, string>} {
  const store = new Map<string, string>(Object.entries(seed));
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

function makeProfileRow(overrides: Partial<ProfileRow> = {}): ProfileRow {
  return {
    id: 'user-1',
    username: 'alex_chess',
    display_name: 'Alex',
    bio: 'Club player',
    avatar_url: '/assets/chessium/avatar-player.png',
    role: 'user',
    preferences: {},
    last_seen_at: '2026-12-12T10:00:00.000Z',
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-12T10:00:00.000Z',
    ...overrides,
  };
}

function makeSampleAnalysis(id = 'analysis-1', title = 'Sicilian Defense'): SavedAnalysisEntry {
  const session = createEmptyAnalysisState();
  return {
    id,
    title,
    savedAt: '2026-12-12T12:00:00.000Z',
    movesCount: 2,
    openingName: 'Сицилианская защита',
    result: '*',
    session: {
      ...session,
      moves: [
        {
          ply: 1,
          moveNumber: 1,
          san: 'e4',
          from: 'e2',
          to: 'e4',
          color: 'w',
          fenAfter: session.initialFen,
          isCheck: false,
          isCheckmate: false,
        },
        {
          ply: 2,
          moveNumber: 1,
          san: 'c5',
          from: 'c7',
          to: 'c5',
          color: 'b',
          fenAfter: session.initialFen,
          isCheck: false,
          isCheckmate: false,
        },
      ],
      currentPly: 2,
    },
  };
}

interface MockSupabaseState {
  profile: ProfileRow;
  analyses: SavedAnalysisRow[];
  puzzleStats: PuzzleStatsRow | null;
  puzzleAttempts: PuzzleAttemptRow[];
  failOnRpc?: string;
  failOnAnalysisUpsert?: boolean;
  onBeforeRpc?: (fn: string, args: Record<string, unknown>) => Promise<void> | void;
  shouldFailRpc?: (fn: string, args: Record<string, unknown>) => boolean;
  rpcCalls: Array<{fn: string; args: Record<string, unknown>}>;
}

function createMockSupabase(initial?: Partial<MockSupabaseState>): {
  client: SupabaseClient<Database>;
  state: MockSupabaseState;
} {
  const state: MockSupabaseState = {
    profile: initial?.profile ?? makeProfileRow(),
    analyses: initial?.analyses ? [...initial.analyses] : [],
    puzzleStats: initial?.puzzleStats ?? null,
    puzzleAttempts: initial?.puzzleAttempts ? [...initial.puzzleAttempts] : [],
    failOnRpc: initial?.failOnRpc,
    failOnAnalysisUpsert: initial?.failOnAnalysisUpsert ?? false,
    onBeforeRpc: initial?.onBeforeRpc,
    shouldFailRpc: initial?.shouldFailRpc,
    rpcCalls: [],
  };

  const client = {
    from(table: string) {
      if (table === 'profiles') {
        return {
          select() {
            return {
              eq(_col: string, val: string) {
                return {
                  async maybeSingle() {
                    if (state.profile.id === val) {
                      return {data: state.profile, error: null};
                    }
                    return {data: null, error: null};
                  },
                };
              },
            };
          },
          update(patch: Partial<ProfileRow>) {
            return {
              eq(_col: string, val: string) {
                return {
                  select() {
                    return {
                      async single() {
                        if (state.profile.id !== val) {
                          return {data: null, error: {message: 'Not found'}};
                        }
                        state.profile = {
                          ...state.profile,
                          ...patch,
                          updated_at: '2026-12-12T15:00:00.000Z',
                        };
                        return {data: state.profile, error: null};
                      },
                    };
                  },
                };
              },
            };
          },
        };
      }

      if (table === 'saved_analyses') {
        return {
          select() {
            return {
              eq(_col: string, val: string) {
                return {
                  order() {
                    return {
                      async limit() {
                        return {
                          data: state.analyses.filter((a) => a.user_id === val),
                          error: null,
                        };
                      },
                    };
                  },
                };
              },
            };
          },
          upsert(payload: Record<string, unknown>) {
            return {
              select() {
                return {
                  async single() {
                    if (state.failOnAnalysisUpsert) {
                      return {
                        data: null,
                        error: {message: 'Failed to fetch'},
                      };
                    }
                    const existingIdx = state.analyses.findIndex(
                      (a) =>
                        a.user_id === payload.user_id &&
                        a.client_sync_id === payload.client_sync_id
                    );
                    const row: SavedAnalysisRow = {
                      id:
                        existingIdx >= 0
                          ? state.analyses[existingIdx].id
                          : `row-${state.analyses.length + 1}`,
                      user_id: String(payload.user_id),
                      client_sync_id: String(payload.client_sync_id),
                      title: String(payload.title),
                      moves_count: Number(payload.moves_count ?? 0),
                      opening_name:
                        typeof payload.opening_name === 'string'
                          ? payload.opening_name
                          : null,
                      result: String(payload.result ?? '*'),
                      game_data: payload.game_data as Database['public']['Tables']['saved_analyses']['Row']['game_data'],
                      analysis_data: payload.analysis_data as Database['public']['Tables']['saved_analyses']['Row']['analysis_data'],
                      created_at:
                        existingIdx >= 0
                          ? state.analyses[existingIdx].created_at
                          : '2026-12-12T12:00:00.000Z',
                      updated_at: '2026-12-12T12:05:00.000Z',
                    };
                    if (existingIdx >= 0) {
                      state.analyses[existingIdx] = row;
                    } else {
                      state.analyses.push(row);
                    }
                    return {data: row, error: null};
                  },
                };
              },
            };
          },
          delete() {
            const filters: Record<string, unknown> = {};
            const chain = {
              eq(col: string, val: unknown) {
                filters[col] = val;
                if ('user_id' in filters && 'client_sync_id' in filters) {
                  state.analyses = state.analyses.filter(
                    (a) =>
                      !(
                        a.user_id === filters.user_id &&
                        a.client_sync_id === filters.client_sync_id
                      )
                  );
                  return Promise.resolve({error: null});
                }
                return chain;
              },
            };
            return chain;
          },
        };
      }

      if (table === 'puzzle_stats') {
        return {
          select(_cols?: string) {
            return {
              eq(_col: string, val: string) {
                return {
                  async maybeSingle() {
                    if (state.puzzleStats && state.puzzleStats.user_id === val) {
                      return {data: state.puzzleStats, error: null};
                    }
                    return {data: null, error: null};
                  },
                };
              },
            };
          },
        };
      }

      if (table === 'puzzle_attempts') {
        return {
          select(_cols?: string) {
            return {
              eq(_col: string, val: string) {
                return {
                  order(_orderCol?: string, _opts?: {ascending?: boolean}) {
                    return {
                      async limit(count: number) {
                        const rows = state.puzzleAttempts
                          .filter((a) => a.user_id === val)
                          .sort(
                            (a, b) =>
                              Date.parse(b.completed_at) -
                              Date.parse(a.completed_at)
                          )
                          .slice(0, count);
                        return {data: rows, error: null};
                      },
                    };
                  },
                };
              },
            };
          },
        };
      }

      throw new Error(`Unexpected mock table: ${table}`);
    },
    async rpc(fnName: string, args: Record<string, unknown> = {}) {
      if (state.onBeforeRpc) {
        await state.onBeforeRpc(fnName, args);
      }
      state.rpcCalls.push({fn: fnName, args});
      if (
        state.failOnRpc === fnName ||
        (state.shouldFailRpc && state.shouldFailRpc(fnName, args))
      ) {
        return {data: null, error: {message: 'Failed to fetch'}};
      }
      if (fnName === 'save_active_puzzle_draft') {
        const base: PuzzleStatsRow = state.puzzleStats ?? {
          user_id: state.profile.id,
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
          updated_at: '2026-12-12T15:00:00.000Z',
        };
        const incoming = (args.p_draft ?? null) as Record<string, unknown> | null;
        if (!incoming) {
          const cleared: PuzzleStatsRow = {
            ...base,
            active_draft: null,
            updated_at: new Date().toISOString(),
          };
          state.puzzleStats = cleared;
          return {data: cleared, error: null};
        }
        const incomingUpdatedAt =
          typeof incoming.updatedAt === 'string'
            ? incoming.updatedAt
            : new Date().toISOString();
        if (isTimestampAtOrBeforeReset(incomingUpdatedAt, base.last_reset_at)) {
          state.puzzleStats = base;
          return {data: base, error: null};
        }
        const existingDraft = base.active_draft as Record<string, unknown> | null;
        if (
          existingDraft &&
          typeof existingDraft.updatedAt === 'string' &&
          Date.parse(existingDraft.updatedAt) > Date.parse(incomingUpdatedAt)
        ) {
          state.puzzleStats = base;
          return {data: base, error: null};
        }
        const nextRow: PuzzleStatsRow = {
          ...base,
          active_draft: incoming as Database['public']['Tables']['puzzle_stats']['Row']['active_draft'],
          updated_at: new Date().toISOString(),
        };
        state.puzzleStats = nextRow;
        return {data: nextRow, error: null};
      }
      if (fnName === 'record_puzzle_attempt') {
        const completedAt = String(
          args.p_completed_at ?? '2026-12-12T15:00:00.000Z'
        );
        if (
          state.puzzleStats &&
          isTimestampAtOrBeforeReset(completedAt, state.puzzleStats.last_reset_at)
        ) {
          return {data: state.puzzleStats, error: null};
        }

        const clientAttemptId = String(args.p_client_attempt_id);
        const existingAttempt = state.puzzleAttempts.find(
          (a) =>
            a.user_id === state.profile.id &&
            a.client_attempt_id === clientAttemptId
        );
        if (existingAttempt && state.puzzleStats) {
          return {data: state.puzzleStats, error: null};
        }

        const outcome = String(args.p_outcome) as 'solved' | 'failed' | 'revealed';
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

        state.puzzleAttempts.push({
          id: `att-${state.puzzleAttempts.length + 1}`,
          user_id: state.profile.id,
          client_attempt_id: clientAttemptId,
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
          created_at: '2026-12-12T15:00:00.000Z',
        });

        const prevStreak = state.puzzleStats?.current_streak ?? 0;
        const nextStreak =
          isSolved && wrongMoves === 0 ? prevStreak + 1 : isSolved ? 1 : 0;
        const nextBest = Math.max(state.puzzleStats?.best_streak ?? 0, nextStreak);
        const nextSolvedIds = isSolved
          ? [
              ...new Set([
                ...(state.puzzleStats?.solved_ids ?? []),
                String(args.p_puzzle_id),
              ]),
            ]
          : [...(state.puzzleStats?.solved_ids ?? [])];

        const existingDraft = state.puzzleStats?.active_draft as Record<
          string,
          unknown
        > | null;
        let nextActiveDraft = state.puzzleStats?.active_draft ?? null;
        if (existingDraft) {
          const samePuzzle =
            existingDraft.puzzleId === String(args.p_puzzle_id);
          const draftUpdatedMs =
            typeof existingDraft.updatedAt === 'string'
              ? Date.parse(existingDraft.updatedAt)
              : NaN;
          if (
            samePuzzle ||
            !Number.isFinite(draftUpdatedMs) ||
            draftUpdatedMs <= Date.parse(completedAt)
          ) {
            nextActiveDraft = null;
          }
        }

        const nextRow: PuzzleStatsRow = {
          user_id: state.profile.id,
          solved_count: nextSolvedIds.length,
          correct_solutions:
            (state.puzzleStats?.correct_solutions ?? 0) + (isSolved ? 1 : 0),
          attempted_count: (state.puzzleStats?.attempted_count ?? 0) + 1,
          errors_count:
            (state.puzzleStats?.errors_count ?? 0) +
            wrongMoves +
            (isSolved ? 0 : 1),
          current_streak: nextStreak,
          best_streak: nextBest,
          hints_used: (state.puzzleStats?.hints_used ?? 0) + hintsUsed,
          session_points: (state.puzzleStats?.session_points ?? 0) + points,
          solved_ids: nextSolvedIds,
          active_draft: nextActiveDraft,
          last_reset_at: state.puzzleStats?.last_reset_at ?? null,
          updated_at: '2026-12-12T15:00:00.000Z',
        };
        state.puzzleStats = nextRow;
        return {data: nextRow, error: null};
      }
      if (fnName === 'reset_own_puzzle_stats') {
        const resetAtIso = new Date().toISOString();
        state.puzzleAttempts = state.puzzleAttempts.filter(
          (a) => a.user_id !== state.profile.id
        );
        const resetRow: PuzzleStatsRow = {
          user_id: state.profile.id,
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
          last_reset_at: resetAtIso,
          updated_at: resetAtIso,
        };
        state.puzzleStats = resetRow;
        return {data: resetRow, error: null};
      }
      if (fnName === 'migrate_local_puzzle_stats') {
        const incomingIds = Array.isArray(args.p_solved_ids)
          ? (args.p_solved_ids as string[])
          : [];
        const mergedIds = [
          ...new Set([...(state.puzzleStats?.solved_ids ?? []), ...incomingIds]),
        ];
        const nextRow: PuzzleStatsRow = {
          user_id: state.profile.id,
          solved_count: mergedIds.length,
          correct_solutions: Math.max(
            state.puzzleStats?.correct_solutions ?? 0,
            Number(args.p_correct_solutions ?? 0)
          ),
          attempted_count: mergedIds.length,
          errors_count: Math.max(
            state.puzzleStats?.errors_count ?? 0,
            Number(args.p_errors ?? 0)
          ),
          current_streak: Number(args.p_current_streak ?? 0),
          best_streak: Math.max(
            state.puzzleStats?.best_streak ?? 0,
            Number(args.p_best_streak ?? 0)
          ),
          hints_used: Math.max(
            state.puzzleStats?.hints_used ?? 0,
            Number(args.p_hints_used ?? 0)
          ),
          session_points: Math.max(
            state.puzzleStats?.session_points ?? 0,
            Number(args.p_session_points ?? 0)
          ),
          solved_ids: mergedIds,
          active_draft: state.puzzleStats?.active_draft ?? null,
          last_reset_at: state.puzzleStats?.last_reset_at ?? null,
          updated_at: '2026-12-12T15:00:00.000Z',
        };
        state.puzzleStats = nextRow;
        return {data: nextRow, error: null};
      }
      return {data: null, error: null};
    },
  } as unknown as SupabaseClient<Database>;

  return {client, state};
}

describe('preferencesService — JSONB preservation & conflict resolution', () => {
  it('merges settings into profiles.preferences while preserving unrelated keys', () => {
    const existing = {
      customSidebarPin: true,
      localeHint: 'ru',
    };
    const settings: ChessiumSettings = {
      boardTheme: 'emerald-classic',
      soundEnabled: false,
      showLegalMoves: true,
      confirmMove: true,
    };

    const merged = mergePreferencesJson(
      existing,
      settings,
      '2026-12-12T14:00:00.000Z'
    );

    assert.equal(merged.customSidebarPin, true);
    assert.equal(merged.localeHint, 'ru');
    assert.equal(merged.boardTheme, 'emerald-classic');
    assert.equal(merged.soundEnabled, false);
    assert.equal(merged.confirmMove, true);
    assert.equal(merged.settingsUpdatedAt, '2026-12-12T14:00:00.000Z');

    const extracted = extractSettingsFromPreferences(merged);
    assert.equal(extracted.hasAnyCloudSetting, true);
    assert.equal(areChessiumSettingsEqual(extracted.settings, settings), true);
  });

  it('prefers newer pending local changes over stale cloud state, and pushes them on reconcile', async () => {
    const storage = createMemoryStorage();
    const localPending: ChessiumSettings = {
      boardTheme: 'emerald-classic',
      soundEnabled: false,
      showLegalMoves: false,
      confirmMove: true,
    };

    savePreferencesSyncMeta(
      {
        localUpdatedAt: '2026-12-12T16:00:00.000Z',
        pendingUserId: 'user-1',
        pendingSettings: localPending,
        lastSyncedAt: null,
      },
      storage
    );

    const {client, state} = createMockSupabase({
      profile: makeProfileRow({
        preferences: {
          boardTheme: 'dark-graphite',
          soundEnabled: true,
          settingsUpdatedAt: '2026-12-12T12:00:00.000Z',
          unrelatedFlag: 42,
        },
      }),
    });

    const res = await loadAndReconcileCloudPreferences(
      client,
      'user-1',
      localPending,
      storage
    );

    assert.equal(res.ok, true);
    assert.equal(areChessiumSettingsEqual(res.settings, localPending), true);
    const prefsObj = state.profile.preferences as Record<string, unknown>;
    assert.equal(prefsObj.boardTheme, 'emerald-classic');
    assert.equal(prefsObj.unrelatedFlag, 42);
  });

  it('prefers newer cloud settings over older local pending settings', () => {
    const cloudProfile = makeProfileRow({
      preferences: {
        boardTheme: 'emerald-classic',
        soundEnabled: true,
        showLegalMoves: true,
        confirmMove: false,
        settingsUpdatedAt: '2026-12-12T18:00:00.000Z',
      },
    });

    const resolution = resolvePreferencesConflict({
      localSettings: createDefaultSettings(),
      cloudProfile,
      meta: {
        localUpdatedAt: '2026-12-12T12:00:00.000Z',
        pendingUserId: 'user-1',
        pendingSettings: {
          ...createDefaultSettings(),
          soundEnabled: false,
        },
        lastSyncedAt: null,
      },
      userId: 'user-1',
    });

    assert.equal(resolution.source, 'cloud');
    assert.equal(resolution.needsCloudPush, false);
    assert.equal(resolution.resolvedSettings.boardTheme, 'emerald-classic');
  });
});

describe('analysisService — serialization, merge, deduplication, and offline queue', () => {
  it('serializes and maps saved analyses round-trip without losing variations', () => {
    const entry = makeSampleAnalysis('analysis-roundtrip', 'Ruy Lopez');
    const serialized = serializeAnalysisEntryForCloud('user-1', entry);
    assert.equal(serialized.ok, true);
    if (!serialized.ok) return;

    const row: SavedAnalysisRow = {
      id: 'uuid-1',
      ...serialized.payload,
      created_at: '2026-12-12T12:00:00.000Z',
      updated_at: '2026-12-12T12:00:00.000Z',
    };

    const mapped = mapSavedAnalysisRowToEntry(row);
    assert.ok(mapped);
    assert.equal(mapped.id, entry.id);
    assert.equal(mapped.title, 'Ruy Lopez');
    assert.equal(mapped.session.moves.length, 2);
  });

  it('merges divergent equal-timestamp copies safely and flushes queued ops', async () => {
    const storage = createMemoryStorage();
    const cloudEntry = makeSampleAnalysis('a1', 'Cloud Title');
    const divergentLocal: SavedAnalysisEntry = {
      ...cloudEntry,
      movesCount: 10,
      title: 'Local Variant',
    };

    const merged = mergeSavedAnalysesLists([cloudEntry], [], [divergentLocal]);
    assert.equal(merged.length, 2);
    assert.ok(merged.some((e) => e.id === 'a1-local-copy'));

    enqueueAnalysisOp(
      {
        type: 'upsert',
        userId: 'user-1',
        entryId: 'a2',
        entry: makeSampleAnalysis('a2', 'Queued Analysis'),
        queuedAt: '2026-12-12T13:00:00.000Z',
      },
      storage
    );
    enqueueAnalysisOp(
      {
        type: 'upsert',
        userId: 'user-2',
        entryId: 'b1',
        entry: makeSampleAnalysis('b1', 'Other User Analysis'),
        queuedAt: '2026-12-12T13:00:00.000Z',
      },
      storage
    );

    const {client, state} = createMockSupabase();
    const flushRes = await flushPendingAnalysisOps(client, 'user-1', storage);
    assert.equal(flushRes.remaining.length, 0);
    assert.equal(state.analyses.length, 1);
    assert.equal(state.analyses[0].client_sync_id, 'a2');

    // Other user's offline queue stays intact
    assert.equal(loadAnalysisSyncQueue('user-2', storage).length, 1);
    assert.ok(storage.getItem(ANALYSIS_SYNC_QUEUE_KEY));
  });
});

describe('puzzleService — cloud mapping and offline attempt queue', () => {
  it('maps cloud stats/attempts and flushes deduplicated queued attempts via RPC', async () => {
    const storage = createMemoryStorage();
    const puzzle = PUZZLE_DATASET[0];

    const attempt = createClientAttemptPayload({
      userId: 'user-1',
      puzzle,
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 18,
    });

    enqueuePendingPuzzleAttempt(attempt, storage);
    enqueuePendingPuzzleAttempt(attempt, storage); // duplicate attempt id
    assert.equal(loadPendingPuzzleAttempts('user-1', storage).length, 1);

    const {client, state} = createMockSupabase();
    const flushRes = await flushPendingPuzzleAttempts(client, 'user-1', storage);
    assert.equal(flushRes.flushedCount, 1);
    assert.equal(flushRes.remainingCount, 0);
    assert.equal(state.rpcCalls.length, 1);
    assert.equal(state.rpcCalls[0].fn, 'record_puzzle_attempt');

    const mapped = mapCloudPuzzleRowsToStats(state.puzzleStats, []);
    assert.equal(mapped.totalSolved, 1);
    assert.ok(mapped.solvedIds.includes(puzzle.id));
  });
});

describe('migrationService — disabled local-to-cloud transfer across devices and accounts', () => {
  it('never prompts or transfers browser local progress into user accounts while keeping local state untouched', async () => {
    const storage = createMemoryStorage();
    const localProfile = {
      ...createDefaultProfile(),
      displayName: 'Local Hero',
      username: 'local_hero',
    };
    savePlayerProfile(localProfile, Date.now(), storage);

    const customSettings: ChessiumSettings = {
      ...createDefaultSettings(),
      boardTheme: 'emerald-classic',
      confirmMove: true,
    };
    saveSettings(customSettings, Date.now(), storage);

    const localPuzzleStats: PuzzleStats = {
      totalSolved: 2,
      correctSolutions: 2,
      errors: 1,
      currentStreak: 2,
      bestStreak: 2,
      hintsUsed: 0,
      sessionPoints: 30,
      solvedIds: ['p1', 'p2'],
      recentHistory: [],
    };
    savePuzzleStats(localPuzzleStats, Date.now(), storage);

    const localAnalysis = makeSampleAnalysis('local-a1', 'Local Study');
    storage.setItem(ANALYSIS_SAVED_LIST_KEY, JSON.stringify([localAnalysis]));

    const promptCheck = shouldPromptLocalMigration('user-1', storage);
    assert.equal(promptCheck.shouldPrompt, false);

    const mock = createMockSupabase();
    const migrationRes = await runLocalToCloudMigration({
      client: mock.client,
      userId: 'user-1',
      cloudProfile: mock.state.profile,
      options: {
        applyLocalProfile: true,
        applyLocalSettings: true,
        uploadSavedAnalyses: true,
        uploadPuzzleStats: true,
      },
      storage,
    });

    assert.equal(migrationRes.ok, false);
    assert.equal(migrationRes.backupCreated, false);
    assert.equal(migrationRes.migratedAnalysesCount, 0);
    assert.equal(migrationRes.migratedPuzzleSolvedCount, 0);
    assert.equal(migrationRes.migratedPreferences, false);
    assert.equal(migrationRes.migratedProfile, false);
    assert.equal(mock.state.rpcCalls.length, 0);
    assert.equal(mock.state.analyses.length, 0);
    assert.equal(mock.state.profile.username, 'alex_chess');
    assert.equal(loadPuzzleStats(storage).totalSolved, 2);
    assert.ok(storage.getItem(SETTINGS_STORAGE_KEY));
    assert.ok(storage.getItem(PUZZLE_STATS_STORAGE_KEY));
    assert.ok(storage.getItem(PROFILE_STORAGE_KEY));
  });
});

describe('multi-account cloud cache and scoped local storage isolation', () => {
  it('keeps user-1, user-2, and guest isolated across preferences, analyses, puzzle stats, ratings, tournaments, and last-analysis sessions', () => {
    const storage = createMemoryStorage();

    // Seed guest settings/stats that must stay untouched
    const guestSettings: ChessiumSettings = {
      ...createDefaultSettings(),
      boardTheme: 'dark-graphite',
      confirmMove: true,
    };
    saveSettings(guestSettings, Date.now(), storage);

    const user1Settings: ChessiumSettings = {
      ...createDefaultSettings(),
      boardTheme: 'emerald-classic',
      soundEnabled: false,
    };
    saveCloudCachedSettings('user-1', user1Settings, storage);
    assert.equal(loadCloudCachedSettings('user-1', storage)?.soundEnabled, false);
    assert.equal(loadCloudCachedSettings('user-2', storage), null);
    assert.equal(loadSettings(storage).boardTheme, 'dark-graphite');
    assert.equal(loadSettings(storage).confirmMove, true);

    const user1Analysis = makeSampleAnalysis('u1-a1', 'User 1 Study');
    saveCloudAnalysesCache('user-1', [user1Analysis], storage);
    assert.equal(loadCloudAnalysesCache('user-1', storage).length, 1);
    assert.equal(loadCloudAnalysesCache('user-2', storage).length, 0);
    assert.equal(storage.getItem(ANALYSIS_SAVED_LIST_KEY), null);

    const user1PuzzleStats: PuzzleStats = {
      totalSolved: 5,
      correctSolutions: 5,
      errors: 1,
      currentStreak: 3,
      bestStreak: 4,
      hintsUsed: 1,
      sessionPoints: 95,
      solvedIds: ['p1', 'p2', 'p3', 'p4', 'p5'],
      recentHistory: [],
    };
    saveCloudPuzzleStatsCache('user-1', user1PuzzleStats, storage);
    assert.equal(loadCloudPuzzleStatsCache('user-1', storage)?.totalSolved, 5);
    assert.equal(loadCloudPuzzleStatsCache('user-2', storage), null);
    assert.equal(loadPuzzleStats(storage).totalSolved, 0);

    // Scoped ratingStorage isolation: guest vs user-1 vs user-2
    assert.notEqual(getRatingStorageKey('guest'), getRatingStorageKey('user:user-1'));
    assert.notEqual(getRatingStorageKey('user:user-1'), getRatingStorageKey('user:user-2'));
    const ratedRes = applyRatedGameResult(createEmptyRatingStore(), {
      gameId: 'g-1',
      pool: 'rapid',
      isRated: true,
      isCompleted: true,
      result: 'win',
      opponentId: 'opp-1',
      opponentUsername: 'Opponent',
      opponentRating: 1200,
      playedAt: '2026-12-13T00:00:00.000Z',
    });
    assert.equal(ratedRes.ok, true);
    if (ratedRes.ok) {
      saveRatingStore(ratedRes.state, Date.now(), storage, 'user:user-1');
    }
    assert.equal(loadRatingStore(storage, 'user:user-1').history.length, 1);
    assert.equal(loadRatingStore(storage, 'user:user-2').history.length, 0);
    assert.equal(loadRatingStore(storage, 'guest').history.length, 0);

    // Scoped tournamentStorage isolation: guest vs user-1 vs user-2
    assert.notEqual(getTournamentsStorageKey('guest'), getTournamentsStorageKey('user:user-1'));
    assert.notEqual(getTournamentsStorageKey('user:user-1'), getTournamentsStorageKey('user:user-2'));
    const trnRes = createLocalTournament(
      {
        name: 'User 1 Cup',
        description: 'Private scope test',
        format: 'round_robin',
        timeControlId: '10+0',
        maxParticipants: 4,
        allowRegistration: true,
      },
      'user-1',
      1700000000000,
      'trn-u1'
    );
    assert.equal(trnRes.ok, true);
    if (trnRes.ok) {
      saveTournaments([trnRes.tournament], Date.now(), storage, 'user:user-1');
    }
    assert.equal(loadTournaments(storage, 'user:user-1').length, 1);
    assert.equal(loadTournaments(storage, 'user:user-2').length, 0);
    assert.equal(loadTournaments(storage, 'guest').length, 0);

    // Scoped last analysis session isolation: guest vs user-1 vs user-2
    assert.notEqual(getLastAnalysisKey('guest'), getLastAnalysisKey('user:user-1'));
    assert.notEqual(getLastAnalysisKey('user:user-1'), getLastAnalysisKey('user:user-2'));
    const u1Session = createEmptyAnalysisState({
      source: 'fen',
      metadata: {
        white: 'User1',
        black: 'Opponent',
        result: '*',
        date: '2026-12-13',
        timeControl: '10+0',
        sourceLabel: 'FEN',
      },
    });
    saveLastAnalysisSession(u1Session, 'user:user-1', storage);
    assert.equal(loadLastAnalysisSession('user:user-1', storage)?.metadata.white, 'User1');
    assert.equal(loadLastAnalysisSession('user:user-2', storage), null);
    assert.equal(loadLastAnalysisSession('guest', storage), null);
  });
});

describe('offline / guest compatibility', () => {
  it('continues working cleanly with localStorage when cloud services are inactive', () => {
    const storage = createMemoryStorage();
    const s = {
      ...createDefaultSettings(),
      boardTheme: 'emerald-classic' as const,
    };
    assert.equal(saveSettings(s, Date.now(), storage), true);
    assert.equal(loadSettings(storage).boardTheme, 'emerald-classic');

    const p = {
      ...createDefaultProfile(),
      displayName: 'Guest GM',
    };
    assert.equal(savePlayerProfile(p, Date.now(), storage), true);
    assert.equal(loadPlayerProfile(storage).displayName, 'Guest GM');
  });
});

describe('Puzzle Statistics Sync — auth loading, scope isolation, reset queue safety, and retry streak parity', () => {
  it('never reads or writes guest stats or drafts while authStatus === loading or on mismatched scope transitions', () => {
    const storage = createMemoryStorage();
    const guestStats: PuzzleStats = {
      ...createEmptyPuzzleStats(),
      totalSolved: 3,
      correctSolutions: 3,
      currentStreak: 2,
      bestStreak: 2,
      solvedIds: ['pz-01', 'pz-02', 'pz-03'],
    };
    savePuzzleStats(guestStats, 1000, storage);

    const puzzle = PUZZLE_DATASET[0];
    const draftSession = submitPuzzlePlayerMove(createPuzzleSession(puzzle), {
      from: 'h5',
      to: 'h4',
    }).session;
    const guestDraft = createPuzzleAttemptDraft(draftSession, 12)!;
    saveGuestPuzzleDraft(guestDraft, storage);

    const rawGuestStatsBefore = storage.getItem(PUZZLE_STATS_STORAGE_KEY);
    const rawGuestDraftBefore = storage.getItem(PUZZLE_DRAFT_STORAGE_KEY);

    // During authStatus === 'loading', state starts empty and writes are blocked
    const loadingScope = getPuzzleScopeKey('loading', null);
    assert.equal(loadingScope, 'loading');
    const loadingState = loadInitialScopedPuzzleState(loadingScope, storage);
    assert.equal(loadingState.stats.totalSolved, 0);
    assert.equal(loadingState.draft, null);

    assert.equal(
      persistScopedPuzzleStats(
        loadingScope,
        loadingScope,
        createEmptyPuzzleStats(),
        storage
      ),
      false
    );
    assert.equal(
      persistScopedPuzzleDraft(loadingScope, loadingScope, guestDraft, storage),
      false
    );

    // Mismatched scope transition (e.g. user-1 stats during sign-out render before scope settles to guest) is blocked
    const user1Stats: PuzzleStats = {
      ...createEmptyPuzzleStats(),
      totalSolved: 9,
      solvedIds: ['pz-01'],
    };
    assert.equal(
      persistScopedPuzzleStats('user:user-1', 'guest', user1Stats, storage),
      false
    );
    assert.equal(
      persistScopedPuzzleStats('guest', 'user:user-1', guestStats, storage),
      false
    );
    assert.equal(
      persistScopedPuzzleDraft('user:user-1', 'guest', guestDraft, storage),
      false
    );

    // Guest data stayed 100% untouched
    assert.equal(storage.getItem(PUZZLE_STATS_STORAGE_KEY), rawGuestStatsBefore);
    assert.equal(storage.getItem(PUZZLE_DRAFT_STORAGE_KEY), rawGuestDraftBefore);
  });

  it('isolates stats, drafts, and queues across guest, user-1, and user-2 on account switches', () => {
    const storage = createMemoryStorage();

    // Seed guest
    savePuzzleStats(
      {...createEmptyPuzzleStats(), totalSolved: 1, solvedIds: ['pz-01']},
      1000,
      storage
    );
    const pz2 = PUZZLE_DATASET[1];
    const guestSession = submitPuzzlePlayerMove(createPuzzleSession(pz2), {
      from: 'e1',
      to: 'e2',
    }).session;
    saveGuestPuzzleDraft(createPuzzleAttemptDraft(guestSession, 5)!, storage);

    // Seed user-1
    saveCloudPuzzleStatsCache(
      'user-1',
      {...createEmptyPuzzleStats(), totalSolved: 4, solvedIds: ['pz-01', 'pz-02', 'pz-03', 'pz-04']},
      storage
    );
    const pz5 = PUZZLE_DATASET[4];
    const u1Session = advancePuzzleHint(createPuzzleSession(pz5)).session;
    saveCloudPuzzleDraft('user-1', createPuzzleAttemptDraft(u1Session, 19)!, storage);

    // Transition loading -> user-1 -> user-2 -> guest
    const u1State = loadInitialScopedPuzzleState(
      getPuzzleScopeKey('authenticated', 'user-1'),
      storage
    );
    assert.equal(u1State.stats.totalSolved, 4);
    assert.equal(u1State.draft?.puzzleId, pz5.id);
    assert.equal(u1State.draft?.hintsUsed, 1);

    const u2State = loadInitialScopedPuzzleState(
      getPuzzleScopeKey('authenticated', 'user-2'),
      storage
    );
    assert.equal(u2State.stats.totalSolved, 0);
    assert.equal(u2State.draft, null);

    const guestState = loadInitialScopedPuzzleState(
      getPuzzleScopeKey('unauthenticated', null),
      storage
    );
    assert.equal(guestState.stats.totalSolved, 1);
    assert.equal(guestState.draft?.puzzleId, pz2.id);
    assert.equal(guestState.draft?.wrongMoves, 1);

    // Clearing user-1 draft leaves user-2 and guest untouched
    clearCloudPuzzleDraft('user-1', storage);
    assert.equal(loadCloudPuzzleDraft('user-1', storage), null);
    assert.equal(loadGuestPuzzleDraft(storage)?.puzzleId, pz2.id);
    assert.ok(storage.getItem(CLOUD_PUZZLES_DRAFT_KEY));
  });

  it('clears user pending queue, draft, and cache ONLY after confirmed reset and preserves other users and guest data', async () => {
    const storage = createMemoryStorage();
    const guestStats = {
      ...createEmptyPuzzleStats(),
      totalSolved: 2,
      solvedIds: ['pz-01', 'pz-02'],
    };
    savePuzzleStats(guestStats, 1000, storage);

    const u1Attempt = createClientAttemptPayload({
      userId: 'user-1',
      puzzle: PUZZLE_DATASET[0],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 12,
    });
    const u2Attempt = createClientAttemptPayload({
      userId: 'user-2',
      puzzle: PUZZLE_DATASET[1],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 15,
    });
    enqueuePendingPuzzleAttempt(u1Attempt, storage);
    enqueuePendingPuzzleAttempt(u2Attempt, storage);

    saveCloudPuzzleStatsCache(
      'user-1',
      {...createEmptyPuzzleStats(), totalSolved: 1, solvedIds: ['pz-01']},
      storage
    );
    saveCloudPuzzleDraft(
      'user-1',
      createPuzzleAttemptDraft(
        advancePuzzleHint(createPuzzleSession(PUZZLE_DATASET[2])).session,
        8
      )!,
      storage
    );

    // 1) Failed reset must NOT clear queue, draft, or cache
    const failingClient = createMockSupabase({
      failOnRpc: 'reset_own_puzzle_stats',
    }).client;
    const failRes = await resetCloudPuzzleStats(failingClient, 'user-1', storage);
    assert.equal(failRes.ok, false);
    assert.equal(loadPendingPuzzleAttempts('user-1', storage).length, 1);
    assert.equal(loadCloudPuzzleStatsCache('user-1', storage)?.totalSolved, 1);
    assert.ok(loadCloudPuzzleDraft('user-1', storage));

    // 2) Confirmed reset clears ONLY user-1 data, preserving user-2 queue and guest stats
    const okMock = createMockSupabase({
      puzzleStats: {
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
        active_draft: null,
        last_reset_at: null,
        updated_at: '2026-12-13T00:00:00.000Z',
      },
    });
    const okRes = await resetCloudPuzzleStats(okMock.client, 'user-1', storage);
    assert.equal(okRes.ok, true);
    if (!okRes.ok) return;
    assert.equal(okRes.stats.totalSolved, 0);
    assert.equal(loadPendingPuzzleAttempts('user-1', storage).length, 0);
    assert.equal(loadPendingPuzzleAttempts('user-2', storage).length, 1);
    assert.equal(loadCloudPuzzleDraft('user-1', storage), null);
    assert.equal(loadCloudPuzzleStatsCache('user-1', storage)?.totalSolved, 0);
    assert.equal(loadPuzzleStats(storage).totalSolved, 2);

    // Re-flushing user-1 after reset has 0 items and never resurrects old stats
    const flushAfter = await flushPendingPuzzleAttempts(
      okMock.client,
      'user-1',
      storage
    );
    assert.equal(flushAfter.flushedCount, 0);
    assert.equal(okMock.state.puzzleStats?.solved_count, 0);
  });

  it('aborts in-flight queue flush when reset happens concurrently and retries failed queue items without losing new items', async () => {
    const storage = createMemoryStorage();
    const a1 = createClientAttemptPayload({
      userId: 'user-1',
      puzzle: PUZZLE_DATASET[0],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 10,
      completedAt: '2026-12-13T01:00:00.000Z',
    });
    const a2 = createClientAttemptPayload({
      userId: 'user-1',
      puzzle: PUZZLE_DATASET[1],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 11,
      completedAt: '2026-12-13T01:01:00.000Z',
    });
    enqueuePendingPuzzleAttempt(a1, storage);
    enqueuePendingPuzzleAttempt(a2, storage);

    // Simulate user clicking reset while a1 is in-flight during flush
    let resetTriggered = false;
    const raceMock = createMockSupabase({
      onBeforeRpc: async (fnName) => {
        if (fnName === 'record_puzzle_attempt' && !resetTriggered) {
          resetTriggered = true;
          clearPendingPuzzleAttemptsForUser('user-1', storage);
        }
      },
    });

    const abortedFlush = await flushPendingPuzzleAttempts(
      raceMock.client,
      'user-1',
      storage
    );
    assert.equal(abortedFlush.abortedByReset, true);
    assert.equal(abortedFlush.remainingCount, 0);
    // Must stop before sending a2 and must not resurrect a1/a2 into storage
    assert.equal(raceMock.state.rpcCalls.length, 1);
    assert.equal(loadPendingPuzzleAttempts('user-1', storage).length, 0);

    // Retry queue behavior: a1 fails, a2 succeeds, and a3 enqueued mid-flush is preserved
    const storage2 = createMemoryStorage();
    enqueuePendingPuzzleAttempt(a1, storage2);
    enqueuePendingPuzzleAttempt(a2, storage2);
    const a3 = createClientAttemptPayload({
      userId: 'user-1',
      puzzle: PUZZLE_DATASET[2],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 9,
      completedAt: '2026-12-13T01:02:00.000Z',
    });

    let enqueuedMidFlush = false;
    const retryMock = createMockSupabase({
      shouldFailRpc: (_fn, args) => args.p_client_attempt_id === a1.clientAttemptId,
      onBeforeRpc: (_fn, args) => {
        if (
          !enqueuedMidFlush &&
          args.p_client_attempt_id === a2.clientAttemptId
        ) {
          enqueuedMidFlush = true;
          enqueuePendingPuzzleAttempt(a3, storage2);
        }
      },
    });

    const partialFlush = await flushPendingPuzzleAttempts(
      retryMock.client,
      'user-1',
      storage2
    );
    assert.equal(partialFlush.flushedCount, 1); // a2 succeeded
    assert.equal(partialFlush.remainingCount, 2); // a1 failed + a3 newly enqueued
    const remainingIds = loadPendingPuzzleAttempts('user-1', storage2).map(
      (x) => x.clientAttemptId
    );
    assert.deepEqual(remainingIds, [a1.clientAttemptId, a3.clientAttemptId]);

    // Second retry succeeds for both a1 and a3
    retryMock.state.shouldFailRpc = undefined;
    const secondFlush = await flushPendingPuzzleAttempts(
      retryMock.client,
      'user-1',
      storage2
    );
    assert.equal(secondFlush.flushedCount, 2);
    assert.equal(secondFlush.remainingCount, 0);
    assert.equal(storage2.getItem(CLOUD_PUZZLES_CACHE_KEY), null);
    assert.ok(storage2.getItem(PUZZLE_SYNC_QUEUE_KEY));
  });

  it('keeps client and server currentStreak & bestStreak identical after error before Retry and clean solve after Retry', async () => {
    const mock = createMockSupabase({
      puzzleStats: {
        user_id: 'user-1',
        solved_count: 3,
        correct_solutions: 3,
        attempted_count: 3,
        errors_count: 0,
        current_streak: 3,
        best_streak: 4,
        hints_used: 0,
        session_points: 60,
        solved_ids: ['pz-01', 'pz-02', 'pz-03'],
        active_draft: null,
        last_reset_at: null,
        updated_at: '2026-12-13T00:00:00.000Z',
      },
    });

    const puzzle = PUZZLE_DATASET.find((p) => p.id === 'pz-07')!;
    let session = createPuzzleSession(puzzle);

    // 1. Error + hint before Retry
    session = advancePuzzleHint(session).session;
    session = submitPuzzlePlayerMove(session, {from: 'c6', to: 'a8'}).session;
    // 2. Unfinished Retry
    session = retryPuzzle(session);
    // 3. Clean solve after Retry
    session = submitPuzzlePlayerMove(session, {from: 'c6', to: 'e8'}).session;
    session = applyPendingOpponentMove(session);
    const solvedRes = submitPuzzlePlayerMove(session, {from: 'e1', to: 'e8'});
    assert.equal(solvedRes.outcome, 'solved');

    const localBefore = mapCloudPuzzleRowsToStats(mock.state.puzzleStats, []);
    const localAfter = commitPuzzleAttemptToStats(
      localBefore,
      puzzle,
      'solved',
      solvedRes.session.attempts,
      solvedRes.session.wrongMoves,
      solvedRes.session.hintsUsed,
      solvedRes.session.pointsAwarded ?? 0
    );

    const payload = createClientAttemptPayload({
      userId: 'user-1',
      puzzle,
      outcome: 'solved',
      attemptsCount: solvedRes.session.attempts,
      wrongMovesCount: solvedRes.session.wrongMoves,
      hintsUsed: solvedRes.session.hintsUsed,
      timeSpentSeconds: 20,
    });
    const rpcRes = await recordCloudPuzzleAttempt(mock.client, payload);
    assert.equal(rpcRes.ok, true);
    if (!rpcRes.ok) return;

    const serverAfter = mapCloudPuzzleRowsToStats(rpcRes.statsRow, []);
    // Both client and server set currentStreak = 1 (not 4!) and preserve bestStreak = 4
    assert.equal(localAfter.currentStreak, 1);
    assert.equal(serverAfter.currentStreak, 1);
    assert.equal(localAfter.bestStreak, 4);
    assert.equal(serverAfter.bestStreak, 4);
    assert.equal(localAfter.errors, serverAfter.errors);
    assert.equal(localAfter.hintsUsed, serverAfter.hintsUsed);
    assert.equal(localAfter.sessionPoints, serverAfter.sessionPoints);
  });

  it('syncs unfinished active_draft across devices without creating puzzle_attempts rows and clears it on solve', async () => {
    const puzzle = PUZZLE_DATASET.find((p) => p.id === 'pz-07')!;
    let session = createPuzzleSession(puzzle);
    session = advancePuzzleHint(session).session;
    session = submitPuzzlePlayerMove(session, {from: 'c6', to: 'a8'}).session;

    const draft = createPuzzleAttemptDraft(
      session,
      24,
      '2026-12-13T01:00:00.000Z'
    )!;
    const mock = createMockSupabase();

    // Device A saves unfinished draft to cloud
    const saveRes = await saveCloudActivePuzzleDraft(mock.client, draft);
    assert.equal(saveRes.ok, true);
    assert.equal(mock.state.puzzleAttempts.length, 0);
    assert.equal(mock.state.puzzleStats?.attempted_count, 0);

    // Device B (fresh browser, empty storage) fetches cloud state and resolves draft
    const deviceBState = await fetchCloudPuzzleState(mock.client, 'user-1');
    assert.equal(deviceBState.ok, true);
    if (!deviceBState.ok) return;
    assert.equal(deviceBState.activeDraft?.puzzleId, 'pz-07');
    assert.equal(deviceBState.activeDraft?.wrongMoves, 1);
    assert.equal(deviceBState.activeDraft?.hintsUsed, 1);
    assert.equal(deviceBState.activeDraft?.elapsedSeconds, 24);

    // Completing the puzzle atomically clears active_draft on the server
    const attemptPayload = createClientAttemptPayload({
      userId: 'user-1',
      puzzle,
      outcome: 'solved',
      attemptsCount: 2,
      wrongMovesCount: 1,
      hintsUsed: 1,
      timeSpentSeconds: 35,
      completedAt: '2026-12-13T01:01:00.000Z',
    });
    const commitRes = await recordCloudPuzzleAttempt(mock.client, attemptPayload);
    assert.equal(commitRes.ok, true);
    assert.equal(mock.state.puzzleStats?.active_draft, null);

    // Device C with a stale older local draft discards it when cloud shows newer completion
    const staleLocalDraft = createPuzzleAttemptDraft(
      session,
      10,
      '2026-12-13T00:59:00.000Z'
    )!;
    const afterState = await fetchCloudPuzzleState(mock.client, 'user-1');
    assert.equal(afterState.ok, true);
    if (!afterState.ok) return;
    const resolution = resolveCloudAndLocalDraft({
      localDraft: staleLocalDraft,
      cloudDraft: afterState.activeDraft,
      lastResetAt: afterState.lastResetAt,
      recentAttempts: afterState.recentAttempts,
      cloudUpdatedAt: afterState.cloudUpdatedAt,
      hasActiveDraftColumn: afterState.hasActiveDraftColumn,
    });
    assert.equal(resolution.resolvedDraft, null);
    assert.equal(resolution.shouldClearLocal, true);
  });

  it('blocks cross-device pre-reset offline queue replay and stale drafts using server last_reset_at', async () => {
    const mock = createMockSupabase();
    const deviceBStorage = createMemoryStorage();

    // Device B solves offline at T1 and queues the attempt + saves an old draft
    const oldAttempt = createClientAttemptPayload({
      userId: 'user-1',
      puzzle: PUZZLE_DATASET[0],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 14,
      completedAt: '2026-12-13T01:00:00.000Z',
    });
    enqueuePendingPuzzleAttempt(oldAttempt, deviceBStorage);
    const oldDraft = createPuzzleAttemptDraft(
      advancePuzzleHint(createPuzzleSession(PUZZLE_DATASET[1])).session,
      12,
      '2026-12-13T01:00:30.000Z'
    )!;
    saveCloudPuzzleDraft('user-1', oldDraft, deviceBStorage);

    // Device A resets stats at T2 > T1
    const resetRes = await resetCloudPuzzleStats(mock.client, 'user-1');
    assert.equal(resetRes.ok, true);
    const resetTimestamp = mock.state.puzzleStats?.last_reset_at;
    assert.ok(resetTimestamp);
    const afterResetMs = Date.parse(resetTimestamp!) + 60_000;

    // Even if a pre-reset attempt were sent directly to RPC, server ignores it
    const directOldAttempt = {
      ...oldAttempt,
      completedAt: new Date(Date.parse(resetTimestamp!) - 10_000).toISOString(),
    };
    const directRes = await recordCloudPuzzleAttempt(mock.client, directOldAttempt);
    assert.equal(directRes.ok, true);
    assert.equal(mock.state.puzzleStats?.solved_count, 0);
    assert.equal(mock.state.puzzleAttempts.length, 0);

    // Re-seed queue with pre-reset timestamp relative to resetTimestamp
    const deviceBStorage2 = createMemoryStorage();
    enqueuePendingPuzzleAttempt(directOldAttempt, deviceBStorage2);
    saveCloudPuzzleDraft(
      'user-1',
      {
        ...oldDraft,
        updatedAt: new Date(Date.parse(resetTimestamp!) - 5_000).toISOString(),
      },
      deviceBStorage2
    );
    // Also enqueue a genuinely new post-reset attempt at T3 > T2
    const postResetAttempt = createClientAttemptPayload({
      userId: 'user-1',
      puzzle: PUZZLE_DATASET[2],
      outcome: 'solved',
      attemptsCount: 1,
      wrongMovesCount: 0,
      hintsUsed: 0,
      timeSpentSeconds: 9,
      completedAt: new Date(afterResetMs).toISOString(),
    });
    enqueuePendingPuzzleAttempt(postResetAttempt, deviceBStorage2);

    const flushRes = await flushPendingPuzzleAttempts(
      mock.client,
      'user-1',
      deviceBStorage2
    );
    assert.equal(flushRes.droppedPreResetCount, 1);
    assert.equal(flushRes.flushedCount, 1);
    assert.equal(flushRes.remainingCount, 0);
    assert.equal(mock.state.puzzleStats?.solved_count, 1);
    assert.deepEqual(mock.state.puzzleStats?.solved_ids, [PUZZLE_DATASET[2].id]);
    assert.equal(loadCloudPuzzleDraft('user-1', deviceBStorage2), null);
  });
});
