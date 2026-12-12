export type PieceColor = 'w' | 'b';

export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type PromotionPieceType = 'q' | 'r' | 'b' | 'n';

export type GameMode = 'rated' | 'casual' | 'bot' | 'local' | 'tournament';

export type TimeControlCategory = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'custom';

export interface TimeControlConfig {
  id: string;
  category: TimeControlCategory;
  initialSeconds: number;
  incrementSeconds: number;
  displayTime: string;
  label: string;
}

export interface ChessPlayerInfo {
  id: string;
  username: string;
  rating: number | null;
  color: PieceColor;
  isBot?: boolean;
  avatarUrl?: string;
}

export type GameStatus =
  | 'waiting'
  | 'in_progress'
  | 'checkmate'
  | 'stalemate'
  | 'draw'
  | 'resigned'
  | 'timeout';

export type GameResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient_material'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'timeout'
  | 'timeout_insufficient_material'
  | 'resignation'
  | 'agreement';

export interface MoveRecord {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  from: string;
  to: string;
  promotion?: PromotionPieceType;
  fenAfter: string;
  captured?: ChessPieceType;
  isCheck: boolean;
  isCheckmate: boolean;
  elapsedMs?: number;
}

export interface ClockState {
  whiteMs: number;
  blackMs: number;
  activeColor: PieceColor | null;
  lastTickAt: number | null;
}

export interface ChessGameState {
  id: string;
  mode: GameMode;
  timeControl: TimeControlConfig;
  white: ChessPlayerInfo;
  black: ChessPlayerInfo;
  fen: string;
  pgn: string;
  initialFen?: string;
  turn: PieceColor;
  status: GameStatus;
  winner: PieceColor | 'draw' | null;
  resultReason?: GameResultReason;
  isPaused?: boolean;
  moves: MoveRecord[];
  clock: ClockState;
  createdAt: string;
}
