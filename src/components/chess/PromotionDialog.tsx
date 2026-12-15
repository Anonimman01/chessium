import React, {useId, useRef} from 'react';
import {X} from 'lucide-react';
import {PieceColor, PieceSetId, PromotionPieceType} from '../../chess';
import {useDialogAccessibility, useUiPreferences} from '../../hooks';
import {ChessPieceSetSvg} from './pieces/ChessPieceSetSvg';

export interface PromotionDialogProps {
  color: PieceColor;
  pieceSet?: PieceSetId;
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
  pieceSet,
  onSelect,
  onCancel,
}) => {
  const {uiPrefs} = useUiPreferences();
  const effectivePieceSet = pieceSet ?? uiPrefs.pieceSet;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);

  useDialogAccessibility({
    open: true,
    onClose: onCancel,
    dialogRef,
    initialFocusRef: firstOptionRef,
    lockScroll: false,
  });

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-canvas/70 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[290px] rounded-card bg-surface border border-border-strong p-3.5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 id={titleId} className="text-[14px] font-semibold text-text-primary">
            Превращение пешки
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Отменить превращение"
            className="w-7 h-7 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer focus-ring touch-target"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PROMOTION_OPTIONS.map((option, idx) => (
            <button
              key={option.type}
              ref={idx === 0 ? firstOptionRef : undefined}
              type="button"
              data-promotion-piece={option.type}
              onClick={() => onSelect(option.type)}
              aria-label={`Превратить в фигуру: ${option.label}`}
              className="group rounded-subcard bg-elevated hover:bg-accent-surface border border-border-subtle hover:border-border-accent p-2 flex flex-col items-center gap-1 transition-colors cursor-pointer focus-ring"
            >
              <div className="w-11 h-11 flex items-center justify-center">
                <ChessPieceSetSvg
                  color={color}
                  type={option.type}
                  pieceSet={effectivePieceSet}
                  className="w-full h-full"
                />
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
