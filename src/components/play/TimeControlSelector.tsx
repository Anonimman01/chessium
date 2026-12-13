import React, {useEffect, useId, useRef, useState} from 'react';
import {ChevronDown, Play} from 'lucide-react';
import {
  CUSTOM_TIME_LIMITS,
  GameMode,
  TIME_CONTROL_PRESETS,
  TimeControlConfig,
  createCustomTimeControl,
} from '../../chess';
import {PreferredColor, StartNewMatchOptions} from '../../hooks';
import {Button, Input} from '../ui';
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
  const dropdownId = useId();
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

  const dropdownContainerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    if (!dropdownOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDropdownOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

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

    setDropdownOpen(false);
    onStartNewMatch({
      timeControl: chosenConfig,
      mode: gameMode,
      preferredColor,
    });
  };

  return (
    <div className="space-y-3">
      {/* Dropdown Time Control Selector */}
      <div ref={dropdownContainerRef} className="space-y-2">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setDropdownOpen((prev) => !prev)}
          aria-expanded={dropdownOpen}
          aria-controls={dropdownId}
          aria-label="Выбрать контроль времени"
          className="w-full h-[48px] px-3.5 rounded-subcard bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-ring"
        >
          <span className="inline-flex items-center gap-3 min-w-0">
            <span aria-hidden="true" className="inline-flex shrink-0">
              {useCustom
                ? renderTimeControlIcon('custom', 'w-5 h-5 shrink-0')
                : renderTimeControlIcon(selectedPreset.category, 'w-5 h-5 shrink-0')}
            </span>
            <span className="text-[14.5px] font-semibold text-text-primary tabular-nums truncate">
              {useCustom
                ? `${customMinutes || '?'}+${customIncrement || '0'} (Свой)`
                : formatPresetTitle(selectedPreset)}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-text-secondary shrink-0 transition-transform duration-150 ${
              dropdownOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
            aria-hidden="true"
          />
        </button>

        {dropdownOpen && (
          <div
            id={dropdownId}
            role="region"
            aria-label="Варианты контроля времени"
            className="rounded-subcard bg-sidebar border border-border-subtle p-2"
          >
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
                      triggerRef.current?.focus();
                    }}
                    className={`h-[40px] px-2.5 rounded-control border flex items-center justify-between gap-1.5 transition-colors cursor-pointer focus-ring ${
                      isSelected
                        ? 'bg-accent-surface border-border-accent text-accent-text'
                        : 'bg-elevated border-border-subtle hover:border-border-strong text-text-primary'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span aria-hidden="true" className="inline-flex shrink-0">
                        {renderTimeControlIcon(preset.category, 'w-[17px] h-[17px] shrink-0')}
                      </span>
                      <span className="text-[13px] font-semibold tabular-nums">
                        {preset.displayTime}
                      </span>
                    </span>
                    <span className="text-[11px] text-text-muted truncate">
                      {preset.category === 'classical' ? 'Rapid' : preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Unified Flat Primary CTA */}
      <Button
        variant="primary"
        size="lg"
        fullWidth
        onClick={handleApplyAndStart}
        leftIcon={<Play className="w-4 h-4 fill-current" strokeWidth={2} />}
        className="h-[48px] text-[15px]"
      >
        Начать партию
      </Button>

      {/* Secondary Stacked Action Cards */}
      <div className="pt-1 space-y-2">
        <button
          type="button"
          onClick={() => {
            setUseCustom((prev) => !prev);
            setCustomError(null);
            setDropdownOpen(false);
          }}
          aria-expanded={useCustom}
          className={`w-full h-[44px] px-3.5 rounded-subcard border flex items-center justify-center gap-2.5 text-[13.5px] font-semibold transition-colors cursor-pointer focus-ring ${
            useCustom
              ? 'bg-accent-surface border-border-accent text-accent-text'
              : 'bg-elevated hover:bg-[#222630] border-border-subtle hover:border-border-strong text-text-primary'
          }`}
        >
          <span aria-hidden="true" className="inline-flex shrink-0">
            <CustomBoardGearIcon className="w-[19px] h-[19px] shrink-0" />
          </span>
          <span>Нестандартный контроль</span>
        </button>

        {useCustom && (
          <div className="rounded-subcard bg-sidebar border border-border-subtle p-3 space-y-2.5">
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
            {customError && (
              <p role="alert" className="text-[12px] text-[#f08b8b]">
                {customError}
              </p>
            )}
          </div>
        )}

        {onNavigateAnalysis && (
          <button
            type="button"
            onClick={onNavigateAnalysis}
            className="w-full h-[44px] px-3.5 rounded-subcard bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-center gap-2.5 text-[13.5px] font-semibold text-text-primary transition-colors cursor-pointer focus-ring"
          >
            <span aria-hidden="true" className="inline-flex shrink-0">
              <AnalysisMagnifierIcon className="w-[19px] h-[19px] shrink-0" />
            </span>
            <span>Анализ позиции</span>
          </button>
        )}

        {onNavigateTournaments && (
          <button
            type="button"
            onClick={onNavigateTournaments}
            className="w-full h-[44px] px-3.5 rounded-subcard bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-center gap-2.5 text-[13.5px] font-semibold text-text-primary transition-colors cursor-pointer focus-ring"
          >
            <span aria-hidden="true" className="inline-flex shrink-0">
              <TrophyCupIcon className="w-[19px] h-[19px] shrink-0" />
            </span>
            <span>Турниры</span>
          </button>
        )}
      </div>
    </div>
  );
};
