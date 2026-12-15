import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  buildCustomPuzzleDefinition,
  parseAlternativeMovesInput,
  parsePgnTimeline,
  sanitizeSourcePgnForStorage,
  splitPgnGames,
  suggestPuzzleCategoryFromMoves,
} from './puzzleBuilder';

describe('puzzleBuilder — PGN splitting and timeline parsing', () => {
  it('splits multi-game PGN text cleanly into individual games', () => {
    const multiPgn = `[Event "Game 1"]
[White "Alice"]
[Black "Bob"]

1. e4 e5 2. Nf3 Nc6 1-0

[Event "Game 2"]
[White "Carol"]
[Black "Dave"]

1. d4 d5 2. c4 e6 *`;

    const games = splitPgnGames(multiPgn);
    assert.equal(games.length, 2);
    assert.ok(games[0].includes('Alice'));
    assert.ok(games[1].includes('Carol'));
  });

  it('parses a PGN timeline with accurate fenBefore / fenAfter snapshots', () => {
    const pgn = `[Event "Club Rapid"]
[White "Kasparov"]
[Black "Topalov"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 1-0`;

    const parsed = parsePgnTimeline(pgn);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.equal(parsed.timeline.title, 'Kasparov — Topalov');
    assert.equal(parsed.timeline.moves.length, 6);
    assert.equal(parsed.timeline.moves[0].san, 'e4');
    assert.equal(parsed.timeline.moves[0].color, 'w');
    assert.equal(parsed.timeline.moves[5].san, 'g6');
    assert.equal(parsed.timeline.moves[5].color, 'b');
    assert.ok(parsed.timeline.moves[3].fenBefore.includes(' b '));
    assert.ok(parsed.timeline.moves[3].fenAfter.includes(' w '));
  });

  it('supports PGN starting from a custom FEN header', () => {
    const pgn = `[Event "Endgame"]
[FEN "6k1/5ppp/8/8/8/5P2/r5PP/4R1K1 w - - 0 1"]

1. Re8# 1-0`;

    const parsed = parsePgnTimeline(pgn);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.timeline.moves.length, 1);
    assert.equal(parsed.timeline.moves[0].isCheckmate, true);
  });
});

describe('puzzleBuilder — building and validating custom puzzles', () => {
  it('builds a valid PuzzleDefinition and detects mate1 category', () => {
    const fen = '6k1/5ppp/8/8/8/5P2/r5PP/4R1K1 w - - 0 1';
    const suggested = suggestPuzzleCategoryFromMoves(fen, ['Re8#']);
    assert.equal(suggested, 'mate1');

    const built = buildCustomPuzzleDefinition({
      title: 'Слабость 8-й горизонтали',
      description: 'Поставьте мат ладьёй.',
      fen,
      solutionMoves: ['Re8#'],
      category: 'mate1',
      difficulty: 'beginner',
      rating: 900,
      themes: ['Мат по 8-й', 'Ладья'],
      hintTheme: 'Атакуйте по открытой вертикали.',
      hintPiece: 'Сделайте ход ладьёй.',
    });

    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.ok(built.puzzle.id.startsWith('crm-'));
    assert.equal(built.puzzle.sideToMove, 'w');
    assert.deepEqual(built.puzzle.solutionMoves, ['Re8#']);
  });

  it('rejects even-ply solution lines that end on opponent move', () => {
    const built = buildCustomPuzzleDefinition({
      title: 'Незавершённая линия',
      description: 'Тест',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      solutionMoves: ['e4', 'e5'],
      category: 'tactics',
      difficulty: 'easy',
      rating: 1100,
      themes: [],
      hintTheme: '',
      hintPiece: '',
    });

    assert.equal(built.ok, false);
  });

  it('rejects mate2 category when final move is not checkmate', () => {
    const built = buildCustomPuzzleDefinition({
      title: 'Ошибочный мат',
      description: 'Не мат',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      solutionMoves: ['e4', 'e5', 'Nf3'],
      category: 'mate2',
      difficulty: 'easy',
      rating: 1100,
      themes: [],
      hintTheme: '',
      hintPiece: '',
    });

    assert.equal(built.ok, false);
  });

  it('rejects descriptions longer than 500 characters and sanitizes oversized sourcePgn', () => {
    const built = buildCustomPuzzleDefinition({
      title: 'Длинное описание',
      description: 'а'.repeat(501),
      fen: '6k1/5ppp/8/8/8/5P2/r5PP/4R1K1 w - - 0 1',
      solutionMoves: ['Re8#'],
      category: 'mate1',
      difficulty: 'beginner',
      rating: 900,
      themes: [],
      hintTheme: '',
      hintPiece: '',
    });

    assert.equal(built.ok, false);

    const commentedPgn = `1. e4 {${'x'.repeat(35000)}} e5 2. Nf3 Nc6`;
    const stripped = sanitizeSourcePgnForStorage(commentedPgn);
    assert.equal(stripped, '1. e4 e5 2. Nf3 Nc6');

    const hugeUnstrippable = '1. e4 '.repeat(7000);
    assert.equal(sanitizeSourcePgnForStorage(hugeUnstrippable), null);
  });

  it('parses and validates optional alternativeMoves in custom puzzles', () => {
    assert.deepEqual(parseAlternativeMovesInput('Qd8#, Qa7+, Qd8#; '), ['Qd8#', 'Qa7+']);

    const valid = buildCustomPuzzleDefinition({
      title: 'Эндшпиль с вариантами',
      description: 'Найдите мат.',
      fen: '1k6/3Q4/1K6/8/8/8/8/8 w - - 0 1',
      solutionMoves: ['Qb7#'],
      alternativeMoves: {0: ['Qd8#', 'Qa7']},
      category: 'mate1',
      difficulty: 'easy',
      rating: 1000,
      themes: ['Мат ферзём'],
      hintTheme: '',
      hintPiece: '',
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.deepEqual(valid.puzzle.alternativeMoves, {0: ['Qd8#', 'Qa7']});
    }

    const invalid = buildCustomPuzzleDefinition({
      title: 'Неверный альтернативный ход',
      description: 'Тест',
      fen: '1k6/3Q4/1K6/8/8/8/8/8 w - - 0 1',
      solutionMoves: ['Qb7#'],
      alternativeMoves: {0: ['Qh9#']},
      category: 'mate1',
      difficulty: 'easy',
      rating: 1000,
      themes: [],
      hintTheme: '',
      hintPiece: '',
    });
    assert.equal(invalid.ok, false);
  });
});
