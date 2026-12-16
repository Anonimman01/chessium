import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_ANALYSIS_MULTIPV,
  buildFullGameReportFromEvaluations,
  buildPositionEvaluationFromUciMap,
  centipawnsToWhiteAdvantagePct,
  classifyCpLoss,
  classifyWinPctLoss,
  computeAccuracyFromCpLosses,
  computeAccuracyFromWinPctLosses,
  evalToWhiteCp,
  evalToWhiteWinPct,
  formatCandidateLineMoves,
  getGamePlyMovetimeBudget,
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

test('evalToWhiteCp recovers unrounded centipawns from whiteAdvantagePct within bar range', () => {
  const evalObj = {
    valid: true,
    turn: 'w' as const,
    scorePawns: 0.6, // rounded from +55 cp
    evalLabel: '+0.6',
    whiteAdvantagePct: centipawnsToWhiteAdvantagePct(55, null),
    mateIn: null,
    isGameOver: false,
    topLines: [],
  };
  const recovered = evalToWhiteCp(evalObj);
  assert.ok(Math.abs(recovered - 55) <= 2, `expected ~55, got ${recovered}`);
});

test('Win% classification avoids false inaccuracies in winning positions and mate transitions', () => {
  const win65 = {
    valid: true,
    turn: 'b' as const,
    scorePawns: 6.5,
    evalLabel: '+6.5',
    whiteAdvantagePct: centipawnsToWhiteAdvantagePct(650, null),
    mateIn: null,
    isGameOver: false,
    topLines: [],
  };
  const win57 = {
    valid: true,
    turn: 'b' as const,
    scorePawns: 5.7,
    evalLabel: '+5.7',
    whiteAdvantagePct: centipawnsToWhiteAdvantagePct(570, null),
    mateIn: null,
    isGameOver: false,
    topLines: [],
  };
  const dropWinning = evalToWhiteWinPct(win65) - evalToWhiteWinPct(win57);
  assert.equal(classifyWinPctLoss(dropWinning), 'good');

  const mate8 = {...win65, mateIn: 8, whiteAdvantagePct: 100};
  const mate9 = {...win65, mateIn: 9, whiteAdvantagePct: 100};
  assert.equal(evalToWhiteWinPct(mate8) - evalToWhiteWinPct(mate9), 0);
  assert.equal(classifyWinPctLoss(0), 'best');

  const win90 = {
    ...win65,
    scorePawns: 9.0,
    evalLabel: '+9.0',
    whiteAdvantagePct: centipawnsToWhiteAdvantagePct(900, null),
  };
  const mate10 = {...win65, mateIn: 10, whiteAdvantagePct: 100};
  assert.equal(
    classifyWinPctLoss(evalToWhiteWinPct(mate10) - evalToWhiteWinPct(win90)),
    'good'
  );

  assert.equal(computeAccuracyFromWinPctLosses([0, 0, 0]), 100);
});

test('buildFullGameReportFromEvaluations skips missing evaluations and uses Win% loss', () => {
  const makeEval = (cp: number, bestSan?: string) => ({
    valid: true,
    turn: 'w' as const,
    scorePawns: Math.round(cp / 10) / 10,
    evalLabel: `${cp}`,
    whiteAdvantagePct: centipawnsToWhiteAdvantagePct(cp, null),
    mateIn: null,
    isGameOver: false,
    topLines: bestSan
      ? [{san: bestSan, from: 'e2', to: 'e4', evalLabel: '+0.3', scorePawns: 0.3, pvSan: [bestSan]}]
      : [],
  });

  const report = buildFullGameReportFromEvaluations(
    [
      {
        ply: 1,
        fenBefore: STANDARD_INITIAL_FEN,
        fenAfter: 'fen1',
        san: 'Qd3',
        color: 'w',
        evalBefore: makeEval(650, 'Qf5'),
        evalAfter: makeEval(570),
        depthAfter: 14,
      },
      {
        ply: 2,
        fenBefore: 'fen1',
        fenAfter: 'fen2',
        san: 'Ke7',
        color: 'b',
        evalBefore: makeEval(570),
        evalAfter: null, // missing eval from server
        depthAfter: 0,
      },
    ],
    2,
    'server'
  );

  assert.equal(report.completedPlies, 1);
  assert.equal(report.byPly[1]?.classification, 'good');
  assert.equal(report.byPly[2], undefined);
});

test('buildFullGameReportFromEvaluations classifies great and miss moves with Russian reasons', () => {
  const makeEval = (
    cp: number,
    mateIn: number | null,
    topLines: Array<{san: string; scorePawns: number; evalLabel: string}>
  ) => ({
    valid: true,
    turn: 'w' as const,
    scorePawns: mateIn !== null ? (mateIn > 0 ? 100 : -100) : cp / 100,
    evalLabel: mateIn !== null ? (mateIn > 0 ? `M${mateIn}` : `-M${Math.abs(mateIn)}`) : `${cp / 100}`,
    whiteAdvantagePct: centipawnsToWhiteAdvantagePct(cp, mateIn),
    mateIn,
    isGameOver: false,
    topLines: topLines.map((l) => ({
      san: l.san,
      from: 'e2',
      to: 'e4',
      evalLabel: l.evalLabel,
      scorePawns: l.scorePawns,
      pvSan: [l.san],
    })),
  });

  const report = buildFullGameReportFromEvaluations(
    [
      {
        ply: 1,
        fenBefore: STANDARD_INITIAL_FEN,
        fenAfter: 'fen1',
        san: 'Qh5+',
        color: 'w',
        evalBefore: makeEval(0, 3, [
          {san: 'Qh5+', scorePawns: 100, evalLabel: 'M3'},
          {san: 'Nf3', scorePawns: 0.4, evalLabel: '+0.4'},
        ]),
        evalAfter: makeEval(0, 2, []),
        depthAfter: 14,
      },
      {
        ply: 2,
        fenBefore: 'fen1',
        fenAfter: 'fen2',
        san: 'Qd1',
        color: 'w',
        evalBefore: makeEval(0, 2, [{san: 'Qh7#', scorePawns: 100, evalLabel: 'M1'}]),
        evalAfter: makeEval(150, null, []),
        depthAfter: 14,
      },
      {
        ply: 3,
        fenBefore: 'fen2',
        fenAfter: 'fen3',
        san: 'a3',
        color: 'w',
        evalBefore: makeEval(420, null, [{san: 'Qxd7', scorePawns: 4.2, evalLabel: '+4.2'}]),
        evalAfter: makeEval(40, null, []),
        depthAfter: 14,
      },
      {
        ply: 4,
        fenBefore: 'fen3',
        fenAfter: 'fen4',
        san: 'Kf1',
        color: 'w',
        evalBefore: makeEval(0, null, [{san: 'O-O', scorePawns: 0, evalLabel: '0.0'}]),
        evalAfter: makeEval(0, -2, []),
        depthAfter: 14,
      },
    ],
    4,
    'wasm'
  );

  assert.equal(report.byPly[1]?.classification, 'great');
  assert.equal(report.byPly[1]?.reason, 'Единственный матующий ход');
  assert.equal(report.counts.w.great, 1);

  assert.equal(report.byPly[2]?.classification, 'miss');
  assert.equal(report.byPly[2]?.reason, 'Упущен мат в 2');

  assert.equal(report.byPly[3]?.classification, 'miss');
  assert.equal(report.byPly[3]?.reason, 'Упущено решающее преимущество');
  assert.equal(report.counts.w.miss, 2);

  assert.equal(report.byPly[4]?.classification, 'blunder');
  assert.equal(report.byPly[4]?.reason, 'Допущен мат в 2');
});

test('MultiPV=3 config, strict Win% best threshold, tactical great move, and opening book protection', () => {
  assert.equal(GAME_ANALYSIS_MULTIPV, 3);
  assert.equal(classifyWinPctLoss(0.35), 'best');
  assert.equal(classifyWinPctLoss(1.5), 'good');

  const makeEval = (
    cp: number,
    topLines: Array<{san: string; scorePawns: number; evalLabel: string}>
  ) => ({
    valid: true,
    turn: 'w' as const,
    scorePawns: cp / 100,
    evalLabel: `${cp / 100}`,
    whiteAdvantagePct: centipawnsToWhiteAdvantagePct(cp, null),
    mateIn: null,
    isGameOver: false,
    topLines: topLines.map((l) => ({
      san: l.san,
      from: 'e2',
      to: 'e4',
      evalLabel: l.evalLabel,
      scorePawns: l.scorePawns,
      pvSan: [l.san],
    })),
  });

  const report = buildFullGameReportFromEvaluations(
    [
      {
        ply: 2,
        fenBefore: STANDARD_INITIAL_FEN,
        fenAfter: 'fen-book',
        san: 'e5',
        color: 'b',
        isBook: true,
        evalBefore: makeEval(30, [
          {san: 'c5', scorePawns: 0.2, evalLabel: '+0.2'},
          {san: 'e5', scorePawns: 0.3, evalLabel: '+0.3'},
        ]),
        evalAfter: makeEval(45, []),
        depthAfter: 16,
      },
      {
        ply: 7,
        fenBefore: 'fen-mid',
        fenAfter: 'fen-tactic',
        san: 'Nxf7',
        color: 'w',
        isBook: false,
        evalBefore: makeEval(240, [
          {san: 'Nxf7', scorePawns: 2.4, evalLabel: '+2.4'},
          {san: 'Qe2', scorePawns: 0.2, evalLabel: '+0.2'},
          {san: 'd4', scorePawns: 0.0, evalLabel: '0.0'},
        ]),
        evalAfter: makeEval(240, []),
        depthAfter: 16,
      },
    ],
    7,
    'server'
  );

  // Opening book move gets 'book' classification and counts as theoretical
  assert.equal(report.byPly[2]?.classification, 'book');
  assert.equal(report.counts.b.book, 1);
  // At ply >= 6 with MultiPV >= 2 and large gap, #1 move is marked 'great'
  assert.equal(report.byPly[7]?.classification, 'great');
  assert.equal(report.byPly[7]?.reason, 'Единственный сильный ход');
});

test('getGamePlyMovetimeBudget scales down cleanly on very long games (170+ plies)', () => {
  const normal18 = getGamePlyMovetimeBudget(18, 60, 'server');
  const marathon18 = getGamePlyMovetimeBudget(18, 177, 'server');
  const normal16 = getGamePlyMovetimeBudget(16, 60, 'server');

  assert.equal(normal18, 1100);
  assert.equal(normal16, 650);
  assert.ok(marathon18 < normal18 && marathon18 >= 550 && marathon18 <= 700);
});

test('won-endgame moves are not inflated as great (!) and 10% Win% loss is a mistake', () => {
  assert.equal(classifyWinPctLoss(4.5), 'good');
  assert.equal(classifyWinPctLoss(7.0), 'inaccuracy');
  assert.equal(classifyWinPctLoss(10.0), 'mistake');

  const wonReport = buildFullGameReportFromEvaluations(
    [
      {
        ply: 40,
        fenBefore: 'fen-won',
        fenAfter: 'fen-won-after',
        san: 'Re8+',
        color: 'w',
        evalBefore: {
          valid: true,
          turn: 'w',
          scorePawns: 8.0,
          evalLabel: '+8.0',
          whiteAdvantagePct: centipawnsToWhiteAdvantagePct(800, null),
          mateIn: null,
          isGameOver: false,
          topLines: [
            {san: 'Re8+', from: 'e1', to: 'e8', evalLabel: '+8.0', scorePawns: 8.0, pvSan: ['Re8+']},
            {san: 'Rd1', from: 'e1', to: 'd1', evalLabel: '+5.2', scorePawns: 5.2, pvSan: ['Rd1']},
          ],
        },
        evalAfter: {
          valid: true,
          turn: 'b',
          scorePawns: 8.0,
          evalLabel: '+8.0',
          whiteAdvantagePct: centipawnsToWhiteAdvantagePct(800, null),
          mateIn: null,
          isGameOver: false,
          topLines: [],
        },
        depthAfter: 16,
      },
    ],
    40,
    'server'
  );

  assert.equal(wonReport.byPly[40]?.classification, 'best');
});




