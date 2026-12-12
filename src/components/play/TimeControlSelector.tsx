import React, {useEffect, useState} from 'react';
import {ChevronDown, Play} from 'lucide-react';
import {
  CUSTOM_TIME_LIMITS,
  GameMode,
  TIME_CONTROL_PRESETS,
  TimeControlConfig,
  createCustomTimeControl,
} from '../../chess';
import {PreferredColor, StartNewMatchOptions} from '../../hooks';
import {Input} from '../ui';
import {
  AnalysisMagnifierIcon,
  CustomBoardGearIcon,
  TrophyCupIcon,
  renderTimeControlIcon,
} from './PlayIcons';

export interface TimeControlSelectorProps {
  initialPreset: TimeControlConfig;
  activeTimeControl?: TimeControlConfig;
  gameId?: string;
  gameMode: Extract<GameMode, 'local' | 'casual' | 'rated'>;
  preferredColor: PreferredColor;
  onStartNewMatch: (options: StartNewMatchOptions) => void;
  onNavigateAnalysis?: () => void;
  onNavigateTournaments?: () => void;
}

function formatPresetTitle(tc: TimeControlConfig): string {
  const mins = Math.max(1, Math.round(tc.initialSeconds / 60));
  const label = tc.category === 'classical' ? 'Rapid' : tc.label;
  if (tc.incrementSeconds > 0) {
    return `${tc.displayTime} (${label})`;
  }
  return `${mins} мин. (${label})`;
}

export const TimeControlSelector: React.FC<TimeControlSelectorProps> = ({
  initialPreset,
  activeTimeControl,
  gameId,
  gameMode,
  preferredColor,
  onStartNewMatch,
  onNavigateAnalysis,
  onNavigateTournaments,
}) => {
  const effectiveInitial = activeTimeControl ?? initialPreset;
  const [selectedPresetId, setSelectedPresetId] = useState(effectiveInitial.id);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [useCustom, setUseCustom] = useState(effectiveInitial.category === 'custom');
  const [customMinutes, setCustomMinutes] = useState(() =>
    effectiveInitial.category === 'custom'
      ? String(Math.max(1, Math.round(effectiveInitial.initialSeconds / 60)))
      : '10'
  );
  const [customIncrement, setCustomIncrement] = useState(() =>
    effectiveInitial.category === 'custom'
      ? String(effectiveInitial.incrementSeconds)
      : '5'
  );
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeTimeControl) return;
    if (activeTimeControl.category === 'custom') {
      setUseCustom(true);
      setCustomMinutes(
        String(Math.max(1, Math.round(activeTimeControl.initialSeconds / 60)))
      );
      setCustomIncrement(String(activeTimeControl.incrementSeconds));
    } else {
      setUseCustom(false);
      setSelectedPresetId(activeTimeControl.id);
    }
    setCustomError(null);
  }, [gameId, activeTimeControl]);

  const selectedPreset =
    TIME_CONTROL_PRESETS.find((preset) => preset.id === selectedPresetId) ??
    TIME_CONTROL_PRESETS[2];

  const handleApplyAndStart = () => {
    let chosenConfig = selectedPreset;
    if (useCustom) {
      const customResult = createCustomTimeControl(customMinutes, customIncrement);
      if (!customResult.ok) {
        setCustomError(customResult.error);
        return;
      }
      setCustomError(null);
      chosenConfig = customResult.config;
    }

    onStartNewMatch({
      timeControl: chosenConfig,
      mode: gameMode,
      preferredColor,
    });
  };

  return (
    <div className="space-y-3.5">
      {/* Dropdown Time Control Selector */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setDropdownOpen((prev) => !prev)}
          aria-expanded={dropdownOpen}
          className="w-full h-[52px] px-4 rounded-[11px] bg-[#2a303d] hover:bg-[#333b4b] border border-[#3a4356] border-b-[3px] border-b-[#191d26] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] flex items-center justify-between gap-3 text-left transition-all cursor-pointer focus-ring"
        >
          <span className="inline-flex items-center gap-3 min-w-0">
            {useCustom
              ? renderTimeControlIcon('custom', 'w-6 h-6 shrink-0')
              : renderTimeControlIcon(selectedPreset.category, 'w-6 h-6 shrink-0')}
            <span className="text-[15.5px] font-bold text-[#f5f7fb] tabular-nums truncate">
              {useCustom
                ? `${customMinutes || '?'}+${customIncrement || '0'} (Свой)`
                : formatPresetTitle(selectedPreset)}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#a3adbf] shrink-0 transition-transform duration-150 ${
              dropdownOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={2.4}
            aria-hidden="true"
          />
        </button>

        {dropdownOpen && (
          <div className="rounded-[11px] bg-[#222732] border border-[#363f52] p-2.5 shadow-xl">
            <div className="grid grid-cols-2 gap-1.5">
              {TIME_CONTROL_PRESETS.map((preset) => {
                const isSelected = !useCustom && preset.id === selectedPresetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setUseCustom(false);
                      setCustomError(null);
                      setSelectedPresetId(preset.id);
                      setDropdownOpen(false);
                    }}
                    className={`h-[42px] px-2.5 rounded-[8px] border flex items-center justify-between gap-1.5 transition-all cursor-pointer focus-ring ${
                      isSelected
                        ? 'bg-[#6fc048]/22 border-[#78cf52]/70 text-[#f5f7fb]'
                        : 'bg-[#2c3340] border-[#3a4356] hover:bg-[#363e4f] hover:border-[#4b566e] text-[#d5dbe6] hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {renderTimeControlIcon(preset.category, 'w-[18px] h-[18px] shrink-0')}
                      <span className="text-[13.5px] font-bold tabular-nums">
                        {preset.displayTime}
                      </span>
                    </span>
                    <span className="text-[10.5px] font-medium text-[#9aa4b5] truncate">
                      {preset.category === 'classical' ? 'Rapid' : preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Vibrant Juicy 3D-Beveled Primary CTA */}
      <button
        type="button"
        onClick={handleApplyAndStart}
        className="w-full h-[58px] rounded-[11px] bg-gradient-to-b from-[#7cc952] to-[#5eab39] hover:from-[#86d45b] hover:to-[#66b83f] border-b-[4px] border-[#3f7a24] active:border-b-[2px] active:translate-y-[2px] text-white text-[18px] font-extrabold tracking-[-0.01em] inline-flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_10px_24px_rgba(98,179,62,0.36)] focus-ring"
      >
        <Play className="w-4 h-4 fill-current" strokeWidth={2.5} />
        Начать партию
      </button>

      {/* Rich Secondary Stacked Action Buttons */}
      <div className="pt-1.5 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            setUseCustom((prev) => !prev);
            setCustomError(null);
            setDropdownOpen(false);
          }}
          aria-expanded={useCustom}
          className={`w-full h-[48px] px-4 rounded-[11px] border border-b-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] flex items-center justify-center gap-3 text-[14.5px] font-bold transition-all cursor-pointer focus-ring ${
            useCustom
              ? 'bg-[#223328] border-[#43784e] border-b-[#192b1d] text-[#a5f084]'
              : 'bg-[#2a303d] hover:bg-[#333b4b] border-[#394254] border-b-[#181c24] text-[#f2f4f8]'
          }`}
        >
          <CustomBoardGearIcon className="w-[22px] h-[22px] shrink-0" />
          <span>Нестандартный контроль</span>
        </button>

        {useCustom && (
          <div className="rounded-[11px] bg-[#222732] border border-[#363f52] p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                type="number"
                size="sm"
                label={`Минуты (${CUSTOM_TIME_LIMITS.minMinutes}–${CUSTOM_TIME_LIMITS.maxMinutes})`}
                min={CUSTOM_TIME_LIMITS.minMinutes}
                max={CUSTOM_TIME_LIMITS.maxMinutes}
                value={customMinutes}
                onChange={(e) => {
                  setCustomMinutes(e.target.value);
                  setCustomError(null);
                }}
                className="font-mono tabular-nums"
              />
              <Input
                type="number"
                size="sm"
                label={`Добавл., сек (${CUSTOM_TIME_LIMITS.minIncrementSeconds}–${CUSTOM_TIME_LIMITS.maxIncrementSeconds})`}
                min={CUSTOM_TIME_LIMITS.minIncrementSeconds}
                max={CUSTOM_TIME_LIMITS.maxIncrementSeconds}
                value={customIncrement}
                onChange={(e) => {
                  setCustomIncrement(e.target.value);
                  setCustomError(null);
                }}
                className="font-mono tabular-nums"
              />
            </div>
            {customError && <p className="text-[12px] text-danger">{customError}</p>}
          </div>
        )}

        {onNavigateAnalysis && (
          <button
            type="button"
            onClick={onNavigateAnalysis}
            className="w-full h-[48px] px-4 rounded-[11px] bg-[#2a303d] hover:bg-[#333b4b] border border-[#394254] border-b-[3px] border-b-[#181c24] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] flex items-center justify-center gap-3 text-[14.5px] font-bold text-[#f2f4f8] transition-all cursor-pointer focus-ring"
          >
            <AnalysisMagnifierIcon className="w-[22px] h-[22px] shrink-0" />
            <span>Анализ позиции</span>
          </button>
        )}

        {onNavigateTournaments && (
          <button
            type="button"
            onClick={onNavigateTournaments}
            className="w-full h-[48px] px-4 rounded-[11px] bg-[#2a303d] hover:bg-[#333b4b] border border-[#394254] border-b-[3px] border-b-[#181c24] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] flex items-center justify-center gap-3 text-[14.5px] font-bold text-[#f2f4f8] transition-all cursor-pointer focus-ring"
          >
            <TrophyCupIcon className="w-[22px] h-[22px] shrink-0" />
            <span>Турниры</span>
          </button>
        )}
      </div>
    </div>
  );
};
