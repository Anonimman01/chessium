import assert from 'node:assert/strict';
import test from 'node:test';
import {computeMaterialBalance} from './material';

test('starting position has equal 39 material and no captures', () => {
  const balance = computeMaterialBalance(
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  );

  assert.equal(balance.whiteMaterial, 39);
  assert.equal(balance.blackMaterial, 39);
  assert.equal(balance.whiteAdvantage, 0);
  assert.equal(balance.blackAdvantage, 0);
  assert.deepEqual(balance.capturedByWhite, []);
  assert.deepEqual(balance.capturedByBlack, []);
});

test('computes captured pieces sorted Q->R->B->N->P and positive advantage', () => {
  // Missing for black: b8 knight? No, remove black knight g8 and pawn e7; remove white pawn a2
  const balance = computeMaterialBalance(
    'rnbqkb1r/pppp1ppp/8/8/8/8/1PPPPPPP/RNBQKBNR w KQkq - 0 1'
  );

  assert.equal(balance.whiteMaterial, 38);
  assert.equal(balance.blackMaterial, 35);
  assert.equal(balance.whiteAdvantage, 3);
  assert.equal(balance.blackAdvantage, 0);
  assert.deepEqual(balance.capturedByWhite, ['n', 'p']);
  assert.deepEqual(balance.capturedByBlack, ['p']);
});

test('computes black advantage after white queen capture', () => {
  const balance = computeMaterialBalance(
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1'
  );

  assert.equal(balance.whiteMaterial, 30);
  assert.equal(balance.blackMaterial, 39);
  assert.equal(balance.whiteAdvantage, 0);
  assert.equal(balance.blackAdvantage, 9);
  assert.deepEqual(balance.capturedByWhite, []);
  assert.deepEqual(balance.capturedByBlack, ['q']);
});

test('handles pawn promotion honestly without negative captures', () => {
  // White promoted a pawn into a second queen
  const balance = computeMaterialBalance(
    'Qnbqkbnr/pppppppp/8/8/8/8/1PPPPPPP/RNBQKBNR w KQkq - 0 1'
  );

  assert.equal(balance.whiteMaterial, 47); // 39 - 1 + 9
  assert.equal(balance.blackMaterial, 34); // 39 - 5 (a8 rook replaced)
  assert.equal(balance.whiteAdvantage, 13);
  assert.equal(balance.blackAdvantage, 0);
  assert.deepEqual(balance.capturedByWhite, ['r']);
  assert.deepEqual(balance.capturedByBlack, ['p']);
});

test('returns safe empty balance on invalid or empty FEN', () => {
  const empty = computeMaterialBalance('');
  assert.equal(empty.whiteMaterial, 0);
  assert.equal(empty.blackMaterial, 0);
  assert.equal(empty.whiteAdvantage, 0);
  assert.equal(empty.blackAdvantage, 0);
  assert.deepEqual(empty.capturedByWhite, []);
  assert.deepEqual(empty.capturedByBlack, []);

  const invalid = computeMaterialBalance('not-a-valid-fen');
  assert.equal(invalid.whiteMaterial, 0);
  assert.equal(invalid.whiteAdvantage, 0);
});
