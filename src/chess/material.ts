export type CapturedPieceType = 'q' | 'r' | 'b' | 'n' | 'p';

export const MATERIAL_PIECE_ORDER: readonly CapturedPieceType[] = [
  'q',
  'r',
  'b',
  'n',
  'p',
];

export const MATERIAL_PIECE_VALUES: Record<CapturedPieceType, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

export const STARTING_PIECE_COUNTS: Record<CapturedPieceType, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

export interface MaterialBalance {
  whiteMaterial: number;
  blackMaterial: number;
  /** Black pieces missing from the board (captured by White), sorted Q -> R -> B -> N -> P. */
  capturedByWhite: CapturedPieceType[];
  /** White pieces missing from the board (captured by Black), sorted Q -> R -> B -> N -> P. */
  capturedByBlack: CapturedPieceType[];
  /** Positive material advantage for White in pawn units (0 if equal or behind). */
  whiteAdvantage: number;
  /** Positive material advantage for Black in pawn units (0 if equal or behind). */
  blackAdvantage: number;
}

const EMPTY_BALANCE: MaterialBalance = {
  whiteMaterial: 0,
  blackMaterial: 0,
  capturedByWhite: [],
  capturedByBlack: [],
  whiteAdvantage: 0,
  blackAdvantage: 0,
};

function createEmptyCounts(): Record<CapturedPieceType, number> {
  return {q: 0, r: 0, b: 0, n: 0, p: 0};
}

function isCapturedPieceType(ch: string): ch is CapturedPieceType {
  return ch === 'q' || ch === 'r' || ch === 'b' || ch === 'n' || ch === 'p';
}

/**
 * Computes remaining material, captured pieces, and net material advantage from a FEN string.
 * Promotions are reflected honestly in material totals, while missing counts are clamped at 0
 * so promoted extra pieces never produce negative captures.
 */
export function computeMaterialBalance(fen: string): MaterialBalance {
  if (typeof fen !== 'string') return EMPTY_BALANCE;
  const placement = fen.trim().split(/\s+/)[0];
  if (!placement) return EMPTY_BALANCE;

  const ranks = placement.split('/');
  if (ranks.length !== 8) return EMPTY_BALANCE;

  const whiteCounts = createEmptyCounts();
  const blackCounts = createEmptyCounts();

  for (const rank of ranks) {
    let files = 0;
    for (let i = 0; i < rank.length; i += 1) {
      const ch = rank[i];
      if (ch >= '1' && ch <= '8') {
        files += Number(ch);
        continue;
      }

      const lower = ch.toLowerCase();
      if (lower === 'k') {
        files += 1;
        continue;
      }

      if (!isCapturedPieceType(lower)) {
        return EMPTY_BALANCE;
      }

      if (ch === lower) {
        blackCounts[lower] += 1;
      } else {
        whiteCounts[lower] += 1;
      }
      files += 1;
    }

    if (files !== 8) return EMPTY_BALANCE;
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  const capturedByWhite: CapturedPieceType[] = [];
  const capturedByBlack: CapturedPieceType[] = [];

  for (const type of MATERIAL_PIECE_ORDER) {
    const value = MATERIAL_PIECE_VALUES[type];
    whiteMaterial += whiteCounts[type] * value;
    blackMaterial += blackCounts[type] * value;

    const missingBlack = Math.max(0, STARTING_PIECE_COUNTS[type] - blackCounts[type]);
    for (let i = 0; i < missingBlack; i += 1) {
      capturedByWhite.push(type);
    }

    const missingWhite = Math.max(0, STARTING_PIECE_COUNTS[type] - whiteCounts[type]);
    for (let i = 0; i < missingWhite; i += 1) {
      capturedByBlack.push(type);
    }
  }

  const diff = whiteMaterial - blackMaterial;

  return {
    whiteMaterial,
    blackMaterial,
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: diff > 0 ? diff : 0,
    blackAdvantage: diff < 0 ? -diff : 0,
  };
}
