import {Chess} from 'chess.js';
import {
  ChessGameState,
  ChessPlayerInfo,
  GameMode,
  GameResultReason,
  GameStatus,
  MoveRecord,
  PieceColor,
  PromotionPieceType,
  TimeControlCategory,
  TimeControlConfig,
} from './types';

export const TIME_CONTROL_PRESETS: TimeControlConfig[] = [
  {
    id: 'bullet-1-0',
    category: 'bullet',
    initialSeconds: 60,
    incrementSeconds: 0,
    displayTime: '1+0',
    label: 'Bullet',
  },
  {
    id: 'bullet-2-1',
    category: 'bullet',
    initialSeconds: 120,
    incrementSeconds: 1,
    displayTime: '2+1',
    label: 'Bullet',
  },
  {
    id: 'blitz-3-0',
    category: 'blitz',
    initialSeconds: 180,
    incrementSeconds: 0,
    displayTime: '3+0',
    label: 'Blitz',
  },
  {
    id: 'blitz-3-2',
    category: 'blitz',
    initialSeconds: 180,
    incrementSeconds: 2,
    displayTime: '3+2',
    label: 'Blitz',
  },
  {
    id: 'blitz-5-0',
    category: 'blitz',
    initialSeconds: 300,
    incrementSeconds: 0,
    displayTime: '5+0',
    label: 'Blitz',
  },
  {
    id: 'rapid-10-0',
    category: 'rapid',
    initialSeconds: 600,
    incrementSeconds: 0,
    displayTime: '10+0',
    label: 'Rapid',
  },
  {
    id: 'rapid-15-10',
    category: 'rapid',
    initialSeconds: 900,
    incrementSeconds: 10,
    displayTime: '15+10',
    label: 'Rapid',
  },
  {
    id: 'classical-30-0',
    category: 'classical',
    initialSeconds: 1800,
    incrementSeconds: 0,
    displayTime: '30+0',
    label: 'Classical',
  },
];

export function getPresetByCategory(category: TimeControlCategory): TimeControlConfig {
  const match = TIME_CONTROL_PRESETS.find((preset) => preset.category === category);
  return match ?? TIME_CONTROL_PRESETS[0];
}

export interface CreateGameOptions {
  id: string;
  mode: GameMode;
  timeControl: TimeControlConfig;
  white: Omit<ChessPlayerInfo, 'color'>;
  black: Omit<ChessPlayerInfo, 'color'>;
  initialFen?: string;
}

export function createInitialGameState(options: CreateGameOptions): ChessGameState {
  const chess = options.initialFen ? new Chess(options.initialFen) : new Chess();
  const initialMs = options.timeControl.initialSeconds * 1000;

  return {
    id: options.id,
    mode: options.mode,
    timeControl: options.timeControl,
    white: {...options.white, color: 'w'},
    black: {...options.black, color: 'b'},
    fen: chess.fen(),
    pgn: chess.pgn(),
    initialFen: chess.fen(),
    turn: chess.turn(),
    status: 'waiting',
    winner: null,
    isPaused: false,
    moves: [],
    clock: {
      whiteMs: initialMs,
      blackMs: initialMs,
      activeColor: null,
      lastTickAt: null,
    },
    createdAt: new Date().toISOString(),
  };
}

export interface MoveInput {
  from: string;
  to: string;
  promotion?: PromotionPieceType;
}

export type ApplyMoveResult =
  | {ok: true; state: ChessGameState; move: MoveRecord}
  | {ok: false; error: string};

function deriveStatusAndWinner(
  chess: Chess,
  moverColor: PieceColor
): {status: GameStatus; winner: PieceColor | 'draw' | null; resultReason?: GameResultReason} {
  if (chess.isCheckmate()) {
    return {status: 'checkmate', winner: moverColor, resultReason: 'checkmate'};
  }
  if (chess.isStalemate()) {
    return {status: 'stalemate', winner: 'draw', resultReason: 'stalemate'};
  }
  if (chess.isInsufficientMaterial()) {
    return {status: 'draw', winner: 'draw', resultReason: 'insufficient_material'};
  }
  if (chess.isThreefoldRepetition()) {
    return {status: 'draw', winner: 'draw', resultReason: 'threefold_repetition'};
  }
  if (chess.isDrawByFiftyMoves()) {
    return {status: 'draw', winner: 'draw', resultReason: 'fifty_move_rule'};
  }
  if (chess.isDraw()) {
    return {status: 'draw', winner: 'draw', resultReason: 'fifty_move_rule'};
  }
  return {status: 'in_progress', winner: null};
}

function hydrateChessInstance(state: ChessGameState): Chess {
  if (state.moves.length > 0 && state.pgn.trim().length > 0) {
    try {
      const withHistory = new Chess();
      withHistory.loadPgn(state.pgn);
      return withHistory;
    } catch {
      // Fallback to FEN if PGN string is unavailable
    }
  }
  return new Chess(state.fen);
}

export function applyChessMove(state: ChessGameState, input: MoveInput): ApplyMoveResult {
  if (
    state.status === 'checkmate' ||
    state.status === 'stalemate' ||
    state.status === 'draw' ||
    state.status === 'resigned' ||
    state.status === 'timeout'
  ) {
    return {ok: false, error: 'Партия уже завершена'};
  }

  if (state.isPaused) {
    return {ok: false, error: 'Партия поставлена на паузу'};
  }

  const chess = hydrateChessInstance(state);
  let executed;
  try {
    executed = chess.move({
      from: input.from,
      to: input.to,
      promotion: input.promotion,
    });
  } catch {
    return {ok: false, error: 'Недопустимый ход'};
  }

  if (!executed) {
    return {ok: false, error: 'Недопустимый ход'};
  }

  const ply = state.moves.length + 1;
  const record: MoveRecord = {
    ply,
    moveNumber: Math.ceil(ply / 2),
    color: executed.color,
    san: executed.san,
    from: executed.from,
    to: executed.to,
    promotion: executed.promotion as PromotionPieceType | undefined,
    fenAfter: chess.fen(),
    captured: executed.captured,
    isCheck: chess.inCheck(),
    isCheckmate: chess.isCheckmate(),
  };

  const {status, winner, resultReason} = deriveStatusAndWinner(chess, executed.color);
  const nextActiveColor = status === 'in_progress' ? chess.turn() : null;

  return {
    ok: true,
    move: record,
    state: {
      ...state,
      fen: chess.fen(),
      pgn: chess.pgn(),
      turn: chess.turn(),
      status,
      winner,
      resultReason,
      isPaused: false,
      moves: [...state.moves, record],
      clock: {
        ...state.clock,
        activeColor: nextActiveColor,
      },
    },
  };
}

export function validateFenString(fen: string): {valid: boolean; turn?: PieceColor; legalMovesCount?: number; error?: string} {
  try {
    const chess = new Chess(fen.trim());
    return {
      valid: true,
      turn: chess.turn(),
      legalMovesCount: chess.moves().length,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Некорректная строка FEN',
    };
  }
}

export function parsePgnToMoves(
  pgn: string
): {ok: true; moves: MoveRecord[]; finalFen: string} | {ok: false; error: string} {
  const trimmed = pgn.trim();
  if (!trimmed) {
    return {ok: false, error: 'Введите PGN партии'};
  }

  try {
    const loader = new Chess();
    loader.loadPgn(trimmed);
    const verboseMoves = loader.history({verbose: true});
    const replay = new Chess();
    const records: MoveRecord[] = [];

    verboseMoves.forEach((m, index) => {
      replay.move(m.san);
      const ply = index + 1;
      records.push({
        ply,
        moveNumber: Math.ceil(ply / 2),
        color: m.color,
        san: m.san,
        from: m.from,
        to: m.to,
        promotion: m.promotion as PromotionPieceType | undefined,
        fenAfter: replay.fen(),
        captured: m.captured,
        isCheck: replay.inCheck(),
        isCheckmate: replay.isCheckmate(),
      });
    });

    return {
      ok: true,
      moves: records,
      finalFen: replay.fen(),
    };
  } catch {
    return {ok: false, error: 'Не удалось разобрать PGN'};
  }
}

export function formatClockSeconds(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
