import assert from 'node:assert/strict';
import test from 'node:test';
import type {SupabaseClient} from '@supabase/supabase-js';
import {
  TIME_CONTROL_PRESETS,
  createCustomTimeControl,
  createEmptyRatingStore,
  type StorageLike,
} from '../../chess';
import type {Database} from './database.types';
import {
  enqueuePendingRatedGame,
  fetchCloudRatingState,
  fetchGlobalLeaderboard,
  isValidUuid,
  loadCloudRatingCache,
  loadPendingRatedGames,
  recordOnlineRatedGame,
  resolveRatingPoolFromTimeControl,
} from './ratingService';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('isValidUuid validates standard UUID strings and rejects guest IDs', () => {
  assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidUuid('guest-550e8400-e29b-41d4-a716-446655440000'), false);
  assert.equal(isValidUuid('waiting-opponent'), false);
  assert.equal(isValidUuid(null), false);
});

test('resolveRatingPoolFromTimeControl maps presets and custom controls accurately', () => {
  assert.equal(resolveRatingPoolFromTimeControl(TIME_CONTROL_PRESETS[0]), 'bullet');
  assert.equal(resolveRatingPoolFromTimeControl(TIME_CONTROL_PRESETS[2]), 'blitz');
  assert.equal(resolveRatingPoolFromTimeControl(TIME_CONTROL_PRESETS[5]), 'rapid');
  assert.equal(resolveRatingPoolFromTimeControl(TIME_CONTROL_PRESETS[7]), 'classical');

  const customRapid = createCustomTimeControl(10, 5);
  assert.equal(customRapid.ok, true);
  if (customRapid.ok) {
    assert.equal(resolveRatingPoolFromTimeControl(customRapid.config), 'rapid');
  }

  const customBullet = createCustomTimeControl(1, 1);
  assert.equal(customBullet.ok, true);
  if (customBullet.ok) {
    assert.equal(resolveRatingPoolFromTimeControl(customBullet.config), 'bullet');
  }
});

test('recordOnlineRatedGame updates cache idempotently and clears queue', async () => {
  const storage = createMemoryStorage();
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const oppId = '660e8400-e29b-41d4-a716-446655440001';

  enqueuePendingRatedGame(
    {
      userId,
      gameId: 'ROOM1:2026-12-13T10:00:00.000Z',
      pool: 'rapid',
      result: 'win',
      opponentId: oppId,
      opponentUsername: 'Opponent',
      opponentRating: 1200,
      movesCount: 24,
      playedAt: '2026-12-13T10:05:00.000Z',
    },
    storage
  );
  assert.equal(loadPendingRatedGames(userId, storage).length, 1);

  const mockClient = {
    rpc: async () => ({
      data: {
        already_recorded: false,
        profile: {
          user_id: userId,
          pool: 'rapid',
          current_rating: 1216,
          initial_rating: 1200,
          peak_rating: 1216,
          wins: 1,
          draws: 0,
          losses: 0,
          games_played: 1,
          current_win_streak: 1,
          best_win_streak: 1,
          last_updated_at: '2026-12-13T10:05:00.000Z',
        },
        history_entry: {
          id: '770e8400-e29b-41d4-a716-446655440002',
          user_id: userId,
          game_id: 'ROOM1:2026-12-13T10:00:00.000Z',
          pool: 'rapid',
          played_at: '2026-12-13T10:05:00.000Z',
          rating_before: 1200,
          rating_after: 1216,
          delta: 16,
          result: 'win',
          opponent_id: oppId,
          opponent_username: 'Opponent',
          opponent_rating: 1200,
        },
      },
      error: null,
    }),
  } as unknown as SupabaseClient<Database>;

  const res = await recordOnlineRatedGame(
    mockClient,
    userId,
    {
      gameId: 'ROOM1:2026-12-13T10:00:00.000Z',
      pool: 'rapid',
      result: 'win',
      opponentId: oppId,
      opponentUsername: 'Opponent',
      opponentRating: 1200,
      movesCount: 24,
      playedAt: '2026-12-13T10:05:00.000Z',
    },
    storage
  );

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.currentRating, 1216);
    assert.equal(res.entry.delta, 16);
  }
  assert.equal(loadPendingRatedGames(userId, storage).length, 0);

  const cached = loadCloudRatingCache(userId, storage) ?? createEmptyRatingStore();
  assert.equal(cached.profiles.rapid?.currentRating, 1216);
  assert.equal(cached.history.length, 1);
  assert.equal(cached.processedGameIds.includes('ROOM1:2026-12-13T10:00:00.000Z'), true);
});

test('fetchGlobalLeaderboard maps ranks, winRates, and currentUser flag', async () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const mockClient = {
    rpc: async () => ({
      data: [
        {
          player_id: '11111111-1111-4111-8111-111111111111',
          username: 'grandmaster',
          display_name: 'GM Ali',
          avatar_url: null,
          pool: 'blitz',
          current_rating: 1540,
          peak_rating: 1560,
          wins: 8,
          draws: 1,
          losses: 1,
          games_played: 10,
          total_count: 12,
        },
        {
          player_id: userId,
          username: 'mafrat',
          display_name: 'Mafrat',
          avatar_url: '/avatar.png',
          pool: 'blitz',
          current_rating: 1232,
          peak_rating: 1232,
          wins: 2,
          draws: 0,
          losses: 1,
          games_played: 3,
          total_count: 12,
        },
      ],
      error: null,
    }),
  } as unknown as SupabaseClient<Database>;

  const res = await fetchGlobalLeaderboard(mockClient, 'blitz', 1, 10, userId);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.totalCount, 12);
    assert.equal(res.totalPages, 2);
    assert.equal(res.rows[0].rank, 1);
    assert.equal(res.rows[0].username, 'GM Ali');
    assert.equal(res.rows[0].winRate, 80);
    assert.equal(res.rows[0].isCurrentUser, false);
    assert.equal(res.rows[1].rank, 2);
    assert.equal(res.rows[1].isCurrentUser, true);
    assert.equal(res.rows[1].winRate, 67);
  }
});

test('fetchCloudRatingState returns empty store cleanly when user has no ratings yet', async () => {
  const storage = createMemoryStorage();
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => ({data: [], error: null}),
          }),
          then: (resolve: (val: {data: unknown[]; error: null}) => void) =>
            resolve({data: [], error: null}),
        }),
      }),
    }),
  } as unknown as SupabaseClient<Database>;

  const res = await fetchCloudRatingState(mockClient, userId, storage);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.state.history.length, 0);
    assert.deepEqual(res.state.profiles, {});
  }
});

test('fetchCloudRatingState reconstructs missing player_ratings profile from rating_history', async () => {
  const storage = createMemoryStorage();
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const mockClient = {
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === 'rating_history'
            ? {
                order: () => ({
                  limit: async () => ({
                    data: [
                      {
                        id: 'rh-1',
                        user_id: userId,
                        game_id: 'ROOM9:2026-12-13T10:00:00.000Z',
                        pool: 'blitz',
                        played_at: '2026-12-13T10:05:00.000Z',
                        rating_before: 1200,
                        rating_after: 1216,
                        delta: 16,
                        result: 'win',
                        opponent_id: '660e8400-e29b-41d4-a716-446655440001',
                        opponent_username: 'Opponent',
                        opponent_rating: 1200,
                      },
                    ],
                    error: null,
                  }),
                }),
              }
            : {
                then: (resolve: (val: {data: unknown[]; error: null}) => void) =>
                  resolve({data: [], error: null}),
              },
      }),
    }),
  } as unknown as SupabaseClient<Database>;

  const res = await fetchCloudRatingState(mockClient, userId, storage);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.state.profiles.blitz?.currentRating, 1216);
    assert.equal(res.state.profiles.blitz?.wins, 1);
    assert.equal(res.state.profiles.blitz?.gamesPlayed, 1);
    assert.equal(res.state.history.length, 1);
  }
});
