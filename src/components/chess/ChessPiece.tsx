import React from 'react';
import {ChessPieceType, PieceColor, PieceSetId} from '../../chess';
import {useUiPreferences} from '../../hooks';
import {ChessPieceSetSvg} from './pieces/ChessPieceSetSvg';

export interface ChessPieceProps {
  color: PieceColor;
  type: ChessPieceType;
  pieceSet?: PieceSetId;
  isDraggingOrigin?: boolean;
  className?: string;
}

export const ChessPiece: React.FC<ChessPieceProps> = ({
  color,
  type,
  pieceSet,
  isDraggingOrigin = false,
  className = '',
}) => {
  const {uiPrefs} = useUiPreferences();
  const effectivePieceSet = pieceSet ?? uiPrefs.pieceSet;

  return (
    <div
      className={`w-[82%] h-[82%] flex items-center justify-center select-none pointer-events-none transition-opacity duration-100 ${
        isDraggingOrigin ? 'opacity-20' : 'opacity-100'
      } ${className}`}
    >
      <ChessPieceSetSvg
        color={color}
        type={type}
        pieceSet={effectivePieceSet}
        className="w-full h-full"
      />
    </div>
  );
};
