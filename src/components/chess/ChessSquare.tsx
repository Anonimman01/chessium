import React from 'react';
import {BoardPiece, BoardSquareMeta, BoardTheme} from '../../chess';
import {ChessPiece} from './ChessPiece';
import {COLOR_LABELS_RU, PIECE_LABELS_RU} from './chess-board.types';

export interface ChessSquareProps {
  meta: BoardSquareMeta;
  piece?: BoardPiece;
  boardTheme?: BoardTheme;
  showLegalMoves?: boolean;
  isSelected: boolean;
  isLastMove: boolean;
  isCheck: boolean;
  isLegalTarget: boolean;
  isCaptureTarget: boolean;
  isDragOrigin: boolean;
  isDragOver: boolean;
  isConfirmOrigin?: boolean;
  isConfirmTarget?: boolean;
  isInteractivePiece: boolean;
  showCoordinates: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>, square: string) => void;
  onClick: (square: string) => void;
}

export const ChessSquare: React.FC<ChessSquareProps> = ({
  meta,
  piece,
  boardTheme = 'emerald-classic',
  showLegalMoves = true,
  isSelected,
  isLastMove,
  isCheck,
  isLegalTarget,
  isCaptureTarget,
  isDragOrigin,
  isDragOver,
  isConfirmOrigin = false,
  isConfirmTarget = false,
  isInteractivePiece,
  showCoordinates,
  onPointerDown,
  onClick,
}) => {
  const isGraphite = boardTheme === 'dark-graphite';

  const baseBgClass = isGraphite
    ? meta.isLight
      ? 'bg-[#9ba3b0]'
      : 'bg-[#4f5665]'
    : meta.isLight
      ? 'bg-[#f0ecd2]'
      : 'bg-[#749e52]';

  const coordColorClass = isGraphite
    ? meta.isLight
      ? 'text-[#2c313b]'
      : 'text-[#e2e6ee]/90'
    : meta.isLight
      ? 'text-[#55783a]'
      : 'text-[#f4f1db]/95';

  const legalIndicatorBorderClass = isGraphite
    ? meta.isLight
      ? 'border-[#101216]/32'
      : 'border-[#eef2f6]/32'
    : 'border-[#101216]/30';

  const legalIndicatorDotClass = isGraphite
    ? meta.isLight
      ? 'bg-[#101216]/32'
      : 'bg-[#eef2f6]/28'
    : 'bg-[#101216]/28';

  const showLegalIndicator = showLegalMoves && isLegalTarget;

  const pieceDescription = piece
    ? `, ${COLOR_LABELS_RU[piece.color]} ${PIECE_LABELS_RU[piece.type]}`
    : '';
  const targetDescription = showLegalIndicator
    ? isCaptureTarget
      ? ', возможное взятие'
      : ', возможный ход'
    : isConfirmTarget
      ? ', ожидает подтверждения хода'
      : '';

  return (
    <button
      type="button"
      data-square={meta.square}
      data-board-theme={boardTheme}
      data-light={meta.isLight ? 'true' : 'false'}
      data-piece={piece ? `${piece.color}${piece.type}` : ''}
      data-legal-target={showLegalIndicator ? 'true' : 'false'}
      data-last-move={isLastMove ? 'true' : 'false'}
      data-check={isCheck ? 'true' : 'false'}
      data-confirm-target={isConfirmTarget ? 'true' : 'false'}
      aria-label={`Клетка ${meta.square}${pieceDescription}${targetDescription}`}
      onPointerDown={(e) => onPointerDown(e, meta.square)}
      onClick={() => onClick(meta.square)}
      className={`relative w-full h-full aspect-square flex items-center justify-center p-0 border-0 select-none focus:outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold ${baseBgClass} ${
        isInteractivePiece
          ? 'cursor-grab active:cursor-grabbing'
          : showLegalIndicator || isConfirmTarget
            ? 'cursor-pointer'
            : 'cursor-default'
      }`}
    >
      {/* Last move highlight */}
      {isLastMove && !isSelected && !isConfirmTarget && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[#f0cd4a]/42 pointer-events-none"
        />
      )}

      {/* Selected, drag-origin, or pending confirmation origin highlight */}
      {(isSelected || isConfirmOrigin) && !isConfirmTarget && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[#f4d85b]/48 ring-2 ring-inset ring-[#fff1a8]/85 pointer-events-none"
        />
      )}

      {/* Pending move confirmation destination highlight */}
      {isConfirmTarget && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-accent/32 ring-2 ring-inset ring-accent pointer-events-none"
        />
      )}

      {/* Drag hover indicator */}
      {isDragOver && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-white/20 ring-2 ring-inset ring-white/75 pointer-events-none"
        />
      )}

      {/* Check highlight on checked king square */}
      {isCheck && (
        <span
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle,rgba(212,87,87,0.88)_0%,rgba(212,87,87,0.48)_56%,transparent_80%)]"
        />
      )}

      {/* Rank coordinate (1-8 on left edge) */}
      {showCoordinates && meta.showRankLabel && (
        <span
          aria-hidden="true"
          data-coord-rank={meta.rank}
          className={`absolute top-[2px] left-[3px] z-[2] text-[9.5px] sm:text-[10.5px] font-semibold leading-none pointer-events-none ${coordColorClass}`}
        >
          {meta.rank}
        </span>
      )}

      {/* File coordinate (a-h on bottom edge) */}
      {showCoordinates && meta.showFileLabel && (
        <span
          aria-hidden="true"
          data-coord-file={meta.file}
          className={`absolute bottom-[2px] right-[3px] z-[2] text-[9.5px] sm:text-[10.5px] font-semibold leading-none pointer-events-none ${coordColorClass}`}
        >
          {meta.file}
        </span>
      )}

      {/* Chess piece */}
      {piece && (
        <ChessPiece
          color={piece.color}
          type={piece.type}
          isDraggingOrigin={isDragOrigin}
          className="relative z-[1]"
        />
      )}

      {/* Legal move / capture target indicator */}
      {showLegalIndicator && !isConfirmTarget && (
        <span
          aria-hidden="true"
          className="absolute inset-0 z-[3] flex items-center justify-center pointer-events-none"
        >
          {isCaptureTarget ? (
            <span
              className={`w-[84%] h-[84%] rounded-full border-[4px] sm:border-[5px] ${legalIndicatorBorderClass}`}
            />
          ) : (
            <span
              className={`w-[28%] h-[28%] rounded-full ${legalIndicatorDotClass}`}
            />
          )}
        </span>
      )}
    </button>
  );
};
