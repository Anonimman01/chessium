import {Chess, Square} from 'chess.js';
import {MoveInput} from './gameModel';
import {ChessPieceType, PieceColor, PromotionPieceType} from './types';

export const STANDARD_INITIAL_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type BoardOrientation = 'w' | 'b';

export interface BoardPiece {
  type: ChessPieceType;
  color: PieceColor;
}

export interface BoardSquareMeta {
  square: string;
  file: string;
  rank: string;
  rowIndex: number;
  colIndex: number;
  isLight: boolean;
  showFileLabel: boolean;
  showRankLabel: boolean;
}

export interface ParsedFenPosition {
  valid: boolean;
  fen: string;
  pieces: Record<string, BoardPiece>;
  turn: PieceColor;
  inCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  isGameOver: boolean;
  checkedKingSquare: string | null;
}

export interface LegalMoveTarget {
  to: string;
  isCapture: boolean;
  isPromotion: boolean;
  isCastling: boolean;
  isEnPassant: boolean;
  san: string;
}

export type ApplyFenMoveResult =
  | {
      ok: true;
      fenAfter: string;
      san: string;
      from: string;
      to: string;
      color: PieceColor;
      promotion?: PromotionPieceType;
      captured?: ChessPieceType;
      isCheck: boolean;
      isCheckmate: boolean;
      isStalemate: boolean;
      isDraw: boolean;
    }
  | {
      ok: false;
      error: string;
    };

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS_DESC = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function getBoardSquares(orientation: BoardOrientation = 'w'): BoardSquareMeta[] {
  const orderedRanks = orientation === 'w' ? RANKS_DESC : [...RANKS_DESC].reverse();
  const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const squares: BoardSquareMeta[] = [];

  orderedRanks.forEach((rank, rowIndex) => {
    orderedFiles.forEach((file, colIndex) => {
      const fileIndex = FILES.indexOf(file);
      const rankNum = Number(rank);
      const isLight = (fileIndex + rankNum) % 2 === 0;

      squares.push({
        square: `${file}${rank}`,
        file,
        rank,
        rowIndex,
        colIndex,
        isLight,
        showFileLabel: rowIndex === 7,
        showRankLabel: colIndex === 0,
      });
    });
  });

  return squares;
}

export function parseFenPosition(fen: string): ParsedFenPosition {
  const trimmed = fen.trim();
  let chess: Chess;
  let valid = true;

  try {
    chess = new Chess(trimmed);
  } catch {
    valid = false;
    chess = new Chess(STANDARD_INITIAL_FEN);
  }

  const pieces: Record<string, BoardPiece> = {};
  const board = chess.board();
  const turn = chess.turn();
  const inCheck = chess.inCheck();
  let checkedKingSquare: string | null = null;

  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const cell = board[row]?.[col];
      if (!cell) continue;
      pieces[cell.square] = {
        type: cell.type,
        color: cell.color,
      };
      if (inCheck && cell.type === 'k' && cell.color === turn) {
        checkedKingSquare = cell.square;
      }
    }
  }

  return {
    valid,
    fen: chess.fen(),
    pieces,
    turn,
    inCheck,
    isCheckmate: chess.isCheckmate(),
    isStalemate: chess.isStalemate(),
    isDraw: chess.isDraw(),
    isGameOver: chess.isGameOver(),
    checkedKingSquare,
  };
}

export function getLegalMoveTargets(fen: string, fromSquare: string): LegalMoveTarget[] {
  try {
    const chess = new Chess(fen.trim());
    const verboseMoves = chess.moves({
      square: fromSquare as Square,
      verbose: true,
    });

    const deduped = new Map<string, LegalMoveTarget>();
    for (const move of verboseMoves) {
      if (deduped.has(move.to)) continue;
      const isEnPassant = move.isEnPassant();
      const isCapture = Boolean(move.captured) || isEnPassant;
      const isCastling = move.isKingsideCastle() || move.isQueensideCastle();
      deduped.set(move.to, {
        to: move.to,
        isCapture,
        isPromotion: Boolean(move.promotion),
        isCastling,
        isEnPassant,
        san: move.san,
      });
    }

    return Array.from(deduped.values());
  } catch {
    return [];
  }
}

export function isPromotionMove(fen: string, fromSquare: string, toSquare: string): boolean {
  try {
    const chess = new Chess(fen.trim());
    const verboseMoves = chess.moves({
      square: fromSquare as Square,
      verbose: true,
    });
    return verboseMoves.some((move) => move.to === toSquare && Boolean(move.promotion));
  } catch {
    return false;
  }
}

export function applyFenMove(fen: string, input: MoveInput): ApplyFenMoveResult {
  try {
    const chess = new Chess(fen.trim());
    const executed = chess.move({
      from: input.from,
      to: input.to,
      promotion: input.promotion,
    });

    if (!executed) {
      return {ok: false, error: 'Недопустимый ход'};
    }

    return {
      ok: true,
      fenAfter: chess.fen(),
      san: executed.san,
      from: executed.from,
      to: executed.to,
      color: executed.color,
      promotion: executed.promotion as PromotionPieceType | undefined,
      captured: executed.captured,
      isCheck: chess.inCheck(),
      isCheckmate: chess.isCheckmate(),
      isStalemate: chess.isStalemate(),
      isDraw: chess.isDraw(),
    };
  } catch {
    return {ok: false, error: 'Недопустимый ход'};
  }
}

export function isPremovePromotionSquare(
  piece: BoardPiece | undefined,
  toSquare: string
): boolean {
  if (!piece || piece.type !== 'p') return false;
  if (!/^[a-h][1-8]$/.test(toSquare)) return false;
  return piece.color === 'w' ? toSquare[1] === '8' : toSquare[1] === '1';
}

export function getPremoveTargets(
  fen: string,
  fromSquare: string,
  playerColor: PieceColor
): string[] {
  if (!/^[a-h][1-8]$/.test(fromSquare)) return [];
  const parsed = parseFenPosition(fen);
  if (!parsed.valid) return [];

  const piece = parsed.pieces[fromSquare];
  if (!piece || piece.color !== playerColor) return [];

  const fileIdx = fromSquare.charCodeAt(0) - 97;
  const rankIdx = Number(fromSquare[1]) - 1;
  const targets = new Set<string>();

  const pushSquare = (f: number, r: number) => {
    if (f < 0 || f > 7 || r < 0 || r > 7) return;
    const sq = `${FILES[f]}${r + 1}`;
    if (sq !== fromSquare) {
      targets.add(sq);
    }
  };

  switch (piece.type) {
    case 'p': {
      const dir = piece.color === 'w' ? 1 : -1;
      const startRank = piece.color === 'w' ? 1 : 6;
      pushSquare(fileIdx, rankIdx + dir);
      if (rankIdx === startRank) {
        pushSquare(fileIdx, rankIdx + dir * 2);
      }
      pushSquare(fileIdx - 1, rankIdx + dir);
      pushSquare(fileIdx + 1, rankIdx + dir);
      break;
    }
    case 'n': {
      const offsets = [
        [1, 2],
        [2, 1],
        [2, -1],
        [1, -2],
        [-1, -2],
        [-2, -1],
        [-2, 1],
        [-1, 2],
      ];
      for (const [df, dr] of offsets) {
        pushSquare(fileIdx + df, rankIdx + dr);
      }
      break;
    }
    case 'k': {
      for (let df = -1; df <= 1; df += 1) {
        for (let dr = -1; dr <= 1; dr += 1) {
          if (df !== 0 || dr !== 0) {
            pushSquare(fileIdx + df, rankIdx + dr);
          }
        }
      }
      const homeRank = piece.color === 'w' ? 0 : 7;
      if (fileIdx === 4 && rankIdx === homeRank) {
        pushSquare(6, homeRank);
        pushSquare(2, homeRank);
      }
      break;
    }
    case 'b': {
      for (const [df, dr] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        for (let step = 1; step < 8; step += 1) {
          pushSquare(fileIdx + df * step, rankIdx + dr * step);
        }
      }
      break;
    }
    case 'r': {
      for (const [df, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        for (let step = 1; step < 8; step += 1) {
          pushSquare(fileIdx + df * step, rankIdx + dr * step);
        }
      }
      break;
    }
    case 'q': {
      for (const [df, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        for (let step = 1; step < 8; step += 1) {
          pushSquare(fileIdx + df * step, rankIdx + dr * step);
        }
      }
      break;
    }
  }

  return Array.from(targets);
}

