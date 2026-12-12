import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Pause, Play, ShieldAlert, Trophy, X} from 'lucide-react';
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
import {PreferredColor, StartNewMatchOptions, useLocalChessGame} from '../hooks';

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
      icon: <NewGameTabIcon className="w-[22px] h-[22px]" />,
    },
    {
      id: 'game',
      label: 'Партия',
      icon: <GameBoardTabIcon className="w-[22px] h-[22px]" />,
      badge: game.moves.length > 0 ? game.moves.length : undefined,
    },
    {
      id: 'settings',
      label: 'Настройки',
      icon: <SettingsGearIcon className="w-[22px] h-[22px]" />,
    },
  ];

  return (
    <div className="w-full space-y-3">
      <h1 className="sr-only">Локальная игра — Chessium</h1>

      {restoredNotice && (
        <div
          role="status"
          className="max-w-[1120px] mx-auto rounded-[11px] bg-[#222732] border border-[#363f52] px-4 py-2 flex flex-wrap items-center justify-between gap-2.5 text-[12.5px]"
        >
          <span className="text-[#dce1ea]">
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
              className="w-7 h-7 rounded-control bg-[#2c3340] border border-[#3c465a] flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer focus-ring"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      {/* Main Arena Grid: Viewport-fitted Board + Rich Tactile Panel */}
      <div className="max-w-[1140px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-4 xl:gap-6">
        {/* Left: Board Column + rich utility icon rail */}
        <section
          aria-label="Игровая доска и часы"
          className="flex items-stretch justify-center gap-2 lg:gap-3 min-w-0 lg:flex-1"
        >
          <div className="w-full max-w-[min(640px,calc(100vh-226px))] min-w-[260px] flex flex-col gap-2">
            <PlayerClockBar
              player={topPlayer}
              remainingMs={topRemainingMs}
              isActiveTurn={!isGameOver && game.turn === topPlayer.color}
              isClockRunning={isClockRunning}
              isPaused={Boolean(game.isPaused)}
              isTimedOut={game.status === 'timeout' && game.winner === bottomPlayer.color}
              isWinner={isGameOver && game.winner === topPlayer.color}
            />

            <div className="relative rounded-[9px] shadow-[0_18px_46px_rgba(0,0,0,0.52)] ring-2 ring-[#323947]/80">
              <ChessBoard
                fen={displayedFen}
                orientation={orientation}
                mode="play"
                disabled={isGameOver || Boolean(game.isPaused) || isViewingHistory}
                lastMove={displayedLastMove}
                onMove={makeMove}
                ariaLabel="Интерактивная шахматная доска для локальной партии"
              />

              {game.isPaused && !isViewingHistory && !isGameOver && (
                <div
                  data-paused-overlay="true"
                  className="absolute inset-0 z-20 rounded-[9px] bg-[#101319]/70 backdrop-blur-[2px] flex items-center justify-center p-4"
                >
                  <div className="rounded-[13px] bg-[#1e222b] border border-[#3a4356] px-6 py-5 text-center space-y-3 max-w-[280px] shadow-2xl">
                    <div className="text-[15.5px] font-bold text-[#f5f7fb]">
                      Партия на паузе
                    </div>
                    <p className="text-[12.5px] text-[#a3adbf] leading-relaxed">
                      Таймеры остановлены. Возобновите игру, чтобы продолжить ход.
                    </p>
                    <button
                      type="button"
                      onClick={resumeMatch}
                      className="w-full h-[44px] rounded-[9px] bg-gradient-to-b from-[#7cc952] to-[#5eab39] hover:from-[#86d45b] border-b-[3px] border-[#3f7a24] text-white text-[14.5px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer focus-ring"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" strokeWidth={2.2} />
                      Возобновить
                    </button>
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

          {/* Tactile Chessium utility rail with custom icons */}
          <div className="hidden sm:flex flex-col items-center gap-2 pt-[8px] shrink-0">
            <button
              type="button"
              onClick={() => setSidebarTab('settings')}
              title="Настройки партии"
              aria-label="Настройки партии"
              className={`w-9 h-9 rounded-[9px] border flex items-center justify-center transition-all cursor-pointer focus-ring ${
                sidebarTab === 'settings'
                  ? 'bg-[#313847] border-[#4e5972] shadow-[0_2px_8px_rgba(0,0,0,0.28)]'
                  : 'bg-[#1e222a] border-[#2e3545] hover:bg-[#2a303d] hover:border-[#3e475c]'
              }`}
            >
              <SettingsGearIcon className="w-[20px] h-[20px]" />
            </button>
            <button
              type="button"
              onClick={flipBoard}
              title="Перевернуть доску"
              aria-label="Перевернуть доску"
              className="w-9 h-9 rounded-[9px] bg-[#1e222a] border border-[#2e3545] hover:bg-[#2a303d] hover:border-[#3e475c] flex items-center justify-center transition-all cursor-pointer focus-ring"
            >
              <FlipBoardIcon className="w-[20px] h-[20px]" />
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              title={soundEnabled ? 'Отключить звук' : 'Включить звук'}
              aria-label={soundEnabled ? 'Отключить звук ходов' : 'Включить звук ходов'}
              aria-pressed={soundEnabled}
              className="w-9 h-9 rounded-[9px] bg-[#1e222a] border border-[#2e3545] hover:bg-[#2a303d] hover:border-[#3e475c] flex items-center justify-center transition-all cursor-pointer focus-ring"
            >
              {soundEnabled ? (
                <SoundOnIcon className="w-[20px] h-[20px]" />
              ) : (
                <SoundOffIcon className="w-[20px] h-[20px]" />
              )}
            </button>
          </div>
        </section>

        {/* Right: Brighter, Richer Unified Control Panel */}
        <aside
          aria-label="Управление партией"
          className="w-full lg:w-[360px] xl:w-[396px] lg:max-h-[calc(100vh-88px)] shrink-0 rounded-[16px] bg-[#1d2129] border border-[#303746] shadow-[0_18px_46px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.05)] flex flex-col overflow-hidden"
        >
          {/* Rich 3-tab top navigation with custom glossy icons */}
          <div
            role="tablist"
            aria-label="Разделы панели игры"
            className="grid grid-cols-3 bg-[#171a22] border-b border-[#2e3545] shrink-0"
          >
            {tabItems.map((item) => {
              const active = sidebarTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSidebarTab(item.id)}
                  className={`relative h-[64px] px-2 flex flex-col items-center justify-center gap-1.5 text-[11.5px] font-bold transition-all cursor-pointer focus-ring ${
                    active
                      ? 'bg-[#1d2129] text-[#f5f7fb]'
                      : 'text-[#8e98aa] hover:text-[#dce1ea] hover:bg-[#1a1e26]'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-1 transition-all ${
                      active ? 'opacity-100 scale-105' : 'opacity-70'
                    }`}
                  >
                    {item.icon}
                    {typeof item.badge === 'number' && (
                      <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded bg-[#70bf48]/25 text-[#a8f288] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="truncate max-w-full">{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-3 h-[3px] rounded-t-full bg-[#74c64d] shadow-[0_-2px_8px_rgba(116,198,77,0.45)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Tab Content */}
          {sidebarTab === 'new' && (
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#f5f7fb]">
                    Быстрая партия
                  </h2>
                  <p className="text-[12px] text-[#9ea8ba]">
                    {MODE_LABELS[gameMode]} ·{' '}
                    {preferredColor === 'w'
                      ? 'Белые снизу'
                      : preferredColor === 'b'
                        ? 'Чёрные снизу'
                        : 'Случайный цвет'}
                  </p>
                </div>
                <Badge variant={statusMeta.variant} size="sm">
                  {game.timeControl.displayTime}
                </Badge>
              </div>

              <TimeControlSelector
                initialPreset={initialPreset}
                activeTimeControl={game.timeControl}
                gameId={game.id}
                gameMode={gameMode}
                preferredColor={preferredColor}
                onStartNewMatch={(options) => handleRequestNewGame(options)}
                onNavigateAnalysis={() => navigate('/analysis')}
                onNavigateTournaments={() => navigate('/tournaments')}
              />
            </div>
          )}

          {sidebarTab === 'game' && (
            <div className="flex-1 flex flex-col min-h-0 lg:overflow-y-auto">
              {/* Match Status Header */}
              <div className="px-4 py-3 border-b border-[#2e3545] flex items-center justify-between gap-2 shrink-0 bg-[#20252f]">
                <div className="min-w-0">
                  <div className="text-[14px] font-extrabold text-[#f5f7fb] truncate tabular-nums">
                    {game.timeControl.displayTime} · {game.timeControl.label}
                  </div>
                  <div className="text-[11.5px] text-[#9ea8ba]">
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
                <div className="mx-3 mt-3 rounded-[9px] bg-[#262d39] border border-[#3c465a] px-3 py-2 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[12.5px] font-bold text-[#f5f7fb] truncate">
                    {formatGameResultText(game)}
                  </span>
                  <Badge
                    variant={game.winner === 'draw' ? 'warning' : 'success'}
                    size="sm"
                  >
                    {formatScoreBadge(game)}
                  </Badge>
                </div>
              )}

              {moveError && (
                <p className="mx-4 mt-2 text-[12px] text-danger shrink-0">{moveError}</p>
              )}

              <MoveHistoryPanel
                moves={game.moves}
                activePly={activePly}
                isViewingHistory={isViewingHistory}
                onSelectPly={setViewPly}
              />

              <div className="p-3 border-t border-[#2e3545] bg-[#181c24] shrink-0">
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
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="space-y-2.5">
                <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#9ea8ba]">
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
                        className={`w-full h-[44px] px-3.5 rounded-[9px] border text-left text-[13.5px] font-bold transition-all cursor-pointer focus-ring ${
                          selected
                            ? 'bg-[#6fc048]/22 border-[#78cf52]/70 text-[#b4f796]'
                            : 'bg-[#2a303d] border-[#3a4356] text-[#dce1ea] hover:text-white hover:bg-[#333b4b]'
                        }`}
                      >
                        {MODE_LABELS[mode]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-4 border-t border-[#2e3545]">
                <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#9ea8ba]">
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
                        className={`h-[40px] px-2 rounded-[9px] border text-[12.5px] font-bold transition-all cursor-pointer focus-ring ${
                          selected
                            ? 'bg-[#6fc048]/22 border-[#78cf52]/70 text-[#b4f796]'
                            : 'bg-[#2a303d] border-[#3a4356] text-[#dce1ea] hover:text-white hover:bg-[#333b4b]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-[#2e3545]">
                <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#9ea8ba]">
                  Доска и звук
                </h2>
                <button
                  type="button"
                  onClick={flipBoard}
                  className="w-full h-[44px] px-3.5 rounded-[9px] bg-[#2a303d] hover:bg-[#333b4b] border border-[#3a4356] flex items-center justify-between text-[13.5px] font-bold text-[#f2f4f8] cursor-pointer focus-ring"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <FlipBoardIcon className="w-[18px] h-[18px]" />
                    Перевернуть доску
                  </span>
                  <span className="text-[11.5px] text-[#9ea8ba] font-medium">
                    {orientation === 'w' ? 'Белые снизу' : 'Чёрные снизу'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSoundEnabled((prev) => !prev)}
                  aria-pressed={soundEnabled}
                  className="w-full h-[44px] px-3.5 rounded-[9px] bg-[#2a303d] hover:bg-[#333b4b] border border-[#3a4356] flex items-center justify-between text-[13.5px] font-bold text-[#f2f4f8] cursor-pointer focus-ring"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {soundEnabled ? (
                      <SoundOnIcon className="w-[18px] h-[18px]" />
                    ) : (
                      <SoundOffIcon className="w-[18px] h-[18px]" />
                    )}
                    Звук ходов
                  </span>
                  <span
                    className={`text-[12px] font-bold ${
                      soundEnabled ? 'text-[#9ee87c]' : 'text-[#8e98aa]'
                    }`}
                  >
                    {soundEnabled ? 'Вкл' : 'Выкл'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Subtle honest panel footer */}
          <div className="px-4 py-2.5 bg-[#171a22] border-t border-[#2e3545] flex items-center justify-between gap-2 text-[11.5px] text-[#9ea8ba] shrink-0">
            <span className="inline-flex items-center gap-1.5 truncate font-medium">
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-[#74c64d] shadow-[0_0_6px_rgba(116,198,77,0.6)] shrink-0"
              />
              Локальная партия · Автосохранение
            </span>
            <div className="flex sm:hidden items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={flipBoard}
                aria-label="Перевернуть доску"
                className="w-7 h-7 rounded-[6px] bg-[#252b36] flex items-center justify-center cursor-pointer"
              >
                <FlipBoardIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                aria-label={soundEnabled ? 'Отключить звук' : 'Включить звук'}
                className="w-7 h-7 rounded-[6px] bg-[#252b36] flex items-center justify-center cursor-pointer"
              >
                {soundEnabled ? (
                  <SoundOnIcon className="w-4 h-4" />
                ) : (
                  <SoundOffIcon className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </aside>
      </div>

      <GameResultModal
        open={resultModalOpen && isGameOver}
        game={game}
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
