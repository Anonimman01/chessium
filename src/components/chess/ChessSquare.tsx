import React from 'react';
import {BoardPiece, BoardSquareMeta, BoardTheme, PieceSetId} from '../../chess';
import {ChessPiece} from './ChessPiece';
import {COLOR_LABELS_RU, PIECE_LABELS_RU} from './chess-board.types';

export interface ChessSquareProps {
  meta: BoardSquareMeta;
  piece?: BoardPiece;
  boardTheme?: BoardTheme;
  pieceSet?: PieceSetId;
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
  isPremoveOrigin?: boolean;
  isPremoveTarget?: boolean;
  annotationColor?: string | null;
  isInteractivePiece: boolean;
  showCoordinates: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>, square: string) => void;
  onClick: (square: string) => void;
}

const ANNOTATION_SQUARE_CLASSES: Record<string, string> = {
  '#f59e0b': 'bg-[#f59e0b]/42 ring-2 ring-inset ring-[#fbbf24]/85',
  '#d45757': 'bg-[#d45757]/45 ring-2 ring-inset ring-[#ef6c6c]/85',
  '#4d9ae6': 'bg-[#4d9ae6]/42 ring-2 ring-inset ring-[#6fb3f5]/85',
  '#66B85A': 'bg-[#66B85A]/42 ring-2 ring-inset ring-[#7fd173]/85',
};

const SQUARE_THEME_CLASSES: Record<
  BoardTheme,
  {
    lightBg: string;
    darkBg: string;
    lightCoord: string;
    darkCoord: string;
    lightLegalBorder: string;
    darkLegalBorder: string;
    lightLegalDot: string;
    darkLegalDot: string;
  }
> = {
  'emerald-classic': {
    lightBg: 'bg-[#f0ecd2]',
    darkBg: 'bg-[#749e52]',
    lightCoord: 'text-[#3f5d29]',
    darkCoord: 'text-[#141f0d]',
    lightLegalBorder: 'border-[#101216]/30',
    darkLegalBorder: 'border-[#101216]/30',
    lightLegalDot: 'bg-[#101216]/28',
    darkLegalDot: 'bg-[#101216]/28',
  },
  'classic-brown': {
    lightBg: 'bg-[#f0d9b5]',
    darkBg: 'bg-[#b58863]',
    lightCoord: 'text-[#7c5334]',
    darkCoord: 'text-[#3a2211]',
    lightLegalBorder: 'border-[#1f1309]/30',
    darkLegalBorder: 'border-[#1f1309]/32',
    lightLegalDot: 'bg-[#1f1309]/26',
    darkLegalDot: 'bg-[#1f1309]/28',
  },
  'walnut-wood': {
    lightBg: 'bg-[#e8cfa6]',
    darkBg: 'bg-[#8d5b34]',
    lightCoord: 'text-[#5f3a1d]',
    darkCoord: 'text-[#f8ebdc]/90',
    lightLegalBorder: 'border-[#261508]/32',
    darkLegalBorder: 'border-[#fef7ee]/34',
    lightLegalDot: 'bg-[#261508]/28',
    darkLegalDot: 'bg-[#fef7ee]/30',
  },
  'ocean-blue': {
    lightBg: 'bg-[#dee3e6]',
    darkBg: 'bg-[#5a7ea3]',
    lightCoord: 'text-[#35516f]',
    darkCoord: 'text-[#eef4fa]/92',
    lightLegalBorder: 'border-[#132233]/30',
    darkLegalBorder: 'border-[#f4f8fc]/35',
    lightLegalDot: 'bg-[#132233]/26',
    darkLegalDot: 'bg-[#f4f8fc]/30',
  },
  'dark-graphite': {
    lightBg: 'bg-[#9ba3b0]',
    darkBg: 'bg-[#4f5665]',
    lightCoord: 'text-[#2c313b]',
    darkCoord: 'text-[#e2e6ee]/90',
    lightLegalBorder: 'border-[#101216]/32',
    darkLegalBorder: 'border-[#eef2f6]/32',
    lightLegalDot: 'bg-[#101216]/32',
    darkLegalDot: 'bg-[#eef2f6]/28',
  },
};

export const ChessSquare: React.FC<ChessSquareProps> = ({
  meta,
  piece,
  boardTheme = 'emerald-classic',
  pieceSet,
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
  isPremoveOrigin = false,
  isPremoveTarget = false,
  annotationColor = null,
  isInteractivePiece,
  showCoordinates,
  onPointerDown,
  onClick,
}) => {
  const theme = SQUARE_THEME_CLASSES[boardTheme] ?? SQUARE_THEME_CLASSES['emerald-classic'];

  const baseBgClass = meta.isLight ? theme.lightBg : theme.darkBg;
  const coordColorClass = meta.isLight ? theme.lightCoord : theme.darkCoord;
  const legalIndicatorBorderClass = meta.isLight
    ? theme.lightLegalBorder
    : theme.darkLegalBorder;
  const legalIndicatorDotClass = meta.isLight
    ? theme.lightLegalDot
    : theme.darkLegalDot;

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
      : isPremoveOrigin || isPremoveTarget
        ? ', предход'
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
      data-premove={isPremoveOrigin ? 'from' : isPremoveTarget ? 'to' : 'false'}
      data-annotated={annotationColor ? 'true' : 'false'}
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
      {isLastMove && !isSelected && !isConfirmTarget && !isPremoveOrigin && !isPremoveTarget && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[#f0cd4a]/42 pointer-events-none"
        />
      )}

      {/* Queued premove highlight */}
      {(isPremoveOrigin || isPremoveTarget) && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none ${
            isPremoveTarget
              ? 'bg-[#4d9ae6]/44 ring-2 ring-inset ring-[#6fb3f5]/90'
              : 'bg-[#4d9ae6]/32 ring-2 ring-inset ring-[#6fb3f5]/70'
          }`}
        />
      )}

      {/* User right-click square annotation */}
      {annotationColor && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none ${
            ANNOTATION_SQUARE_CLASSES[annotationColor] ??
            'bg-[#f59e0b]/42 ring-2 ring-inset ring-[#fbbf24]/85'
          }`}
        />
      )}

      {/* Selected, drag-origin, or pending confirmation origin highlight */}
      {(isSelected || isConfirmOrigin) && !isConfirmTarget && !isPremoveOrigin && !isPremoveTarget && (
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
          pieceSet={pieceSet}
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
