import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Check, X} from 'lucide-react';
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

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  piecesOverride,
  orientation = 'w',
  mode = 'play',
  disabled = false,
  lastMove = null,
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
