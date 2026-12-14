import React, {useEffect, useMemo, useRef} from 'react';
import {FileText, GitBranch, Upload, X} from 'lucide-react';
import {
  AnalysisVariation,
  GameMoveAnalysis,
  MoveClassification,
  MoveRecord,
  formatVariationMoveLabel,
} from '../../chess';
import {Button, EmptyState} from '../ui';

import {MOVE_CLASSIFICATION_META} from './moveClassificationMeta';

const MOVE_BADGE_MAP: Record<
  MoveClassification,
  {symbol: string; title: string; className: string}
> = {
  best: {
    symbol: MOVE_CLASSIFICATION_META.best.symbol,
    title: MOVE_CLASSIFICATION_META.best.label,
    className: MOVE_CLASSIFICATION_META.best.textClass,
  },
  good: {
    symbol: MOVE_CLASSIFICATION_META.good.symbol,
    title: MOVE_CLASSIFICATION_META.good.label,
    className: 'text-success-text/80',
  },
  inaccuracy: {
    symbol: MOVE_CLASSIFICATION_META.inaccuracy.symbol,
    title: MOVE_CLASSIFICATION_META.inaccuracy.label,
    className: MOVE_CLASSIFICATION_META.inaccuracy.textClass,
  },
  mistake: {
    symbol: MOVE_CLASSIFICATION_META.mistake.symbol,
    title: MOVE_CLASSIFICATION_META.mistake.label,
    className: MOVE_CLASSIFICATION_META.mistake.textClass,
  },
  blunder: {
    symbol: MOVE_CLASSIFICATION_META.blunder.symbol,
    title: MOVE_CLASSIFICATION_META.blunder.label,
    className: MOVE_CLASSIFICATION_META.blunder.textClass,
  },
};

export interface AnalysisMovesTabProps {
  moves: MoveRecord[];
  currentPly: number;
  variations: AnalysisVariation[];
  activeVariationId: string | null;
  isCustomFenSource: boolean;
  moveAnalyses?: Record<number, GameMoveAnalysis>;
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

  // Auto-scroll strictly within the move container whenever the active ply changes
  useEffect(() => {
    const container = containerRef.current;
    const activeEl = activeButtonRef.current;
    if (!container || !activeEl) return;

    const top = activeEl.offsetTop;
    const bottom = top + activeEl.offsetHeight;
    if (top < container.scrollTop) {
      container.scrollTop = top;
    } else if (bottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = bottom - container.clientHeight;
    }
  }, [currentPly, hasVariationActive, moves.length]);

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

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-[12.5px]">
        <span className="font-medium text-text-secondary">
          Основная линия ({moves.length})
        </span>
        <span className="text-text-muted tabular-nums">
          {activeVariation
            ? `Вариант ${activeVariationIndex + 1} · ход ${activeVariation.currentPly} из ${activeVariation.moves.length}`
            : currentPly === 0
              ? 'Начальная позиция'
              : `Ход ${currentPly} из ${moves.length}`}
        </span>
      </div>

      {moves.length > 0 && (
        <div
          ref={containerRef}
          role="region"
          aria-label="Список ходов основной линии"
          className="relative max-h-[260px] overflow-y-auto rounded-control bg-sidebar border border-border-divider divide-y divide-border-divider text-[13px] font-mono"
        >
          {movePairs.map((pair) => (
            <div
              key={pair.rowKey}
              className="grid grid-cols-[44px_1fr_1fr] items-center px-2 py-1 tabular-nums"
            >
              <span className="text-text-muted pl-1 select-none">
                {pair.moveNumberLabel}.
              </span>

              {pair.white ? (
                (() => {
                  const whiteBadge =
                    moveAnalyses?.[pair.white.ply] &&
                    MOVE_BADGE_MAP[moveAnalyses[pair.white.ply].classification];
                  return (
                    <button
                      ref={
                        !hasVariationActive && pair.white.ply === currentPly
                          ? activeButtonRef
                          : undefined
                      }
                      type="button"
                      data-analysis-ply={pair.white.ply}
                      aria-current={
                        !hasVariationActive && pair.white.ply === currentPly
                          ? 'step'
                          : undefined
                      }
                      title={whiteBadge?.title}
                      onClick={() => onSelectPly(pair.white!.ply)}
                      className={`text-left px-2.5 py-1 rounded-control cursor-pointer transition-colors focus-ring flex items-center justify-between gap-1 ${
                        !hasVariationActive && pair.white.ply === currentPly
                          ? 'bg-accent-surface text-accent-text font-semibold'
                          : activeVariation && pair.white.ply === activeVariation.basePly
                            ? 'bg-elevated text-text-primary font-medium border border-border-strong'
                            : 'text-text-primary hover:bg-elevated'
                      }`}
                    >
                      <span>{pair.white.san}</span>
                      {whiteBadge && (
                        <span className={`text-[11px] font-bold ${whiteBadge.className}`}>
                          {whiteBadge.symbol}
                        </span>
                      )}
                    </button>
                  );
                })()
              ) : (
                <span className="px-2.5 py-1 text-text-muted select-none">...</span>
              )}

              {pair.black ? (
                (() => {
                  const blackBadge =
                    moveAnalyses?.[pair.black.ply] &&
                    MOVE_BADGE_MAP[moveAnalyses[pair.black.ply].classification];
                  return (
                    <button
                      ref={
                        !hasVariationActive && pair.black.ply === currentPly
                          ? activeButtonRef
                          : undefined
                      }
                      type="button"
                      data-analysis-ply={pair.black.ply}
                      aria-current={
                        !hasVariationActive && pair.black.ply === currentPly
                          ? 'step'
                          : undefined
                      }
                      title={blackBadge?.title}
                      onClick={() => onSelectPly(pair.black!.ply)}
                      className={`text-left px-2.5 py-1 rounded-control cursor-pointer transition-colors focus-ring flex items-center justify-between gap-1 ${
                        !hasVariationActive && pair.black.ply === currentPly
                          ? 'bg-accent-surface text-accent-text font-semibold'
                          : activeVariation && pair.black.ply === activeVariation.basePly
                            ? 'bg-elevated text-text-primary font-medium border border-border-strong'
                            : 'text-text-secondary hover:bg-elevated'
                      }`}
                    >
                      <span>{pair.black.san}</span>
                      {blackBadge && (
                        <span className={`text-[11px] font-bold ${blackBadge.className}`}>
                          {blackBadge.symbol}
                        </span>
                      )}
                    </button>
                  );
                })()
              ) : (
                <span />
              )}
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
