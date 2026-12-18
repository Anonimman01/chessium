import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BookOpen, Check, Star, ThumbsUp, X} from 'lucide-react';
import {
  BoardPiece,
  PromotionPieceType,
  getBoardSquares,
  getLegalMoveTargets,
  getPremoveTargets,
  isPremovePromotionSquare,
  isPromotionMove,
  parseFenPosition,
} from '../../chess';
import {ChessSquare} from './ChessSquare';
import {PromotionDialog} from './PromotionDialog';
import {
  ChessBoardHintArrow,
  ChessBoardProps,
  ChessBoardSquareHighlight,
  ChessBoardUserArrow,
  PendingMoveConfirmState,
  PendingPromotionState,
} from './chess-board.types';
import {useUiPreferences} from '../../hooks';
import {ChessPieceSetSvg} from './pieces/ChessPieceSetSvg';

interface AnnotationDragState {
  from: string;
  currentSquare: string | null;
  color: string;
}

function resolveAnnotationColor(e: {
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}): string {
  if (e.shiftKey) return '#d45757';
  if (e.altKey) return '#4d9ae6';
  if (e.ctrlKey || e.metaKey) return '#66B85A';
  return '#f59e0b';
}

interface DragSession {
  from: string;
  piece: BoardPiece;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  squareSize: number;
  isDragging: boolean;
  wasSelectedBeforeDown: boolean;
}

const DRAG_THRESHOLD_PX = 6;

function resolveSquareFromPoint(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  squares: ReturnType<typeof getBoardSquares>
): string | null {
  if (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return null;
  }
  const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
  const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
  return squares[row * 8 + col]?.square ?? null;
}

const MOVE_BADGE_STYLES: Record<
  'great' | 'best' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder',
  {bg: string; fg: string; text?: string}
> = {
  great: {bg: '#4d9ae6', fg: '#0C0D10', text: '!'},
  best: {bg: '#66B85A', fg: '#0C0D10'},
  good: {bg: '#4aa876', fg: '#0C0D10'},
  book: {bg: '#a88964', fg: '#14110e'},
  inaccuracy: {bg: '#d8b454', fg: '#0C0D10', text: '?!'},
  mistake: {bg: '#e59454', fg: '#0C0D10', text: '?'},
  miss: {bg: '#e06c75', fg: '#0C0D10', text: '×'},
  blunder: {bg: '#d45757', fg: '#ffffff', text: '??'},
};

function squareToGridPosition(
  square: string,
  orientation: 'w' | 'b'
): {col: number; row: number} | null {
  if (!/^[a-h][1-8]$/.test(square)) return null;
  const fileIdx = square.charCodeAt(0) - 97; // a=0..h=7
  const rankIdx = Number(square[1]) - 1; // 1=0..8=7
  if (orientation === 'w') {
    return {col: fileIdx, row: 7 - rankIdx};
  }
  return {col: 7 - fileIdx, row: rankIdx};
}

function renderBoardArrowSvg(
  from: string,
  to: string,
  orientation: 'w' | 'b',
  color: string,
  opacity: number,
  key: string
) {
  const fromPos = squareToGridPosition(from, orientation);
  const toPos = squareToGridPosition(to, orientation);
  if (!fromPos || !toPos || (fromPos.col === toPos.col && fromPos.row === toPos.row)) {
    return null;
  }
  const x1 = fromPos.col * 100 + 50;
  const y1 = fromPos.row * 100 + 50;
  const x2 = toPos.col * 100 + 50;
  const y2 = toPos.row * 100 + 50;
  const dCol = toPos.col - fromPos.col;
  const dRow = toPos.row - fromPos.row;
  const absCol = Math.abs(dCol);
  const absRow = Math.abs(dRow);
  const isKnightMove = (absCol === 1 && absRow === 2) || (absCol === 2 && absRow === 1);

  const headLen = 28;
  const headHalf = 19;

  if (isKnightMove) {
    // Go along the longer axis first, then turn 90 degrees to destination
    const cornerX = absCol === 2 ? x2 : x1;
    const cornerY = absCol === 2 ? y1 : y2;
    const dx1 = cornerX - x1;
    const dy1 = cornerY - y1;
    const len1 = Math.hypot(dx1, dy1) || 1;
    const startX = x1 + (dx1 / len1) * 16;
    const startY = y1 + (dy1 / len1) * 16;

    const dx2 = x2 - cornerX;
    const dy2 = y2 - cornerY;
    const len2 = Math.hypot(dx2, dy2) || 1;
    const ux2 = dx2 / len2;
    const uy2 = dy2 / len2;
    const endX = x2 - ux2 * (headLen - 4);
    const endY = y2 - uy2 * (headLen - 4);
    const tipX = x2 - ux2 * 6;
    const tipY = y2 - uy2 * 6;
    const px = -uy2;
    const py = ux2;

    return (
      <g key={key} opacity={opacity}>
        <polyline
          points={`${startX},${startY} ${cornerX},${cornerY} ${endX},${endY}`}
          fill="none"
          stroke={color}
          strokeWidth={16}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polygon
          points={`${tipX},${tipY} ${endX + px * headHalf},${endY + py * headHalf} ${endX - px * headHalf},${endY - py * headHalf}`}
          fill={color}
        />
      </g>
    );
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const ux = dx / len;
  const uy = dy / len;
  const startX = x1 + ux * 16;
  const startY = y1 + uy * 16;
  const endX = x2 - ux * (headLen - 4);
  const endY = y2 - uy * (headLen - 4);
  const tipX = x2 - ux * 6;
  const tipY = y2 - uy * 6;
  const px = -uy;
  const py = ux;

  return (
    <g key={key} opacity={opacity}>
      <line
        x1={startX}
        y1={startY}
        x2={endX}
        y2={endY}
        stroke={color}
        strokeWidth={16}
        strokeLinecap="round"
      />
      <polygon
        points={`${tipX},${tipY} ${endX + px * headHalf},${endY + py * headHalf} ${endX - px * headHalf},${endY - py * headHalf}`}
        fill={color}
      />
    </g>
  );
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  piecesOverride,
  orientation = 'w',
  mode = 'play',
  disabled = false,
  lastMove = null,
  moveBadge = null,
  hintArrow = null,
  hintArrows = null,
  allowAnnotations = false,
  annotationsClearTrigger = 0,
  onAnnotationsCountChange,
  allowedColor = null,
  boardTheme = 'emerald-classic',
  pieceSet,
  showLegalMoves = true,
  confirmMove = false,
  allowPremove = false,
  queuedPremove = null,
  onPremoveChange,
  onMove,
  onSquareClick,
  showCoordinates = true,
  ariaLabel = 'Шахматная доска',
  className = '',
}) => {
  const {uiPrefs} = useUiPreferences();
  const effectivePieceSet = pieceSet ?? uiPrefs.pieceSet;
  const boardRef = useRef<HTMLDivElement>(null);
  const suppressNextClickRef = useRef(false);
  const confirmExecutedRef = useRef(false);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotionState | null>(null);
  const [pendingConfirmMove, setPendingConfirmMove] =
    useState<PendingMoveConfirmState | null>(null);
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [hoverSquare, setHoverSquare] = useState<string | null>(null);
  const [userArrows, setUserArrows] = useState<ChessBoardUserArrow[]>([]);
  const [squareHighlights, setSquareHighlights] = useState<ChessBoardSquareHighlight[]>([]);
  const [annotationDrag, setAnnotationDrag] = useState<AnnotationDragState | null>(null);

  const parsed = useMemo(() => parseFenPosition(fen), [fen]);
  const squares = useMemo(() => getBoardSquares(orientation), [orientation]);
  const isBoardLockedByPosition =
    mode === 'play'
      ? parsed.isGameOver
      : parsed.isCheckmate || parsed.isStalemate;

  const isPremovePhase = Boolean(
    allowPremove &&
      allowedColor &&
      mode === 'play' &&
      !disabled &&
      parsed.valid &&
      !isBoardLockedByPosition &&
      parsed.turn !== allowedColor
  );

  const isConfirmActive = Boolean(
    confirmMove &&
      mode === 'play' &&
      !disabled &&
      parsed.valid &&
      !parsed.isGameOver &&
      !isPremovePhase
  );

  const clearUserAnnotations = useCallback(() => {
    setUserArrows((prev) => (prev.length === 0 ? prev : []));
    setSquareHighlights((prev) => (prev.length === 0 ? prev : []));
    setAnnotationDrag(null);
  }, []);

  // Reset transient selection/promotion/confirmation/annotations when FEN changes externally
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setPendingConfirmMove(null);
    setDragSession(null);
    setHoverSquare(null);
    clearUserAnnotations();
    confirmExecutedRef.current = false;
  }, [fen, clearUserAnnotations]);

  useEffect(() => {
    if (annotationsClearTrigger > 0) {
      clearUserAnnotations();
    }
  }, [annotationsClearTrigger, clearUserAnnotations]);

  useEffect(() => {
    onAnnotationsCountChange?.(userArrows.length + squareHighlights.length);
  }, [userArrows.length, squareHighlights.length, onAnnotationsCountChange]);

  // Clear pending confirmation if disabled, game ended, or confirmMove toggled off
  useEffect(() => {
    if (!isConfirmActive) {
      setPendingConfirmMove(null);
      confirmExecutedRef.current = false;
    }
  }, [isConfirmActive]);

  // Clear pending promotion if board becomes disabled or game ends
  useEffect(() => {
    if (disabled || !parsed.valid || isBoardLockedByPosition) {
      setPendingPromotion(null);
    }
  }, [disabled, parsed.valid, isBoardLockedByPosition]);

  // Cancel pending confirmation, queued premove, or clear annotations via Escape key
  useEffect(() => {
    if (
      !pendingConfirmMove &&
      !queuedPremove &&
      userArrows.length === 0 &&
      squareHighlights.length === 0
    ) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (pendingConfirmMove) {
          event.preventDefault();
          setPendingConfirmMove(null);
          setSelectedSquare(null);
          confirmExecutedRef.current = false;
          return;
        }
        if (queuedPremove && onPremoveChange) {
          event.preventDefault();
          onPremoveChange(null);
          setSelectedSquare(null);
          return;
        }
        if (userArrows.length > 0 || squareHighlights.length > 0) {
          clearUserAnnotations();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    pendingConfirmMove,
    queuedPremove,
    onPremoveChange,
    userArrows.length,
    squareHighlights.length,
    clearUserAnnotations,
  ]);

  // Track right-click drag for user annotations
  useEffect(() => {
    if (!annotationDrag) return;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = boardRef.current?.getBoundingClientRect();
      const sq = rect ? resolveSquareFromPoint(e.clientX, e.clientY, rect, squares) : null;
      setAnnotationDrag((prev) =>
        prev && prev.currentSquare !== sq ? {...prev, currentSquare: sq} : prev
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      const rect = boardRef.current?.getBoundingClientRect();
      const targetSquare = rect
        ? resolveSquareFromPoint(e.clientX, e.clientY, rect, squares)
        : null;

      if (!targetSquare || targetSquare === annotationDrag.from) {
        setSquareHighlights((prev) => {
          const idx = prev.findIndex((item) => item.square === annotationDrag.from);
          if (idx >= 0) {
            if (prev[idx].color === annotationDrag.color) {
              return prev.filter((_, i) => i !== idx);
            }
            return prev.map((item, i) =>
              i === idx ? {square: annotationDrag.from, color: annotationDrag.color} : item
            );
          }
          return [...prev, {square: annotationDrag.from, color: annotationDrag.color}];
        });
      } else {
        setUserArrows((prev) => {
          const idx = prev.findIndex(
            (item) => item.from === annotationDrag.from && item.to === targetSquare
          );
          if (idx >= 0) {
            if (prev[idx].color === annotationDrag.color) {
              return prev.filter((_, i) => i !== idx);
            }
            return prev.map((item, i) =>
              i === idx
                ? {from: annotationDrag.from, to: targetSquare, color: annotationDrag.color}
                : item
            );
          }
          return [
            ...prev,
            {from: annotationDrag.from, to: targetSquare, color: annotationDrag.color},
          ];
        });
      }
      setAnnotationDrag(null);
    };

    const handlePointerCancel = () => {
      setAnnotationDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [annotationDrag, squares]);

  const legalTargets = useMemo(() => {
    if (disabled || pendingConfirmMove || !selectedSquare || !parsed.valid) return [];
    const piece = parsed.pieces[selectedSquare];
    if (!piece) return [];
    if (isPremovePhase && allowedColor) {
      if (piece.color !== allowedColor) return [];
      return getPremoveTargets(parsed.fen, selectedSquare, allowedColor).map((to) => ({
        to,
        isCapture: Boolean(parsed.pieces[to] && parsed.pieces[to].color !== allowedColor),
        isPromotion: isPremovePromotionSquare(piece, to),
        isCastling: false,
        isEnPassant: false,
        san: to,
      }));
    }
    if (piece.color !== parsed.turn) return [];
    if (allowedColor && piece.color !== allowedColor) return [];
    return getLegalMoveTargets(parsed.fen, selectedSquare);
  }, [
    disabled,
    pendingConfirmMove,
    selectedSquare,
    parsed,
    isPremovePhase,
    allowedColor,
  ]);

  const legalTargetMap = useMemo(() => {
    const map = new Map<string, (typeof legalTargets)[number]>();
    for (const target of legalTargets) {
      map.set(target.to, target);
    }
    return map;
  }, [legalTargets]);

  const canInteractWithPiece = useCallback(
    (piece?: BoardPiece) => {
      if (disabled || !piece || !parsed.valid || isBoardLockedByPosition) return false;
      if (isPremovePhase && allowedColor) {
        return piece.color === allowedColor;
      }
      if (piece.color !== parsed.turn) return false;
      if (allowedColor && piece.color !== allowedColor) return false;
      return true;
    },
    [disabled, parsed.valid, isBoardLockedByPosition, isPremovePhase, parsed.turn, allowedColor]
  );

  const confirmPendingMove = useCallback(() => {
    if (!pendingConfirmMove || !onMove || confirmExecutedRef.current) return;
    confirmExecutedRef.current = true;
    const {from, to, promotion} = pendingConfirmMove;
    setPendingConfirmMove(null);
    setSelectedSquare(null);
    onMove(promotion ? {from, to, promotion} : {from, to});
  }, [pendingConfirmMove, onMove]);

  const cancelPendingMove = useCallback(() => {
    confirmExecutedRef.current = false;
    setPendingConfirmMove(null);
    setSelectedSquare(null);
  }, []);

  const executeOrPromptPromotion = useCallback(
    (from: string, to: string) => {
      if (isPremovePhase) {
        if (!onPremoveChange || !allowedColor) return;
        const piece = parsed.pieces[from];
        if (isPremovePromotionSquare(piece, to)) {
          setPendingConfirmMove(null);
          setPendingPromotion({
            from,
            to,
            color: piece?.color ?? allowedColor,
          });
          setSelectedSquare(null);
          return;
        }
        setPendingConfirmMove(null);
        setSelectedSquare(null);
        onPremoveChange({from, to});
        return;
      }

      if (!onMove) return;
      if (isPromotionMove(parsed.fen, from, to)) {
        const piece = parsed.pieces[from];
        setPendingConfirmMove(null);
        setPendingPromotion({
          from,
          to,
          color: piece?.color ?? parsed.turn,
        });
        setSelectedSquare(null);
        return;
      }
      if (isConfirmActive) {
        confirmExecutedRef.current = false;
        setPendingConfirmMove({from, to});
        setSelectedSquare(from);
        return;
      }
      setPendingConfirmMove(null);
      setSelectedSquare(null);
      onMove({from, to});
    },
    [
      isPremovePhase,
      onPremoveChange,
      allowedColor,
      onMove,
      parsed.fen,
      parsed.pieces,
      parsed.turn,
      isConfirmActive,
    ]
  );

  // Window pointer tracking while a drag session is active
  useEffect(() => {
    if (!dragSession) return;

    const handlePointerMove = (e: PointerEvent) => {
      const dx = e.clientX - dragSession.startX;
      const dy = e.clientY - dragSession.startY;
      const movedEnough = dragSession.isDragging || Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;

      if (movedEnough) {
        if (!dragSession.isDragging) {
          setSelectedSquare(dragSession.from);
        }
        const rect = boardRef.current?.getBoundingClientRect();
        const overSq = rect
          ? resolveSquareFromPoint(e.clientX, e.clientY, rect, squares)
          : null;
        setHoverSquare(overSq);
      }

      setDragSession((prev) =>
        prev
          ? {
              ...prev,
              currentX: e.clientX,
              currentY: e.clientY,
              isDragging: movedEnough,
            }
          : null
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      const rect = boardRef.current?.getBoundingClientRect();
      const targetSquare = rect
        ? resolveSquareFromPoint(e.clientX, e.clientY, rect, squares)
        : null;

      if (dragSession.isDragging) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);

        const isLegalDrop =
          targetSquare !== null &&
          (isPremovePhase && allowedColor
            ? getPremoveTargets(parsed.fen, dragSession.from, allowedColor).includes(
                targetSquare
              )
            : getLegalMoveTargets(parsed.fen, dragSession.from).some(
                (t) => t.to === targetSquare
              ));

        if (isLegalDrop && targetSquare) {
          executeOrPromptPromotion(dragSession.from, targetSquare);
        } else if (targetSquare === dragSession.from) {
          setSelectedSquare(dragSession.from);
        } else {
          if (isPremovePhase && queuedPremove && onPremoveChange) {
            onPremoveChange(null);
          }
          setSelectedSquare(null);
        }
      }

      setDragSession(null);
      setHoverSquare(null);
    };

    const handlePointerCancel = () => {
      setDragSession(null);
      setHoverSquare(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [
    dragSession,
    squares,
    parsed.fen,
    isPremovePhase,
    allowedColor,
    queuedPremove,
    onPremoveChange,
    executeOrPromptPromotion,
  ]);

  const handleSquarePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, square: string) => {
      if (e.pointerType === 'mouse' && e.button === 2) {
        if (allowAnnotations && !piecesOverride) {
          e.preventDefault();
          setAnnotationDrag({
            from: square,
            currentSquare: square,
            color: resolveAnnotationColor(e),
          });
        } else if (queuedPremove && onPremoveChange) {
          e.preventDefault();
          onPremoveChange(null);
          setSelectedSquare(null);
        }
        return;
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (disabled || pendingPromotion || !parsed.valid) return;

      // While a move confirmation is pending, let click handlers resolve confirm/cancel cleanly
      if (pendingConfirmMove) {
        return;
      }

      // If user already has a piece selected and presses a legal destination (including capture),
      // let click handler execute the move cleanly rather than starting a drag.
      if (selectedSquare && legalTargetMap.has(square)) {
        return;
      }

      const piece = parsed.pieces[square];
      if (!canInteractWithPiece(piece)) {
        return;
      }

      const rect = boardRef.current?.getBoundingClientRect();
      const squareSize = rect ? rect.width / 8 : 56;

      setDragSession({
        from: square,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        squareSize,
        isDragging: false,
        wasSelectedBeforeDown: selectedSquare === square,
      });
    },
    [
      allowAnnotations,
      piecesOverride,
      disabled,
      pendingPromotion,
      pendingConfirmMove,
      parsed.valid,
      parsed.pieces,
      selectedSquare,
      legalTargetMap,
      canInteractWithPiece,
    ]
  );

  const handleSquareClick = useCallback(
    (square: string) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      onSquareClick?.(square);

      if (disabled || pendingPromotion || !parsed.valid) return;

      if (pendingConfirmMove) {
        if (square === pendingConfirmMove.to) {
          confirmPendingMove();
          return;
        }
        if (square === pendingConfirmMove.from) {
          cancelPendingMove();
          return;
        }
        const clickedPiece = parsed.pieces[square];
        if (canInteractWithPiece(clickedPiece)) {
          confirmExecutedRef.current = false;
          setPendingConfirmMove(null);
          setSelectedSquare(square);
          return;
        }
        cancelPendingMove();
        return;
      }

      if (selectedSquare && legalTargetMap.has(square)) {
        executeOrPromptPromotion(selectedSquare, square);
        return;
      }

      if (selectedSquare === square) {
        if (isPremovePhase && queuedPremove && queuedPremove.from === square && onPremoveChange) {
          onPremoveChange(null);
        }
        setSelectedSquare(null);
        return;
      }

      const clickedPiece = parsed.pieces[square];
      if (canInteractWithPiece(clickedPiece)) {
        setSelectedSquare(square);
        return;
      }

      if (isPremovePhase && queuedPremove && onPremoveChange) {
        onPremoveChange(null);
      }
      if (userArrows.length > 0 || squareHighlights.length > 0) {
        clearUserAnnotations();
      }
      setSelectedSquare(null);
    },
    [
      onSquareClick,
      disabled,
      pendingPromotion,
      pendingConfirmMove,
      parsed.valid,
      parsed.pieces,
      selectedSquare,
      legalTargetMap,
      confirmPendingMove,
      cancelPendingMove,
      executeOrPromptPromotion,
      canInteractWithPiece,
      isPremovePhase,
      queuedPremove,
      onPremoveChange,
      userArrows.length,
      squareHighlights.length,
      clearUserAnnotations,
    ]
  );

  const handlePromotionSelect = useCallback(
    (promotion: PromotionPieceType) => {
      if (!pendingPromotion) return;
      const {from, to} = pendingPromotion;
      setPendingPromotion(null);
      if (isPremovePhase) {
        setPendingConfirmMove(null);
        setSelectedSquare(null);
        onPremoveChange?.({from, to, promotion});
        return;
      }
      if (!onMove) return;
      if (isConfirmActive) {
        confirmExecutedRef.current = false;
        setPendingConfirmMove({from, to, promotion});
        setSelectedSquare(from);
        return;
      }
      setPendingConfirmMove(null);
      setSelectedSquare(null);
      onMove({from, to, promotion});
    },
    [pendingPromotion, isPremovePhase, onPremoveChange, onMove, isConfirmActive]
  );

  const handlePromotionCancel = useCallback(() => {
    setPendingPromotion(null);
    setSelectedSquare(null);
  }, []);

  const squareHighlightMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of squareHighlights) {
      map.set(item.square, item.color);
    }
    return map;
  }, [squareHighlights]);

  const combinedHintArrows = useMemo(() => {
    if (hintArrows && hintArrows.length > 0) return hintArrows;
    return hintArrow ? [hintArrow] : [];
  }, [hintArrows, hintArrow]);

  const hasAnyArrowOverlay =
    !piecesOverride &&
    (combinedHintArrows.length > 0 ||
      userArrows.length > 0 ||
      Boolean(
        annotationDrag?.currentSquare &&
          annotationDrag.currentSquare !== annotationDrag.from
      ));

  return (
    <div
      className={`relative w-full aspect-square rounded-[10px] overflow-hidden border border-border-strong bg-sidebar select-none ${className}`}
      data-board-mode={mode}
      data-board-orientation={orientation}
      data-board-theme={boardTheme}
      onContextMenu={(e) => {
        if (allowAnnotations || isPremovePhase) {
          e.preventDefault();
        }
      }}
    >
      <div
        ref={boardRef}
        role="group"
        aria-label={ariaLabel}
        className="grid grid-cols-8 grid-rows-8 w-full h-full touch-none"
      >
        {squares.map((meta) => {
          const piece = piecesOverride ? piecesOverride[meta.square] : parsed.pieces[meta.square];
          const targetInfo = legalTargetMap.get(meta.square);
          const isSelected = selectedSquare === meta.square;
          const isLastMove =
            !piecesOverride &&
            Boolean(lastMove) &&
            (lastMove?.from === meta.square || lastMove?.to === meta.square);
          const isCheck = !piecesOverride && parsed.checkedKingSquare === meta.square;
          const isDragOrigin =
            Boolean(dragSession?.isDragging) && dragSession?.from === meta.square;
          const isDragOver =
            Boolean(dragSession?.isDragging) &&
            hoverSquare === meta.square &&
            Boolean(targetInfo);
          const isConfirmOrigin = pendingConfirmMove?.from === meta.square;
          const isConfirmTarget = pendingConfirmMove?.to === meta.square;
          const isPremoveOrigin = !piecesOverride && queuedPremove?.from === meta.square;
          const isPremoveTarget = !piecesOverride && queuedPremove?.to === meta.square;
          const annotationColor = !piecesOverride
            ? squareHighlightMap.get(meta.square) ?? null
            : null;

          return (
            <ChessSquare
              key={meta.square}
              meta={meta}
              piece={piece}
              boardTheme={boardTheme}
              pieceSet={effectivePieceSet}
              showLegalMoves={showLegalMoves}
              isSelected={isSelected}
              isLastMove={isLastMove}
              isCheck={isCheck}
              isLegalTarget={Boolean(targetInfo)}
              isCaptureTarget={Boolean(targetInfo?.isCapture)}
              isDragOrigin={isDragOrigin}
              isDragOver={isDragOver}
              isConfirmOrigin={isConfirmOrigin}
              isConfirmTarget={isConfirmTarget}
              isPremoveOrigin={isPremoveOrigin}
              isPremoveTarget={isPremoveTarget}
              annotationColor={annotationColor}
              isInteractivePiece={canInteractWithPiece(piece)}
              showCoordinates={showCoordinates}
              onPointerDown={handleSquarePointerDown}
              onClick={handleSquareClick}
            />
          );
        })}
      </div>

      {/* Engine hint & user-drawn arrow overlay */}
      {hasAnyArrowOverlay && (
        <svg
          viewBox="0 0 800 800"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full z-[4] pointer-events-none"
        >
          {combinedHintArrows.map((arrow, index) =>
            renderBoardArrowSvg(
              arrow.from,
              arrow.to,
              orientation,
              arrow.color ?? '#66B85A',
              arrow.opacity ?? (index === 0 ? 0.8 : 0.45),
              `hint-${arrow.from}-${arrow.to}-${index}`
            )
          )}
          {userArrows.map((arrow) =>
            renderBoardArrowSvg(
              arrow.from,
              arrow.to,
              orientation,
              arrow.color,
              0.84,
              `user-${arrow.from}-${arrow.to}`
            )
          )}
          {annotationDrag?.currentSquare &&
            annotationDrag.currentSquare !== annotationDrag.from &&
            renderBoardArrowSvg(
              annotationDrag.from,
              annotationDrag.currentSquare,
              orientation,
              annotationDrag.color,
              0.62,
              `drag-preview-${annotationDrag.from}-${annotationDrag.currentSquare}`
            )}
        </svg>
      )}

      {/* Move classification badge anchored on top-right corner of destination square */}
      {!piecesOverride &&
        moveBadge &&
        (() => {
          const pos = squareToGridPosition(moveBadge.square, orientation);
          if (!pos) return null;
          const style = MOVE_BADGE_STYLES[moveBadge.classification];
          const leftPct = Math.min(96.5, (pos.col + 1) * 12.5);
          const topPct = Math.max(3.5, pos.row * 12.5);
          return (
            <span
              aria-label={moveBadge.title}
              title={moveBadge.title}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                backgroundColor: style.bg,
                color: style.fg,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-[5] w-[clamp(18px,4.5%,28px)] h-[clamp(18px,4.5%,28px)] rounded-full border-2 border-[#0c0d10]/85 shadow-md flex items-center justify-center font-extrabold text-[clamp(9px,2vw,12px)] leading-none pointer-events-none"
            >
              {moveBadge.classification === 'best' ? (
                <Star className="w-[62%] h-[62%]" fill="currentColor" strokeWidth={1.5} />
              ) : moveBadge.classification === 'good' ? (
                <ThumbsUp className="w-[60%] h-[60%]" strokeWidth={2.25} />
              ) : moveBadge.classification === 'book' ? (
                <BookOpen className="w-[58%] h-[58%]" strokeWidth={2.2} />
              ) : (
                style.text
              )}
            </span>
          );
        })()}

      {/* Floating dragged piece */}
      {dragSession?.isDragging && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: dragSession.currentX - dragSession.squareSize / 2,
            top: dragSession.currentY - dragSession.squareSize / 2,
            width: dragSession.squareSize,
            height: dragSession.squareSize,
          }}
          className="z-50 pointer-events-none flex items-center justify-center scale-110"
        >
          <div className="w-[88%] h-[88%]">
            <ChessPieceSetSvg
              color={dragSession.piece.color}
              type={dragSession.piece.type}
              pieceSet={effectivePieceSet}
              className="w-full h-full"
            />
          </div>
        </div>
      )}

      {/* Move confirmation overlay in play mode */}
      {pendingConfirmMove && !pendingPromotion && (
        <div
          role="region"
          aria-label="Подтверждение хода"
          data-confirm-move-bar="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-16px)] rounded-control bg-surface/95 backdrop-blur-sm border border-border-strong shadow-2xl px-2.5 py-1.5 flex items-center gap-2"
        >
          <span className="text-[12px] font-mono font-semibold text-text-primary whitespace-nowrap pl-0.5">
            {pendingConfirmMove.from} → {pendingConfirmMove.to}
            {pendingConfirmMove.promotion ? `=${pendingConfirmMove.promotion.toUpperCase()}` : ''}
          </span>
          <button
            type="button"
            onClick={confirmPendingMove}
            aria-label="Подтвердить ход"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-accent hover:bg-accent-hover text-[#0C0D10] text-[12px] font-semibold cursor-pointer transition-colors whitespace-nowrap focus-ring touch-target"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
            <span>Подтвердить</span>
          </button>
          <button
            type="button"
            onClick={cancelPendingMove}
            aria-label="Отменить ход"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary text-[12px] font-medium cursor-pointer transition-colors whitespace-nowrap focus-ring touch-target"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
            <span className="hidden sm:inline">Отмена</span>
          </button>
        </div>
      )}

      {/* Pawn promotion selection modal */}
      {pendingPromotion && (
        <PromotionDialog
          color={pendingPromotion.color}
          pieceSet={effectivePieceSet}
          onSelect={handlePromotionSelect}
          onCancel={handlePromotionCancel}
        />
      )}
    </div>
  );
};
