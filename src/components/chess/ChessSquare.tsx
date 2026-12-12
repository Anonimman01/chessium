import React from 'react';
import {BoardPiece, BoardSquareMeta} from '../../chess';
import {ChessPiece} from './ChessPiece';
import {COLOR_LABELS_RU, PIECE_LABELS_RU} from './chess-board.types';

export interface ChessSquareProps {
  meta: BoardSquareMeta;
  piece?: BoardPiece;
  isSelected: boolean;
  isLastMove: boolean;
  isCheck: boolean;
  isLegalTarget: boolean;
  isCaptureTarget: boolean;
  isDragOrigin: boolean;
  isDragOver: boolean;
  isInteractivePiece: boolean;
  showCoordinates: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>, square: string) => void;
  onClick: (square: string) => void;
}

export const ChessSquare: React.FC<ChessSquareProps> = ({
  meta,
  piece,
  isSelected,
  isLastMove,
  isCheck,
  isLegalTarget,
  isCaptureTarget,
  isDragOrigin,
  isDragOver,
  isInteractivePiece,
  showCoordinates,
  onPointerDown,
  onClick,
}) => {
  const baseBgClass = meta.isLight ? 'bg-[#f0ecd2]' : 'bg-[#749e52]';
  const coordColorClass = meta.isLight ? 'text-[#55783a]' : 'text-[#f4f1db]/95';

  const pieceDescription = piece
    ? `, ${COLOR_LABELS_RU[piece.color]} ${PIECE_LABELS_RU[piece.type]}`
    : '';
  const targetDescription = isLegalTarget
    ? isCaptureTarget
      ? ', возможное взятие'
      : ', возможный ход'
    : '';

  return (
    <button
      type="button"
      data-square={meta.square}
      data-light={meta.isLight ? 'true' : 'false'}
      data-piece={piece ? `${piece.color}${piece.type}` : ''}
      data-legal-target={isLegalTarget ? 'true' : 'false'}
      data-last-move={isLastMove ? 'true' : 'false'}
      data-check={isCheck ? 'true' : 'false'}
      aria-label={`Клетка ${meta.square}${pieceDescription}${targetDescription}`}
      onPointerDown={(e) => onPointerDown(e, meta.square)}
      onClick={() => onClick(meta.square)}
      className={`relative w-full h-full aspect-square flex items-center justify-center p-0 border-0 select-none focus:outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold ${baseBgClass} ${
        isInteractivePiece
          ? 'cursor-grab active:cursor-grabbing'
          : isLegalTarget
            ? 'cursor-pointer'
            : 'cursor-default'
      }`}
    >
      {/* Last move highlight */}
      {isLastMove && !isSelected && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[#f0cd4a]/42 pointer-events-none"
        />
      )}

      {/* Selected or drag-origin highlight */}
      {isSelected && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[#f4d85b]/48 ring-2 ring-inset ring-[#fff1a8]/85 pointer-events-none"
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
      {isLegalTarget && (
        <span
          aria-hidden="true"
          className="absolute inset-0 z-[3] flex items-center justify-center pointer-events-none"
        >
          {isCaptureTarget ? (
            <span className="w-[84%] h-[84%] rounded-full border-[4px] sm:border-[5px] border-[#101216]/30" />
          ) : (
            <span className="w-[28%] h-[28%] rounded-full bg-[#101216]/28" />
          )}
        </span>
      )}
    </button>
  );
};
