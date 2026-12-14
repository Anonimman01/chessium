import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CircleAlert,
  Sparkles,
  Star,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import {GameMoveAnalysis} from '../../chess';
import {MOVE_CLASSIFICATION_META} from './moveClassificationMeta';

export interface MoveReviewCardProps {
  analysis: GameMoveAnalysis;
  canGoNext: boolean;
  onNextMove: () => void;
  onJumpToBest?: () => void;
}

export const MoveReviewBadgeIcon: React.FC<{
  classification: GameMoveAnalysis['classification'];
  size?: 'sm' | 'md';
}> = ({classification, size = 'md'}) => {
  const meta = MOVE_CLASSIFICATION_META[classification];
  const dim = size === 'sm' ? 'w-5 h-5 text-[10px]' : 'w-8 h-8 text-[12px]';
  const iconClass = size === 'sm' ? 'w-3 h-3' : 'w-4 h-4';

  return (
    <span
      aria-hidden="true"
      style={{backgroundColor: meta.badgeBg, color: meta.badgeText}}
      className={`${dim} rounded-full inline-flex items-center justify-center font-extrabold leading-none shrink-0 shadow-sm`}
    >
      {classification === 'best' ? (
        <Star className={iconClass} fill="currentColor" strokeWidth={1.5} />
      ) : classification === 'good' ? (
        <ThumbsUp className={iconClass} strokeWidth={2.25} />
      ) : classification === 'inaccuracy' ? (
        <span>?!</span>
      ) : classification === 'mistake' ? (
        <span>?</span>
      ) : classification === 'blunder' ? (
        <span>??</span>
      ) : (
        <Sparkles className={iconClass} />
      )}
    </span>
  );
};

export const MoveReviewCard: React.FC<MoveReviewCardProps> = ({
  analysis,
  canGoNext,
  onNextMove,
  onJumpToBest,
}) => {
  const meta = MOVE_CLASSIFICATION_META[analysis.classification];
  const hasBetterAlternative =
    analysis.classification !== 'best' &&
    Boolean(analysis.bestMoveSan) &&
    analysis.bestMoveSan !== analysis.san;

  const isSevere =
    analysis.classification === 'mistake' ||
    analysis.classification === 'blunder';

  return (
    <div
      className={`rounded-subcard border ${meta.cardBorderClass} ${meta.cardBgClass} px-3 py-2.5 space-y-2`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <MoveReviewBadgeIcon classification={analysis.classification} />
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-mono text-[13.5px] font-bold text-text-primary">
                {analysis.san}
              </span>
              <span className={`text-[13px] font-semibold ${meta.textClass}`}>
                — {meta.label}
              </span>
            </div>
            {hasBetterAlternative ? (
              <div className="text-[11.5px] text-text-secondary flex items-center gap-1 flex-wrap mt-0.5">
                {isSevere ? (
                  <AlertTriangle className="w-3 h-3 text-[#e59454] shrink-0" aria-hidden="true" />
                ) : analysis.classification === 'inaccuracy' ? (
                  <CircleAlert className="w-3 h-3 text-gold shrink-0" aria-hidden="true" />
                ) : null}
                <span>Лучше было</span>
                <span className="font-mono font-semibold text-accent-text">
                  {analysis.bestMoveSan}
                </span>
              </div>
            ) : analysis.classification === 'best' ? (
              <div className="text-[11.5px] text-text-muted mt-0.5">
                Сильнейший ход по оценке движка
              </div>
            ) : null}
          </div>
        </div>

        <span
          className={`px-2 py-0.5 rounded-[5px] text-[12px] font-mono font-bold tabular-nums shrink-0 ${
            analysis.evaluation.scorePawns >= 0
              ? 'bg-[#f0f2f5] text-[#14161b]'
              : 'bg-[#2a2926] text-[#f0f2f5] border border-[#3d3b36]'
          }`}
        >
          {analysis.evaluation.evalLabel}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {hasBetterAlternative && onJumpToBest && (
          <button
            type="button"
            onClick={onJumpToBest}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 h-7 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-[11.5px] font-medium text-text-primary cursor-pointer transition-colors focus-ring whitespace-nowrap"
          >
            <Star className="w-3 h-3 text-accent-text" strokeWidth={2} aria-hidden="true" />
            <span>Лучший: {analysis.bestMoveSan}</span>
          </button>
        )}
        {!hasBetterAlternative && analysis.classification === 'blunder' && (
          <span className="inline-flex items-center gap-1 text-[11.5px] text-[#f08b8b]">
            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Критическая ошибка</span>
          </span>
        )}
        {canGoNext && (
          <button
            type="button"
            onClick={onNextMove}
            className="ml-auto inline-flex items-center justify-center gap-1.5 px-3 h-7 rounded-control bg-accent hover:bg-accent-hover text-[#0C0D10] text-[11.5px] font-semibold cursor-pointer transition-colors focus-ring whitespace-nowrap"
          >
            <span>Далее</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
