import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
import {ChessBoardProps, PendingPromotionState} from './chess-board.types';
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
  orientation = 'w',
  mode = 'play',
  disabled = false,
  lastMove = null,
  allowedColor = null,
  onMove,
  onSquareClick,
  showCoordinates = true,
  ariaLabel = 'Шахматная доска',
  className = '',
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const suppressNextClickRef = useRef(false);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotionState | null>(null);
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [hoverSquare, setHoverSquare] = useState<string | null>(null);

  const parsed = useMemo(() => parseFenPosition(fen), [fen]);
  const squares = useMemo(() => getBoardSquares(orientation), [orientation]);

  // Reset transient selection/promotion when FEN changes externally
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setDragSession(null);
    setHoverSquare(null);
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (disabled || !selectedSquare || !parsed.valid) return [];
    const piece = parsed.pieces[selectedSquare];
    if (!piece || piece.color !== parsed.turn) return [];
    if (allowedColor && piece.color !== allowedColor) return [];
    return getLegalMoveTargets(parsed.fen, selectedSquare);
  }, [disabled, selectedSquare, parsed, allowedColor]);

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

  const executeOrPromptPromotion = useCallback(
    (from: string, to: string) => {
      if (!onMove) return;
      if (isPromotionMove(parsed.fen, from, to)) {
        const piece = parsed.pieces[from];
        setPendingPromotion({
          from,
          to,
          color: piece?.color ?? parsed.turn,
        });
        setSelectedSquare(null);
        return;
      }
      setSelectedSquare(null);
      onMove({from, to});
    },
    [onMove, parsed.fen, parsed.pieces, parsed.turn]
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
      parsed.valid,
      parsed.pieces,
      selectedSquare,
      legalTargetMap,
      executeOrPromptPromotion,
      canInteractWithPiece,
    ]
  );

  const handlePromotionSelect = useCallback(
    (promotion: PromotionPieceType) => {
      if (!pendingPromotion || !onMove) return;
      const {from, to} = pendingPromotion;
      setPendingPromotion(null);
      onMove({from, to, promotion});
    },
    [pendingPromotion, onMove]
  );

  const handlePromotionCancel = useCallback(() => {
    setPendingPromotion(null);
  }, []);

  return (
    <div
      className={`relative w-full aspect-square rounded-[10px] overflow-hidden border border-border-strong bg-sidebar select-none ${className}`}
      data-board-mode={mode}
      data-board-orientation={orientation}
    >
      <div
        ref={boardRef}
        role="grid"
        aria-label={ariaLabel}
        className="grid grid-cols-8 grid-rows-8 w-full h-full touch-none"
      >
        {squares.map((meta) => {
          const piece = parsed.pieces[meta.square];
          const targetInfo = legalTargetMap.get(meta.square);
          const isSelected = selectedSquare === meta.square;
          const isLastMove =
            Boolean(lastMove) &&
            (lastMove?.from === meta.square || lastMove?.to === meta.square);
          const isCheck = parsed.checkedKingSquare === meta.square;
          const isDragOrigin =
            Boolean(dragSession?.isDragging) && dragSession?.from === meta.square;
          const isDragOver =
            Boolean(dragSession?.isDragging) &&
            hoverSquare === meta.square &&
            Boolean(targetInfo);

          return (
            <ChessSquare
              key={meta.square}
              meta={meta}
              piece={piece}
              isSelected={isSelected}
              isLastMove={isLastMove}
              isCheck={isCheck}
              isLegalTarget={Boolean(targetInfo)}
              isCaptureTarget={Boolean(targetInfo?.isCapture)}
              isDragOrigin={isDragOrigin}
              isDragOver={isDragOver}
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
