import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RATING_CONFIG,
  applyRatedGameResult,
  buildLeaderboardRows,
  buildLocalLeaderboardEntries,
  calculateEloDelta,
  calculateExpectedScore,
  calculateNewRating,
  computePoolStatsSummary,
  createEmptyRatingStore,
  filterHistoryByPoolAndPeriod,
} from './ratingLogic';
import {
  RATING_STORAGE_KEY,
  clearRatingStore,
  loadRatingStore,
  saveRatingStore,
} from './ratingStorage';
import {StorageLike} from './localGameStorage';
import {CompletedRatedGameInput, LeaderboardEntryInput} from './ratingTypes';

function createMemoryStorage(): StorageLike & {dump: () => Record<string, string>} {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function makeGame(
  overrides: Partial<CompletedRatedGameInput> = {}
): CompletedRatedGameInput {
  return {
    gameId: 'game-1',
    pool: 'rapid',
    isCompleted: true,
    isRated: true,
    opponentId: 'opp-1',
    opponentUsername: 'OpponentA',
    opponentRating: 1200,
    result: 'win',
    playedAt: '2026-12-10T12:00:00.000Z',
    ...overrides,
  };
}

describe('ratingLogic — Elo & validation', () => {
  it('1. calculates expected Elo score accurately', () => {
    assert.equal(calculateExpectedScore(1200, 1200), 0.5);

    const higher = calculateExpectedScore(1400, 1200);
    const lower = calculateExpectedScore(1200, 1400);
    assert.ok(higher > 0.75 && higher < 0.77, `Expected ~0.76, got ${higher}`);
    assert.ok(lower > 0.23 && lower < 0.25, `Expected ~0.24, got ${lower}`);
    assert.ok(Math.abs(higher + lower - 1) < 1e-12);
  });

  it('2. calculates rating change for a win', () => {
    const res = calculateNewRating(1200, 1200, 'win');
    assert.equal(res.delta, 16);
    assert.equal(res.ratingAfter, 1216);
  });

  it('3. calculates rating change for a loss', () => {
    const res = calculateNewRating(1200, 1200, 'loss');
    assert.equal(res.delta, -16);
    assert.equal(res.ratingAfter, 1184);
  });

  it('4. calculates rating change for a draw', () => {
    const equalDraw = calculateNewRating(1200, 1200, 'draw');
    assert.equal(equalDraw.delta, 0);
    assert.equal(equalDraw.ratingAfter, 1200);

    const underdogDraw = calculateNewRating(1200, 1400, 'draw');
    assert.ok(underdogDraw.delta > 0);
    assert.equal(underdogDraw.ratingAfter, 1200 + underdogDraw.delta);
  });

  it('5. handles large rating differences correctly', () => {
    const favoriteWin = calculateNewRating(2000, 1200, 'win');
    const upsetWin = calculateNewRating(1200, 2000, 'win');
    assert.ok(favoriteWin.delta >= 0 && favoriteWin.delta <= 2);
    assert.ok(upsetWin.delta >= 30 && upsetWin.delta <= 32);
  });

  it('6. rounds Elo delta and final rating to integers', () => {
    const delta = calculateEloDelta(1235, 1317, 1, DEFAULT_RATING_CONFIG);
    assert.equal(Number.isInteger(delta), true);

    const res = calculateNewRating(1235, 1317, 'loss', DEFAULT_RATING_CONFIG);
    assert.equal(Number.isInteger(res.delta), true);
    assert.equal(Number.isInteger(res.ratingAfter), true);
  });

  it('7. initializes new rated profile at 1200 baseline', () => {
    const empty = createEmptyRatingStore();
    const applied = applyRatedGameResult(empty, makeGame({result: 'draw'}));
    assert.equal(applied.ok, true);
    if (!applied.ok) return;

    assert.equal(applied.entry.ratingBefore, 1200);
    assert.equal(applied.state.profiles.rapid?.initialRating, 1200);
    assert.equal(applied.state.profiles.rapid?.currentRating, 1200);
  });

  it('8. records immutable history entries', () => {
    const empty = createEmptyRatingStore();
    const applied = applyRatedGameResult(empty, makeGame({gameId: 'g-imm', result: 'win'}));
    assert.equal(applied.ok, true);
    if (!applied.ok) return;

    assert.equal(Object.isFrozen(applied.entry), true);
    assert.equal(Object.isFrozen(applied.state.history[0]), true);
    assert.equal(applied.state.history.length, 1);
    assert.equal(empty.history.length, 0);
  });

  it('9. rejects duplicate gameId without double-awarding Elo', () => {
    const empty = createEmptyRatingStore();
    const first = applyRatedGameResult(empty, makeGame({gameId: 'dup-1', result: 'win'}));
    assert.equal(first.ok, true);
    if (!first.ok) return;

    const second = applyRatedGameResult(
      first.state,
      makeGame({gameId: 'dup-1', result: 'win'})
    );
    assert.equal(second.ok, false);
    if (second.ok) return;
    assert.equal(second.reason, 'duplicate_game');
    assert.equal(first.state.profiles.rapid?.gamesPlayed, 1);
    assert.equal(first.state.profiles.rapid?.currentRating, 1216);
  });

  it('10. rejects incomplete or unrated games', () => {
    const empty = createEmptyRatingStore();

    const incomplete = applyRatedGameResult(empty, makeGame({isCompleted: false}));
    assert.equal(incomplete.ok, false);
    if (!incomplete.ok) assert.equal(incomplete.reason, 'incomplete_game');

    const unrated = applyRatedGameResult(empty, makeGame({isRated: false}));
    assert.equal(unrated.ok, false);
    if (!unrated.ok) assert.equal(unrated.reason, 'unrated_game');
  });

  it('11. rejects missing or invalid opponent rating', () => {
    const empty = createEmptyRatingStore();

    const nullRating = applyRatedGameResult(empty, makeGame({opponentRating: null}));
    assert.equal(nullRating.ok, false);
    if (!nullRating.ok) assert.equal(nullRating.reason, 'invalid_opponent_rating');

    const zeroRating = applyRatedGameResult(empty, makeGame({opponentRating: 0}));
    assert.equal(zeroRating.ok, false);
    if (!zeroRating.ok) assert.equal(zeroRating.reason, 'invalid_opponent_rating');

    const nanRating = applyRatedGameResult(empty, makeGame({opponentRating: Number.NaN}));
    assert.equal(nanRating.ok, false);
    if (!nanRating.ok) assert.equal(nanRating.reason, 'invalid_opponent_rating');
  });

  it('15. computes wins, losses, draws, win rate, and win streaks accurately', () => {
    let store = createEmptyRatingStore();
    const games: CompletedRatedGameInput[] = [
      makeGame({gameId: 's-1', result: 'win', playedAt: '2026-12-01T10:00:00.000Z'}),
      makeGame({gameId: 's-2', result: 'win', playedAt: '2026-12-02T10:00:00.000Z'}),
      makeGame({gameId: 's-3', result: 'loss', playedAt: '2026-12-09T10:00:00.000Z'}),
      makeGame({gameId: 's-4', result: 'draw', playedAt: '2026-12-10T10:00:00.000Z'}),
      makeGame({gameId: 's-5', result: 'win', playedAt: '2026-12-11T10:00:00.000Z'}),
    ];

    for (const g of games) {
      const res = applyRatedGameResult(store, g);
      assert.equal(res.ok, true);
      if (res.ok) store = res.state;
    }

    const nowMs = Date.parse('2026-12-12T00:00:00.000Z');
    const history7d = filterHistoryByPoolAndPeriod(store.history, 'rapid', '7d', nowMs);
    assert.equal(history7d.length, 3);

    const summaryAll = computePoolStatsSummary(store.profiles.rapid, store.history);
    assert.equal(summaryAll.hasRating, true);
    assert.equal(summaryAll.wins, 3);
    assert.equal(summaryAll.losses, 1);
    assert.equal(summaryAll.draws, 1);
    assert.equal(summaryAll.gamesPlayed, 5);
    assert.equal(summaryAll.winRate, 60);
    assert.equal(summaryAll.currentWinStreak, 1);
    assert.equal(summaryAll.bestWinStreak, 2);
  });

  it('16. sorts leaderboard, breaks ties, paginates, and highlights current user', () => {
    const entries: LeaderboardEntryInput[] = [
      {playerId: 'u1', username: 'Alice', rating: 1400, gamesPlayed: 10, wins: 7, losses: 2, draws: 1},
      {playerId: 'u2', username: 'Bob', rating: 1400, gamesPlayed: 8, wins: 7, losses: 1, draws: 0},
      {playerId: 'u3', username: 'Carol', rating: 1550, gamesPlayed: 20, wins: 15, losses: 4, draws: 1},
      {playerId: 'u4', username: 'Dave', rating: 1300, gamesPlayed: 5, wins: 3, losses: 2, draws: 0},
    ];

    const page1 = buildLeaderboardRows(entries, 'u1', 1, 2);
    assert.equal(page1.totalCount, 4);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.rows[0].playerId, 'u3');
    assert.equal(page1.rows[0].rank, 1);
    assert.equal(page1.rows[1].playerId, 'u2');
    assert.equal(page1.rows[1].rank, 2);
    assert.equal(page1.rows[1].isCurrentUser, false);

    const page2 = buildLeaderboardRows(entries, 'u1', 2, 2);
    assert.equal(page2.rows[0].playerId, 'u1');
    assert.equal(page2.rows[0].rank, 3);
    assert.equal(page2.rows[0].isCurrentUser, true);
    assert.equal(page2.rows[0].winRate, 70);

    const emptyLocal = buildLocalLeaderboardEntries(createEmptyRatingStore(), 'rapid', {
      id: 'local-player',
      username: 'ChessPlayer',
    });
    assert.equal(emptyLocal.length, 0);
  });
});

describe('ratingStorage — persistence & recovery', () => {
  it('12. saves rating store to storage', () => {
    const storage = createMemoryStorage();
    const applied = applyRatedGameResult(
      createEmptyRatingStore(),
      makeGame({gameId: 'save-1', result: 'win'})
    );
    assert.equal(applied.ok, true);
    if (!applied.ok) return;

    const ok = saveRatingStore(applied.state, Date.parse('2026-12-12T00:00:00.000Z'), storage);
    assert.equal(ok, true);
    assert.ok(storage.getItem(RATING_STORAGE_KEY));
  });

  it('13. restores rating store accurately after reload', () => {
    const storage = createMemoryStorage();
    const applied = applyRatedGameResult(
      createEmptyRatingStore(),
      makeGame({gameId: 'reload-1', result: 'win', opponentRating: 1280})
    );
    assert.equal(applied.ok, true);
    if (!applied.ok) return;

    saveRatingStore(applied.state, Date.parse('2026-12-12T00:00:00.000Z'), storage);
    const restored = loadRatingStore(storage);

    assert.equal(restored.profiles.rapid?.currentRating, applied.state.profiles.rapid?.currentRating);
    assert.equal(restored.history.length, 1);
    assert.equal(restored.history[0].gameId, 'reload-1');
    assert.equal(Object.isFrozen(restored.history[0]), true);
    assert.deepEqual(restored.processedGameIds, ['reload-1']);
  });

  it('14. handles corrupted JSON gracefully and clears bad storage', () => {
    const storage = createMemoryStorage();
    storage.setItem(RATING_STORAGE_KEY, '{not valid json');

    const loaded = loadRatingStore(storage);
    assert.deepEqual(loaded, createEmptyRatingStore());
    assert.equal(storage.getItem(RATING_STORAGE_KEY), null);

    storage.setItem(RATING_STORAGE_KEY, JSON.stringify({version: 99, data: {}}));
    const loadedWrongVersion = loadRatingStore(storage);
    assert.deepEqual(loadedWrongVersion, createEmptyRatingStore());
    assert.equal(storage.getItem(RATING_STORAGE_KEY), null);

    clearRatingStore(storage);
  });
});
