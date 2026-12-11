import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIME_CONTROL_PRESETS,
  applyChessMove,
  createInitialGameState,
  formatClockSeconds,
  getPresetByCategory,
  parsePgnToMoves,
  validateFenString,
} from './gameModel';

test('createInitialGameState initializes starting FEN and clocks', () => {
  const game = createInitialGameState({
    id: 'local-1',
    mode: 'casual',
    timeControl: getPresetByCategory('blitz'),
    white: {id: 'u1', username: 'ChessPlayer', rating: 1287},
    black: {id: 'u2', username: 'Opponent', rating: 1250},
  });

  assert.equal(game.turn, 'w');
  assert.equal(game.status, 'waiting');
  assert.equal(game.moves.length, 0);
  assert.equal(game.clock.whiteMs, 180_000);
  assert.equal(game.clock.blackMs, 180_000);
});

test('applyChessMove validates legal moves, rejects illegal moves, and detects checkmate', () => {
  let state = createInitialGameState({
    id: 'local-2',
    mode: 'local',
    timeControl: TIME_CONTROL_PRESETS[0],
    white: {id: 'w', username: 'White', rating: 1200},
    black: {id: 'b', username: 'Black', rating: 1200},
  });

  const illegal = applyChessMove(state, {from: 'e2', to: 'e5'});
  assert.equal(illegal.ok, false);

  const sequence = [
    {from: 'e2', to: 'e4'},
    {from: 'e7', to: 'e5'},
    {from: 'd1', to: 'h5'},
    {from: 'b8', to: 'c6'},
    {from: 'f1', to: 'c4'},
    {from: 'g8', to: 'f6'},
    {from: 'h5', to: 'f7'},
  ];

  for (const step of sequence) {
    const res = applyChessMove(state, step);
    assert.equal(res.ok, true);
    if (res.ok) {
      state = res.state;
    }
  }

  assert.equal(state.moves.length, 7);
  assert.equal(state.status, 'checkmate');
  assert.equal(state.winner, 'w');
  assert.equal(state.moves[6].san, 'Qxf7#');
  assert.equal(state.moves[6].isCheckmate, true);
});

test('validateFenString validates FEN and counts legal moves', () => {
  const start = validateFenString('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.equal(start.valid, true);
  assert.equal(start.turn, 'w');
  assert.equal(start.legalMovesCount, 20);

  const bad = validateFenString('invalid-fen');
  assert.equal(bad.valid, false);
});

test('parsePgnToMoves parses PGN and returns MoveRecord snapshots', () => {
  const parsed = parsePgnToMoves('1. e4 e5 2. Nf3 Nc6');
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.moves.length, 4);
    assert.equal(parsed.moves[2].san, 'Nf3');
    assert.equal(parsed.moves[2].moveNumber, 2);
  }
});

test('formatClockSeconds formats mm:ss cleanly', () => {
  assert.equal(formatClockSeconds(180), '3:00');
  assert.equal(formatClockSeconds(65), '1:05');
  assert.equal(formatClockSeconds(-3), '0:00');
});
