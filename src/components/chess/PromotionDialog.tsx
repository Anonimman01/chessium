import React, {useEffect} from 'react';
import {X} from 'lucide-react';
import {PieceColor, PromotionPieceType} from '../../chess';
import {StauntonPieceSvg} from './pieces/StauntonPieces';

export interface PromotionDialogProps {
  color: PieceColor;
  onSelect: (piece: PromotionPieceType) => void;
  onCancel: () => void;
}

const PROMOTION_OPTIONS: Array<{type: PromotionPieceType; label: string}> = [
  {type: 'q', label: 'Ферзь'},
  {type: 'r', label: 'Ладья'},
  {type: 'b', label: 'Слон'},
  {type: 'n', label: 'Конь'},
];

export const PromotionDialog: React.FC<PromotionDialogProps> = ({
  color,
  onSelect,
  onCancel,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Выбор фигуры для превращения пешки"
      className="absolute inset-0 z-30 flex items-center justify-center bg-canvas/70 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-[290px] rounded-card bg-surface border border-border-strong p-3.5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-[13.5px] font-semibold text-text-primary">
            Превращение пешки
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Отменить превращение"
            className="w-7 h-7 rounded-control bg-elevated border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer focus-ring"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PROMOTION_OPTIONS.map((option) => (
            <button
              key={option.type}
              type="button"
              data-promotion-piece={option.type}
              onClick={() => onSelect(option.type)}
              aria-label={`Превратить в фигуру: ${option.label}`}
              className="group rounded-subcard bg-elevated hover:bg-accent-surface border border-border-subtle hover:border-border-accent p-2 flex flex-col items-center gap-1 transition-colors cursor-pointer focus-ring"
            >
              <div className="w-11 h-11 flex items-center justify-center">
                <StauntonPieceSvg color={color} type={option.type} className="w-full h-full" />
              </div>
              <span className="text-[11px] font-medium text-text-secondary group-hover:text-text-primary">
                {option.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
