import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIME_CONTROL_PRESETS,
  applyChessMove,
  createInitialGameState,
} from './gameModel';
import {
  acceptDrawAgreementState,
  applyLocalMove,
  computeLiveClock,
  createCustomTimeControl,
  formatClockMs,
  formatGameResultText,
  hasSufficientMaterialToMate,
  pauseLocalMatch,
  resignLocalMatch,
  resolveTimeoutState,
  restartLocalMatch,
  resumeLocalMatch,
  startLocalMatch,
} from './localGameLogic';
import {
  LOCAL_GAME_STORAGE_KEY,
  StorageLike,
  clearSavedLocalGame,
  loadSavedLocalGame,
  saveLocalGame,
} from './localGameStorage';

function makeGame(preset = TIME_CONTROL_PRESETS[3], initialFen?: string) {
  // preset[3] is Blitz 3+2
  return createInitialGameState({
    id: 'test-game',
    mode: 'local',
    timeControl: preset,
    white: {id: 'w', username: 'White', rating: 1287},
    black: {id: 'b', username: 'Black', rating: 1200},
    initialFen,
  });
}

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

test('chess clock starts, switches turns, applies increment, pauses, resumes, and detects timeout', () => {
  const initial = makeGame(TIME_CONTROL_PRESETS[3]); // 3+2 => 180_000ms + 2000ms inc
  const t0 = 1_000_000;

  const started = startLocalMatch(initial, t0);
  assert.equal(started.status, 'in_progress');
  assert.equal(started.clock.activeColor, 'w');
  assert.equal(started.clock.lastTickAt, t0);

  // After 5 seconds, live clock deducts 5s from white only
  const live5s = computeLiveClock(started, t0 + 5_000);
  assert.equal(live5s.whiteMs, 175_000);
  assert.equal(live5s.blackMs, 180_000);
  assert.equal(live5s.expiredColor, null);

  // White plays e2 -> e4 at t0 + 5s -> gets +2s increment (177_000ms), black clock starts
  const move1 = applyLocalMove(started, {from: 'e2', to: 'e4'}, t0 + 5_000);
  assert.equal(move1.ok, true);
  if (!move1.ok) return;
  assert.equal(move1.state.clock.whiteMs, 177_000);
  assert.equal(move1.state.clock.blackMs, 180_000);
  assert.equal(move1.state.clock.activeColor, 'b');

  // Black thinks for 10s, then pauses
  const paused = pauseLocalMatch(move1.state, t0 + 15_000);
  assert.equal(paused.isPaused, true);
  assert.equal(paused.clock.blackMs, 170_000);
  assert.equal(paused.clock.lastTickAt, null);

  // Moves must be rejected while paused, and live clock must stay frozen
  const blockedMove = applyLocalMove(paused, {from: 'e7', to: 'e5'}, t0 + 25_000);
  assert.equal(blockedMove.ok, false);
  const frozenClock = computeLiveClock(paused, t0 + 30_000);
  assert.equal(frozenClock.blackMs, 170_000);

  // Resume at t0 + 30s, then 171s pass -> black expires
  const resumed = resumeLocalMatch(paused, t0 + 30_000);
  assert.equal(resumed.isPaused, false);
  const expired = computeLiveClock(resumed, t0 + 201_000);
  assert.equal(expired.blackMs, 0);
  assert.equal(expired.expiredColor, 'b');

  const timedOut = resolveTimeoutState(resumed, 'b');
  assert.equal(timedOut.status, 'timeout');
  assert.equal(timedOut.winner, 'w');
  assert.equal(formatGameResultText(timedOut), 'Белые победили по времени.');
});

test('timeout with insufficient mating material for opponent results in draw instead of win', () => {
  // White has K+N only, Black has K+Q; Black flags on time -> White cannot mate!
  const fen = '4k2q/8/8/8/8/8/8/4K1N1 b - - 0 1';
  const game = startLocalMatch(makeGame(TIME_CONTROL_PRESETS[0], fen), 10_000);

  assert.equal(hasSufficientMaterialToMate(fen, 'w'), false);
  assert.equal(hasSufficientMaterialToMate(fen, 'b'), true);

  const resolved = resolveTimeoutState(game, 'b');
  assert.equal(resolved.status, 'draw');
  assert.equal(resolved.winner, 'draw');
  assert.equal(resolved.resultReason, 'timeout_insufficient_material');
  assert.equal(formatGameResultText(resolved), 'Ничья — недостаточно материала.');
});

test('detects resignation, agreement draw, threefold repetition, insufficient material, stalemate, and fifty-move rule', () => {
  // Resignation
  const g1 = startLocalMatch(makeGame(), 1_000);
  const resigned = resignLocalMatch(g1, 'w', 3_000);
  assert.equal(resigned.status, 'resigned');
  assert.equal(resigned.winner, 'b');
  assert.equal(formatGameResultText(resigned), 'Белые сдались.');

  // Draw by agreement
  const agreed = acceptDrawAgreementState(g1, 4_000);
  assert.equal(agreed.status, 'draw');
  assert.equal(agreed.winner, 'draw');
  assert.equal(formatGameResultText(agreed), 'Ничья по соглашению.');

  // Insufficient material (capture last pawn leaving K vs K -> insufficient material)
  const captureLastPawnFen = '4k3/8/8/8/8/8/4p3/4K3 w - - 0 1';
  const gInsuff = makeGame(TIME_CONTROL_PRESETS[0], captureLastPawnFen);
  const insuffMove = applyChessMove(gInsuff, {from: 'e1', to: 'e2'});
  assert.equal(insuffMove.ok, true);
  if (insuffMove.ok) {
    assert.equal(insuffMove.state.status, 'draw');
    assert.equal(insuffMove.state.resultReason, 'insufficient_material');
    assert.equal(formatGameResultText(insuffMove.state), 'Ничья — недостаточно материала.');
  }

  // Threefold repetition (Nf3 Nf6 Ng1 Ng8 x2)
  let repState = makeGame();
  const repMoves = [
    {from: 'g1', to: 'f3'},
    {from: 'g8', to: 'f6'},
    {from: 'f3', to: 'g1'},
    {from: 'f6', to: 'g8'},
    {from: 'g1', to: 'f3'},
    {from: 'g8', to: 'f6'},
    {from: 'f3', to: 'g1'},
    {from: 'f6', to: 'g8'},
  ];
  for (const m of repMoves) {
    const r = applyChessMove(repState, m);
    assert.equal(r.ok, true);
    if (r.ok) repState = r.state;
  }
  assert.equal(repState.status, 'draw');
  assert.equal(repState.resultReason, 'threefold_repetition');
  assert.equal(formatGameResultText(repState), 'Ничья — троекратное повторение.');

  // Fifty-move rule (halfmove clock = 99 -> 100 on next quiet king move)
  const fiftyFen = '4k3/8/8/8/8/8/4P3/4K3 w - - 99 75';
  const gFifty = makeGame(TIME_CONTROL_PRESETS[0], fiftyFen);
  const fiftyRes = applyChessMove(gFifty, {from: 'e1', to: 'd1'});
  assert.equal(fiftyRes.ok, true);
  if (fiftyRes.ok) {
    assert.equal(fiftyRes.state.status, 'draw');
    assert.equal(fiftyRes.state.resultReason, 'fifty_move_rule');
    assert.equal(formatGameResultText(fiftyRes.state), 'Ничья — правило 50 ходов.');
  }

  // Stalemate
  const staleFen = '7k/5K2/4Q3/8/8/8/8/8 w - - 0 1';
  const gStale = makeGame(TIME_CONTROL_PRESETS[0], staleFen);
  const staleRes = applyChessMove(gStale, {from: 'e6', to: 'g6'});
  assert.equal(staleRes.ok, true);
  if (staleRes.ok) {
    assert.equal(staleRes.state.status, 'stalemate');
    assert.equal(formatGameResultText(staleRes.state), 'Ничья — пат.');
  }
});

test('createCustomTimeControl validates range and restartLocalMatch resets position and clocks', () => {
  const badMin = createCustomTimeControl(0, 2);
  assert.equal(badMin.ok, false);
  const badInc = createCustomTimeControl(10, 99);
  assert.equal(badInc.ok, false);
  const good = createCustomTimeControl(7, 5);
  assert.equal(good.ok, true);
  if (!good.ok) return;
  assert.equal(good.config.displayTime, '7+5');
  assert.equal(good.config.initialSeconds, 420);

  const started = startLocalMatch(makeGame(good.config), 1_000);
  const moved = applyLocalMove(started, {from: 'd2', to: 'd4'}, 4_000);
  assert.equal(moved.ok, true);
  if (!moved.ok) return;

  const restarted = restartLocalMatch(moved.state);
  assert.equal(restarted.status, 'waiting');
  assert.equal(restarted.moves.length, 0);
  assert.equal(restarted.clock.whiteMs, 420_000);
  assert.equal(restarted.clock.blackMs, 420_000);
  assert.equal(restarted.turn, 'w');
});

test('localGameStorage persists 4+ moves, restores paused with frozen clocks, resumes, and continues saving on subsequent moves', () => {
  const storage = createMemoryStorage();
  const t0 = 50_000;
  let state = startLocalMatch(makeGame(TIME_CONTROL_PRESETS[4]), t0); // 5+0 => 300_000ms

  const sequence = [
    {move: {from: 'e2', to: 'e4'}, dt: 2_000},
    {move: {from: 'e7', to: 'e5'}, dt: 3_000},
    {move: {from: 'g1', to: 'f3'}, dt: 1_500},
    {move: {from: 'b8', to: 'c6'}, dt: 2_500},
  ];
  let now = t0;
  for (const step of sequence) {
    now += step.dt;
    const res = applyLocalMove(state, step.move, now);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    state = res.state;
  }

  // Save right before simulated page reload (1s into white's turn)
  const reloadAt = now + 1_000;
  assert.equal(saveLocalGame(state, 'b', reloadAt, storage), true);

  const loaded1 = loadSavedLocalGame(storage);
  assert.equal(loaded1.ok, true);
  if (!loaded1.ok) return;

  assert.equal(loaded1.data.orientation, 'b');
  assert.equal(loaded1.data.restoredFromActive, true);
  assert.equal(loaded1.data.game.fen, state.fen);
  assert.equal(loaded1.data.game.pgn, state.pgn);
  assert.equal(loaded1.data.game.moves.length, 4);
  assert.equal(loaded1.data.game.isPaused, true);
  assert.equal(loaded1.data.game.clock.lastTickAt, null);
  assert.equal(loaded1.data.game.clock.activeColor, 'w');
  // White used 2000 + 1500 + 1000 = 4500ms => 295_500ms; Black used 3000 + 2500 = 5500ms => 294_500ms
  assert.equal(loaded1.data.game.clock.whiteMs, 295_500);
  assert.equal(loaded1.data.game.clock.blackMs, 294_500);

  // Clocks must remain frozen after reload until user resumes
  const frozenCheck = computeLiveClock(loaded1.data.game, reloadAt + 20_000);
  assert.equal(frozenCheck.whiteMs, 295_500);
  assert.equal(frozenCheck.blackMs, 294_500);

  // Resume, wait 2s, make 5th move (Bb5), save and reload a second time
  const resumeAt = reloadAt + 20_000;
  const resumed = resumeLocalMatch(loaded1.data.game, resumeAt);
  assert.equal(resumed.isPaused, false);
  assert.equal(resumed.clock.lastTickAt, resumeAt);

  const move5At = resumeAt + 2_000;
  const move5 = applyLocalMove(resumed, {from: 'f1', to: 'b5'}, move5At);
  assert.equal(move5.ok, true);
  if (!move5.ok) return;
  assert.equal(saveLocalGame(move5.state, 'b', move5At, storage), true);

  const loaded2 = loadSavedLocalGame(storage);
  assert.equal(loaded2.ok, true);
  if (!loaded2.ok) return;
  assert.equal(loaded2.data.game.moves.length, 5);
  assert.equal(loaded2.data.game.moves[4].san, 'Bb5');
  assert.equal(loaded2.data.game.fen, move5.state.fen);
  assert.equal(loaded2.data.game.clock.whiteMs, 293_500);
  assert.equal(loaded2.data.game.clock.blackMs, 294_500);
  assert.equal(loaded2.data.game.clock.activeColor, 'b');
  assert.equal(loaded2.data.game.isPaused, true);
});

test('localGameStorage restores active 0-move started games, recovers PGN via move replay, and rejects invalid payloads', () => {
  const storage = createMemoryStorage();
  const t0 = 100_000;
  const started = startLocalMatch(makeGame(TIME_CONTROL_PRESETS[2]), t0);
  assert.equal(saveLocalGame(started, 'w', t0 + 4_000, storage), true);

  const restoredStarted = loadSavedLocalGame(storage);
  assert.equal(restoredStarted.ok, true);
  if (restoredStarted.ok) {
    assert.equal(restoredStarted.data.restoredFromActive, true);
    assert.equal(restoredStarted.data.game.isPaused, true);
    assert.equal(restoredStarted.data.game.clock.whiteMs, 176_000);
  }

  // If PGN string is missing/malformed but moves + FEN + initialFen are valid, replay recovers cleanly
  const moved = applyLocalMove(started, {from: 'e2', to: 'e4'}, t0 + 5_000);
  assert.equal(moved.ok, true);
  if (!moved.ok) return;
  assert.equal(saveLocalGame(moved.state, 'w', t0 + 5_000, storage), true);
  const raw = JSON.parse(storage.getItem(LOCAL_GAME_STORAGE_KEY)!);
  raw.game.pgn = '';
  storage.setItem(LOCAL_GAME_STORAGE_KEY, JSON.stringify(raw));

  const recovered = loadSavedLocalGame(storage);
  assert.equal(recovered.ok, true);
  if (recovered.ok) {
    assert.equal(recovered.data.game.moves.length, 1);
    assert.equal(recovered.data.game.fen, moved.state.fen);
    assert.ok(recovered.data.game.pgn.includes('e4'));
  }

  // Finished games must not trigger active restoration
  const resigned = resignLocalMatch(moved.state, 'w', t0 + 6_000);
  assert.equal(saveLocalGame(resigned, 'w', t0 + 6_000, storage), true);
  const finishedLoad = loadSavedLocalGame(storage);
  assert.equal(finishedLoad.ok, true);
  if (finishedLoad.ok) {
    assert.equal(finishedLoad.data.restoredFromActive, false);
  }

  // Corrupted FEN / JSON must be rejected and cleaned up
  storage.setItem(LOCAL_GAME_STORAGE_KEY, '{"version":1,"orientation":"w","game":{"fen":"bad"}}');
  const corrupted = loadSavedLocalGame(storage);
  assert.equal(corrupted.ok, false);
  if (!corrupted.ok) {
    assert.equal(corrupted.reason, 'corrupted');
  }
  assert.equal(storage.getItem(LOCAL_GAME_STORAGE_KEY), null);

  clearSavedLocalGame(storage);
  const empty = loadSavedLocalGame(storage);
  assert.equal(empty.ok, false);
  if (!empty.ok) {
    assert.equal(empty.reason, 'empty');
  }
});

test('formatClockMs displays mm:ss above 20s and tenths below 20s', () => {
  assert.equal(formatClockMs(180_000), '3:00');
  assert.equal(formatClockMs(179_500), '3:00');
  assert.equal(formatClockMs(179_000), '2:59');
  assert.equal(formatClockMs(19_450), '0:19.4');
  assert.equal(formatClockMs(0), '0:00');
});
