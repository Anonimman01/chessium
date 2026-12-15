import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Check, Star, ThumbsUp, X} from 'lucide-react';
import {
  BoardPiece,
  PromotionPieceType,
  getBoardSquares,
  getLegalMoveTargets,
  isPromotionMove,
  parseFenPosition,
} from '../../chess';
import {ChessSquare} from './ChessSquare';
import {PromotionDialog} from './PromotionDialog';
import {
  ChessBoardProps,
  PendingMoveConfirmState,
  PendingPromotionState,
} from './chess-board.types';
import {StauntonPieceSvg} from './pieces/StauntonPieces';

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
  'great' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder',
  {bg: string; fg: string; text?: string}
> = {
  great: {bg: '#4d9ae6', fg: '#0C0D10', text: '!'},
  best: {bg: '#66B85A', fg: '#0C0D10'},
  good: {bg: '#4aa876', fg: '#0C0D10'},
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

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  piecesOverride,
  orientation = 'w',
  mode = 'play',
  disabled = false,
  lastMove = null,
  moveBadge = null,
  hintArrow = null,
  allowedColor = null,
  boardTheme = 'emerald-classic',
  showLegalMoves = true,
  confirmMove = false,
  onMove,
  onSquareClick,
  showCoordinates = true,
  ariaLabel = 'Шахматная доска',
  className = '',
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const suppressNextClickRef = useRef(false);
  const confirmExecutedRef = useRef(false);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotionState | null>(null);
  const [pendingConfirmMove, setPendingConfirmMove] =
    useState<PendingMoveConfirmState | null>(null);
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [hoverSquare, setHoverSquare] = useState<string | null>(null);

  const parsed = useMemo(() => parseFenPosition(fen), [fen]);
  const squares = useMemo(() => getBoardSquares(orientation), [orientation]);

  const isConfirmActive = Boolean(
    confirmMove && mode === 'play' && !disabled && parsed.valid && !parsed.isGameOver
  );

  // Reset transient selection/promotion/confirmation when FEN changes externally
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setPendingConfirmMove(null);
    setDragSession(null);
    setHoverSquare(null);
    confirmExecutedRef.current = false;
  }, [fen]);

  // Clear pending confirmation if disabled, game ended, or confirmMove toggled off
  useEffect(() => {
    if (!isConfirmActive) {
      setPendingConfirmMove(null);
      confirmExecutedRef.current = false;
    }
  }, [isConfirmActive]);

  // Clear pending promotion if board becomes disabled or game ends
  useEffect(() => {
    if (disabled || !parsed.valid || parsed.isGameOver) {
      setPendingPromotion(null);
    }
  }, [disabled, parsed.valid, parsed.isGameOver]);

  // Cancel pending confirmation via Escape key
  useEffect(() => {
    if (!pendingConfirmMove) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPendingConfirmMove(null);
        setSelectedSquare(null);
        confirmExecutedRef.current = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingConfirmMove]);

  const legalTargets = useMemo(() => {
    if (disabled || pendingConfirmMove || !selectedSquare || !parsed.valid) return [];
    const piece = parsed.pieces[selectedSquare];
    if (!piece || piece.color !== parsed.turn) return [];
    if (allowedColor && piece.color !== allowedColor) return [];
    return getLegalMoveTargets(parsed.fen, selectedSquare);
  }, [disabled, pendingConfirmMove, selectedSquare, parsed, allowedColor]);

  const legalTargetMap = useMemo(() => {
    const map = new Map<string, (typeof legalTargets)[number]>();
    for (const target of legalTargets) {
      map.set(target.to, target);
    }
    return map;
  }, [legalTargets]);

  const canInteractWithPiece = useCallback(
    (piece?: BoardPiece) => {
      if (disabled || !piece || !parsed.valid || parsed.isGameOver) return false;
      if (piece.color !== parsed.turn) return false;
      if (allowedColor && piece.color !== allowedColor) return false;
      return true;
    },
    [disabled, parsed.valid, parsed.isGameOver, parsed.turn, allowedColor]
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
    [onMove, parsed.fen, parsed.pieces, parsed.turn, isConfirmActive]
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

        const targets = getLegalMoveTargets(parsed.fen, dragSession.from);
        const isLegalDrop =
          targetSquare !== null && targets.some((t) => t.to === targetSquare);

        if (isLegalDrop && targetSquare) {
          executeOrPromptPromotion(dragSession.from, targetSquare);
        } else if (targetSquare === dragSession.from) {
          setSelectedSquare(dragSession.from);
        } else {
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
  }, [dragSession, squares, parsed.fen, executeOrPromptPromotion]);

  const handleSquarePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, square: string) => {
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
        setSelectedSquare(null);
        return;
      }

      const clickedPiece = parsed.pieces[square];
      if (canInteractWithPiece(clickedPiece)) {
        setSelectedSquare(square);
        return;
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
    ]
  );

  const handlePromotionSelect = useCallback(
    (promotion: PromotionPieceType) => {
      if (!pendingPromotion || !onMove) return;
      const {from, to} = pendingPromotion;
      setPendingPromotion(null);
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
    [pendingPromotion, onMove, isConfirmActive]
  );

  const handlePromotionCancel = useCallback(() => {
    setPendingPromotion(null);
    setSelectedSquare(null);
  }, []);

  return (
    <div
      className={`relative w-full aspect-square rounded-[10px] overflow-hidden border border-border-strong bg-sidebar select-none ${className}`}
      data-board-mode={mode}
      data-board-orientation={orientation}
      data-board-theme={boardTheme}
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

          return (
            <ChessSquare
              key={meta.square}
              meta={meta}
              piece={piece}
              boardTheme={boardTheme}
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
              isInteractivePiece={canInteractWithPiece(piece)}
              showCoordinates={showCoordinates}
              onPointerDown={handleSquarePointerDown}
              onClick={handleSquareClick}
            />
          );
        })}
      </div>

      {/* Best-move hint arrow overlay */}
      {!piecesOverride &&
        hintArrow &&
        (() => {
          const fromPos = squareToGridPosition(hintArrow.from, orientation);
          const toPos = squareToGridPosition(hintArrow.to, orientation);
          if (!fromPos || !toPos || (fromPos.col === toPos.col && fromPos.row === toPos.row)) {
            return null;
          }
          const x1 = fromPos.col * 100 + 50;
          const y1 = fromPos.row * 100 + 50;
          const x2 = toPos.col * 100 + 50;
          const y2 = toPos.row * 100 + 50;
          const dx = x2 - x1;
          const dy = y2 - y1;
          const len = Math.hypot(dx, dy);
          if (len < 1) return null;
          const ux = dx / len;
          const uy = dy / len;
          const headLen = 30;
          const headHalf = 19;
          const startX = x1 + ux * 16;
          const startY = y1 + uy * 16;
          const endX = x2 - ux * (headLen - 4);
          const endY = y2 - uy * (headLen - 4);
          const tipX = x2 - ux * 6;
          const tipY = y2 - uy * 6;
          const px = -uy;
          const py = ux;
          const color = hintArrow.color ?? '#66B85A';

          return (
            <svg
              viewBox="0 0 800 800"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full z-[4] pointer-events-none"
            >
              <line
                x1={startX}
                y1={startY}
                x2={endX}
                y2={endY}
                stroke={color}
                strokeWidth={16}
                strokeLinecap="round"
                opacity={0.78}
              />
              <polygon
                points={`${tipX},${tipY} ${endX + px * headHalf},${endY + py * headHalf} ${endX - px * headHalf},${endY - py * headHalf}`}
                fill={color}
                opacity={0.86}
              />
            </svg>
          );
        })()}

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
            <StauntonPieceSvg
              color={dragSession.piece.color}
              type={dragSession.piece.type}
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
          onSelect={handlePromotionSelect}
          onCancel={handlePromotionCancel}
        />
      )}
    </div>
  );
};
