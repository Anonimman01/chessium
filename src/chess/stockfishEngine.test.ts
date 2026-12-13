import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPositionEvaluationFromUciMap,
  classifyCpLoss,
  computeAccuracyFromCpLosses,
  formatCandidateLineMoves,
  isAbortError,
  parseUciInfoLine,
} from './stockfishEngine';
import {STANDARD_INITIAL_FEN} from './boardHelpers';

test('parseUciInfoLine converts White and Black side-to-move centipawns to White perspective', () => {
  const whiteLine =
    'info depth 14 seldepth 18 multipv 1 score cp 35 nodes 12000 nps 200000 pv e2e4 e7e5 g1f3';
  const parsedWhite = parseUciInfoLine(whiteLine, 'w');
  assert.ok(parsedWhite);
  assert.equal(parsedWhite.depth, 14);
  assert.equal(parsedWhite.scoreCpWhite, 35);
  assert.equal(parsedWhite.mateWhite, null);
  assert.deepEqual(parsedWhite.pvUci, ['e2e4', 'e7e5', 'g1f3']);

  // Black to move with +120 cp means Black is better -> -120 cp from White's perspective
  const blackLine =
    'info depth 12 multipv 1 score cp 120 pv e7e5 g1f3';
  const parsedBlack = parseUciInfoLine(blackLine, 'b');
  assert.ok(parsedBlack);
  assert.equal(parsedBlack.scoreCpWhite, -120);

  // Black to move with mate 2 means Black mates in 2 -> -2 from White's perspective
  const blackMateLine = 'info depth 10 multipv 1 score mate 2 pv d8h4 g2g3 h4e4';
  const parsedBlackMate = parseUciInfoLine(blackMateLine, 'b');
  assert.ok(parsedBlackMate);
  assert.equal(parsedBlackMate.mateWhite, -2);
});

test('buildPositionEvaluationFromUciMap converts UCI PV up to 10 plies (5 full moves) into SAN candidate lines', () => {
  const map = new Map();
  const parsed1 = parseUciInfoLine(
    'info depth 16 multipv 1 score cp 28 pv e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 d2d3 b7b5',
    'w'
  );
  const parsed2 = parseUciInfoLine(
    'info depth 16 multipv 2 score cp 20 pv d2d4 d7d5 c2c4',
    'w'
  );
  assert.ok(parsed1 && parsed2);
  map.set(1, parsed1);
  map.set(2, parsed2);

  const built = buildPositionEvaluationFromUciMap(STANDARD_INITIAL_FEN, map);
  assert.ok(built);
  assert.equal(built.depth, 16);
  assert.equal(built.evaluation.evalLabel, '+0.3');
  assert.equal(built.evaluation.topLines.length, 2);
  assert.equal(built.evaluation.topLines[0].san, 'e4');
  assert.deepEqual(built.evaluation.topLines[0].pvSan, [
    'e4',
    'e5',
    'Nf3',
    'Nc6',
    'Bb5',
    'a6',
    'Ba4',
    'Nf6',
    'O-O',
    'Be7',
  ]);
  assert.equal(built.evaluation.topLines[1].san, 'd4');
});

test('formatCandidateLineMoves formats 5-move lines with move numbers for White and Black', () => {
  assert.equal(
    formatCandidateLineMoves(
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
      STANDARD_INITIAL_FEN
    ),
    '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7'
  );

  const afterE4Fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  assert.equal(
    formatCandidateLineMoves(['e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], afterE4Fen),
    '1... e5 2. Nf3 Nc6 3. Bc4 Bc5'
  );
});

test('classifyCpLoss and computeAccuracyFromCpLosses match expected chess thresholds', () => {
  assert.equal(classifyCpLoss(0), 'best');
  assert.equal(classifyCpLoss(40), 'good');
  assert.equal(classifyCpLoss(85), 'inaccuracy');
  assert.equal(classifyCpLoss(180), 'mistake');
  assert.equal(classifyCpLoss(350), 'blunder');

  assert.equal(computeAccuracyFromCpLosses([0, 0, 0]), 100);
  const mixed = computeAccuracyFromCpLosses([0, 40, 180]);
  assert.ok(mixed > 50 && mixed < 95);
});

test('isAbortError recognizes AbortError DOMExceptions and AbortError-named objects', () => {
  assert.equal(isAbortError(new DOMException('signal is aborted without reason', 'AbortError')), true);
  assert.equal(isAbortError({name: 'AbortError', message: 'aborted'}), true);
  assert.equal(isAbortError(new Error('network failure')), false);
  assert.equal(isAbortError(null), false);
});
