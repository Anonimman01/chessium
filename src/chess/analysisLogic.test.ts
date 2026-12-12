import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_ANALYSIS_PGN,
  applyAnalysisBoardMove,
  buildEngineSlotPlaceholder,
  buildPgnExportFilename,
  createAnalysisFromLocalGame,
  createEmptyAnalysisState,
  exportAnalysisToPgn,
  getActiveAnalysisFen,
  getActiveAnalysisLastMove,
  getActiveAnalysisVariation,
  goToActiveLineEnd,
  goToActiveLineStart,
  goToAnalysisPly,
  goToVariationPly,
  importPgnForAnalysis,
  loadFenForAnalysis,
  removeAnalysisVariation,
  resolveAnalysisKeyboardAction,
  returnToMainLine,
  selectAnalysisVariation,
  stepAnalysisPly,
} from './analysisLogic';
import {STANDARD_INITIAL_FEN} from './boardHelpers';
import {TIME_CONTROL_PRESETS, createInitialGameState} from './gameModel';
import {applyLocalMove, startLocalMatch} from './localGameLogic';

test('createEmptyAnalysisState initializes clean board and Stockfish placeholder without fake scores', () => {
  const empty = createEmptyAnalysisState();
  assert.equal(empty.source, 'empty');
  assert.equal(empty.initialFen, STANDARD_INITIAL_FEN);
  assert.equal(empty.moves.length, 0);
  assert.equal(empty.currentPly, 0);
  assert.equal(empty.variations.length, 0);
  assert.equal(empty.activeVariationId, null);
  assert.equal(getActiveAnalysisFen(empty), STANDARD_INITIAL_FEN);
  assert.equal(getActiveAnalysisLastMove(empty), null);

  // Empty-line export produces valid headers and '*'
  const emptyPgn = exportAnalysisToPgn(empty);
  assert.ok(emptyPgn.includes('[Event "Разбор партии Chessium"]'));
  assert.ok(emptyPgn.trim().endsWith('*'));

  const slot = buildEngineSlotPlaceholder(empty);
  assert.equal(slot.status, 'not_connected');
  assert.equal(slot.evaluation, null);
  assert.equal(slot.bestMove, null);
  assert.deepEqual(slot.pv, []);
});

test('importPgnForAnalysis parses moves, headers, and positions cleanly with currentPly at game end', () => {
  const res = importPgnForAnalysis(SAMPLE_ANALYSIS_PGN);
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.state.source, 'pgn');
  assert.equal(res.state.moves.length, 16);
  assert.equal(res.state.currentPly, 16);
  assert.equal(res.state.variations.length, 0);
  assert.equal(res.state.activeVariationId, null);
  assert.equal(res.state.metadata.white, 'ChessPlayer');
  assert.equal(res.state.metadata.black, 'KnightRider');
  assert.equal(res.state.metadata.result, '1-0');
  assert.equal(res.state.metadata.date, '2026.12.11');
  assert.equal(res.state.metadata.timeControl, '300+0');
  assert.deepEqual(getActiveAnalysisLastMove(res.state), {from: 'e8', to: 'g8'});

  // Supports PGN with custom starting [FEN "..."]
  const customPgn = `[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n[White "EndgameW"]\n[Black "EndgameB"]\n\n1. e4 Kd7 *`;
  const customRes = importPgnForAnalysis(customPgn);
  assert.equal(customRes.ok, true);
  if (!customRes.ok) return;
  assert.equal(customRes.state.initialFen, '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  assert.equal(customRes.state.moves.length, 2);
  assert.equal(customRes.state.currentPly, 2);
});

test('importPgnForAnalysis rejects invalid or empty PGN without affecting existing state', () => {
  const emptyRes = importPgnForAnalysis('   ');
  assert.equal(emptyRes.ok, false);

  const invalidRes = importPgnForAnalysis('1. e4 e5 2. Qh9!! invalidmove');
  assert.equal(invalidRes.ok, false);

  const noMovesRes = importPgnForAnalysis('[Event "Stub"]\n[White "A"]\n[Black "B"]');
  assert.equal(noMovesRes.ok, false);
});

test('bugfix regression: imported mainline stays immutable when creating and switching variations, and both export to PGN', () => {
  // 1. Load a mainline with at least 5 plies: 1. e4 e5 2. Nf3 Nc6 3. Bc4
  const imported = importPgnForAnalysis('1. e4 e5 2. Nf3 Nc6 3. Bc4');
  assert.equal(imported.ok, true);
  if (!imported.ok) return;

  const originalMainSans = imported.state.moves.map((m) => m.san);
  const originalFinalFen = imported.state.moves[4].fenAfter;
  assert.deepEqual(originalMainSans, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);

  // 2. Navigate to an earlier position (ply 4: after 2... Nc6)
  const atPly4 = goToAnalysisPly(imported.state, 4);
  assert.equal(atPly4.currentPly, 4);
  assert.equal(atPly4.activeVariationId, null);

  // 3. Create an alternative move: 3. d4
  const withVar = applyAnalysisBoardMove(atPly4, {from: 'd2', to: 'd4'});
  assert.ok(withVar);
  assert.equal(withVar.variations.length, 1);
  assert.ok(withVar.activeVariationId);

  const var1 = getActiveAnalysisVariation(withVar);
  assert.ok(var1);
  assert.equal(var1.basePly, 4);
  assert.equal(var1.currentPly, 1);
  assert.deepEqual(var1.moves.map((m) => m.san), ['d4']);
  const varFinalFen = var1.moves[0].fenAfter;

  // 4. Verify mainline still contains every original move
  assert.deepEqual(
    withVar.moves.map((m) => m.san),
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
  );
  // 5. Verify alternative variation contains the new move
  assert.equal(getActiveAnalysisFen(withVar), varFinalFen);

  // 6. Switch back to mainline without destroying the variation
  const backMain = returnToMainLine(withVar);
  assert.equal(backMain.activeVariationId, null);
  assert.equal(backMain.variations.length, 1);
  assert.deepEqual(
    backMain.moves.map((m) => m.san),
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
  );

  // 7. Verify mainline's complete move history and final FEN
  const mainEnd = goToActiveLineEnd(backMain);
  assert.equal(mainEnd.currentPly, 5);
  assert.equal(getActiveAnalysisFen(mainEnd), originalFinalFen);

  // 8. Switch back to the alternative variation
  const backToVar = selectAnalysisVariation(mainEnd, var1.id);
  assert.equal(backToVar.activeVariationId, var1.id);

  // 9. Verify variation's complete move history and final FEN
  const activeVarAfterSwitch = getActiveAnalysisVariation(backToVar);
  assert.ok(activeVarAfterSwitch);
  assert.deepEqual(
    activeVarAfterSwitch.moves.map((m) => m.san),
    ['d4']
  );
  assert.equal(getActiveAnalysisFen(backToVar), varFinalFen);

  // 10. Export both lines and verify both PGNs contain the expected moves
  const mainPgn = exportAnalysisToPgn(mainEnd);
  assert.ok(mainPgn.includes('1. e4 e5 2. Nf3 Nc6 3. Bc4'));
  assert.ok(!mainPgn.includes('3. d4'));

  const varPgn = exportAnalysisToPgn(backToVar);
  assert.ok(varPgn.includes('1. e4 e5 2. Nf3 Nc6 3. d4'));
  assert.ok(!varPgn.includes('3. Bc4'));

  // Re-importing exported variation PGN works cleanly
  const reimportedVar = importPgnForAnalysis(varPgn);
  assert.equal(reimportedVar.ok, true);
  if (!reimportedVar.ok) return;
  assert.deepEqual(
    reimportedVar.state.moves.map((m) => m.san),
    ['e4', 'e5', 'Nf3', 'Nc6', 'd4']
  );
});

test('bugfix regression: creating a mainline from an empty board and branching never loses mainline or exports empty PGN', () => {
  let state = createEmptyAnalysisState();
  const lineInputs = [
    {from: 'e2', to: 'e4'},
    {from: 'e7', to: 'e5'},
    {from: 'g1', to: 'f3'},
    {from: 'b8', to: 'c6'},
    {from: 'f1', to: 'c4'},
  ];

  for (const input of lineInputs) {
    const next = applyAnalysisBoardMove(state, input);
    assert.ok(next);
    state = next;
  }

  assert.equal(state.source, 'board');
  assert.deepEqual(
    state.moves.map((m) => m.san),
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
  );
  assert.equal(state.currentPly, 5);
  const originalFinalFen = getActiveAnalysisFen(state);

  // Navigate back to ply 4 (after 2... Nc6) and play alternative 3. d4
  const backOne = stepAnalysisPly(state, -1);
  assert.equal(backOne.currentPly, 4);
  assert.equal(backOne.activeVariationId, null);

  const branched = applyAnalysisBoardMove(backOne, {from: 'd2', to: 'd4'});
  assert.ok(branched);
  assert.equal(branched.variations.length, 1);
  assert.deepEqual(
    branched.moves.map((m) => m.san),
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
  );

  // Export variation while active -> must NOT produce empty headers + '*'
  const variationPgn = exportAnalysisToPgn(branched);
  assert.ok(variationPgn.includes('1. e4 e5 2. Nf3 Nc6 3. d4'));

  // Switch back to mainline -> original moves & final FEN intact, mainline PGN complete
  const mainAgain = goToAnalysisPly(returnToMainLine(branched), 5);
  assert.equal(getActiveAnalysisFen(mainAgain), originalFinalFen);
  const mainPgn = exportAnalysisToPgn(mainAgain);
  assert.ok(mainPgn.includes('1. e4 e5 2. Nf3 Nc6 3. Bc4'));
});

test('creating multiple variations from different historical plies and navigating inside variations preserves all lines', () => {
  const imported = importPgnForAnalysis('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6');
  assert.equal(imported.ok, true);
  if (!imported.ok) return;

  // Variation 1 at ply 2 (after 1... e5): 2. Bc4 Nf6
  let s = goToAnalysisPly(imported.state, 2);
  s = applyAnalysisBoardMove(s, {from: 'f1', to: 'c4'})!;
  s = applyAnalysisBoardMove(s, {from: 'g8', to: 'f6'})!;
  assert.equal(s.variations.length, 1);
  const var1Id = s.variations[0].id;
  assert.deepEqual(s.variations[0].moves.map((m) => m.san), ['Bc4', 'Nf6']);
  assert.equal(s.variations[0].currentPly, 2);

  // Navigate within Variation 1
  const var1StepBack = stepAnalysisPly(s, -1);
  assert.equal(var1StepBack.activeVariationId, var1Id);
  assert.equal(getActiveAnalysisVariation(var1StepBack)?.currentPly, 1);
  assert.equal(
    getActiveAnalysisFen(var1StepBack),
    s.variations[0].moves[0].fenAfter
  );

  // Stepping back from move 1 of Variation 1 returns cleanly to mainline basePly WITHOUT deleting Variation 1
  const exitedToMain = stepAnalysisPly(var1StepBack, -1);
  assert.equal(exitedToMain.activeVariationId, null);
  assert.equal(exitedToMain.currentPly, 2);
  assert.equal(exitedToMain.variations.length, 1);

  // Create Variation 2 at another historical position (ply 3, after 2. Nf3): 2... d6
  const atPly3 = goToAnalysisPly(exitedToMain, 3);
  const withSecondVar = applyAnalysisBoardMove(atPly3, {from: 'd7', to: 'd6'})!;
  assert.equal(withSecondVar.variations.length, 2);
  const var2Id = withSecondVar.variations[1].id;
  assert.notEqual(var1Id, var2Id);
  assert.equal(withSecondVar.variations[1].basePly, 3);
  assert.deepEqual(
    withSecondVar.variations[1].moves.map((m) => m.san),
    ['d6']
  );

  // Switch between Variation 1, Variation 2, and Mainline
  const jumpedVar1 = goToVariationPly(withSecondVar, var1Id, 2);
  assert.equal(jumpedVar1.activeVariationId, var1Id);
  assert.equal(getActiveAnalysisFen(jumpedVar1), s.variations[0].moves[1].fenAfter);

  const jumpedStart = goToActiveLineStart(jumpedVar1);
  assert.equal(jumpedStart.activeVariationId, null);
  assert.equal(jumpedStart.currentPly, 0);
  assert.equal(jumpedStart.variations.length, 2);

  // Mainline moves remained untouched throughout
  assert.deepEqual(
    jumpedStart.moves.map((m) => m.san),
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']
  );

  // Playing the exact next mainline move from mainline advances mainline cleanly without duplicating variations
  const afterE4 = stepAnalysisPly(jumpedStart, 1);
  assert.equal(afterE4.currentPly, 1);
  assert.equal(afterE4.activeVariationId, null);
  const followMainE5 = applyAnalysisBoardMove(afterE4, {from: 'e7', to: 'e5'})!;
  assert.equal(followMainE5.activeVariationId, null);
  assert.equal(followMainE5.currentPly, 2);
  assert.equal(followMainE5.variations.length, 2);

  // Removing a variation leaves mainline and remaining variation untouched
  const afterRemove = removeAnalysisVariation(followMainE5, var1Id);
  assert.equal(afterRemove.variations.length, 1);
  assert.equal(afterRemove.variations[0].id, var2Id);
  assert.equal(afterRemove.moves.length, 6);
});

test('exportAnalysisToPgn exports a variation starting from a non-standard FEN cleanly', () => {
  const customFen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
  const customPgn = `[SetUp "1"]\n[FEN "${customFen}"]\n[White "EndgameW"]\n[Black "EndgameB"]\n\n1. e4 Kd7 2. e5 *`;
  const imported = importPgnForAnalysis(customPgn);
  assert.equal(imported.ok, true);
  if (!imported.ok) return;

  // Go back to ply 1 (1. e4) and play alternative 1... Ke7
  const atPly1 = goToAnalysisPly(imported.state, 1);
  const branched = applyAnalysisBoardMove(atPly1, {from: 'e8', to: 'e7'});
  assert.ok(branched);
  assert.equal(branched.variations.length, 1);
  assert.deepEqual(branched.moves.map((m) => m.san), ['e4', 'Kd7', 'e5']);

  const varPgn = exportAnalysisToPgn(branched);
  assert.ok(varPgn.includes('[SetUp "1"]'));
  assert.ok(varPgn.includes(`[FEN "${customFen}"]`));
  assert.ok(varPgn.includes('1. e4 Ke7'));
  assert.ok(!varPgn.includes('Kd7'));

  const reimported = importPgnForAnalysis(varPgn);
  assert.equal(reimported.ok, true);
  if (!reimported.ok) return;
  assert.equal(reimported.state.initialFen, customFen);
  assert.deepEqual(reimported.state.moves.map((m) => m.san), ['e4', 'Ke7']);
});

test('exportAnalysisToPgn preserves headers, SAN moves, result, and supports roundtrip re-import', () => {
  const imported = importPgnForAnalysis(SAMPLE_ANALYSIS_PGN);
  assert.equal(imported.ok, true);
  if (!imported.ok) return;

  // Even while viewing ply 3, exported PGN keeps the full main-line game
  const viewingEarly = goToAnalysisPly(imported.state, 3);
  const pgnText = exportAnalysisToPgn(viewingEarly);
  assert.ok(pgnText.includes('[White "ChessPlayer"]'));
  assert.ok(pgnText.includes('[Black "KnightRider"]'));
  assert.ok(pgnText.includes('[Result "1-0"]'));
  assert.ok(pgnText.includes('8. c3 O-O'));

  const reimported = importPgnForAnalysis(pgnText);
  assert.equal(reimported.ok, true);
  if (!reimported.ok) return;
  assert.equal(reimported.state.moves.length, 16);
  assert.equal(
    buildPgnExportFilename(reimported.state.metadata),
    'chessium-chessplayer-vs-knightrider.pgn'
  );
  assert.equal(
    buildPgnExportFilename(reimported.state.metadata, 0),
    'chessium-chessplayer-vs-knightrider-var1.pgn'
  );
});

test('loadFenForAnalysis validates FEN, loads clean position without fake moves, and rejects invalid FEN', () => {
  const bad = loadFenForAnalysis('invalid-fen-string');
  assert.equal(bad.ok, false);

  const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  const good = loadFenForAnalysis(fen);
  assert.equal(good.ok, true);
  if (!good.ok) return;

  assert.equal(good.state.source, 'fen');
  assert.equal(good.state.moves.length, 0);
  assert.equal(good.state.currentPly, 0);
  assert.equal(getActiveAnalysisFen(good.state), fen);

  // Exporting FEN-loaded position includes [FEN "..."] and valid headers
  const pgn = exportAnalysisToPgn(good.state);
  assert.ok(pgn.includes(`[FEN "${fen}"]`));
});

test('createAnalysisFromLocalGame converts saved Stage 4 match without modifying game state', () => {
  let game = startLocalMatch(
    createInitialGameState({
      id: 'local-1',
      mode: 'local',
      timeControl: TIME_CONTROL_PRESETS[2],
      white: {id: 'w', username: 'Alice', rating: 1300},
      black: {id: 'b', username: 'Bob', rating: 1250},
    }),
    10_000
  );
  const m1 = applyLocalMove(game, {from: 'e2', to: 'e4'}, 12_000);
  assert.equal(m1.ok, true);
  if (!m1.ok) return;
  game = m1.state;

  const analysis = createAnalysisFromLocalGame(game);
  assert.equal(analysis.source, 'local_game');
  assert.equal(analysis.moves.length, 1);
  assert.equal(analysis.currentPly, 1);
  assert.equal(analysis.variations.length, 0);
  assert.equal(analysis.metadata.white, 'Alice');
  assert.equal(analysis.metadata.black, 'Bob');
  assert.equal(analysis.metadata.timeControl, '3+0 (Blitz)');
});

test('resolveAnalysisKeyboardAction maps ArrowLeft/ArrowRight/Home/End and ignores typing inputs', () => {
  assert.deepEqual(resolveAnalysisKeyboardAction('ArrowLeft', false), {type: 'prev'});
  assert.deepEqual(resolveAnalysisKeyboardAction('ArrowRight', false), {type: 'next'});
  assert.deepEqual(resolveAnalysisKeyboardAction('Home', false), {type: 'first'});
  assert.deepEqual(resolveAnalysisKeyboardAction('End', false), {type: 'last'});
  assert.equal(resolveAnalysisKeyboardAction('Space', false), null);

  // Must NOT intercept keys when user types inside an input/textarea
  assert.equal(resolveAnalysisKeyboardAction('ArrowLeft', true), null);
  assert.equal(resolveAnalysisKeyboardAction('ArrowRight', true), null);
  assert.equal(resolveAnalysisKeyboardAction('Home', true), null);
  assert.equal(resolveAnalysisKeyboardAction('End', true), null);
});

test('exportAnalysisToPgn normalizes TimeControl cleanly without double-conversion or invalid UI strings', () => {
  // 1. Local game already has canonical headers.TimeControl ("180+0") and UI metadata ("3+0 (Blitz)")
  let game = startLocalMatch(
    createInitialGameState({
      id: 'local-tc',
      mode: 'local',
      timeControl: TIME_CONTROL_PRESETS[2],
      white: {id: 'w', username: 'Alice', rating: null},
      black: {id: 'b', username: 'Bob', rating: null},
    }),
    10_000
  );
  const m1 = applyLocalMove(game, {from: 'e2', to: 'e4'}, 11_000);
  assert.equal(m1.ok, true);
  if (!m1.ok) return;
  game = m1.state;

  const localAnalysis = createAnalysisFromLocalGame(game);
  const localPgn = exportAnalysisToPgn(localAnalysis);
  assert.ok(localPgn.includes('[TimeControl "180+0"]'));
  assert.ok(!localPgn.includes('10800+0'));

  // 2. Unambiguous UI preset in metadata converts minutes to seconds when headers.TimeControl is absent
  const rapidState = createEmptyAnalysisState({
    source: 'board',
    metadata: {
      white: 'WhitePlayer',
      black: 'BlackPlayer',
      timeControl: '10+0 (Rapid)',
    },
  });
  const rapidPgn = exportAnalysisToPgn(rapidState);
  assert.ok(rapidPgn.includes('[Event "Разбор партии Chessium"]'));
  assert.ok(rapidPgn.includes('[TimeControl "600+0"]'));

  const classicalState = createEmptyAnalysisState({
    source: 'board',
    metadata: {
      timeControl: '15+10 (Classical)',
    },
  });
  assert.ok(exportAnalysisToPgn(classicalState).includes('[TimeControl "900+10"]'));

  // 3. Invalid / ambiguous values are omitted cleanly instead of guessing or exporting Russian UI text
  for (const ambiguousMetaTc of ['Не указан', 'Без часов', '10 мин', '3+0', 'быстрая']) {
    const state = createEmptyAnalysisState({
      source: 'board',
      metadata: {timeControl: ambiguousMetaTc},
    });
    const exported = exportAnalysisToPgn(state);
    assert.equal(exported.includes('[TimeControl'), false);
  }

  for (const invalidHeaderTc of ['Не указан', 'Без часов', '10 мин', 'быстрая']) {
    const state = createEmptyAnalysisState({
      source: 'board',
      metadata: {timeControl: invalidHeaderTc},
    });
    state.headers.TimeControl = invalidHeaderTc;
    const exported = exportAnalysisToPgn(state);
    assert.equal(exported.includes('[TimeControl'), false);
  }

  // 4. Canonical PGN TimeControl headers such as sudden-death and moves/seconds remain untouched
  const canonicalImported = importPgnForAnalysis(
    `[Event "Club"]\n[TimeControl "40/7200"]\n\n1. d4 d5 *`
  );
  assert.equal(canonicalImported.ok, true);
  if (!canonicalImported.ok) return;
  assert.ok(exportAnalysisToPgn(canonicalImported.state).includes('[TimeControl "40/7200"]'));
});
