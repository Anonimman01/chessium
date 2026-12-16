import React, {useEffect, useMemo, useRef} from 'react';
import {FileText, GitBranch, Upload, X} from 'lucide-react';
import {
  AnalysisVariation,
  GameMoveAnalysis,
  MoveRecord,
  formatVariationMoveLabel,
} from '../../chess';
import {Button, EmptyState} from '../ui';

import {MOVE_CLASSIFICATION_META} from './moveClassificationMeta';
import {MoveReviewBadgeIcon} from './MoveReviewCard';

export interface AnalysisMovesTabProps {
  moves: MoveRecord[];
  currentPly: number;
  variations: AnalysisVariation[];
  activeVariationId: string | null;
  isCustomFenSource: boolean;
  moveAnalyses?: Record<number, GameMoveAnalysis>;
  disableInternalScroll?: boolean;
  onSelectPly: (ply: number) => void;
  onReturnToMainLine: () => void;
  onSelectVariation: (variationId: string) => void;
  onSelectVariationPly: (variationId: string, varPly: number) => void;
  onRemoveVariation?: (variationId: string) => void;
  onOpenImport: () => void;
}

interface MovePairRow {
  rowKey: string;
  moveNumberLabel: number;
  white?: MoveRecord;
  black?: MoveRecord;
}

export const AnalysisMovesTab: React.FC<AnalysisMovesTabProps> = ({
  moves,
  currentPly,
  variations,
  activeVariationId,
  isCustomFenSource,
  moveAnalyses,
  disableInternalScroll = false,
  onSelectPly,
  onReturnToMainLine,
  onSelectVariation,
  onSelectVariationPly,
  onRemoveVariation,
  onOpenImport,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeButtonRef = useRef<HTMLButtonElement>(null);

  const activeVariationIndex = activeVariationId
    ? variations.findIndex((v) => v.id === activeVariationId)
    : -1;
  const activeVariation =
    activeVariationIndex >= 0 ? variations[activeVariationIndex] : null;
  const hasVariationActive = activeVariation !== null;

  const movePairs = useMemo<MovePairRow[]>(() => {
    if (moves.length === 0) return [];
    const rows: MovePairRow[] = [];
    let index = 0;

    if (moves[0].color === 'b') {
      rows.push({
        rowKey: `row-0-${moves[0].ply}`,
        moveNumberLabel: moves[0].moveNumber,
        black: moves[0],
      });
      index = 1;
    }

    while (index < moves.length) {
      const white = moves[index];
      const black = moves[index + 1];
      rows.push({
        rowKey: `row-${white.ply}`,
        moveNumberLabel: white.moveNumber,
        white,
        black,
      });
      index += 2;
    }

    return rows;
  }, [moves]);

  // Auto-scroll strictly within the active scroll container whenever the active ply changes
  useEffect(() => {
    const activeEl = activeButtonRef.current;
    if (!activeEl) return;

    const scrollParent = disableInternalScroll
      ? (activeEl.closest('[data-analysis-scroll-body="true"]') as HTMLElement | null)
      : containerRef.current;
    if (!scrollParent) return;

    const parentRect = scrollParent.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    if (elRect.top < parentRect.top) {
      scrollParent.scrollTop -= parentRect.top - elRect.top + 8;
    } else if (elRect.bottom > parentRect.bottom) {
      scrollParent.scrollTop += elRect.bottom - parentRect.bottom + 8;
    }
  }, [currentPly, hasVariationActive, moves.length, disableInternalScroll]);

  if (moves.length === 0 && variations.length === 0) {
    return (
      <div className="min-h-[260px] flex flex-col justify-center">
        <EmptyState
          icon={<FileText className="w-5 h-5 text-accent-text" strokeWidth={1.75} />}
          title={
            isCustomFenSource
              ? 'Загружена позиция по FEN'
              : 'Партия не загружена'
          }
          description={
            isCustomFenSource
              ? 'Для позиции по FEN история ходов отсутствует. Вы можете проверять варианты прямо на доске или импортировать партию в PGN.'
              : 'Импортируйте PGN-файл или вставьте текст партии для пошагового разбора. Вы также можете свободно расставлять ходы на доске.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={onOpenImport}
                leftIcon={<Upload className="w-3.5 h-3.5" strokeWidth={1.75} />}
              >
                Импорт PGN
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const branchPointLabel = activeVariation
    ? activeVariation.basePly === 0
      ? 'начала позиции'
      : formatVariationMoveLabel(moves[activeVariation.basePly - 1])
    : '';

  const renderMoveCell = (move: MoveRecord, isBlackColumn: boolean) => {
    const analysis = moveAnalyses?.[move.ply];
    const classification = analysis?.classification;
    const meta = classification ? MOVE_CLASSIFICATION_META[classification] : null;
    const isActive = !hasVariationActive && move.ply === currentPly;
    const isBranchPoint =
      Boolean(activeVariation) && move.ply === activeVariation?.basePly;

    const sanColorClass = isActive
      ? 'text-[#f8fafc] font-semibold'
      : classification === 'blunder'
        ? 'text-[#f08b8b] font-semibold'
        : classification === 'miss'
          ? 'text-[#ef8e96] font-semibold'
          : classification === 'mistake'
            ? 'text-[#e59454] font-semibold'
            : classification === 'inaccuracy'
              ? 'text-gold font-medium'
              : classification === 'great'
                ? 'text-[#70b8ff] font-semibold'
                : classification === 'best'
                  ? 'text-accent-text font-medium'
                  : classification === 'good'
                    ? 'text-success-text font-medium'
                    : classification === 'book'
                      ? 'text-[#d4b083] font-medium'
                      : isBlackColumn
                        ? 'text-text-secondary font-medium'
                        : 'text-text-primary font-medium';

    return (
      <button
        ref={isActive ? activeButtonRef : undefined}
        type="button"
        data-analysis-ply={move.ply}
        aria-current={isActive ? 'step' : undefined}
        title={meta?.label}
        onClick={() => onSelectPly(move.ply)}
        className={`w-full text-left px-1.5 sm:px-2 py-1 rounded-[6px] cursor-pointer transition-colors focus-ring flex items-center gap-1 sm:gap-1.5 min-w-0 ${
          isActive
            ? 'bg-[#2a303c] ring-1 ring-inset ring-accent/55'
            : isBranchPoint
              ? 'bg-elevated ring-1 ring-inset ring-border-strong'
              : 'hover:bg-[#232732]/80'
        }`}
      >
        <span className="w-[18px] h-[18px] inline-flex items-center justify-center shrink-0">
          {classification ? (
            <MoveReviewBadgeIcon classification={classification} size="xs" />
          ) : null}
        </span>
        <span className={`truncate ${sanColorClass}`}>{move.san}</span>
      </button>
    );
  };

  return (
    <div className="space-y-2.5">
      {moves.length > 0 && (
        <div
          ref={containerRef}
          role="region"
          aria-label="Список ходов основной линии"
          className={`relative rounded-[10px] bg-[#12141a] border border-border-subtle overflow-hidden text-[13px] font-mono ${
            disableInternalScroll ? '' : 'max-h-[300px] overflow-y-auto'
          }`}
        >
          {movePairs.map((pair, rowIndex) => (
            <div
              key={pair.rowKey}
              className={`grid grid-cols-[30px_1fr_1fr] sm:grid-cols-[38px_1fr_1fr] items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 tabular-nums ${
                rowIndex % 2 === 1 ? 'bg-[#191d26]/70' : 'bg-transparent'
              }`}
            >
              <span className="text-[11px] sm:text-[12px] text-text-muted/80 pl-0.5 sm:pl-1 select-none">
                {pair.moveNumberLabel}.
              </span>

              {pair.white ? (
                renderMoveCell(pair.white, false)
              ) : (
                <span className="px-2 py-1 text-text-muted select-none">...</span>
              )}

              {pair.black ? renderMoveCell(pair.black, true) : <span />}
            </div>
          ))}
        </div>
      )}

      {variations.length > 0 && (
        <div
          role="region"
          aria-label="Варианты анализа"
          className="rounded-subcard bg-sidebar border border-border-subtle p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-text-secondary">
              <GitBranch className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
              <span>Линии разбора ({variations.length + 1})</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-line-selector="mainline"
              aria-pressed={!hasVariationActive}
              onClick={onReturnToMainLine}
              className={`px-2.5 py-1 rounded-control text-[12px] font-medium cursor-pointer transition-colors border focus-ring ${
                !hasVariationActive
                  ? 'bg-accent-surface text-accent-text border-accent/40'
                  : 'bg-surface text-text-secondary border-border-subtle hover:bg-elevated hover:text-text-primary'
              }`}
            >
              Основная линия ({moves.length})
            </button>

            {variations.map((variation, idx) => {
              const firstMove = variation.moves[0];
              const isSelected = variation.id === activeVariationId;
              const label = firstMove
                ? `Вариант ${idx + 1}: ${formatVariationMoveLabel(firstMove)}`
                : `Вариант ${idx + 1}`;
              return (
                <button
                  key={variation.id}
                  type="button"
                  data-line-selector={variation.id}
                  aria-pressed={isSelected}
                  onClick={() => onSelectVariation(variation.id)}
                  className={`px-2.5 py-1 rounded-control text-[12px] font-medium font-mono cursor-pointer transition-colors border focus-ring ${
                    isSelected
                      ? 'bg-[#2a2417] text-[#f5c469] border-[#c48d2d]/45'
                      : 'bg-surface text-text-secondary border-border-subtle hover:bg-elevated hover:text-text-primary'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {activeVariation && (
            <div className="pt-2 border-t border-border-divider space-y-2">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-text-muted">
                  Ответвление от{' '}
                  <strong className="text-text-primary font-mono font-medium">
                    {branchPointLabel}
                  </strong>
                </span>
                {onRemoveVariation && (
                  <button
                    type="button"
                    aria-label={`Удалить вариант ${activeVariationIndex + 1}`}
                    onClick={() => onRemoveVariation(activeVariation.id)}
                    className="inline-flex items-center gap-1 text-[11.5px] text-text-muted hover:text-[#f08b8b] cursor-pointer transition-colors focus-ring rounded-control px-1.5 py-0.5 touch-target"
                  >
                    <X className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>Удалить</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 font-mono text-[12.5px]">
                {activeVariation.moves.map((move, idx) => {
                  const varPly = idx + 1;
                  const isCurrentVarPly = varPly === activeVariation.currentPly;
                  return (
                    <button
                      key={`${activeVariation.id}-${varPly}-${move.san}`}
                      type="button"
                      data-variation-ply={varPly}
                      aria-current={isCurrentVarPly ? 'step' : undefined}
                      onClick={() => onSelectVariationPly(activeVariation.id, varPly)}
                      className={`px-2 py-1 rounded-control cursor-pointer transition-colors focus-ring tabular-nums ${
                        isCurrentVarPly
                          ? 'bg-[#2a2417] text-[#f5c469] font-semibold border border-[#c48d2d]/45'
                          : 'bg-surface text-text-primary border border-border-divider hover:bg-elevated'
                      }`}
                    >
                      {formatVariationMoveLabel(move)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
