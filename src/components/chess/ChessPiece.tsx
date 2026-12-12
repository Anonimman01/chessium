import React from 'react';
import {ChessPieceType, PieceColor} from '../../chess';
import {StauntonPieceSvg} from './pieces/StauntonPieces';

export interface ChessPieceProps {
  color: PieceColor;
  type: ChessPieceType;
  isDraggingOrigin?: boolean;
  className?: string;
}

export const ChessPiece: React.FC<ChessPieceProps> = ({
  color,
  type,
  isDraggingOrigin = false,
  className = '',
}) => {
  return (
    <div
      className={`w-[82%] h-[82%] flex items-center justify-center select-none pointer-events-none transition-opacity duration-100 ${
        isDraggingOrigin ? 'opacity-20' : 'opacity-100'
      } ${className}`}
    >
      <StauntonPieceSvg color={color} type={type} className="w-full h-full" />
    </div>
  );
};
