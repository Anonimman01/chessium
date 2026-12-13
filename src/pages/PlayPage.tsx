import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Microscope, Pause, Play, ShieldAlert, Trophy, X} from 'lucide-react';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {
  GameMode,
  TIME_CONTROL_PRESETS,
  TimeControlCategory,
  formatGameResultText,
  formatScoreBadge,
  getPresetByCategory,
} from '../chess';
import {ChessBoard} from '../components/chess';
import {
  FlipBoardIcon,
  GameBoardTabIcon,
  GameControlsPanel,
  GameResultModal,
  MoveHistoryPanel,
  NewGameConfirmDialog,
  NewGameTabIcon,
  PlayerClockBar,
  SettingsGearIcon,
  SoundOffIcon,
  SoundOnIcon,
  TimeControlSelector,
} from '../components/play';
import {Badge, Button} from '../components/ui';
import {
  PreferredColor,
  StartNewMatchOptions,
  useChessiumSettings,
  useLocalChessGame,
} from '../hooks';

type PlaySidebarTab = 'new' | 'game' | 'settings';

const MODE_LABELS: Record<Extract<GameMode, 'local' | 'casual' | 'rated'>, string> = {
  local: 'Локальная (2 игрока)',
  casual: 'Товарищеская',
  rated: 'Тренировочная',
};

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

  const {
    game,
    liveClock,
    orientation,
    activePly,
    isViewingHistory,
    displayedFen,
    displayedLastMove,
    positionInfo,
    isGameOver,
    drawOfferBy,
    moveError,
    restoredNotice,
    soundEnabled,
    setSoundEnabled,
    dismissNotice,
    startMatch,
    makeMove,
    pauseMatch,
    resumeMatch,
    resign,
    offerDraw,
    acceptDraw,
    declineDraw,
    restartMatch,
    startNewMatch,
    flipBoard,
    setViewPly,
  } = useLocalChessGame(initialPreset);

  const [sidebarTab, setSidebarTab] = useState<PlaySidebarTab>(() =>
    game.status === 'in_progress' || game.moves.length > 0 ? 'game' : 'new'
  );
  const [gameMode, setGameMode] =
    useState<Extract<GameMode, 'local' | 'casual' | 'rated'>>('local');
  const [preferredColor, setPreferredColor] = useState<PreferredColor>('w');
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [pendingNewMatchOptions, setPendingNewMatchOptions] =
    useState<StartNewMatchOptions | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const prevGameOverRef = useRef(isGameOver);
  const prevStatusRef = useRef(game.status);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Switch to the live game tab automatically when play begins
  useEffect(() => {
    if (prevStatusRef.current === 'waiting' && game.status === 'in_progress') {
      setSidebarTab('game');
    }
    prevStatusRef.current = game.status;
  }, [game.status]);

  // Show compact result modal automatically when match transitions to terminal state
  useEffect(() => {
    if (!prevGameOverRef.current && isGameOver) {
      setResultModalOpen(true);
    }
    if (!isGameOver) {
      setResultModalOpen(false);
    }
    prevGameOverRef.current = isGameOver;
  }, [isGameOver]);

  const handleRequestNewGame = (customOptions?: StartNewMatchOptions) => {
    const targetOptions: StartNewMatchOptions = customOptions ?? {
      timeControl: game.timeControl,
      mode: gameMode,
      preferredColor,
    };

    if (game.status === 'in_progress') {
      setPendingNewMatchOptions(targetOptions);
      setConfirmResetOpen(true);
      return;
    }

    startNewMatch(targetOptions);
    if (customOptions) {
      setSidebarTab('game');
    }
  };

  const handleConfirmNewGame = () => {
    const options = pendingNewMatchOptions ?? {
      timeControl: game.timeControl,
      mode: gameMode,
      preferredColor,
    };
    setConfirmResetOpen(false);
    setPendingNewMatchOptions(null);
    startNewMatch(options);
    setSidebarTab('game');
  };

  const topPlayer = orientation === 'w' ? game.black : game.white;
  const bottomPlayer = orientation === 'w' ? game.white : game.black;
  const topRemainingMs = orientation === 'w' ? liveClock.blackMs : liveClock.whiteMs;
  const bottomRemainingMs = orientation === 'w' ? liveClock.whiteMs : liveClock.blackMs;

  const isClockRunning =
    game.status === 'in_progress' && !game.isPaused && game.clock.activeColor !== null;

  const statusMeta = useMemo(() => {
    if (isGameOver) {
      return {
        label: formatGameResultText(game),
        variant: game.winner === 'draw' ? ('warning' as const) : ('success' as const),
        icon:
          game.winner !== 'draw' ? (
            <Trophy className="w-3.5 h-3.5" strokeWidth={1.75} />
          ) : null,
      };
    }
    if (game.isPaused) {
      return {
        label: 'Пауза',
        variant: 'warning' as const,
        icon: <Pause className="w-3.5 h-3.5" strokeWidth={1.75} />,
      };
    }
    if (game.status === 'waiting') {
      return {
        label: 'Ожидание старта',
        variant: 'default' as const,
        icon: null,
      };
    }
    if (positionInfo.inCheck && !isViewingHistory) {
      return {
        label: `Шах · ${game.turn === 'w' ? 'Белые' : 'Чёрные'}`,
        variant: 'danger' as const,
        icon: <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.75} />,
      };
    }
    return {
      label: `Ход ${game.turn === 'w' ? 'белых' : 'чёрных'}`,
      variant: game.turn === 'w' ? ('default' as const) : ('info' as const),
      icon: null,
    };
  }, [game, isGameOver, isViewingHistory, positionInfo.inCheck]);

  const tabItems: Array<{
    id: PlaySidebarTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'new',
      label: 'Новая игра',
      icon: <NewGameTabIcon className="w-[20px] h-[20px]" />,
    },
    {
      id: 'game',
      label: 'Партия',
      icon: <GameBoardTabIcon className="w-[20px] h-[20px]" />,
      badge: game.moves.length > 0 ? game.moves.length : undefined,
    },
    {
      id: 'settings',
      label: 'Настройки',
      icon: <SettingsGearIcon className="w-[20px] h-[20px]" />,
    },
  ];

  return (
    <div className="w-full space-y-3">
      <h1 className="sr-only">Локальная игра — Chessium</h1>

      {restoredNotice && (
        <div
          role="status"
          className="max-w-[1160px] mx-auto rounded-subcard bg-surface border border-border-subtle px-4 py-2 flex flex-wrap items-center justify-between gap-2.5 text-[12.5px]"
        >
          <span className="text-text-secondary">
            {restoredNotice === 'restored'
              ? 'Восстановлена незавершённая партия. Часы поставлены на паузу.'
              : 'Повреждённое сохранение очищено. Можно начать новую партию.'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {restoredNotice === 'restored' && game.isPaused && (
              <Button variant="primary" size="sm" onClick={resumeMatch}>
                Возобновить
              </Button>
            )}
            <button
              type="button"
              onClick={dismissNotice}
              aria-label="Скрыть уведомление"
              className="w-7 h-7 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer focus-ring touch-target"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Main Arena Grid: Unified Viewport-fitted Board + Chessium Panel */}
      <div className="max-w-[1160px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-4 xl:gap-5">
        {/* Left: Board Column + utility rail */}
        <section
          aria-label="Игровая доска и часы"
          className="flex items-stretch justify-center gap-2 lg:gap-2.5 min-w-0 lg:flex-1"
        >
          <div className="w-full max-w-[min(600px,calc(100vh-204px))] min-w-0 flex flex-col gap-2">
            <PlayerClockBar
              player={topPlayer}
              remainingMs={topRemainingMs}
              isActiveTurn={!isGameOver && game.turn === topPlayer.color}
              isClockRunning={isClockRunning}
              isPaused={Boolean(game.isPaused)}
              isTimedOut={game.status === 'timeout' && game.winner === bottomPlayer.color}
              isWinner={isGameOver && game.winner === topPlayer.color}
            />

            <div className="relative rounded-[8px] shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
              <ChessBoard
                fen={displayedFen}
                orientation={orientation}
                mode="play"
                disabled={isGameOver || Boolean(game.isPaused) || isViewingHistory}
                lastMove={displayedLastMove}
                boardTheme={settings.boardTheme}
                showLegalMoves={settings.showLegalMoves}
                confirmMove={settings.confirmMove}
                onMove={makeMove}
                ariaLabel="Интерактивная шахматная доска для локальной партии"
              />

              {game.isPaused && !isViewingHistory && !isGameOver && (
                <div
                  data-paused-overlay="true"
                  className="absolute inset-0 z-20 rounded-[8px] bg-canvas/75 backdrop-blur-[2px] flex items-center justify-center p-4"
                >
                  <div className="rounded-card bg-surface border border-border-strong px-6 py-5 text-center space-y-3 max-w-[280px] shadow-2xl">
                    <div className="text-[15.5px] font-semibold text-text-primary">
                      Партия на паузе
                    </div>
                    <p className="text-[12.5px] text-text-secondary leading-relaxed">
                      Таймеры остановлены. Возобновите игру, чтобы продолжить ход.
                    </p>
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      onClick={resumeMatch}
                      leftIcon={<Play className="w-3.5 h-3.5 fill-current" strokeWidth={2} />}
                    >
                      Возобновить
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <PlayerClockBar
              player={bottomPlayer}
              remainingMs={bottomRemainingMs}
              isActiveTurn={!isGameOver && game.turn === bottomPlayer.color}
              isClockRunning={isClockRunning}
              isPaused={Boolean(game.isPaused)}
              isTimedOut={game.status === 'timeout' && game.winner === topPlayer.color}
              isWinner={isGameOver && game.winner === bottomPlayer.color}
            />
          </div>

          {/* Unified Chessium utility rail */}
          <div className="hidden sm:flex flex-col items-center gap-1.5 pt-1 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarTab('settings')}
              title="Настройки партии"
              aria-label="Настройки партии"
              className={`w-8 h-8 rounded-control border flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target ${
                sidebarTab === 'settings'
                  ? 'bg-elevated border-border-strong text-text-primary'
                  : 'bg-surface border-border-subtle hover:bg-elevated text-text-secondary hover:text-text-primary'
              }`}
            >
              <span aria-hidden="true" className="inline-flex">
                <SettingsGearIcon className="w-[18px] h-[18px]" />
              </span>
            </button>
            <button
              type="button"
              onClick={flipBoard}
              title="Перевернуть доску"
              aria-label="Перевернуть доску"
              className="w-8 h-8 rounded-control bg-surface border border-border-subtle hover:bg-elevated text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target"
            >
              <span aria-hidden="true" className="inline-flex">
                <FlipBoardIcon className="w-[18px] h-[18px]" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              title={soundEnabled ? 'Отключить звук' : 'Включить звук'}
              aria-label={soundEnabled ? 'Отключить звук ходов' : 'Включить звук ходов'}
              aria-pressed={soundEnabled}
              className="w-8 h-8 rounded-control bg-surface border border-border-subtle hover:bg-elevated text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target"
            >
              <span aria-hidden="true" className="inline-flex">
                {soundEnabled ? (
                  <SoundOnIcon className="w-[18px] h-[18px]" />
                ) : (
                  <SoundOffIcon className="w-[18px] h-[18px]" />
                )}
              </span>
            </button>
          </div>
        </section>

        {/* Right: Unified Chessium Control Panel */}
        <aside
          aria-label="Управление партией"
          className="w-full lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden"
        >
          {/* Unified 3-tab top header */}
          <div
            role="tablist"
            aria-label="Разделы панели игры"
            className="grid grid-cols-3 bg-sidebar/60 border-b border-border-divider shrink-0"
          >
            {tabItems.map((item, idx) => {
              const active = sidebarTab === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setSidebarTab(item.id)}
                  onKeyDown={(e) => {
                    let nextIdx: number | null = null;
                    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabItems.length;
                    else if (e.key === 'ArrowLeft')
                      nextIdx = (idx - 1 + tabItems.length) % tabItems.length;
                    else if (e.key === 'Home') nextIdx = 0;
                    else if (e.key === 'End') nextIdx = tabItems.length - 1;
                    if (nextIdx !== null) {
                      e.preventDefault();
                      setSidebarTab(tabItems[nextIdx].id);
                      tabRefs.current[nextIdx]?.focus();
                    }
                  }}
                  className={`relative h-[58px] px-2 flex flex-col items-center justify-center gap-1 text-[11.5px] font-semibold transition-colors cursor-pointer focus-ring ${
                    active
                      ? 'bg-surface text-text-primary'
                      : 'text-text-muted hover:text-text-primary hover:bg-elevated/40'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-1 transition-opacity ${
                      active ? 'opacity-100' : 'opacity-75'
                    }`}
                  >
                    {item.icon}
                    {typeof item.badge === 'number' && (
                      <span className="text-[10.5px] font-mono tabular-nums px-1.5 rounded bg-accent-surface text-accent-text font-semibold">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="truncate max-w-full">{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-4 h-[2px] rounded-t-full bg-accent"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Tab Content */}
          {sidebarTab === 'new' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-text-primary">
                    Быстрая партия
                  </h2>
                  <p className="text-[12px] text-text-muted">
                    {MODE_LABELS[gameMode]} ·{' '}
                    {preferredColor === 'w'
                      ? 'Белые снизу'
                      : preferredColor === 'b'
                        ? 'Чёрные снизу'
                        : 'Случайный цвет'}
                  </p>
                </div>
                <span className="text-[12.5px] font-mono font-semibold text-text-secondary tabular-nums">
                  {game.timeControl.displayTime}
                </span>
              </div>

              <TimeControlSelector
                initialPreset={initialPreset}
                activeTimeControl={game.timeControl}
                gameId={game.id}
                gameMode={gameMode}
                preferredColor={preferredColor}
                onStartNewMatch={(options) => handleRequestNewGame(options)}
                onNavigateAnalysis={() =>
                  navigate(game.moves.length > 0 ? '/analysis?source=local_game' : '/analysis')
                }
                onNavigateTournaments={() => navigate('/tournaments')}
              />
            </div>
          )}

          {sidebarTab === 'game' && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Match Status Header */}
              <div className="px-4 py-3 border-b border-border-divider flex items-center justify-between gap-2 shrink-0 bg-sidebar/35">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-text-primary truncate tabular-nums">
                    {game.timeControl.displayTime} · {game.timeControl.label}
                  </div>
                  <div className="text-[12px] text-text-muted">
                    {game.mode === 'casual' || game.mode === 'rated'
                      ? MODE_LABELS[game.mode]
                      : MODE_LABELS.local}
                  </div>
                </div>
                <Badge variant={statusMeta.variant} size="sm" icon={statusMeta.icon}>
                  {statusMeta.label}
                </Badge>
              </div>

              {isGameOver && (
                <div className="mx-3.5 mt-3 rounded-control bg-elevated border border-border-subtle px-3 py-2 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[12.5px] font-semibold text-text-primary truncate">
                    {formatGameResultText(game)}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {game.moves.length > 0 && (
                      <button
                        type="button"
                        onClick={() => navigate('/analysis?source=local_game')}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-text hover:underline cursor-pointer rounded-sm focus-ring touch-target"
                      >
                        <Microscope className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Анализ</span>
                      </button>
                    )}
                    <Badge
                      variant={game.winner === 'draw' ? 'warning' : 'success'}
                      size="sm"
                    >
                      {formatScoreBadge(game)}
                    </Badge>
                  </div>
                </div>
              )}

              {moveError && (
                <p role="alert" className="mx-4 mt-2 text-[12px] text-[#f08b8b] shrink-0">
                  {moveError}
                </p>
              )}

              <MoveHistoryPanel
                moves={game.moves}
                activePly={activePly}
                isViewingHistory={isViewingHistory}
                onSelectPly={setViewPly}
              />

              <div className="p-3.5 border-t border-border-divider bg-sidebar/60 shrink-0">
                <GameControlsPanel
                  game={game}
                  isGameOver={isGameOver}
                  drawOfferBy={drawOfferBy}
                  onStartMatch={startMatch}
                  onPauseMatch={pauseMatch}
                  onResumeMatch={resumeMatch}
                  onRestartMatch={restartMatch}
                  onRequestNewGame={() => handleRequestNewGame()}
                  onResign={resign}
                  onOfferDraw={offerDraw}
                  onAcceptDraw={acceptDraw}
                  onDeclineDraw={declineDraw}
                />
              </div>
            </div>
          )}

          {sidebarTab === 'settings' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              <div className="space-y-2">
                <h2 className="text-[12.5px] font-medium text-text-secondary">
                  Режим партии
                </h2>
                <div className="space-y-1.5">
                  {(['local', 'casual', 'rated'] as const).map((mode) => {
                    const selected = gameMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setGameMode(mode)}
                        className={`w-full h-[42px] px-3.5 rounded-subcard border text-left text-[13.5px] font-medium transition-colors cursor-pointer focus-ring ${
                          selected
                            ? 'bg-accent-surface border-border-accent text-accent-text'
                            : 'bg-elevated border-border-subtle text-text-primary hover:border-border-strong'
                        }`}
                      >
                        {MODE_LABELS[mode]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-border-divider">
                <h2 className="text-[12.5px] font-medium text-text-secondary">
                  Цвет в новой партии
                </h2>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {id: 'w', label: 'Белые'},
                      {id: 'b', label: 'Чёрные'},
                      {id: 'random', label: 'Случайно'},
                    ] as Array<{id: PreferredColor; label: string}>
                  ).map((item) => {
                    const selected = preferredColor === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setPreferredColor(item.id)}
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

              <div className="space-y-2 pt-4 border-t border-border-divider">
                <h2 className="text-[12.5px] font-medium text-text-secondary">
                  Доска и звук
                </h2>
                <button
                  type="button"
                  onClick={flipBoard}
                  className="w-full h-[42px] px-3.5 rounded-subcard bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-between text-[13.5px] font-medium text-text-primary cursor-pointer transition-colors focus-ring"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span aria-hidden="true" className="inline-flex">
                      <FlipBoardIcon className="w-[18px] h-[18px]" />
                    </span>
                    Перевернуть доску
                  </span>
                  <span className="text-[12px] text-text-muted">
                    {orientation === 'w' ? 'Белые снизу' : 'Чёрные снизу'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSoundEnabled((prev) => !prev)}
                  aria-pressed={soundEnabled}
                  className="w-full h-[42px] px-3.5 rounded-subcard bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-between text-[13.5px] font-medium text-text-primary cursor-pointer transition-colors focus-ring"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span aria-hidden="true" className="inline-flex">
                      {soundEnabled ? (
                        <SoundOnIcon className="w-[18px] h-[18px]" />
                      ) : (
                        <SoundOffIcon className="w-[18px] h-[18px]" />
                      )}
                    </span>
                    Звук ходов
                  </span>
                  <span
                    className={`text-[12px] font-semibold ${
                      soundEnabled ? 'text-accent-text' : 'text-text-muted'
                    }`}
                  >
                    {soundEnabled ? 'Вкл' : 'Выкл'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Clean Panel Footer */}
          <div className="px-4 py-2.5 bg-sidebar/70 border-t border-border-divider flex items-center justify-between gap-2 text-[11.5px] text-text-muted shrink-0">
            <span className="truncate">Локальная партия · Автосохранение</span>
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={flipBoard}
                aria-label="Перевернуть доску"
                className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center cursor-pointer focus-ring touch-target"
              >
                <span aria-hidden="true" className="inline-flex">
                  <FlipBoardIcon className="w-4 h-4" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                aria-label={soundEnabled ? 'Отключить звук' : 'Включить звук'}
                aria-pressed={soundEnabled}
                className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center cursor-pointer focus-ring touch-target"
              >
                <span aria-hidden="true" className="inline-flex">
                  {soundEnabled ? (
                    <SoundOnIcon className="w-4 h-4" />
                  ) : (
                    <SoundOffIcon className="w-4 h-4" />
                  )}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      <GameResultModal
        open={resultModalOpen && isGameOver}
        game={game}
        onAnalyzeGame={() => {
          setResultModalOpen(false);
          navigate('/analysis?source=local_game');
        }}
        onNewGame={() => {
          setResultModalOpen(false);
          startNewMatch({
            timeControl: game.timeControl,
            mode: gameMode,
            preferredColor,
          });
          setSidebarTab('game');
        }}
        onClose={() => setResultModalOpen(false)}
      />

      <NewGameConfirmDialog
        open={confirmResetOpen}
        onConfirm={handleConfirmNewGame}
        onCancel={() => {
          setConfirmResetOpen(false);
          setPendingNewMatchOptions(null);
        }}
      />
    </div>
  );
};
