import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Globe,
  Link2,
  Loader2,
  LogIn,
  Microscope,
  Puzzle,
  RefreshCw,
  Search,
  Trophy,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import {useNavigate, useSearchParams} from 'react-router-dom';
import {
  CUSTOM_TIME_LIMITS,
  RatingPool,
  STANDARD_INITIAL_FEN,
  TIME_CONTROL_PRESETS,
  TimeControlCategory,
  TimeControlConfig,
  clearSavedLocalGame,
  createAnalysisFromLocalGame,
  createCustomTimeControl,
  formatGameResultText,
  formatScoreBadge,
  getPresetByCategory,
  getRatingPoolLabel,
  saveLastAnalysisSession,
} from '../chess';
import {resolveRatingPoolFromTimeControl} from '../lib/supabase/ratingService';
import {ChessBoard} from '../components/chess';
import {
  DrawHandshakeIcon,
  FlipBoardIcon,
  GameResultModal,
  MoveHistoryPanel,
  PlayerClockBar,
  ResignFlagIcon,
  SoundOffIcon,
  SoundOnIcon,
  renderTimeControlIcon,
} from '../components/play';
import {Avatar, Badge, Button, Input} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {
  PreferredColor,
  RoomTimeControlRequest,
  useChessiumSettings,
  useOnlineChessGame,
  usePlayerProfile,
} from '../hooks';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('mode') as TimeControlCategory | null;
  const urlRoomCode = searchParams.get('room');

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
  const {authStatus, user, isConfigured} = useAuth();
  const profile = usePlayerProfile();
  const isAuthenticated = authStatus === 'authenticated';

  const [previewOrientation, setPreviewOrientation] = useState<'w' | 'b'>('w');
  const [preferredColor, setPreferredColor] = useState<PreferredColor>('random');
  const [selectedPresetId, setSelectedPresetId] = useState(initialPreset.id);
  const [useCustom, setUseCustom] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('10');
  const [customIncrement, setCustomIncrement] = useState('5');
  const [customError, setCustomError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [resultModalOpen, setResultModalOpen] = useState(false);

  const selectedPreset =
    TIME_CONTROL_PRESETS.find((preset) => preset.id === selectedPresetId) ??
    TIME_CONTROL_PRESETS[2];

  const selectedRatingPool: RatingPool = useMemo(() => {
    if (useCustom) {
      const custom = createCustomTimeControl(customMinutes, customIncrement);
      if (custom.ok) {
        return resolveRatingPoolFromTimeControl(custom.config);
      }
    }
    return resolveRatingPoolFromTimeControl(selectedPreset);
  }, [useCustom, customMinutes, customIncrement, selectedPreset]);

  const online = useOnlineChessGame(urlRoomCode, selectedRatingPool);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const lastFinishedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    clearSavedLocalGame();
  }, []);

  useEffect(() => {
    setSelectedPresetId(initialPreset.id);
    setUseCustom(false);
  }, [initialPreset]);

  // Open result modal automatically when a match finishes
  useEffect(() => {
    if (online.matchPhase === 'finished' && online.game) {
      const finishKey = `${online.game.id}:${online.game.status}:${online.game.moves.length}`;
      if (lastFinishedKeyRef.current !== finishKey) {
        lastFinishedKeyRef.current = finishKey;
        setResultModalOpen(true);
      }
      setConfirmResign(false);
    } else {
      lastFinishedKeyRef.current = null;
      setResultModalOpen(false);
      if (online.matchPhase !== 'playing') {
        setConfirmResign(false);
      }
    }
  }, [online.matchPhase, online.game]);

  // Keep ?room=CODE in sync while waiting in invite room, clear when back to lobby
  useEffect(() => {
    if (online.matchPhase === 'waiting_friend' && online.roomId) {
      if (searchParams.get('room') !== online.roomId) {
        setSearchParams({room: online.roomId}, {replace: true});
      }
    } else if (online.matchPhase === 'lobby' && searchParams.has('room')) {
      setSearchParams({}, {replace: true});
    }
  }, [online.matchPhase, online.roomId, searchParams, setSearchParams]);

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

  const activeTimeDisplay = useMemo(() => {
    if (useCustom) {
      const custom = createCustomTimeControl(customMinutes, customIncrement);
      return custom.ok
        ? custom.config.displayTime
        : `${customMinutes || '?'}+${customIncrement || '0'}`;
    }
    return selectedPreset.displayTime;
  }, [useCustom, customMinutes, customIncrement, selectedPreset.displayTime]);

  const buildTimeControlRequest = useCallback((): RoomTimeControlRequest | null => {
    if (useCustom) {
      const custom = createCustomTimeControl(customMinutes, customIncrement);
      if (!custom.ok) {
        setCustomError(custom.error);
        return null;
      }
      return {
        customMinutes: Number(customMinutes),
        customIncrement: Number(customIncrement),
      };
    }
    return {presetId: selectedPreset.id};
  }, [useCustom, customMinutes, customIncrement, selectedPreset.id]);

  const handleFindMatch = () => {
    const tc = buildTimeControlRequest();
    if (!tc) return;
    setDropdownOpen(false);
    online.findMatch({timeControl: tc, preferredColor});
  };

  const handleCreateInvite = () => {
    const tc = buildTimeControlRequest();
    if (!tc) return;
    setDropdownOpen(false);
    online.createInviteRoom({timeControl: tc, preferredColor});
  };

  const handleCopyInvite = async () => {
    if (!online.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(online.inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleAnalyzeGame = () => {
    if (!online.game) return;
    const scopeKey =
      authStatus === 'authenticated' && user ? `user:${user.id}` : 'guest';
    const session = createAnalysisFromLocalGame(online.game);
    session.metadata.event = 'Онлайн-партия Chessium';
    session.metadata.sourceLabel = 'Онлайн-игра (/play)';
    session.headers.Event = 'Онлайн-партия Chessium';
    saveLastAnalysisSession(session, scopeKey);
    setResultModalOpen(false);
    navigate('/analysis?source=last');
  };

  const handleLeaveToLobby = () => {
    setResultModalOpen(false);
    setConfirmResign(false);
    online.leaveRoom();
  };

  const activeGame = online.game;
  const isInRoom =
    Boolean(activeGame) &&
    (online.matchPhase === 'playing' ||
      online.matchPhase === 'finished' ||
      online.matchPhase === 'waiting_friend');

  const boardOrientation = isInRoom ? online.orientation : previewOrientation;
  const topColor = boardOrientation === 'w' ? 'b' : 'w';
  const bottomColor = boardOrientation;

  const isBoardInteractive = Boolean(
    activeGame &&
      online.matchPhase === 'playing' &&
      !online.isViewingHistory &&
      online.myColor &&
      activeGame.turn === online.myColor
  );

  const connectionBadge = useMemo(() => {
    switch (online.connectionStatus) {
      case 'connected':
        return {
          variant: 'success' as const,
          label: `В сети: ${online.lobbyStats.onlinePlayers}`,
        };
      case 'connecting':
        return {variant: 'warning' as const, label: 'Подключение...'};
      case 'reconnecting':
        return {variant: 'warning' as const, label: 'Переподключение...'};
      default:
        return {variant: 'danger' as const, label: 'Нет связи'};
    }
  }, [online.connectionStatus, online.lobbyStats.onlinePlayers]);

  const selfPreviewName = profile
    ? profile.displayName || profile.username
    : 'Гость';
  const previewTopName =
    previewOrientation === 'w' ? 'Соперник (онлайн)' : selfPreviewName;
  const previewBottomName =
    previewOrientation === 'w' ? selfPreviewName : 'Соперник (онлайн)';

  const myColor = online.myColor;
  const opponentRequestedDraw =
    Boolean(online.drawOfferBy) && Boolean(myColor) && online.drawOfferBy !== myColor;
  const myDrawOfferSent =
    Boolean(online.drawOfferBy) && Boolean(myColor) && online.drawOfferBy === myColor;
  const myRematchSent = Boolean(myColor && online.rematchBy[myColor]);
  const opponentRematchSent = Boolean(
    myColor && online.rematchBy[myColor === 'w' ? 'b' : 'w']
  );

  return (
    <div className="w-full space-y-3">
      <h1 className="sr-only">Играть онлайн — Chessium</h1>

      <div className="max-w-[1160px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-4 xl:gap-5">
        {/* Left: Board + Player Clocks + Utility Rail */}
        <section
          aria-label="Шахматная доска"
          className="flex items-stretch justify-center gap-2 lg:gap-2.5 min-w-0 lg:flex-1"
        >
          <div className="w-full max-w-[min(600px,calc(100vh-204px))] min-w-0 flex flex-col gap-2">
            {/* Top Player Bar */}
            {activeGame ? (
              <PlayerClockBar
                player={topColor === 'w' ? activeGame.white : activeGame.black}
                remainingMs={
                  topColor === 'w' ? online.liveClock.whiteMs : online.liveClock.blackMs
                }
                isActiveTurn={
                  activeGame.status === 'in_progress' && activeGame.turn === topColor
                }
                isClockRunning={
                  activeGame.status === 'in_progress' &&
                  !activeGame.isPaused &&
                  activeGame.clock.lastTickAt !== null
                }
                isPaused={Boolean(activeGame.isPaused)}
                isTimedOut={
                  activeGame.status === 'timeout' &&
                  activeGame.clock.activeColor === topColor
                }
                isWinner={activeGame.winner === topColor}
              />
            ) : (
              <div className="h-[48px] px-3 rounded-[10px] bg-surface border border-border-subtle flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    src={previewOrientation === 'w' ? 'knight-emblem' : profile?.avatarUrl}
                    name={previewTopName}
                    size="sm"
                    decorative
                  />
                  <span className="text-[13.5px] font-semibold text-text-primary truncate">
                    {previewTopName}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-control bg-elevated border border-border-subtle font-mono text-[13px] font-semibold text-text-secondary tabular-nums">
                  {activeTimeDisplay}
                </span>
              </div>
            )}

            {/* Board */}
            <div className="relative rounded-[8px] shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
              <ChessBoard
                fen={activeGame ? online.displayedFen : STANDARD_INITIAL_FEN}
                orientation={boardOrientation}
                mode="play"
                disabled={!isBoardInteractive}
                allowedColor={online.myColor}
                lastMove={activeGame ? online.displayedLastMove : null}
                boardTheme={settings.boardTheme}
                showLegalMoves={settings.showLegalMoves}
                confirmMove={settings.confirmMove}
                onMove={online.makeMove}
                ariaLabel="Шахматная доска онлайн-партии"
              />
            </div>

            {/* Bottom Player Bar */}
            {activeGame ? (
              <PlayerClockBar
                player={bottomColor === 'w' ? activeGame.white : activeGame.black}
                remainingMs={
                  bottomColor === 'w'
                    ? online.liveClock.whiteMs
                    : online.liveClock.blackMs
                }
                isActiveTurn={
                  activeGame.status === 'in_progress' && activeGame.turn === bottomColor
                }
                isClockRunning={
                  activeGame.status === 'in_progress' &&
                  !activeGame.isPaused &&
                  activeGame.clock.lastTickAt !== null
                }
                isPaused={Boolean(activeGame.isPaused)}
                isTimedOut={
                  activeGame.status === 'timeout' &&
                  activeGame.clock.activeColor === bottomColor
                }
                isWinner={activeGame.winner === bottomColor}
              />
            ) : (
              <div className="h-[48px] px-3 rounded-[10px] bg-surface border border-border-subtle flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    src={previewOrientation === 'w' ? profile?.avatarUrl : 'knight-emblem'}
                    name={previewBottomName}
                    size="sm"
                    isOnline={previewOrientation === 'w' && isAuthenticated}
                    decorative
                  />
                  <span className="text-[13.5px] font-semibold text-text-primary truncate">
                    {previewBottomName}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-control bg-elevated border border-border-subtle font-mono text-[13px] font-semibold text-text-secondary tabular-nums">
                  {activeTimeDisplay}
                </span>
              </div>
            )}
          </div>

          {/* Utility Rail */}
          <div className="hidden sm:flex flex-col items-center gap-1.5 pt-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isInRoom) {
                  online.flipBoard();
                } else {
                  setPreviewOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
                }
              }}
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
              onClick={() => online.setSoundEnabled((prev) => !prev)}
              title={online.soundEnabled ? 'Выключить звук' : 'Включить звук'}
              aria-label={online.soundEnabled ? 'Выключить звук' : 'Включить звук'}
              className="w-8 h-8 rounded-control bg-surface border border-border-subtle hover:bg-elevated text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target"
            >
              <span aria-hidden="true" className="inline-flex">
                {online.soundEnabled ? (
                  <SoundOnIcon className="w-[18px] h-[18px]" />
                ) : (
                  <SoundOffIcon className="w-[18px] h-[18px]" />
                )}
              </span>
            </button>
          </div>
        </section>

        {/* Right: Online Match Panel */}
        <aside
          aria-label="Панель онлайн-партии"
          className="w-full lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden"
        >
          {/* Panel Header */}
          <div className="px-4 py-3.5 border-b border-border-divider bg-sidebar/60 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Globe
                className="w-4 h-4 text-accent-text shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 className="text-[15px] font-semibold text-text-primary truncate">
                {activeGame && online.matchPhase !== 'waiting_friend'
                  ? `Партия · ${activeGame.timeControl.displayTime}`
                  : 'Онлайн-игра'}
              </h2>
            </div>
            <Badge variant={connectionBadge.variant} size="sm">
              {connectionBadge.label}
            </Badge>
          </div>

          {/* Error Banner */}
          {online.errorMessage && (
            <div
              role="alert"
              className="mx-3 mt-3 px-3 py-2 rounded-subcard bg-danger/15 border border-danger/40 flex items-center justify-between gap-2 text-[12.5px] text-[#f4a4a4] shrink-0"
            >
              <span>{online.errorMessage}</span>
              <button
                type="button"
                onClick={online.clearError}
                aria-label="Скрыть ошибку"
                className="p-1 rounded hover:bg-white/10 text-[#f4a4a4] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* PHASE: LOBBY */}
          {online.matchPhase === 'lobby' && (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Live Server Info */}
                <div className="rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12px] text-text-secondary tabular-nums">
                  <span>Активных партий: {online.lobbyStats.activeGames}</span>
                  <span>В поиске: {online.lobbyStats.queuedPlayers}</span>
                </div>

                {/* Time Control Selector */}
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
                          : renderTimeControlIcon(
                              selectedPreset.category,
                              'w-5 h-5 shrink-0'
                            )}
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
                                  {renderTimeControlIcon(
                                    preset.category,
                                    'w-4 h-4 shrink-0'
                                  )}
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
                              const res = createCustomTimeControl(
                                e.target.value,
                                customIncrement
                              );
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
                              const res = createCustomTimeControl(
                                customMinutes,
                                e.target.value
                              );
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
                              setPreviewOrientation(item.id);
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

                {/* Primary Online Match Actions */}
                <div className="space-y-2 pt-1">
                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    disabled={online.connectionStatus !== 'connected' || Boolean(customError)}
                    onClick={handleFindMatch}
                    leftIcon={<Search className="w-4 h-4" strokeWidth={2} />}
                  >
                    Найти соперника
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    disabled={online.connectionStatus !== 'connected' || Boolean(customError)}
                    onClick={handleCreateInvite}
                    leftIcon={<Link2 className="w-4 h-4" strokeWidth={1.75} />}
                  >
                    Играть с другом по ссылке
                  </Button>
                </div>

                {/* Join Room By Code */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    online.joinInviteRoom(joinCodeInput);
                  }}
                  className="pt-2 border-t border-border-divider space-y-2"
                >
                  <div className="text-[12px] font-medium text-text-secondary">
                    Подключиться по коду комнаты
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      size="sm"
                      placeholder="Например, A7K9P2"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      className="font-mono uppercase tracking-wider"
                    />
                    <Button
                      type="submit"
                      variant="subtle"
                      size="sm"
                      disabled={
                        online.connectionStatus !== 'connected' || !joinCodeInput.trim()
                      }
                      leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                    >
                      Войти
                    </Button>
                  </div>
                </form>

                {/* Quick Navigation */}
                <div className="pt-2 border-t border-border-divider grid grid-cols-3 gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('/puzzles')}
                    leftIcon={<Puzzle className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  >
                    Задачи
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('/analysis')}
                    leftIcon={<Microscope className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  >
                    Анализ
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('/tournaments')}
                    leftIcon={
                      <Trophy className="w-3.5 h-3.5 text-gold" strokeWidth={1.75} />
                    }
                  >
                    Турниры
                  </Button>
                </div>

                {!isAuthenticated && isConfigured && (
                  <Button
                    variant="ghost"
                    size="sm"
                    fullWidth
                    onClick={() => navigate('/login')}
                    leftIcon={<LogIn className="w-4 h-4" strokeWidth={1.75} />}
                  >
                    Войти в аккаунт
                  </Button>
                )}
              </div>

              <div className="px-4 py-2.5 bg-sidebar/70 border-t border-border-divider flex items-center justify-between gap-2 text-[11.5px] text-text-muted shrink-0">
                <span className="truncate">Серверная проверка ходов и времени</span>
              </div>
            </>
          )}

          {/* PHASE: SEARCHING MATCHMAKING */}
          {online.matchPhase === 'searching' && (
            <div className="flex-1 p-5 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-accent-surface border border-border-accent flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-accent-text animate-spin" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[15px] font-semibold text-text-primary">
                  Поиск соперника...
                </h3>
                <p className="text-[12.5px] text-text-muted">
                  Контроль {activeTimeDisplay} · В очереди: {online.lobbyStats.queuedPlayers}
                </p>
              </div>
              <Button variant="secondary" size="md" onClick={online.cancelSearch}>
                Отменить поиск
              </Button>
            </div>
          )}

          {/* PHASE: WAITING FOR FRIEND IN INVITE ROOM */}
          {online.matchPhase === 'waiting_friend' && online.roomId && (
            <div className="flex-1 p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 space-y-2 text-center">
                  <div className="text-[12px] text-text-muted">Код вашей комнаты</div>
                  <div className="font-mono text-[24px] font-bold tracking-[0.18em] text-accent-text select-all">
                    {online.roomId}
                  </div>
                  <div className="text-[12px] text-text-secondary">
                    {online.myColor === 'w' ? 'Вы играете белыми' : 'Вы играете чёрными'} ·{' '}
                    {activeGame?.timeControl.displayTime ?? activeTimeDisplay}
                  </div>
                </div>

                {online.inviteUrl && (
                  <div className="space-y-2">
                    <div className="text-[12px] font-medium text-text-secondary">
                      Отправьте эту ссылку другу:
                    </div>
                    <div className="rounded-control bg-elevated border border-border-subtle px-3 py-2 text-[12px] font-mono text-text-secondary break-all select-all">
                      {online.inviteUrl}
                    </div>
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      onClick={handleCopyInvite}
                      leftIcon={
                        copiedLink ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )
                      }
                    >
                      {copiedLink ? 'Ссылка скопирована' : 'Скопировать ссылку'}
                    </Button>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 text-[12.5px] text-text-muted pt-2">
                  <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
                  <span>Ожидание подключения соперника...</span>
                </div>
              </div>

              <Button variant="secondary" size="md" fullWidth onClick={handleLeaveToLobby}>
                Отменить комнату
              </Button>
            </div>
          )}

          {/* PHASE: PLAYING OR FINISHED */}
          {(online.matchPhase === 'playing' || online.matchPhase === 'finished') &&
            activeGame && (
              <>
                <div className="px-4 py-2.5 border-b border-border-divider bg-sidebar/40 flex items-center justify-between gap-2 text-[12px] shrink-0">
                  <span className="font-medium text-text-secondary">
                    {online.myColor === 'w'
                      ? 'Вы играете белыми'
                      : 'Вы играете чёрными'}
                  </span>
                  {online.matchPhase === 'playing' && !online.opponentConnected ? (
                    <span className="inline-flex items-center gap-1 text-gold font-medium">
                      <WifiOff className="w-3.5 h-3.5" />
                      Соперник оффлайн
                    </span>
                  ) : (
                    <span className="text-text-muted font-mono">
                      #{online.roomId}
                    </span>
                  )}
                </div>

                <MoveHistoryPanel
                  moves={activeGame.moves}
                  activePly={online.activePly}
                  isViewingHistory={online.isViewingHistory}
                  onSelectPly={online.setViewPly}
                />

                {/* Draw Offer Banner */}
                {online.matchPhase === 'playing' && opponentRequestedDraw && (
                  <div className="mx-3 mb-2 p-3 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-between gap-2 shrink-0">
                    <span className="text-[12.5px] font-medium text-accent-text">
                      Соперник предлагает ничью
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button variant="primary" size="sm" onClick={online.acceptDraw}>
                        Принять
                      </Button>
                      <Button variant="secondary" size="sm" onClick={online.declineDraw}>
                        Отклонить
                      </Button>
                    </div>
                  </div>
                )}

                {online.matchPhase === 'playing' && myDrawOfferSent && (
                  <div className="mx-3 mb-2 px-3 py-2 rounded-subcard bg-elevated border border-border-subtle text-[12px] text-text-secondary text-center shrink-0">
                    Предложение ничьей отправлено сопернику
                  </div>
                )}

                {/* Finished Match Summary & Actions */}
                {online.matchPhase === 'finished' ? (
                  <div className="p-3.5 border-t border-border-divider bg-sidebar/60 space-y-2.5 shrink-0">
                    <div className="rounded-subcard bg-elevated border border-border-subtle px-3 py-2.5 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-text-primary truncate">
                        {formatGameResultText(activeGame)}
                      </span>
                      <Badge
                        variant={activeGame.winner === 'draw' ? 'warning' : 'success'}
                        size="sm"
                      >
                        {formatScoreBadge(activeGame)}
                      </Badge>
                    </div>

                    {online.ratingOutcome.status === 'recorded' && (
                      <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                        <span className="text-text-muted">
                          Elo ({getRatingPoolLabel(online.ratingOutcome.pool)})
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-text-primary">
                          {online.ratingOutcome.ratingBefore} →{' '}
                          {online.ratingOutcome.ratingAfter}{' '}
                          <span
                            className={
                              online.ratingOutcome.delta > 0
                                ? 'text-success-text'
                                : online.ratingOutcome.delta < 0
                                  ? 'text-[#f08b8b]'
                                  : 'text-text-muted'
                            }
                          >
                            (
                            {online.ratingOutcome.delta > 0
                              ? `+${online.ratingOutcome.delta}`
                              : online.ratingOutcome.delta}
                            )
                          </span>
                        </span>
                      </div>
                    )}

                    {online.ratingOutcome.status === 'unrated' && (
                      <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-1.5 text-[11.5px] text-text-muted">
                        {online.ratingOutcome.message}
                      </div>
                    )}

                    {opponentRematchSent && !myRematchSent && (
                      <div className="text-[12px] font-medium text-accent-text text-center">
                        Соперник ждёт вас на реванш!
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={myRematchSent || !online.opponentConnected}
                        onClick={online.requestRematch}
                        leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                      >
                        {myRematchSent
                          ? 'Ждём реванш...'
                          : opponentRematchSent
                            ? 'Принять реванш'
                            : 'Реванш'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={activeGame.moves.length === 0}
                        onClick={handleAnalyzeGame}
                        leftIcon={<Microscope className="w-3.5 h-3.5" />}
                      >
                        Разобрать
                      </Button>
                    </div>

                    <Button
                      variant="subtle"
                      size="sm"
                      fullWidth
                      onClick={handleLeaveToLobby}
                    >
                      Вернуться в лобби
                    </Button>
                  </div>
                ) : (
                  /* Active Match Footer Controls */
                  <div className="p-3 border-t border-border-divider bg-sidebar/60 space-y-2 shrink-0">
                    {confirmResign ? (
                      <div className="flex items-center justify-between gap-2 rounded-subcard bg-danger/10 border border-danger/35 px-3 py-2">
                        <span className="text-[12.5px] font-medium text-[#f4a4a4]">
                          Сдаться в этой партии?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => {
                              setConfirmResign(false);
                              online.resign();
                            }}
                          >
                            Да
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setConfirmResign(false)}
                          >
                            Нет
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={
                            activeGame.moves.length === 0 || online.drawOfferBy !== null
                          }
                          onClick={online.offerDraw}
                          leftIcon={<DrawHandshakeIcon className="w-4 h-4" />}
                        >
                          Ничья
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirmResign(true)}
                          leftIcon={<ResignFlagIcon className="w-4 h-4" />}
                        >
                          Сдаться
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
        </aside>
      </div>

      {/* Game Result Modal */}
      {activeGame && online.matchPhase === 'finished' && (
        <GameResultModal
          open={resultModalOpen}
          game={activeGame}
          ratingOutcome={online.ratingOutcome}
          onNewGame={handleLeaveToLobby}
          onRematch={online.opponentConnected ? online.requestRematch : undefined}
          rematchWaiting={myRematchSent}
          rematchOpponentRequested={opponentRematchSent}
          onAnalyzeGame={handleAnalyzeGame}
          onClose={() => setResultModalOpen(false)}
        />
      )}
    </div>
  );
};
