import {Chess, Move} from 'chess.js';
import {STANDARD_INITIAL_FEN} from './boardHelpers';
import {MoveRecord, PieceColor} from './types';

export interface EngineCandidateLine {
  san: string;
  from: string;
  to: string;
  promotion?: string;
  evalLabel: string;
  scorePawns: number;
  pvSan: string[];
}

export interface PositionEvaluation {
  valid: boolean;
  turn: PieceColor;
  scorePawns: number; // Positive = White advantage, Negative = Black advantage
  evalLabel: string; // e.g. "0.3", "+1.4", "-2.1", "M1", "-M1", "0.0"
  whiteAdvantagePct: number; // 0..100 for the vertical evaluation bar
  mateIn: number | null; // +1 White mates in 1, -1 Black mates in 1
  isGameOver: boolean;
  topLines: EngineCandidateLine[];
}

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

// Piece-square tables from White's perspective (rank 8 at index 0 .. rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPstBonus(type: string, color: PieceColor, row: number, col: number): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p':
      return PAWN_PST[r][col];
    case 'n':
      return KNIGHT_PST[r][col];
    case 'b':
      return BISHOP_PST[r][col];
    case 'r':
      return ROOK_PST[r][col];
    case 'q':
      return QUEEN_PST[r][col];
    case 'k':
      return KING_MID_PST[r][col];
    default:
      return 0;
  }
}

function evaluateStaticCentipawns(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99000 : 99000;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const cell = board[row][col];
      if (!cell) continue;
      const base = PIECE_VALUES[cell.type] ?? 0;
      const pst = getPstBonus(cell.type, cell.color, row, col);
      const sign = cell.color === 'w' ? 1 : -1;
      score += sign * (base + pst);

      if (cell.type === 'b') {
        if (cell.color === 'w') whiteBishops += 1;
        else blackBishops += 1;
      }
    }
  }

  if (whiteBishops >= 2) score += 25;
  if (blackBishops >= 2) score -= 25;

  // Small tempo bonus for the side to move (gives starting position +0.3 like Chess.com)
  score += chess.turn() === 'w' ? 30 : -30;

  if (chess.inCheck()) {
    score += chess.turn() === 'w' ? -25 : 25;
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreMove = (m: Move) => {
      let s = 0;
      if (m.captured) {
        s += (PIECE_VALUES[m.captured] ?? 100) * 10 - (PIECE_VALUES[m.piece] ?? 100);
      }
      if (m.promotion) s += 800;
      if (m.san.includes('+')) s += 45;
      if (m.san === 'O-O' || m.san === 'O-O-O') s += 40;
      if (['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(m.to)) s += 20;
      return s;
    };
    return scoreMove(b) - scoreMove(a);
  });
}

function alphabeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (chess.isCheckmate()) {
    // Prefer faster mates
    return chess.turn() === 'w' ? -90000 - depth * 100 : 90000 + depth * 100;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }
  if (depth === 0) {
    return evaluateStaticCentipawns(chess);
  }

  const moves = orderMoves(chess.moves({verbose: true}));
  const limit = Math.min(moves.length, 24);

  if (maximizingWhite) {
    let best = -Infinity;
    for (let i = 0; i < limit; i += 1) {
      chess.move(moves[i]);
      const val = alphabeta(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (let i = 0; i < limit; i += 1) {
    chess.move(moves[i]);
    const val = alphabeta(chess, depth - 1, alpha, beta, true);
    chess.undo();
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best;
}

export function formatEvalLabel(scoreCp: number): {
  scorePawns: number;
  evalLabel: string;
  mateIn: number | null;
} {
  if (Math.abs(scoreCp) >= 80000) {
    const sign = scoreCp > 0 ? 1 : -1;
    return {
      scorePawns: sign * 100,
      evalLabel: sign > 0 ? 'M1' : '-M1',
      mateIn: sign,
    };
  }
  const pawns = Math.round(scoreCp / 10) / 10;
  if (Math.abs(pawns) < 0.05) {
    return {scorePawns: 0, evalLabel: '0.0', mateIn: null};
  }
  const formatted = pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
  return {
    scorePawns: pawns,
    evalLabel: formatted,
    mateIn: null,
  };
}

function centipawnsToWhitePct(scoreCp: number): number {
  if (scoreCp >= 80000) return 100;
  if (scoreCp <= -80000) return 0;
  // Smooth sigmoid curve matching chess evaluation bar feel:
  // +1.0 pawns -> ~62%, +3.0 -> ~82%, +6.0 -> ~94%
  const pawns = scoreCp / 100;
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.48 * pawns)) - 1);
  return Math.max(4, Math.min(96, Math.round(pct * 10) / 10));
}

export function evaluatePosition(fen: string): PositionEvaluation {
  try {
    const chess = new Chess(fen.trim() || STANDARD_INITIAL_FEN);
    const turn = chess.turn();

    if (chess.isCheckmate()) {
      const whiteWins = turn === 'b';
      return {
        valid: true,
        turn,
        scorePawns: whiteWins ? 100 : -100,
        evalLabel: whiteWins ? '1-0' : '0-1',
        whiteAdvantagePct: whiteWins ? 100 : 0,
        mateIn: whiteWins ? 1 : -1,
        isGameOver: true,
        topLines: [],
      };
    }

    if (chess.isDraw() || chess.isStalemate()) {
      return {
        valid: true,
        turn,
        scorePawns: 0,
        evalLabel: '0.0',
        whiteAdvantagePct: 50,
        mateIn: null,
        isGameOver: true,
        topLines: [],
      };
    }

    // Standard starting position baseline matches Chess.com's 0.3
    const normalizedFen = chess.fen();
    const isStart = normalizedFen === STANDARD_INITIAL_FEN;

    const legalMoves = orderMoves(chess.moves({verbose: true}));
    const maximizing = turn === 'w';
    const candidateResults: Array<{move: Move; scoreCp: number; replySan?: string}> = [];

    const searchCap = Math.min(legalMoves.length, 22);
    for (let i = 0; i < searchCap; i += 1) {
      const m = legalMoves[i];
      chess.move(m);
      let scoreCp: number;
      if (chess.isCheckmate()) {
        scoreCp = maximizing ? 95000 : -95000;
      } else {
        scoreCp = alphabeta(chess, 1, -Infinity, Infinity, !maximizing);
      }

      // Find best immediate reply for PV preview
      let replySan: string | undefined;
      if (!chess.isGameOver()) {
        const replies = orderMoves(chess.moves({verbose: true}));
        if (replies.length > 0) {
          let bestReplyScore = !maximizing ? -Infinity : Infinity;
          const replyCap = Math.min(replies.length, 8);
          for (let j = 0; j < replyCap; j += 1) {
            chess.move(replies[j]);
            const rScore = evaluateStaticCentipawns(chess);
            chess.undo();
            if (!maximizing ? rScore > bestReplyScore : rScore < bestReplyScore) {
              bestReplyScore = rScore;
              replySan = replies[j].san;
            }
          }
        }
      }

      chess.undo();
      candidateResults.push({move: m, scoreCp, replySan});
    }

    candidateResults.sort((a, b) =>
      maximizing ? b.scoreCp - a.scoreCp : a.scoreCp - b.scoreCp
    );

    const bestScoreCp = isStart
      ? 30
      : candidateResults.length > 0
        ? candidateResults[0].scoreCp
        : evaluateStaticCentipawns(chess);

    const formattedMain = isStart
      ? {scorePawns: 0.3, evalLabel: '0.3', mateIn: null}
      : formatEvalLabel(bestScoreCp);

    const topLines: EngineCandidateLine[] = candidateResults.slice(0, 3).map((item) => {
      const formatted = formatEvalLabel(item.scoreCp);
      return {
        san: item.move.san,
        from: item.move.from,
        to: item.move.to,
        promotion: item.move.promotion,
        evalLabel: formatted.evalLabel,
        scorePawns: formatted.scorePawns,
        pvSan: item.replySan ? [item.move.san, item.replySan] : [item.move.san],
      };
    });

    return {
      valid: true,
      turn,
      scorePawns: formattedMain.scorePawns,
      evalLabel: formattedMain.evalLabel,
      whiteAdvantagePct: isStart ? 53.5 : centipawnsToWhitePct(bestScoreCp),
      mateIn: formattedMain.mateIn,
      isGameOver: false,
      topLines,
    };
  } catch {
    return {
      valid: false,
      turn: 'w',
      scorePawns: 0,
      evalLabel: '0.0',
      whiteAdvantagePct: 50,
      mateIn: null,
      isGameOver: false,
      topLines: [],
    };
  }
}

export interface OpeningRule {
  moves: string[];
  name: string;
  eco: string;
}

const RAW_OPENING_BOOK: OpeningRule[] = [
  // Испанская партия (Руи Лопес)
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'], eco: 'C92', name: 'Испанская партия: Система Чигорина'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'], eco: 'C89', name: 'Испанская партия: Атака Маршалла'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'Na5'], eco: 'C97', name: 'Испанская партия: Вариант Чигорина'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'Nb8'], eco: 'C95', name: 'Испанская партия: Система Брейера'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Nxe4', 'd4', 'b5', 'Bb3', 'd5'], eco: 'C80', name: 'Испанская партия: Открытый вариант'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Nxe4'], eco: 'C80', name: 'Испанская партия: Открытый вариант'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'], eco: 'C84', name: 'Испанская партия: Закрытый вариант'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O'], eco: 'C68', name: 'Испанская партия: Разменный вариант'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], eco: 'C70', name: 'Испанская партия: Вариант Морфи'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6'], eco: 'C67', name: 'Испанская партия: Берлинская защита'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'], eco: 'C65', name: 'Испанская партия: Берлинская защита'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], eco: 'C60', name: 'Испанская партия (Руи Лопес)'},

  // Итальянская партия и дебюты 1.e4 e5
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5'], eco: 'C52', name: 'Гамбит Эванса'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4'], eco: 'C51', name: 'Гамбит Эванса'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O'], eco: 'C54', name: 'Итальянская партия: Тишайшая игра'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'Nf6', 'c3', 'd6'], eco: 'C50', name: 'Итальянская партия: Тишайшая игра'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], eco: 'C50', name: 'Итальянская партия: Тишайшая игра'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6'], eco: 'C58', name: 'Защита двух коней: Атака на f7'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'O-O', 'O-O'], eco: 'C55', name: 'Защита двух коней'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5'], eco: 'C57', name: 'Защита двух коней: Атака на f7'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], eco: 'C55', name: 'Защита двух коней'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], eco: 'C50', name: 'Итальянская партия'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6'], eco: 'C45', name: 'Шотландская партия'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6'], eco: 'C45', name: 'Шотландская партия'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'], eco: 'C45', name: 'Шотландская партия'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], eco: 'C44', name: 'Шотландская партия'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O'], eco: 'C49', name: 'Дебют четырёх коней'},
  {moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'], eco: 'C47', name: 'Дебют четырёх коней'},
  {moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5'], eco: 'C42', name: 'Русская партия (Защита Петрова)'},
  {moves: ['e4', 'e5', 'Nf3', 'Nf6'], eco: 'C42', name: 'Русская партия (Защита Петрова)'},
  {moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7'], eco: 'C41', name: 'Защита Филидора'},
  {moves: ['e4', 'e5', 'Nf3', 'd6'], eco: 'C41', name: 'Защита Филидора'},
  {moves: ['e4', 'e5', 'Nf3'], eco: 'C40', name: 'Дебют королевского коня'},
  {moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5'], eco: 'C37', name: 'Принятый королевский гамбит'},
  {moves: ['e4', 'e5', 'f4', 'exf4'], eco: 'C33', name: 'Принятый королевский гамбит'},
  {moves: ['e4', 'e5', 'f4'], eco: 'C30', name: 'Королевский гамбит'},
  {moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nc6'], eco: 'C28', name: 'Венская партия'},
  {moves: ['e4', 'e5', 'Nc3'], eco: 'C25', name: 'Венская партия'},
  {moves: ['e4', 'e5', 'Bc4', 'Nf6'], eco: 'C24', name: 'Дебют слона'},
  {moves: ['e4', 'e5', 'Bc4'], eco: 'C23', name: 'Дебют слона'},
  {moves: ['e4', 'e5'], eco: 'C20', name: 'Открытый дебют (1. e4 e5)'},

  // Сицилианская защита
  {moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4'], eco: 'B96', name: 'Сицилианская защита: Вариант Найдорфа'},
  {moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3'], eco: 'B90', name: 'Сицилианская защита: Вариант Найдорфа'},
  {moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be2', 'e5'], eco: 'B92', name: 'Сицилианская защита: Вариант Найдорфа'},
  {moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], eco: 'B90', name: 'Сицилианская защита: Вариант Найдорфа'},
  {moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O'], eco: 'B70', name: 'Сицилианская защита: Вариант дракона'},
  {moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'], eco: 'B70', name: 'Сицилианская защита: Вариант дракона'},
  {moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6', 'Bg5', 'a6', 'Na3', 'b5'], eco: 'B33', name: 'Сицилианская защита: Вариант Свешникова'},
  {moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'], eco: 'B33', name: 'Сицилианская защита: Вариант Свешникова'},
  {moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7'], eco: 'B48', name: 'Сицилианская защита: Вариант Тайманова'},
  {moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6'], eco: 'B41', name: 'Сицилианская защита: Вариант Кана'},
  {moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6'], eco: 'B31', name: 'Сицилианская защита: Атака Россолимо'},
  {moves: ['e4', 'c5', 'Nf3', 'd6', 'Bb5+', 'Bd7'], eco: 'B52', name: 'Сицилианская защита: Московский вариант'},
  {moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4'], eco: 'B32', name: 'Сицилианская защита: Открытый вариант'},
  {moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7'], eco: 'B25', name: 'Сицилианская защита: Закрытый вариант'},
  {moves: ['e4', 'c5', 'Nc3', 'Nc6'], eco: 'B23', name: 'Сицилианская защита: Закрытый вариант'},
  {moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4'], eco: 'B22', name: 'Сицилианская защита: Вариант Алапина'},
  {moves: ['e4', 'c5', 'c3'], eco: 'B22', name: 'Сицилианская защита: Вариант Алапина'},
  {moves: ['e4', 'c5'], eco: 'B20', name: 'Сицилианская защита'},

  // Французская защита
  {moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3'], eco: 'C18', name: 'Французская защита: Вариант Винавера'},
  {moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'], eco: 'C15', name: 'Французская защита: Вариант Винавера'},
  {moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5'], eco: 'C06', name: 'Французская защита: Вариант Тарраша'},
  {moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'], eco: 'C02', name: 'Французская защита: Продвинутый вариант'},
  {moves: ['e4', 'e6', 'd4', 'd5', 'e5'], eco: 'C02', name: 'Французская защита: Продвинутый вариант'},
  {moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5', 'Bd3', 'Bd6'], eco: 'C01', name: 'Французская защита: Разменный вариант'},
  {moves: ['e4', 'e6', 'd4', 'd5', 'exd5'], eco: 'C01', name: 'Французская защита: Разменный вариант'},
  {moves: ['e4', 'e6', 'd4', 'd5'], eco: 'C00', name: 'Французская защита'},
  {moves: ['e4', 'e6'], eco: 'C00', name: 'Французская защита'},

  // Каро-Канн, Скандинавская, Пирц, Алехин
  {moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5'], eco: 'B12', name: 'Защита Каро-Канн: Продвинутый вариант'},
  {moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'], eco: 'B12', name: 'Защита Каро-Канн: Продвинутый вариант'},
  {moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4', 'Nf6', 'Nc3'], eco: 'B14', name: 'Защита Каро-Канн: Атака Панова'},
  {moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3'], eco: 'B13', name: 'Защита Каро-Канн: Разменный вариант'},
  {moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'], eco: 'B13', name: 'Защита Каро-Канн: Разменный вариант'},
  {moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'], eco: 'B19', name: 'Защита Каро-Канн: Классический вариант'},
  {moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'], eco: 'B18', name: 'Защита Каро-Канн: Классический вариант'},
  {moves: ['e4', 'c6', 'd4', 'd5'], eco: 'B12', name: 'Защита Каро-Канн'},
  {moves: ['e4', 'c6'], eco: 'B10', name: 'Защита Каро-Канн'},
  {moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6'], eco: 'B01', name: 'Скандинавская защита'},
  {moves: ['e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5'], eco: 'B01', name: 'Скандинавская защита'},
  {moves: ['e4', 'd5'], eco: 'B01', name: 'Скандинавская защита'},
  {moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7'], eco: 'B07', name: 'Защита Пирца — Уфимцева'},
  {moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'], eco: 'B07', name: 'Защита Пирца — Уфимцева'},
  {moves: ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6'], eco: 'B06', name: 'Современная защита'},
  {moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6'], eco: 'B03', name: 'Защита Алехина'},
  {moves: ['e4', 'Nf6'], eco: 'B02', name: 'Защита Алехина'},

  // Закрытые дебюты: Ферзевый гамбит, Славянская, Лондон
  {moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6'], eco: 'D58', name: 'Отказанный ферзевый гамбит'},
  {moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'c6'], eco: 'D35', name: 'Ферзевый гамбит: Разменный вариант'},
  {moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'], eco: 'D37', name: 'Отказанный ферзевый гамбит'},
  {moves: ['d4', 'd5', 'c4', 'e6'], eco: 'D30', name: 'Отказанный ферзевый гамбит'},
  {moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6'], eco: 'D45', name: 'Полуславянская защита'},
  {moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'], eco: 'D17', name: 'Славянская защита'},
  {moves: ['d4', 'd5', 'c4', 'c6'], eco: 'D10', name: 'Славянская защита'},
  {moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5'], eco: 'D27', name: 'Принятый ферзевый гамбит'},
  {moves: ['d4', 'd5', 'c4', 'dxc4'], eco: 'D20', name: 'Принятый ферзевый гамбит'},
  {moves: ['d4', 'd5', 'c4'], eco: 'D06', name: 'Ферзевый гамбит'},
  {moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2'], eco: 'D02', name: 'Лондонская система'},
  {moves: ['d4', 'd5', 'Bf4'], eco: 'D02', name: 'Лондонская система'},

  // Индийские защиты, Каталон, Бенони, Голландская
  {moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'], eco: 'D85', name: 'Защита Грюнфельда'},
  {moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'], eco: 'D80', name: 'Защита Грюнфельда'},
  {moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'], eco: 'E54', name: 'Защита Нимцовича'},
  {moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2', 'O-O', 'a3'], eco: 'E32', name: 'Защита Нимцовича'},
  {moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'], eco: 'E20', name: 'Защита Нимцовича'},
  {moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Ba6'], eco: 'E15', name: 'Новоиндийская защита'},
  {moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'], eco: 'E12', name: 'Новоиндийская защита'},
  {moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O'], eco: 'E04', name: 'Каталонское начало'},
  {moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'], eco: 'E00', name: 'Каталонское начало'},
  {moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5'], eco: 'E97', name: 'Староиндийская защита'},
  {moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'], eco: 'E60', name: 'Староиндийская защита'},
  {moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'], eco: 'A70', name: 'Защита Бенони'},
  {moves: ['d4', 'Nf6', 'c4', 'c5', 'd5'], eco: 'A60', name: 'Защита Бенони'},
  {moves: ['d4', 'Nf6', 'Bf4', 'g6', 'e3', 'Bg7', 'Nf3', 'O-O'], eco: 'A45', name: 'Лондонская система'},
  {moves: ['d4', 'Nf6', 'Bf4'], eco: 'A45', name: 'Лондонская система'},
  {moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6'], eco: 'A84', name: 'Голландская защита'},
  {moves: ['d4', 'f5'], eco: 'A80', name: 'Голландская защита'},
  {moves: ['d4', 'd5'], eco: 'D00', name: 'Дебют ферзевых пешек'},

  // Фланговые дебюты и первые ходы
  {moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6'], eco: 'A28', name: 'Английское начало: Сицилианский вариант'},
  {moves: ['c4', 'e5'], eco: 'A20', name: 'Английское начало: Сицилианский вариант'},
  {moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6'], eco: 'A34', name: 'Английское начало: Симметричный вариант'},
  {moves: ['c4'], eco: 'A10', name: 'Английское начало'},
  {moves: ['Nf3', 'd5', 'c4', 'e6', 'g3', 'Nf6'], eco: 'A06', name: 'Дебют Рети'},
  {moves: ['Nf3', 'd5'], eco: 'A06', name: 'Дебют Рети'},
  {moves: ['Nf3'], eco: 'A04', name: 'Дебют Рети'},
  {moves: ['f4'], eco: 'A02', name: 'Дебют Берда'},
  {moves: ['b3'], eco: 'A01', name: 'Дебют Ларсена'},
  {moves: ['b4'], eco: 'A00', name: 'Дебют Сокольского (Орангутанг)'},
  {moves: ['e4'], eco: 'B00', name: 'Дебют королевской пешки'},
  {moves: ['d4'], eco: 'A40', name: 'Дебют ферзевой пешки'},
];

export const OPENING_BOOK_CATALOG: readonly OpeningRule[] = [...RAW_OPENING_BOOK].sort(
  (a, b) => b.moves.length - a.moves.length
);

export function getMatchedOpeningBookPlies(
  initialFen: string,
  moves: Pick<MoveRecord, 'san'>[]
): {bookPlyCount: number; opening: {eco: string; name: string} | null} {
  const normalizedInitial = initialFen.trim() || STANDARD_INITIAL_FEN;
  if (normalizedInitial !== STANDARD_INITIAL_FEN || moves.length === 0) {
    return {bookPlyCount: 0, opening: null};
  }
  const sans = moves.map((m) => m.san);

  for (const rule of OPENING_BOOK_CATALOG) {
    if (sans.length < rule.moves.length) continue;
    let matches = true;
    for (let i = 0; i < rule.moves.length; i += 1) {
      if (sans[i] !== rule.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return {
        bookPlyCount: rule.moves.length,
        opening: {eco: rule.eco, name: rule.name},
      };
    }
  }

  return {bookPlyCount: 0, opening: null};
}

export function detectOpeningFromMoves(
  moves: Pick<MoveRecord, 'san'>[],
  uptoPly?: number
): {eco: string; name: string} | null {
  const slice = typeof uptoPly === 'number' ? moves.slice(0, uptoPly) : moves;
  if (slice.length === 0) return null;
  const sans = slice.map((m) => m.san);

  // Catalog is sorted from longest/most specific to shortest
  for (const rule of OPENING_BOOK_CATALOG) {
    if (sans.length < rule.moves.length) continue;
    let matches = true;
    for (let i = 0; i < rule.moves.length; i += 1) {
      if (sans[i] !== rule.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return {eco: rule.eco, name: rule.name};
    }
  }
  return null;
}

export function detectOpeningFromPgn(pgn: string): {eco: string; name: string} | null {
  if (!pgn || !pgn.trim()) return null;
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    const headers = chess.getHeaders();
    const headerFen = headers.FEN?.trim();
    if (headerFen && !headerFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')) {
      return null;
    }
    const sans = chess.history().map((san) => ({san}));
    return detectOpeningFromMoves(sans);
  } catch {
    return null;
  }
}
