import React from 'react';
import {ArrowRight, Crown, Flame, Hourglass, Zap} from 'lucide-react';
import {TIME_CONTROLS, TimeControlId} from '../utils/dashboardLogic';
import {Card} from './ui';

interface QuickStartCardProps {
  selectedMode: TimeControlId;
  onSelectMode: (mode: TimeControlId) => void;
  onAllModesClick: () => void;
}

function renderModeIcon(id: TimeControlId) {
  switch (id) {
    case 'bullet':
      return <Zap className="w-[19px] h-[19px] text-gold" strokeWidth={1.75} />;
    case 'blitz':
      return <Flame className="w-[19px] h-[19px] text-[#d98445]" strokeWidth={1.75} />;
    case 'rapid':
      return <Hourglass className="w-[18px] h-[18px] text-accent-text" strokeWidth={1.75} />;
    case 'classical':
      return <Crown className="w-[19px] h-[19px] text-gold" strokeWidth={1.75} />;
  }
}

export const QuickStartCard: React.FC<QuickStartCardProps> = ({
  selectedMode,
  onSelectMode,
  onAllModesClick,
}) => {
  return (
    <Card
      as="section"
      padding="md"
      aria-label="Быстрый старт"
      className="flex flex-col justify-between flex-1"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <Zap className="w-4 h-4 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em] whitespace-nowrap">
            Быстрый старт
          </h2>
        </div>

        <button
          type="button"
          onClick={onAllModesClick}
          className="min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 text-[12px] font-medium text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-ring rounded-sm touch-target"
        >
          <span>Все режимы</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* 4 Mode Tiles */}
      <div className="grid grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-1.5 sm:gap-2.5 flex-1">
        {TIME_CONTROLS.map((mode) => {
          const isSelected = selectedMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectMode(mode.id)}
              className={`rounded-subcard border px-1 sm:px-2 py-2 sm:py-3.5 flex flex-col items-center justify-center transition-colors cursor-pointer focus-ring ${
                isSelected
                  ? 'bg-accent-surface border-border-accent'
                  : 'bg-elevated border-border-subtle hover:border-border-strong'
              }`}
            >
              <div aria-hidden="true" className="mb-1 sm:mb-2 flex items-center justify-center h-5 sm:h-6">
                {renderModeIcon(mode.id)}
              </div>
              <div className="text-[13.5px] sm:text-[18px] font-semibold text-text-primary leading-tight tabular-nums tracking-[-0.03em] sm:tracking-[-0.02em]">
                {mode.time}
              </div>
              <div className="mt-0.5 text-[10.5px] sm:text-[12px] text-text-muted font-normal truncate max-w-full">
                {mode.label}
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
};
