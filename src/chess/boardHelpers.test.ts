import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STANDARD_INITIAL_FEN,
  applyFenMove,
  getBoardSquares,
  getLegalMoveTargets,
  isPromotionMove,
  parseFenPosition,
} from './boardHelpers';

test('getBoardSquares maps white and black orientations with correct square colors and coordinates', () => {
  const whiteSquares = getBoardSquares('w');
  assert.equal(whiteSquares.length, 64);
  assert.equal(whiteSquares[0].square, 'a8');
  assert.equal(whiteSquares[0].isLight, true);
  assert.equal(whiteSquares[0].showRankLabel, true);
  assert.equal(whiteSquares[0].showFileLabel, false);

  assert.equal(whiteSquares[56].square, 'a1');
  assert.equal(whiteSquares[56].isLight, false);
  assert.equal(whiteSquares[56].showRankLabel, true);
  assert.equal(whiteSquares[56].showFileLabel, true);

  assert.equal(whiteSquares[63].square, 'h1');
  assert.equal(whiteSquares[63].isLight, true);
  assert.equal(whiteSquares[63].showRankLabel, false);
  assert.equal(whiteSquares[63].showFileLabel, true);

  const blackSquares = getBoardSquares('b');
  assert.equal(blackSquares.length, 64);
  assert.equal(blackSquares[0].square, 'h1');
  assert.equal(blackSquares[0].isLight, true);
  assert.equal(blackSquares[0].showRankLabel, true);
  assert.equal(blackSquares[56].square, 'h8');
  assert.equal(blackSquares[56].isLight, false);
  assert.equal(blackSquares[56].showFileLabel, true);
  assert.equal(blackSquares[63].square, 'a8');
  assert.equal(blackSquares[63].isLight, true);
});

test('parseFenPosition reads all 32 starting pieces and detects check king square', () => {
  const start = parseFenPosition(STANDARD_INITIAL_FEN);
  assert.equal(start.valid, true);
  assert.equal(Object.keys(start.pieces).length, 32);
  assert.deepEqual(start.pieces['e1'], {type: 'k', color: 'w'});
  assert.deepEqual(start.pieces['e8'], {type: 'k', color: 'b'});
  assert.equal(start.inCheck, false);
  assert.equal(start.checkedKingSquare, null);

  // Fool's mate position: white king on e1 is checkmated
  const foolsMate = parseFenPosition('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
  assert.equal(foolsMate.valid, true);
  assert.equal(foolsMate.inCheck, true);
  assert.equal(foolsMate.isCheckmate, true);
  assert.equal(foolsMate.checkedKingSquare, 'e1');
});

test('getLegalMoveTargets supports castling and en passant', () => {
  // White can castle kingside (e1 -> g1) and queenside (e1 -> c1)
  const castlingFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const kingTargets = getLegalMoveTargets(castlingFen, 'e1');
  const g1 = kingTargets.find((t) => t.to === 'g1');
  const c1 = kingTargets.find((t) => t.to === 'c1');
  assert.ok(g1 && g1.isCastling);
  assert.ok(c1 && c1.isCastling);

  const castleRes = applyFenMove(castlingFen, {from: 'e1', to: 'g1'});
  assert.equal(castleRes.ok, true);
  if (castleRes.ok) {
    const afterCastle = parseFenPosition(castleRes.fenAfter);
    assert.deepEqual(afterCastle.pieces['g1'], {type: 'k', color: 'w'});
    assert.deepEqual(afterCastle.pieces['f1'], {type: 'r', color: 'w'});
  }

  // En passant: white pawn on e5 captures black pawn on d5 via d6
  const epFen = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1';
  const pawnTargets = getLegalMoveTargets(epFen, 'e5');
  const d6 = pawnTargets.find((t) => t.to === 'd6');
  assert.ok(d6 && d6.isEnPassant && d6.isCapture);

  const epRes = applyFenMove(epFen, {from: 'e5', to: 'd6'});
  assert.equal(epRes.ok, true);
  if (epRes.ok) {
    const afterEp = parseFenPosition(epRes.fenAfter);
    assert.deepEqual(afterEp.pieces['d6'], {type: 'p', color: 'w'});
    assert.equal(afterEp.pieces['d5'], undefined);
  }
});

test('isPromotionMove deduplicates promotion targets and promotes cleanly to chosen piece', () => {
  const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
  const targets = getLegalMoveTargets(promoFen, 'a7');
  assert.equal(targets.length, 1);
  assert.equal(targets[0].to, 'a8');
  assert.equal(targets[0].isPromotion, true);
  assert.equal(isPromotionMove(promoFen, 'a7', 'a8'), true);
  assert.equal(isPromotionMove(promoFen, 'a7', 'a6'), false);

  const promoRes = applyFenMove(promoFen, {from: 'a7', to: 'a8', promotion: 'n'});
  assert.equal(promoRes.ok, true);
  if (promoRes.ok) {
    assert.equal(promoRes.promotion, 'n');
    const afterPromo = parseFenPosition(promoRes.fenAfter);
    assert.deepEqual(afterPromo.pieces['a8'], {type: 'n', color: 'w'});
  }
});

test('applyFenMove detects stalemate and rejects illegal moves', () => {
  const cleanPreStalemate = '7k/5K2/4Q3/8/8/8/8/8 w - - 0 1';
  const res = applyFenMove(cleanPreStalemate, {from: 'e6', to: 'g6'});
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.isStalemate, true);
    assert.equal(res.isDraw, true);
    assert.equal(res.isCheckmate, false);
  }

  const illegal = applyFenMove(STANDARD_INITIAL_FEN, {from: 'e2', to: 'e5'});
  assert.equal(illegal.ok, false);
});
