import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  OPENING_BOOK_CATALOG,
  detectOpeningFromMoves,
  detectOpeningFromPgn,
  getMatchedOpeningBookPlies,
} from './analysisEvaluator';
import {STANDARD_INITIAL_FEN} from './boardHelpers';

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
    assert.ok(OPENING_BOOK_CATALOG.length >= 100);
  });

  it('matches 100% theoretical book prefix plies so opening analysis can skip them', () => {
    const sicilian = getMatchedOpeningBookPlies(STANDARD_INITIAL_FEN, [
      {san: 'e4'},
      {san: 'c5'},
      {san: 'Nf3'},
      {san: 'd6'},
      {san: 'd4'},
      {san: 'cxd4'},
      {san: 'Nxd4'},
      {san: 'Nf6'},
      {san: 'Nc3'},
      {san: 'a6'},
      {san: 'Bg5'},
      {san: 'e6'},
      {san: 'f4'},
      {san: 'Be7'},
    ]);
    assert.equal(sicilian.bookPlyCount, 13);
    assert.equal(sicilian.opening?.eco, 'B96');

    const nonStandard = getMatchedOpeningBookPlies(
      '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
      [{san: 'e4'}]
    );
    assert.equal(nonStandard.bookPlyCount, 0);
  });
});

