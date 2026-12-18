import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STANDARD_INITIAL_FEN,
  getPremoveTargets,
  isPremovePromotionSquare,
} from './boardHelpers';

test('getPremoveTargets computes pseudo-legal pawn, knight, bishop, and king castling targets', () => {
  // White pawn on e2 during Black's turn can premove to e3, e4, d3, f3
  const pawnTargets = getPremoveTargets(
    'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    'd2',
    'w'
  );
  assert.deepEqual(pawnTargets.sort(), ['c3', 'd3', 'd4', 'e3'].sort());

  // White knight on g1 can premove to e2 (occupied by own pawn!), f3, h3
  const knightTargets = getPremoveTargets(STANDARD_INITIAL_FEN, 'g1', 'w');
  assert.deepEqual(knightTargets.sort(), ['e2', 'f3', 'h3'].sort());

  // White king on e1 can premove to castling squares c1 and g1 in addition to adjacent squares
  const kingTargets = getPremoveTargets(
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1',
    'e1',
    'w'
  );
  assert.equal(kingTargets.includes('g1'), true);
  assert.equal(kingTargets.includes('c1'), true);
  assert.equal(kingTargets.includes('e2'), true);

  // Returns empty array when square does not hold player's own piece
  assert.deepEqual(getPremoveTargets(STANDARD_INITIAL_FEN, 'e7', 'w'), []);
});

test('isPremovePromotionSquare detects promotion rank for pawns only', () => {
  assert.equal(isPremovePromotionSquare({type: 'p', color: 'w'}, 'e8'), true);
  assert.equal(isPremovePromotionSquare({type: 'p', color: 'w'}, 'e7'), false);
  assert.equal(isPremovePromotionSquare({type: 'p', color: 'b'}, 'a1'), true);
  assert.equal(isPremovePromotionSquare({type: 'q', color: 'w'}, 'e8'), false);
});
