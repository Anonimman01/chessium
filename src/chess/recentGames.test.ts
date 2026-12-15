import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  ChessGameState,
  DEFAULT_RATING_CONFIG,
  RECENT_GAME_VIEW_MAX_MS,
  RatingStoreState,
  STANDARD_INITIAL_FEN,
  buildProfileRecentGameItems,
  buildRecentPlayedGameRecord,
  getRemainingReplayDaysLabel,
  importPgnForAnalysis,
  isRecentGameWithinViewWindow,
  pruneExpiredRecentGames,
} from './index';

const NOW_MS = Date.parse('2026-12-14T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function makeSampleGame(): ChessGameState {
  return {
    id: 'room-42',
    mode: 'rated',
    timeControl: {
      id: '3+0',
      category: 'blitz',
      initialSeconds: 180,
      incrementSeconds: 0,
      displayTime: '3+0',
      label: 'Blitz',
    },
    white: {
      id: 'user-white',
      username: 'WhitePlayer',
      rating: 1320,
      color: 'w',
    },
    black: {
      id: 'user-black',
      username: 'BlackPlayer',
      rating: 1295,
      color: 'b',
    },
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
    pgn: '1. e4 e5 2. Nf3',
    initialFen: STANDARD_INITIAL_FEN,
    turn: 'b',
    status: 'resigned',
    winner: 'w',
    resultReason: 'resignation',
    moves: [
      {
        ply: 1,
        moveNumber: 1,
        color: 'w',
        san: 'e4',
        from: 'e2',
        to: 'e4',
        fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        isCheck: false,
        isCheckmate: false,
      },
      {
        ply: 2,
        moveNumber: 1,
        color: 'b',
        san: 'e5',
        from: 'e7',
        to: 'e5',
        fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        isCheck: false,
        isCheckmate: false,
      },
      {
        ply: 3,
        moveNumber: 2,
        color: 'w',
        san: 'Nf3',
        from: 'g1',
        to: 'f3',
        fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
        isCheck: false,
        isCheckmate: false,
      },
    ],
    clock: {
      whiteMs: 170_000,
      blackMs: 168_000,
      activeColor: null,
      lastTickAt: null,
    },
    createdAt: '2026-12-12T10:00:00.000Z',
  };
}

describe('recentGames — 5-day game replay window', () => {
  it('allows games played within 5 days and blocks games played 7 days ago', () => {
    const todayIso = new Date(NOW_MS - 2 * 60 * 60 * 1000).toISOString();
    const fourDaysAgoIso = new Date(NOW_MS - 4 * DAY_MS).toISOString();
    const exactFiveDaysIso = new Date(NOW_MS - RECENT_GAME_VIEW_MAX_MS).toISOString();
    const fiveDaysPlusOneSecIso = new Date(
      NOW_MS - RECENT_GAME_VIEW_MAX_MS - 1000
    ).toISOString();
    const sevenDaysAgoIso = new Date(NOW_MS - 7 * DAY_MS).toISOString();

    assert.equal(isRecentGameWithinViewWindow(todayIso, NOW_MS), true);
    assert.equal(isRecentGameWithinViewWindow(fourDaysAgoIso, NOW_MS), true);
    assert.equal(isRecentGameWithinViewWindow(exactFiveDaysIso, NOW_MS), true);
    assert.equal(isRecentGameWithinViewWindow(fiveDaysPlusOneSecIso, NOW_MS), false);
    assert.equal(isRecentGameWithinViewWindow(sevenDaysAgoIso, NOW_MS), false);
    assert.equal(isRecentGameWithinViewWindow('invalid-date', NOW_MS), false);
  });

  it('builds a valid PGN replay record from a finished online game and round-trips through importPgnForAnalysis', () => {
    const game = makeSampleGame();
    const playedAtIso = new Date(NOW_MS - 1 * DAY_MS).toISOString();
    const record = buildRecentPlayedGameRecord(game, 'w', playedAtIso);

    assert.ok(record);
    assert.equal(record.gameId, 'room-42:2026-12-12T10:00:00.000Z');
    assert.equal(record.pool, 'blitz');
    assert.equal(record.playerColor, 'w');
    assert.equal(record.result, 'win');
    assert.equal(record.opponentUsername, 'BlackPlayer');
    assert.equal(record.movesCount, 3);

    const parsed = importPgnForAnalysis(record.pgn);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.state.moves.length, 3);
    assert.equal(parsed.state.moves[0].san, 'e4');
    assert.equal(parsed.state.moves[2].san, 'Nf3');
  });

  it('prunes games older than 5 days and marks 7-day-old rating history rows as expired', () => {
    const game = makeSampleGame();
    const freshReplay = buildRecentPlayedGameRecord(
      game,
      'w',
      new Date(NOW_MS - 2 * DAY_MS).toISOString()
    );
    assert.ok(freshReplay);

    const oldGame: ChessGameState = {
      ...game,
      id: 'room-old-7d',
      createdAt: '2026-12-07T10:00:00.000Z',
    };
    const expiredReplay = buildRecentPlayedGameRecord(
      oldGame,
      'b',
      new Date(NOW_MS - 7 * DAY_MS).toISOString()
    );
    assert.ok(expiredReplay);

    const pruned = pruneExpiredRecentGames([freshReplay, expiredReplay], NOW_MS);
    assert.equal(pruned.length, 1);
    assert.equal(pruned[0].gameId, freshReplay.gameId);

    const ratingStore: RatingStoreState = {
      profiles: {},
      processedGameIds: [freshReplay.gameId, expiredReplay.gameId],
      history: [
        {
          id: 'hist-fresh',
          gameId: freshReplay.gameId,
          pool: 'blitz',
          playedAt: freshReplay.playedAt,
          ratingBefore: DEFAULT_RATING_CONFIG.initialRating,
          ratingAfter: 1216,
          delta: 16,
          result: 'win',
          opponentId: 'user-black',
          opponentUsername: 'BlackPlayer',
          opponentRating: 1295,
        },
        {
          id: 'hist-7d',
          gameId: expiredReplay.gameId,
          pool: 'blitz',
          playedAt: expiredReplay.playedAt,
          ratingBefore: 1200,
          ratingAfter: 1184,
          delta: -16,
          result: 'loss',
          opponentId: 'user-white',
          opponentUsername: 'WhitePlayer',
          opponentRating: 1320,
        },
      ],
    };

    // Even if expiredReplay was mistakenly passed into buildProfileRecentGameItems,
    // it must be stripped and marked 'expired'
    const items = buildProfileRecentGameItems(
      ratingStore,
      [freshReplay, expiredReplay],
      10,
      NOW_MS
    );

    assert.equal(items.length, 2);
    assert.equal(items[0].gameId, freshReplay.gameId);
    assert.equal(items[0].replayStatus, 'available');
    assert.equal(items[0].playerColor, 'w');
    assert.equal(items[0].openingEco, 'C40');
    assert.equal(items[0].openingName, 'Дебют королевского коня');
    assert.ok(items[0].replayRecord);

    assert.equal(items[1].gameId, expiredReplay.gameId);
    assert.equal(items[1].replayStatus, 'expired');
    assert.equal(items[1].replayRecord, null);
    assert.equal(items[1].playerColor, null);
    assert.equal(
      getRemainingReplayDaysLabel(expiredReplay.playedAt, NOW_MS),
      'Срок просмотра истёк'
    );
  });
});
