import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ChevronDown, Globe, LogIn, Microscope, Puzzle, Trophy} from 'lucide-react';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {
  CUSTOM_TIME_LIMITS,
  STANDARD_INITIAL_FEN,
  TIME_CONTROL_PRESETS,
  TimeControlCategory,
  TimeControlConfig,
  clearSavedLocalGame,
  createCustomTimeControl,
  getPresetByCategory,
} from '../chess';
import {ChessBoard} from '../components/chess';
import {
  FlipBoardIcon,
  renderTimeControlIcon,
} from '../components/play';
import {Avatar, Badge, Button, Input} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {PreferredColor, useChessiumSettings, usePlayerProfile} from '../hooks';

function formatPresetTitle(tc: TimeControlConfig): string {
  const mins = Math.max(1, Math.round(tc.initialSeconds / 60));
  const label = tc.category === 'classical' ? 'Rapid' : tc.label;
  if (tc.incrementSeconds > 0) {
    return `${tc.displayTime} (${label})`;
  }
  return `${mins} мин. (${label})`;
}

export const PlayPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('mode') as TimeControlCategory | null;

  const initialPreset = useMemo(() => {
    if (
      initialCategory === 'bullet' ||
      initialCategory === 'blitz' ||
      initialCategory === 'rapid' ||
      initialCategory === 'classical'
    ) {
      return getPresetByCategory(initialCategory);
    }
    return TIME_CONTROL_PRESETS[2];
  }, [initialCategory]);

  const {settings} = useChessiumSettings();
  const {authStatus, isConfigured} = useAuth();
  const profile = usePlayerProfile();
  const isAuthenticated = authStatus === 'authenticated';

  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [preferredColor, setPreferredColor] = useState<PreferredColor>('w');
  const [selectedPresetId, setSelectedPresetId] = useState(initialPreset.id);
  const [useCustom, setUseCustom] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('10');
  const [customIncrement, setCustomIncrement] = useState('5');
  const [customError, setCustomError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Clear any leftover local 2-player game snapshot from previous versions
  useEffect(() => {
    clearSavedLocalGame();
  }, []);

  useEffect(() => {
    setSelectedPresetId(initialPreset.id);
    setUseCustom(false);
  }, [initialPreset]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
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

  const activeTimeDisplay = useMemo(() => {
    if (useCustom) {
      const custom = createCustomTimeControl(customMinutes, customIncrement);
      return custom.ok ? custom.config.displayTime : `${customMinutes || '?'}+${customIncrement || '0'}`;
    }
    return selectedPreset.displayTime;
  }, [useCustom, customMinutes, customIncrement, selectedPreset.displayTime]);

  const topName = orientation === 'w' ? 'Соперник (онлайн)' : profile.displayName;
  const bottomName = orientation === 'w' ? profile.displayName : 'Соперник (онлайн)';

  return (
    <div className="w-full space-y-3">
      <h1 className="sr-only">Играть онлайн — Chessium</h1>

      <div className="max-w-[1160px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-4 xl:gap-5">
        {/* Left: Board Preview + Utility Rail */}
        <section
          aria-label="Шахматная доска"
          className="flex items-stretch justify-center gap-2 lg:gap-2.5 min-w-0 lg:flex-1"
        >
          <div className="w-full max-w-[min(600px,calc(100vh-204px))] min-w-0 flex flex-col gap-2">
            {/* Top Player Bar */}
            <div className="h-[46px] px-3 rounded-subcard bg-surface border border-border-subtle flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  src={orientation === 'w' ? 'knight-emblem' : profile.avatarUrl}
                  name={topName}
                  size="sm"
                  decorative
                />
                <span className="text-[13.5px] font-semibold text-text-primary truncate">
                  {topName}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-control bg-elevated border border-border-subtle font-mono text-[13px] font-semibold text-text-secondary tabular-nums">
                {activeTimeDisplay}
              </span>
            </div>

            <div className="relative rounded-[8px] shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
              <ChessBoard
                fen={STANDARD_INITIAL_FEN}
                orientation={orientation}
                mode="play"
                disabled
                boardTheme={settings.boardTheme}
                showLegalMoves={false}
                onMove={() => {}}
                ariaLabel="Предпросмотр шахматной доски"
              />
            </div>

            {/* Bottom Player Bar */}
            <div className="h-[46px] px-3 rounded-subcard bg-surface border border-border-subtle flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  src={orientation === 'w' ? profile.avatarUrl : 'knight-emblem'}
                  name={bottomName}
                  size="sm"
                  isOnline={orientation === 'w' && isAuthenticated}
                  decorative
                />
                <span className="text-[13.5px] font-semibold text-text-primary truncate">
                  {bottomName}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-control bg-elevated border border-border-subtle font-mono text-[13px] font-semibold text-text-secondary tabular-nums">
                {activeTimeDisplay}
              </span>
            </div>
          </div>

          {/* Utility Rail */}
          <div className="hidden sm:flex flex-col items-center gap-1.5 pt-1 shrink-0">
            <button
              type="button"
              onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
              title="Перевернуть доску"
              aria-label="Перевернуть доску"
              className="w-8 h-8 rounded-control bg-surface border border-border-subtle hover:bg-elevated text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target"
            >
              <span aria-hidden="true" className="inline-flex">
                <FlipBoardIcon className="w-[18px] h-[18px]" />
              </span>
            </button>
          </div>
        </section>

        {/* Right: Online Match Setup Panel */}
        <aside
          aria-label="Параметры онлайн-партии"
          className="w-full lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3.5 border-b border-border-divider bg-sidebar/60 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-[15px] font-semibold text-text-primary truncate">
                Онлайн-игра
              </h2>
            </div>
            <Badge variant="default" size="sm">
              Ожидание сервера
            </Badge>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div
              role="status"
              className="rounded-subcard bg-sidebar border border-border-subtle p-3.5 space-y-1.5"
            >
              <div className="text-[13px] font-semibold text-text-primary">
                Локальные партии отключены
              </div>
              <p className="text-[12.5px] text-text-muted leading-relaxed">
                Игра за одним устройством убрана из раздела «Играть». Подбор онлайн-соперников и рейтинговые матчи появятся после подключения игрового сервера.
              </p>
            </div>

            {/* Time Control Preview */}
            <div ref={dropdownRef} className="space-y-2">
              <div className="text-[12.5px] font-medium text-text-secondary">
                Контроль времени
              </div>
              <button
                type="button"
                onClick={() => setDropdownOpen((prev) => !prev)}
                aria-expanded={dropdownOpen}
                className="w-full h-[46px] px-3.5 rounded-subcard bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-ring"
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <span aria-hidden="true" className="inline-flex shrink-0">
                    {useCustom
                      ? renderTimeControlIcon('custom', 'w-5 h-5 shrink-0')
                      : renderTimeControlIcon(selectedPreset.category, 'w-5 h-5 shrink-0')}
                  </span>
                  <span className="text-[14px] font-semibold text-text-primary tabular-nums truncate">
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
                <div className="rounded-subcard bg-sidebar border border-border-subtle p-2 space-y-2">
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
                          className={`h-[38px] px-2.5 rounded-control border flex items-center justify-between gap-1.5 transition-colors cursor-pointer focus-ring ${
                            isSelected
                              ? 'bg-accent-surface border-border-accent text-accent-text'
                              : 'bg-elevated border-border-subtle hover:border-border-strong text-text-primary'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span aria-hidden="true" className="inline-flex shrink-0">
                              {renderTimeControlIcon(preset.category, 'w-4 h-4 shrink-0')}
                            </span>
                            <span className="text-[12.5px] font-semibold tabular-nums">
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

                  <button
                    type="button"
                    onClick={() => {
                      setUseCustom((prev) => !prev);
                      setCustomError(null);
                    }}
                    className="w-full h-[36px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-[12.5px] font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer focus-ring"
                  >
                    Свой контроль времени
                  </button>

                  {useCustom && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Input
                        type="number"
                        size="sm"
                        label={`Минуты (${CUSTOM_TIME_LIMITS.minMinutes}–${CUSTOM_TIME_LIMITS.maxMinutes})`}
                        min={CUSTOM_TIME_LIMITS.minMinutes}
                        max={CUSTOM_TIME_LIMITS.maxMinutes}
                        value={customMinutes}
                        onChange={(e) => {
                          setCustomMinutes(e.target.value);
                          const res = createCustomTimeControl(e.target.value, customIncrement);
                          setCustomError(res.ok ? null : res.error);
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
                          const res = createCustomTimeControl(customMinutes, e.target.value);
                          setCustomError(res.ok ? null : res.error);
                        }}
                        className="font-mono tabular-nums"
                      />
                    </div>
                  )}
                  {customError && (
                    <p role="alert" className="text-[12px] text-[#f08b8b]">
                      {customError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Preferred Color */}
            <div className="space-y-2">
              <div className="text-[12.5px] font-medium text-text-secondary">
                Предпочтительный цвет
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {id: 'w', label: 'Белые'},
                    {id: 'random', label: 'Случайно'},
                    {id: 'b', label: 'Чёрные'},
                  ] as Array<{id: PreferredColor; label: string}>
                ).map((item) => {
                  const selected = preferredColor === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setPreferredColor(item.id);
                        if (item.id === 'w' || item.id === 'b') {
                          setOrientation(item.id);
                        }
                      }}
                      className={`h-[38px] px-2 rounded-control border text-[12.5px] font-medium transition-colors cursor-pointer focus-ring ${
                        selected
                          ? 'bg-accent-surface border-border-accent text-accent-text'
                          : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Sections */}
            <div className="pt-2 border-t border-border-divider space-y-2">
              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={() => navigate('/puzzles')}
                leftIcon={<Puzzle className="w-4 h-4" strokeWidth={1.75} />}
              >
                Перейти к задачам
              </Button>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => navigate('/analysis')}
                leftIcon={<Microscope className="w-4 h-4" strokeWidth={1.75} />}
              >
                Анализ позиции
              </Button>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => navigate('/tournaments')}
                leftIcon={<Trophy className="w-4 h-4 text-gold" strokeWidth={1.75} />}
              >
                Турниры
              </Button>
              {!isAuthenticated && isConfigured && (
                <Button
                  variant="ghost"
                  size="md"
                  fullWidth
                  onClick={() => navigate('/login')}
                  leftIcon={<LogIn className="w-4 h-4" strokeWidth={1.75} />}
                >
                  Войти в аккаунт
                </Button>
              )}
            </div>
          </div>

          <div className="px-4 py-2.5 bg-sidebar/70 border-t border-border-divider flex items-center justify-between gap-2 text-[11.5px] text-text-muted shrink-0">
            <span className="truncate">Онлайн-лобби · Без локальных партий</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
