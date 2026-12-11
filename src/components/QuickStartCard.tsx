import React from 'react';
import {ArrowRight, Crown, Flame, Hourglass, Zap} from 'lucide-react';
import {TIME_CONTROLS, TimeControlId} from '../utils/dashboardLogic';

interface QuickStartCardProps {
  selectedMode: TimeControlId;
  onSelectMode: (mode: TimeControlId) => void;
  onAllModesClick: () => void;
}

function renderModeIcon(id: TimeControlId) {
  switch (id) {
    case 'bullet':
      return <Zap className="w-[19px] h-[19px] text-[#d8b454]" strokeWidth={1.75} />;
    case 'blitz':
      return <Flame className="w-[19px] h-[19px] text-[#d98445]" strokeWidth={1.75} />;
    case 'rapid':
      return <Hourglass className="w-[18px] h-[18px] text-[#55ab4b]" strokeWidth={1.75} />;
    case 'classical':
      return <Crown className="w-[19px] h-[19px] text-[#d8b454]" strokeWidth={1.75} />;
  }
}

export const QuickStartCard: React.FC<QuickStartCardProps> = ({
  selectedMode,
  onSelectMode,
  onAllModesClick,
}) => {
  return (
    <section
      aria-label="Быстрый старт"
      className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-[18px] flex flex-col justify-between flex-1"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <Zap className="w-4 h-4 text-[#d8b454] shrink-0" strokeWidth={1.75} />
          <h2 className="text-[15px] font-semibold text-[#f3f4f6] tracking-[-0.01em] whitespace-nowrap">
            Быстрый старт
          </h2>
        </div>

        <button
          type="button"
          onClick={onAllModesClick}
          className="text-[12px] font-medium text-[#8b929e] hover:text-[#f3f4f6] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Все режимы</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {/* 4 Mode Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2.5 flex-1">
        {TIME_CONTROLS.map((mode) => {
          const isSelected = selectedMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectMode(mode.id)}
              className={`rounded-xl border px-2 py-3.5 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#18221a] border-[#2d4831]'
                  : 'bg-[#181b21] border-[#242832] hover:border-[#323745] hover:bg-[#1c1f26]'
              }`}
            >
              <div className="mb-2 flex items-center justify-center h-6">
                {renderModeIcon(mode.id)}
              </div>
              <div className="text-[18px] font-semibold text-[#f3f4f6] leading-tight tabular-nums tracking-[-0.02em]">
                {mode.time}
              </div>
              <div className="mt-0.5 text-[12px] text-[#8b929e] font-normal">{mode.label}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
