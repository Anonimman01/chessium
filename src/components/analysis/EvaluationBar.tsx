import React from 'react';
import {BoardOrientation, PositionEvaluation} from '../../chess';

export interface EvaluationBarProps {
  evaluation: PositionEvaluation;
  orientation: BoardOrientation;
  visible?: boolean;
  className?: string;
}

export const EvaluationBar: React.FC<EvaluationBarProps> = ({
  evaluation,
  orientation,
  visible = true,
  className = '',
}) => {
  if (!visible) return null;

  const whitePct = evaluation.whiteAdvantagePct;
  const blackPct = Math.max(0, Math.min(100, 100 - whitePct));
  const whiteAhead = evaluation.scorePawns >= 0;

  // Format compact score for narrow bar (e.g. "0.3", "1.4", "M1")
  const compactLabel = evaluation.evalLabel.startsWith('+')
    ? evaluation.evalLabel.slice(1)
    : evaluation.evalLabel.startsWith('-')
      ? evaluation.evalLabel.slice(1)
      : evaluation.evalLabel;

  // In white orientation ('w'), White is at bottom and Black is at top.
  // In black orientation ('b'), Black is at bottom and White is at top.
  const whiteAtBottom = orientation === 'w';
  const labelAtBottom = whiteAtBottom ? whiteAhead : !whiteAhead;

  return (
    <div
      role="meter"
      aria-label={`Оценка позиции: ${evaluation.evalLabel}`}
      aria-valuemin={-10}
      aria-valuemax={10}
      aria-valuenow={Math.max(-10, Math.min(10, evaluation.scorePawns))}
      title={`Оценка позиции: ${evaluation.evalLabel}`}
      className={`relative w-[12px] sm:w-[28px] shrink-0 rounded-[4px] sm:rounded-[6px] overflow-hidden border border-[#2d323d] bg-[#2a2926] select-none flex flex-col justify-between ${className}`}
    >
      {/* White share */}
      <div
        aria-hidden="true"
        style={{
          height: `${whitePct}%`,
          order: whiteAtBottom ? 2 : 1,
        }}
        className="w-full bg-[#f0f2f5] transition-[height] duration-300 ease-out"
      />

      {/* Black share */}
      <div
        aria-hidden="true"
        style={{
          height: `${blackPct}%`,
          order: whiteAtBottom ? 1 : 2,
        }}
        className="w-full bg-[#2a2926] transition-[height] duration-300 ease-out"
      />

      {/* Score label pinned to winning side */}
      <span
        data-eval-label="true"
        className={`hidden sm:block absolute inset-x-0 text-center text-[10px] font-bold font-mono tabular-nums leading-none pointer-events-none px-0.5 ${
          labelAtBottom ? 'bottom-1.5' : 'top-1.5'
        } ${whiteAhead ? 'text-[#1c1e22]' : 'text-[#f0f2f5]'}`}
      >
        {compactLabel}
      </span>
    </div>
  );
};
