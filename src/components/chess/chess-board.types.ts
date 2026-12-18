import {
  BoardOrientation,
  BoardPiece,
  BoardTheme,
  ChessPieceType,
  PieceColor,
  PieceSetId,
  PromotionPieceType,
} from '../../chess';

export type ChessBoardMode = 'play' | 'analysis' | 'puzzle';

export interface ChessMovePayload {
  from: string;
  to: string;
  promotion?: PromotionPieceType;
}

export interface LastMoveHighlight {
  from: string;
  to: string;
}

export interface ChessBoardMoveBadge {
  square: string;
  classification:
    | 'great'
    | 'best'
    | 'good'
    | 'book'
    | 'inaccuracy'
    | 'mistake'
    | 'miss'
    | 'blunder';
  title?: string;
}

export interface ChessBoardHintArrow {
  from: string;
  to: string;
  color?: string;
  opacity?: number;
}

export interface ChessBoardUserArrow {
  from: string;
  to: string;
  color: string;
}

export interface ChessBoardSquareHighlight {
  square: string;
  color: string;
}

export interface ChessBoardProps {
  /** Current position in FEN format */
  fen: string;
  /** Optional custom pieces map (used during Position Setup before full FEN validation) */
  piecesOverride?: Record<string, BoardPiece>;
  /** Board perspective ('w' = White at bottom, 'b' = Black at bottom) */
  orientation?: BoardOrientation;
  /** Interaction mode */
  mode?: ChessBoardMode;
  /** Disable user moves (e.g. when game is finished or viewing read-only) */
  disabled?: boolean;
  /** Highlight last move squares */
  lastMove?: LastMoveHighlight | null;
  /** Optional move classification badge placed on the top-right corner of a square */
  moveBadge?: ChessBoardMoveBadge | null;
  /** Optional translucent arrow overlay for best-move hints in analysis mode */
  hintArrow?: ChessBoardHintArrow | null;
  /** Optional multiple hint/preview arrows */
  hintArrows?: ChessBoardHintArrow[] | null;
  /** Allow right-click square highlighting and arrow drawing */
  allowAnnotations?: boolean;
  /** Incrementing trigger to externally clear user-drawn annotations */
  annotationsClearTrigger?: number;
  /** Notifies parent whenever the number of drawn user annotations changes */
  onAnnotationsCountChange?: (count: number) => void;
  /** Restrict moves to a single color if desired (optional; defaults to side to move in fen) */
  allowedColor?: PieceColor | null;
  /** Visual board color theme */
  boardTheme?: BoardTheme;
  /** Visual piece silhouette style */
  pieceSet?: PieceSetId;
  /** Whether to show visual legal move indicators */
  showLegalMoves?: boolean;
  /** Require explicit move confirmation in play mode */
  confirmMove?: boolean;
  /** Allow queueing a premove while waiting for opponent's move */
  allowPremove?: boolean;
  /** Currently queued premove to display on the board */
  queuedPremove?: ChessMovePayload | null;
  /** Callback fired when a premove is queued or cleared */
  onPremoveChange?: (move: ChessMovePayload | null) => void;
  /** Callback fired when a legal move (with promotion chosen if required) is made */
  onMove?: (move: ChessMovePayload) => void;
  /** Optional square click notification */
  onSquareClick?: (square: string) => void;
  /** Show algebraic coordinates along bottom rank and left file */
  showCoordinates?: boolean;
  /** Accessible label for the board grid */
  ariaLabel?: string;
  /** Optional extra classes for the outer wrapper */
  className?: string;
}

export interface PendingPromotionState {
  from: string;
  to: string;
  color: PieceColor;
}

export interface PendingMoveConfirmState {
  from: string;
  to: string;
  promotion?: PromotionPieceType;
}

export const PIECE_LABELS_RU: Record<ChessPieceType, string> = {
  k: 'король',
  q: 'ферзь',
  r: 'ладья',
  b: 'слон',
  n: 'конь',
  p: 'пешка',
};

export const COLOR_LABELS_RU: Record<PieceColor, string> = {
  w: 'Белый',
  b: 'Чёрный',
};
