import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import type {SupabaseClient} from '@supabase/supabase-js';
import {
  ANALYSIS_SAVED_LIST_KEY,
  PROFILE_STORAGE_KEY,
  PUZZLE_DATASET,
  PUZZLE_STATS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  type ChessiumSettings,
  type PuzzleStats,
  type SavedAnalysisEntry,
  type StorageLike,
  createDefaultProfile,
  createDefaultSettings,
  createEmptyAnalysisState,
  loadPlayerProfile,
  loadPuzzleStats,
  loadSettings,
  savePlayerProfile,
  savePuzzleStats,
  saveSettings,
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
  MIGRATION_BACKUP_STORAGE_KEY,
  detectMigratableLocalData,
  loadMigrationBackup,
  loadMigrationStore,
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
  createClientAttemptPayload,
  enqueuePendingPuzzleAttempt,
  flushPendingPuzzleAttempts,
  loadCloudPuzzleStatsCache,
  loadPendingPuzzleAttempts,
  mapCloudPuzzleRowsToStats,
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

      throw new Error(`Unexpected mock table: ${table}`);
    },
    async rpc(fnName: string, args: Record<string, unknown> = {}) {
      state.rpcCalls.push({fn: fnName, args});
      if (state.failOnRpc === fnName) {
        return {data: null, error: {message: 'Failed to fetch'}};
      }
      if (fnName === 'record_puzzle_attempt') {
        const nextRow: PuzzleStatsRow = {
          user_id: state.profile.id,
          solved_count: (state.puzzleStats?.solved_count ?? 0) + 1,
          correct_solutions: (state.puzzleStats?.correct_solutions ?? 0) + 1,
          attempted_count: (state.puzzleStats?.attempted_count ?? 0) + 1,
          errors_count: state.puzzleStats?.errors_count ?? 0,
          current_streak: (state.puzzleStats?.current_streak ?? 0) + 1,
          best_streak: Math.max(
            state.puzzleStats?.best_streak ?? 0,
            (state.puzzleStats?.current_streak ?? 0) + 1
          ),
          hints_used: state.puzzleStats?.hints_used ?? 0,
          session_points: (state.puzzleStats?.session_points ?? 0) + 15,
          solved_ids: [
            ...new Set([
              ...(state.puzzleStats?.solved_ids ?? []),
              String(args.p_puzzle_id),
            ]),
          ],
          updated_at: '2026-12-12T15:00:00.000Z',
        };
        state.puzzleStats = nextRow;
        return {data: nextRow, error: null};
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

describe('migrationService — backup, idempotency, failure recovery, and cross-account isolation', () => {
  it('creates backup before upload, preserves local data, supports idempotency, and blocks second-account auto-claim', async () => {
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

    const detected = detectMigratableLocalData(storage);
    assert.equal(detected.hasAnyMigratableData, true);
    assert.equal(detected.hasCustomProfile, true);
    assert.equal(detected.hasCustomSettings, true);
    assert.equal(detected.hasPuzzleStats, true);
    assert.equal(detected.savedAnalysesCount, 1);

    // Simulate RPC failure during first attempt
    const failingMock = createMockSupabase({
      failOnRpc: 'migrate_local_puzzle_stats',
    });

    const failedRes = await runLocalToCloudMigration({
      client: failingMock.client,
      userId: 'user-1',
      cloudProfile: failingMock.state.profile,
      options: {
        applyLocalProfile: false,
        applyLocalSettings: true,
        uploadSavedAnalyses: true,
        uploadPuzzleStats: true,
      },
      storage,
    });

    assert.equal(failedRes.ok, false);
    assert.equal(failedRes.backupCreated, true);
    assert.ok(loadMigrationBackup(storage));
    assert.ok(storage.getItem(MIGRATION_BACKUP_STORAGE_KEY));
    assert.equal(loadMigrationStore(storage).accounts['user-1'].status, 'failed');
    // Original local data remains untouched
    assert.equal(loadPuzzleStats(storage).totalSolved, 2);

    // Retry cleanly without RPC failure
    const retryMock = createMockSupabase({
      analyses: failingMock.state.analyses,
      profile: failingMock.state.profile,
    });

    const retryRes = await runLocalToCloudMigration({
      client: retryMock.client,
      userId: 'user-1',
      cloudProfile: retryMock.state.profile,
      options: {
        applyLocalProfile: false,
        applyLocalSettings: true,
        uploadSavedAnalyses: true,
        uploadPuzzleStats: true,
      },
      storage,
    });

    assert.equal(retryRes.ok, true);
    assert.equal(retryRes.alreadyMigrated, false);
    assert.equal(retryRes.migratedAnalysesCount, 1);
    assert.equal(retryRes.migratedPuzzleSolvedCount, 2);
    // Cloud profile identity was NOT blindly overwritten because applyLocalProfile was false
    assert.equal(retryMock.state.profile.username, 'alex_chess');
    // Original local keys still exist
    assert.ok(storage.getItem(SETTINGS_STORAGE_KEY));
    assert.ok(storage.getItem(PUZZLE_STATS_STORAGE_KEY));
    assert.ok(storage.getItem(PROFILE_STORAGE_KEY));

    // Re-running migration for same user is idempotent
    const secondRun = await runLocalToCloudMigration({
      client: retryMock.client,
      userId: 'user-1',
      cloudProfile: retryMock.state.profile,
      storage,
    });
    assert.equal(secondRun.ok, true);
    assert.equal(secondRun.alreadyMigrated, true);

    // Second account on same browser cannot auto-claim user-1's guest data
    const secondAccountPrompt = shouldPromptLocalMigration('user-2', storage);
    assert.equal(secondAccountPrompt.shouldPrompt, false);
    assert.equal(secondAccountPrompt.claimedByOtherAccount, true);

    const secondAccountRun = await runLocalToCloudMigration({
      client: retryMock.client,
      userId: 'user-2',
      cloudProfile: makeProfileRow({id: 'user-2', username: 'user_two'}),
      storage,
    });
    assert.equal(secondAccountRun.ok, false);
    assert.ok(secondAccountRun.error);
  });
});

describe('multi-account cloud cache isolation', () => {
  it('keeps user-1, user-2, and guest localStorage isolated across preferences, analyses, and puzzle stats', () => {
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
