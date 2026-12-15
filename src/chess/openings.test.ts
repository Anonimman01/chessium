import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  OPENING_BOOK_CATALOG,
  detectOpeningFromMoves,
  detectOpeningFromPgn,
} from './analysisEvaluator';

describe('ECO opening book and detection', () => {
  it('matches the longest specific ECO opening line first', () => {
    const chigorin = detectOpeningFromMoves([
      {san: 'e4'},
      {san: 'e5'},
      {san: 'Nf3'},
      {san: 'Nc6'},
      {san: 'Bb5'},
      {san: 'a6'},
      {san: 'Ba4'},
      {san: 'Nf6'},
      {san: 'O-O'},
      {san: 'Be7'},
      {san: 'Re1'},
      {san: 'b5'},
      {san: 'Bb3'},
      {san: 'd6'},
      {san: 'c3'},
      {san: 'O-O'},
    ]);
    assert.deepEqual(chigorin, {
      eco: 'C92',
      name: 'Испанская партия: Система Чигорина',
    });

    const ruyBase = detectOpeningFromMoves([
      {san: 'e4'},
      {san: 'e5'},
      {san: 'Nf3'},
      {san: 'Nc6'},
      {san: 'Bb5'},
    ]);
    assert.deepEqual(ruyBase, {
      eco: 'C60',
      name: 'Испанская партия (Руи Лопес)',
    });
  });

  it('detects openings from raw PGN strings and rejects custom non-standard FEN setups', () => {
    const sicilianDragon = detectOpeningFromPgn(
      '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7'
    );
    assert.deepEqual(sicilianDragon, {
      eco: 'B70',
      name: 'Сицилианская защита: Вариант дракона',
    });

    const nimzo = detectOpeningFromPgn('1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O');
    assert.deepEqual(nimzo, {
      eco: 'E20',
      name: 'Защита Нимцовича',
    });

    const customFen = detectOpeningFromPgn(
      '[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n1. e4'
    );
    assert.equal(customFen, null);
    assert.ok(OPENING_BOOK_CATALOG.length >= 60);
  });
});
