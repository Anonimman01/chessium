import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CircleAlert,
  RotateCcw,
  Sparkles,
  Star,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import {GameMoveAnalysis} from '../../chess';
import {MOVE_CLASSIFICATION_META} from './moveClassificationMeta';

export interface MoveReviewCardProps {
  analysis: GameMoveAnalysis;
  canGoNext?: boolean;
  onNextMove?: () => void;
  onJumpToBest?: () => void;
  onHoverBest?: (hovering: boolean) => void;
  onRetryMove?: () => void;
  onNextIssue?: () => void;
}

export const MoveReviewBadgeIcon: React.FC<{
  classification: GameMoveAnalysis['classification'];
  size?: 'xs' | 'sm' | 'md';
}> = ({classification, size = 'md'}) => {
  const meta = MOVE_CLASSIFICATION_META[classification];
  const dim =
    size === 'xs'
      ? 'w-[18px] h-[18px] text-[9px]'
      : size === 'sm'
        ? 'w-5 h-5 text-[10px]'
        : 'w-7 h-7 text-[11px]';
  const iconClass =
    size === 'xs'
      ? 'w-2.5 h-2.5'
      : size === 'sm'
        ? 'w-3 h-3'
        : 'w-3.5 h-3.5';

  return (
    <span
      aria-hidden="true"
      style={{backgroundColor: meta.badgeBg, color: meta.badgeText}}
      className={`${dim} rounded-full inline-flex items-center justify-center font-extrabold leading-none shrink-0 shadow-xs`}
    >
      {classification === 'great' ? (
        <span>!</span>
      ) : classification === 'best' ? (
        <Star className={iconClass} fill="currentColor" strokeWidth={1.5} />
      ) : classification === 'good' ? (
        <ThumbsUp className={iconClass} strokeWidth={2.25} />
      ) : classification === 'book' ? (
        <BookOpen className={iconClass} strokeWidth={2.2} />
      ) : classification === 'inaccuracy' ? (
        <span>?!</span>
      ) : classification === 'mistake' ? (
        <span>?</span>
      ) : classification === 'miss' ? (
        <span>×</span>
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
  onJumpToBest,
  onHoverBest,
  onRetryMove,
  onNextIssue,
}) => {
  const meta = MOVE_CLASSIFICATION_META[analysis.classification];
  const hasBetterAlternative =
    analysis.classification !== 'best' &&
    analysis.classification !== 'great' &&
    analysis.classification !== 'book' &&
    Boolean(analysis.bestMoveSan) &&
    analysis.bestMoveSan !== analysis.san;

  const isSevere =
    analysis.classification === 'mistake' ||
    analysis.classification === 'miss' ||
    analysis.classification === 'blunder';
  const isIssue =
    analysis.classification === 'inaccuracy' || isSevere;
  const showActionRow = isIssue && (Boolean(onRetryMove) || Boolean(onNextIssue));

  return (
    <div
      className={`rounded-[8px] border ${meta.cardBorderClass} ${meta.cardBgClass} px-2.5 py-1.5 space-y-1.5`}
    >
      <div className="flex items-center justify-between gap-2 min-h-[22px]">
        <div className="flex items-center gap-2 min-w-0">
          <MoveReviewBadgeIcon classification={analysis.classification} size="sm" />
          <div className="flex items-baseline gap-1.5 min-w-0 truncate">
            <span className="font-mono text-[12.5px] font-bold text-text-primary shrink-0">
              {analysis.san}
            </span>
            <span className={`text-[12px] font-medium truncate ${meta.textClass}`}>
              {meta.label}
            </span>
          </div>
        </div>

        {hasBetterAlternative ? (
          <div className="text-[11.5px] text-text-secondary flex items-center gap-1 shrink-0 whitespace-nowrap">
            {isSevere ? (
              <AlertTriangle className="w-3 h-3 text-[#e59454] shrink-0" aria-hidden="true" />
            ) : analysis.classification === 'inaccuracy' ? (
              <CircleAlert className="w-3 h-3 text-gold shrink-0" aria-hidden="true" />
            ) : null}
            <span className="text-text-muted">Лучше:</span>
            {onJumpToBest ? (
              <button
                type="button"
                onClick={onJumpToBest}
                onMouseEnter={() => onHoverBest?.(true)}
                onMouseLeave={() => onHoverBest?.(false)}
                onFocus={() => onHoverBest?.(true)}
                onBlur={() => onHoverBest?.(false)}
                className="font-mono font-semibold text-accent-text hover:underline cursor-pointer focus-ring rounded-sm"
              >
                {analysis.bestMoveSan}
              </button>
            ) : (
              <span className="font-mono font-semibold text-accent-text">
                {analysis.bestMoveSan}
              </span>
            )}
          </div>
        ) : analysis.classification === 'blunder' ? (
          <div className="text-[11px] text-[#f08b8b] flex items-center gap-1 shrink-0 whitespace-nowrap">
            <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Зевок</span>
          </div>
        ) : null}
      </div>

      {analysis.reason && (
        <p className="text-[11px] leading-snug text-text-secondary/90 pl-7 -mt-0.5">
          {analysis.reason}
        </p>
      )}

      {showActionRow && (
        <div className="flex items-center gap-1.5 pt-1 border-t border-white/[0.06]">
          {onRetryMove && hasBetterAlternative && (
            <button
              type="button"
              onClick={onRetryMove}
              className="flex-1 h-7 px-2 rounded-[6px] bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-[11.5px] font-medium text-text-primary inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-ring whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3 text-gold shrink-0" strokeWidth={2} aria-hidden="true" />
              <span>Повторить ход</span>
            </button>
          )}
          {onNextIssue && (
            <button
              type="button"
              onClick={onNextIssue}
              className="h-7 px-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[11.5px] font-medium text-text-secondary hover:text-text-primary inline-flex items-center justify-center gap-1 cursor-pointer transition-colors focus-ring whitespace-nowrap shrink-0"
            >
              <span>К ошибке</span>
              <ArrowRight className="w-3 h-3 shrink-0" strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
