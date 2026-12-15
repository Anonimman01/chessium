import test from 'node:test';
import assert from 'node:assert/strict';
import {computePlayerAchievements} from './achievementsLogic';
import {PuzzleStats} from './puzzleTypes';
import {RatingStoreState} from './ratingTypes';

function createEmptyRatingStore(): RatingStoreState {
  return {
    profiles: {},
    history: [],
    processedGameIds: [],
  };
}

function createEmptyPuzzleStats(): PuzzleStats {
  return {
    totalSolved: 0,
    correctSolutions: 0,
    errors: 0,
    currentStreak: 0,
    bestStreak: 0,
    hintsUsed: 0,
    sessionPoints: 0,
    solvedIds: [],
    recentHistory: [],
  };
}

test('achievementsLogic — empty stats keeps all achievements locked with 0% completion', () => {
  const summary = computePlayerAchievements(
    createEmptyRatingStore(),
    createEmptyPuzzleStats()
  );

  assert.equal(summary.totalCount, 9);
  assert.equal(summary.unlockedCount, 0);
  assert.equal(summary.completionPct, 0);
  assert.equal(
    summary.items.every((item) => !item.unlocked && item.current === 0),
    true
  );
});

test('achievementsLogic — tracks partial progress and unlocks milestones across games, puzzles, and rating', () => {
  const ratingStore: RatingStoreState = {
    profiles: {
      rapid: {
        pool: 'rapid',
        currentRating: 1340,
        initialRating: 1200,
        peakRating: 1365,
        wins: 6,
        losses: 2,
        draws: 1,
        gamesPlayed: 9,
        currentWinStreak: 3,
        bestWinStreak: 4,
        lastUpdatedAt: '2026-12-15T10:00:00.000Z',
      },
      blitz: {
        pool: 'blitz',
        currentRating: 1245,
        initialRating: 1200,
        peakRating: 1260,
        wins: 1,
        losses: 1,
        draws: 0,
        gamesPlayed: 2,
        currentWinStreak: 0,
        bestWinStreak: 1,
        lastUpdatedAt: '2026-12-14T10:00:00.000Z',
      },
    },
    history: [
      {
        id: 'h1',
        gameId: 'g1',
        pool: 'rapid',
        playedAt: '2026-12-15T06:00:00.000Z',
        ratingBefore: 1200,
        ratingAfter: 1235,
        delta: 35,
        result: 'win',
        opponentId: 'op1',
        opponentUsername: 'rival1',
        opponentRating: 1220,
      },
      {
        id: 'h2',
        gameId: 'g2',
        pool: 'rapid',
        playedAt: '2026-12-15T07:00:00.000Z',
        ratingBefore: 1235,
        ratingAfter: 1270,
        delta: 35,
        result: 'win',
        opponentId: 'op2',
        opponentUsername: 'rival2',
        opponentRating: 1240,
      },
      {
        id: 'h3',
        gameId: 'g3',
        pool: 'rapid',
        playedAt: '2026-12-15T08:00:00.000Z',
        ratingBefore: 1270,
        ratingAfter: 1305,
        delta: 35,
        result: 'win',
        opponentId: 'op3',
        opponentUsername: 'rival3',
        opponentRating: 1280,
      },
      {
        id: 'h4',
        gameId: 'g4',
        pool: 'rapid',
        playedAt: '2026-12-15T09:00:00.000Z',
        ratingBefore: 1305,
        ratingAfter: 1340,
        delta: 35,
        result: 'win',
        opponentId: 'op4',
        opponentUsername: 'rival4',
        opponentRating: 1310,
      },
    ],
    processedGameIds: ['g1', 'g2', 'g3', 'g4'],
  };

  const puzzleStats: PuzzleStats = {
    ...createEmptyPuzzleStats(),
    totalSolved: 25,
    correctSolutions: 25,
    bestStreak: 5,
    currentStreak: 2,
  };

  const summary = computePlayerAchievements(ratingStore, puzzleStats);
  const byId = new Map(summary.items.map((item) => [item.id, item]));

  // Unlocked: first-win (7 >= 1), win-streak-3 (4 >= 3), games-10 (11 >= 10),
  // puzzles-10 (25 >= 10), puzzle-streak-5 (5 >= 5), elo-1300 (1365 >= 1300)
  assert.equal(byId.get('first-win')?.unlocked, true);
  assert.equal(byId.get('win-streak-3')?.unlocked, true);
  assert.equal(byId.get('games-10')?.unlocked, true);
  assert.equal(byId.get('puzzles-10')?.unlocked, true);
  assert.equal(byId.get('puzzle-streak-5')?.unlocked, true);
  assert.equal(byId.get('elo-1300')?.unlocked, true);

  // Still in progress: win-streak-5 (4/5), puzzles-50 (25/50), elo-1500 (1365/1500)
  assert.equal(byId.get('win-streak-5')?.unlocked, false);
  assert.equal(byId.get('win-streak-5')?.current, 4);
  assert.equal(byId.get('win-streak-5')?.progressPct, 80);

  assert.equal(byId.get('puzzles-50')?.unlocked, false);
  assert.equal(byId.get('puzzles-50')?.current, 25);
  assert.equal(byId.get('puzzles-50')?.progressPct, 50);

  assert.equal(byId.get('elo-1500')?.unlocked, false);
  assert.equal(byId.get('elo-1500')?.current, 1365);

  assert.equal(summary.unlockedCount, 6);
  assert.equal(summary.completionPct, 67);

  // Unlocked items are sorted before locked items
  const firstLockedIdx = summary.items.findIndex((item) => !item.unlocked);
  assert.equal(firstLockedIdx, 6);
});
