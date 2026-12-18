import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Eye,
  Globe,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Microscope,
  Palette,
  Play,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  Trophy,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import {useLocation, useNavigate, useSearchParams} from 'react-router-dom';
import {
  BOT_DIFFICULTY_LEVELS,
  BotDifficultyId,
  CUSTOM_TIME_LIMITS,
  RatingPool,
  STANDARD_INITIAL_FEN,
  TIME_CONTROL_PRESETS,
  TOURNAMENTS_UPDATED_EVENT,
  TimeControlCategory,
  TimeControlConfig,
  Tournament,
  TournamentMatch,
  TournamentMatchResult,
  clearSavedLocalGame,
  computeMaterialBalance,
  createAnalysisFromLocalGame,
  createCustomTimeControl,
  detectOpeningFromMoves,
  exportAnalysisToPgn,
  formatGameResultText,
  formatScoreBadge,
  getPresetByCategory,
  getRatingPoolLabel,
  isTerminalStatus,
  loadTournaments,
  recordMatchResult,
  saveLastAnalysisSession,
  saveTournaments,
} from '../chess';
import {isValidUuid, resolveRatingPoolFromTimeControl} from '../lib/supabase/ratingService';
import {
  fetchSharedTournamentById,
  recordSharedTournamentMatchResult,
} from '../lib/supabase/adminService';
import {sendRealtimeGameChallenge} from '../lib/supabase/challengeService';
import {supabase} from '../lib/supabase/client';
import {sendGameChallengePushNotification} from '../utils/pushNotifications';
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
  SpectateTarget,
  TournamentMatchLaunchConfig,
  useAdminAccess,
  useBotChessGame,
  useChessiumSettings,
  useOnlineChessGame,
  usePlayerProfile,
  useUiPreferences,
} from '../hooks';
import {getBoardMaxWidthClass} from '../chess/uiPreferences';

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
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('mode') as TimeControlCategory | null;
  const urlRoomCode = searchParams.get('room');
  const urlChallengeTo = searchParams.get('challengeTo');
  const urlChallengeName = searchParams.get('challengeName');
  const urlOpponent = searchParams.get('opponent');
  const urlTournamentId = searchParams.get('tournament');
  const urlTournamentMatchId = searchParams.get('match');
  const urlSpectateRoom = searchParams.get('spectate');
  const urlWatchUser = searchParams.get('watchUser');
  const urlSpectateTournament = searchParams.get('spectateTournament');

  const spectateTarget = useMemo<SpectateTarget | null>(() => {
    if (urlSpectateRoom && urlSpectateRoom.trim()) {
      return {roomId: urlSpectateRoom.trim().toUpperCase()};
    }
    if (urlWatchUser && urlWatchUser.trim()) {
      return {targetUserId: urlWatchUser.trim()};
    }
    if (
      urlSpectateTournament &&
      urlSpectateTournament.trim() &&
      urlTournamentMatchId &&
      urlTournamentMatchId.trim()
    ) {
      return {
        tournamentId: urlSpectateTournament.trim(),
        matchId: urlTournamentMatchId.trim(),
      };
    }
    return null;
  }, [urlSpectateRoom, urlWatchUser, urlSpectateTournament, urlTournamentMatchId]);

  const isTournamentUrlMode = Boolean(
    urlTournamentId && urlTournamentMatchId && !spectateTarget
  );
  const authRedirectPath = `${location.pathname}${location.search}`;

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
  const {uiPrefs} = useUiPreferences();
  const {authStatus, user, session, isConfigured} = useAuth();
  const {isAdmin} = useAdminAccess();
  const profile = usePlayerProfile();
  const isAuthenticated = authStatus === 'authenticated';

  const [playOpponentMode, setPlayOpponentMode] = useState<'online' | 'bot'>(() =>
    !urlRoomCode &&
    !isTournamentUrlMode &&
    !urlChallengeTo &&
    !spectateTarget &&
    urlOpponent === 'bot'
      ? 'bot'
      : 'online'
  );
  const [botDifficultyId, setBotDifficultyId] = useState<BotDifficultyId>('club');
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
  const [mobileBoardMenuOpen, setMobileBoardMenuOpen] = useState(false);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [activeChallengeTargetName, setActiveChallengeTargetName] = useState<string | null>(
    null
  );

  const [loadedTournament, setLoadedTournament] = useState<Tournament | null>(null);
  const [tournamentLoadState, setTournamentLoadState] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >(isTournamentUrlMode ? 'loading' : 'idle');
  const [tournamentLoadError, setTournamentLoadError] = useState<string | null>(null);
  const [tournamentRecordStatus, setTournamentRecordStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error' | 'tiebreak_required'
  >('idle');
  const [tournamentRecordError, setTournamentRecordError] = useState<string | null>(
    null
  );

  const selectedPreset =
    TIME_CONTROL_PRESETS.find((preset) => preset.id === selectedPresetId) ??
    TIME_CONTROL_PRESETS[2];

  const selectedBotDifficulty =
    BOT_DIFFICULTY_LEVELS.find((item) => item.id === botDifficultyId) ??
    BOT_DIFFICULTY_LEVELS[2];

  const selectedRatingPool: RatingPool = useMemo(() => {
    if (loadedTournament) {
      return resolveRatingPoolFromTimeControl(loadedTournament.timeControl);
    }
    if (useCustom) {
      const custom = createCustomTimeControl(customMinutes, customIncrement);
      if (custom.ok) {
        return resolveRatingPoolFromTimeControl(custom.config);
      }
    }
    return resolveRatingPoolFromTimeControl(selectedPreset);
  }, [loadedTournament, useCustom, customMinutes, customIncrement, selectedPreset]);

  useEffect(() => {
    if (!isTournamentUrlMode || !urlTournamentId) {
      setLoadedTournament(null);
      setTournamentLoadState('idle');
      setTournamentLoadError(null);
      return;
    }

    let cancelled = false;
    setTournamentLoadState('loading');
    setTournamentLoadError(null);

    const loadTargetTournament = async () => {
      if (isConfigured && supabase) {
        const res = await fetchSharedTournamentById(supabase, urlTournamentId);
        if (cancelled) return;
        if (!res.ok) {
          setLoadedTournament(null);
          setTournamentLoadState('error');
          setTournamentLoadError(res.error);
          return;
        }
        setLoadedTournament(res.data);
        setTournamentLoadState('ready');
        return;
      }

      const scopeKey = user ? `user:${user.id}` : 'guest';
      const localList = loadTournaments(undefined, scopeKey);
      const found = localList.find((item) => item.id === urlTournamentId) ?? null;
      if (cancelled) return;
      if (!found) {
        setLoadedTournament(null);
        setTournamentLoadState('error');
        setTournamentLoadError('Турнир не найден.');
        return;
      }
      setLoadedTournament(found);
      setTournamentLoadState('ready');
    };

    void loadTargetTournament();
    return () => {
      cancelled = true;
    };
  }, [isTournamentUrlMode, urlTournamentId, isConfigured, user]);

  const targetTournamentEntry = useMemo<{
    roundName: string;
    match: TournamentMatch;
  } | null>(() => {
    if (!loadedTournament || !urlTournamentMatchId) return null;
    for (const round of loadedTournament.rounds) {
      const match = round.matches.find((m) => m.id === urlTournamentMatchId);
      if (match) {
        return {roundName: round.name, match};
      }
    }
    return null;
  }, [loadedTournament, urlTournamentMatchId]);

  const tournamentValidationError = useMemo(() => {
    if (!isTournamentUrlMode) return null;
    if (tournamentLoadState === 'error') {
      return tournamentLoadError ?? 'Не удалось загрузить турнир.';
    }
    if (tournamentLoadState !== 'ready' || !loadedTournament) return null;
    if (!targetTournamentEntry) {
      return 'Матч в этом турнире не найден.';
    }
    if (loadedTournament.status === 'cancelled') {
      return 'Этот турнир был отменён.';
    }
    const {match} = targetTournamentEntry;
    if (match.result !== null) {
      return 'Результат этого матча уже зафиксирован в турнире.';
    }
    if (loadedTournament.status !== 'in_progress') {
      return 'Турнир ещё не запущен или уже завершён.';
    }
    if (match.isBye || !match.whiteId || !match.blackId) {
      return 'Участники этого матча ещё не определены.';
    }
    if (
      isAuthenticated &&
      user &&
      user.id !== match.whiteId &&
      user.id !== match.blackId
    ) {
      return 'Вы не являетесь участником этого турнирного матча.';
    }
    if (
      loadedTournament.format !== 'round_robin' &&
      loadedTournament.format !== 'single_elimination'
    ) {
      return 'Этот формат турнира пока не поддерживает онлайн-партии.';
    }
    return null;
  }, [
    isTournamentUrlMode,
    tournamentLoadState,
    tournamentLoadError,
    loadedTournament,
    targetTournamentEntry,
    isAuthenticated,
    user,
  ]);

  const tournamentLaunch = useMemo<TournamentMatchLaunchConfig | null>(() => {
    if (
      !isTournamentUrlMode ||
      !isAuthenticated ||
      !user ||
      !loadedTournament ||
      !targetTournamentEntry ||
      tournamentValidationError
    ) {
      return null;
    }
    const {match, roundName} = targetTournamentEntry;
    if (!match.whiteId || !match.blackId) return null;
    if (
      loadedTournament.format !== 'round_robin' &&
      loadedTournament.format !== 'single_elimination'
    ) {
      return null;
    }
    const whitePlayer = loadedTournament.participants.find(
      (p) => p.id === match.whiteId
    );
    const blackPlayer = loadedTournament.participants.find(
      (p) => p.id === match.blackId
    );
    return {
      tournamentId: loadedTournament.id,
      tournamentName: loadedTournament.name,
      format: loadedTournament.format,
      matchId: match.id,
      roundName,
      expectedWhiteId: match.whiteId,
      expectedBlackId: match.blackId,
      expectedWhiteName: whitePlayer?.displayName ?? 'Белые',
      expectedBlackName: blackPlayer?.displayName ?? 'Чёрные',
      timeControl: loadedTournament.timeControl,
    };
  }, [
    isTournamentUrlMode,
    isAuthenticated,
    user,
    loadedTournament,
    targetTournamentEntry,
    tournamentValidationError,
  ]);

  const shouldConnectOnline =
    playOpponentMode === 'online' ||
    Boolean(urlRoomCode) ||
    isTournamentUrlMode ||
    Boolean(urlChallengeTo) ||
    Boolean(spectateTarget);
  const online = useOnlineChessGame(
    urlRoomCode,
    selectedRatingPool,
    shouldConnectOnline,
    tournamentLaunch,
    isTournamentUrlMode || Boolean(urlChallengeTo) || Boolean(spectateTarget),
    spectateTarget
  );
  const bot = useBotChessGame();

  const dropdownRef = useRef<HTMLDivElement>(null);
  const lastFinishedKeyRef = useRef<string | null>(null);
  const recordedTournamentKeysRef = useRef<Set<string>>(new Set());
  const pendingChallengeRef = useRef<{
    targetUserId: string;
    targetName: string;
    sentForRoomId: string | null;
  } | null>(null);
  const autoChallengeCreatedRef = useRef<string | null>(null);

  useEffect(() => {
    clearSavedLocalGame();
  }, []);

  useEffect(() => {
    setSelectedPresetId(initialPreset.id);
    setUseCustom(false);
  }, [initialPreset]);

  useEffect(() => {
    if (spectateTarget) {
      setPlayOpponentMode('online');
      return;
    }
    if (
      !urlRoomCode &&
      !isTournamentUrlMode &&
      !urlChallengeTo &&
      urlOpponent === 'bot' &&
      online.matchPhase === 'lobby'
    ) {
      setPlayOpponentMode('bot');
    }
  }, [
    spectateTarget,
    urlRoomCode,
    isTournamentUrlMode,
    urlChallengeTo,
    urlOpponent,
    online.matchPhase,
  ]);

  const isBotMatchActive =
    bot.matchPhase === 'playing' || bot.matchPhase === 'finished';
  const activeSessionKind: 'online' | 'bot' = isBotMatchActive
    ? 'bot'
    : online.matchPhase !== 'lobby'
      ? 'online'
      : playOpponentMode;

  // Open result modal automatically when a match finishes
  useEffect(() => {
    const finishedGame =
      activeSessionKind === 'bot'
        ? bot.matchPhase === 'finished'
          ? bot.game
          : null
        : online.matchPhase === 'finished'
          ? online.game
          : null;
    const activePhase =
      activeSessionKind === 'bot' ? bot.matchPhase : online.matchPhase;

    if (finishedGame) {
      const finishKey = `${activeSessionKind}:${finishedGame.id}:${finishedGame.status}:${finishedGame.moves.length}`;
      if (lastFinishedKeyRef.current !== finishKey) {
        lastFinishedKeyRef.current = finishKey;
        setResultModalOpen(true);
      }
      setConfirmResign(false);
    } else {
      lastFinishedKeyRef.current = null;
      setResultModalOpen(false);
      if (activePhase !== 'playing') {
        setConfirmResign(false);
        setMobileBoardMenuOpen(false);
      }
    }
  }, [
    activeSessionKind,
    bot.matchPhase,
    bot.game,
    online.matchPhase,
    online.game,
  ]);

  // Auto-create challenge invite room when arriving with ?challengeTo=uuid
  useEffect(() => {
    if (
      !urlChallengeTo ||
      !isValidUuid(urlChallengeTo) ||
      isTournamentUrlMode ||
      urlRoomCode
    ) {
      return;
    }

    const cleanName = (urlChallengeName ?? '').trim() || 'Соперник';
    if (
      !pendingChallengeRef.current ||
      pendingChallengeRef.current.targetUserId !== urlChallengeTo
    ) {
      pendingChallengeRef.current = {
        targetUserId: urlChallengeTo,
        targetName: cleanName,
        sentForRoomId: null,
      };
    }
    setActiveChallengeTargetName(cleanName);
    setPlayOpponentMode('online');

    if (
      !isAuthenticated ||
      !user ||
      urlChallengeTo === user.id ||
      online.connectionStatus !== 'connected' ||
      online.matchPhase !== 'lobby' ||
      autoChallengeCreatedRef.current === urlChallengeTo
    ) {
      return;
    }

    autoChallengeCreatedRef.current = urlChallengeTo;
    online.createInviteRoom({
      timeControl: {presetId: initialPreset.id},
      preferredColor,
    });
  }, [
    urlChallengeTo,
    urlChallengeName,
    isTournamentUrlMode,
    urlRoomCode,
    isAuthenticated,
    user,
    online,
    initialPreset.id,
    preferredColor,
  ]);

  // Send real-time challenge + Web Push alert once invite room code is issued
  useEffect(() => {
    const pending = pendingChallengeRef.current;
    if (
      online.matchPhase !== 'waiting_friend' ||
      !online.roomId ||
      !pending ||
      pending.sentForRoomId === online.roomId ||
      !isAuthenticated ||
      !user
    ) {
      return;
    }

    pending.sentForRoomId = online.roomId;
    const challengerName =
      profile?.displayName ||
      profile?.username ||
      user.email?.split('@')[0] ||
      'Игрок Chessium';
    const timeLabel = online.game?.timeControl.displayTime ?? initialPreset.displayTime;

    if (isConfigured && supabase) {
      void sendRealtimeGameChallenge(supabase, {
        targetUserId: pending.targetUserId,
        roomId: online.roomId,
        challengerId: user.id,
        challengerName,
        challengerAvatarUrl: profile?.avatarUrl,
        timeLabel,
      });
    }

    void sendGameChallengePushNotification({
      targetUserId: pending.targetUserId,
      roomId: online.roomId,
      challengerName,
      timeLabel,
      accessToken: session?.access_token,
    });
  }, [
    online.matchPhase,
    online.roomId,
    online.game?.timeControl.displayTime,
    isAuthenticated,
    user,
    profile?.displayName,
    profile?.username,
    profile?.avatarUrl,
    initialPreset.displayTime,
    isConfigured,
    session?.access_token,
  ]);

  useEffect(() => {
    if (online.matchPhase !== 'waiting_friend' && !urlChallengeTo) {
      pendingChallengeRef.current = null;
      autoChallengeCreatedRef.current = null;
      setActiveChallengeTargetName(null);
    }
  }, [online.matchPhase, urlChallengeTo]);

  // Keep ?room=CODE in sync while waiting in invite room, clear only for authenticated lobby return
  useEffect(() => {
    if (isTournamentUrlMode) return;
    if (online.matchPhase === 'waiting_friend' && online.roomId) {
      if (searchParams.get('room') !== online.roomId) {
        setSearchParams({room: online.roomId}, {replace: true});
      }
    } else if (
      isAuthenticated &&
      online.matchPhase === 'lobby' &&
      searchParams.has('room')
    ) {
      setSearchParams({}, {replace: true});
    }
  }, [
    isTournamentUrlMode,
    isAuthenticated,
    online.matchPhase,
    online.roomId,
    searchParams,
    setSearchParams,
  ]);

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

  const handleStartBotMatch = () => {
    let timeControl: TimeControlConfig = selectedPreset;
    if (useCustom) {
      const custom = createCustomTimeControl(customMinutes, customIncrement);
      if (!custom.ok) {
        setCustomError(custom.error);
        return;
      }
      timeControl = custom.config;
    }
    setDropdownOpen(false);
    bot.startBotMatch({
      difficultyId: botDifficultyId,
      timeControl,
      preferredColor,
      humanPlayerName: isAuthenticated
        ? profile?.displayName || profile?.username || 'Вы'
        : 'Вы',
      humanAvatarUrl: isAuthenticated ? profile?.avatarUrl : undefined,
    });
  };

  const activeGame =
    activeSessionKind === 'bot' ? bot.game : online.game;
  const activeDisplayedFen = activeGame
    ? activeSessionKind === 'bot'
      ? bot.displayedFen
      : online.displayedFen
    : STANDARD_INITIAL_FEN;
  const activeDisplayedLastMove = activeGame
    ? activeSessionKind === 'bot'
      ? bot.displayedLastMove
      : online.displayedLastMove
    : null;
  const activeLiveClock =
    activeSessionKind === 'bot' ? bot.liveClock : online.liveClock;
  const activePly =
    activeSessionKind === 'bot' ? bot.activePly : online.activePly;
  const activeIsViewingHistory =
    activeSessionKind === 'bot'
      ? bot.isViewingHistory
      : online.isViewingHistory;
  const activeSetViewPly =
    activeSessionKind === 'bot' ? bot.setViewPly : online.setViewPly;
  const activeSoundEnabled =
    activeSessionKind === 'bot' ? bot.soundEnabled : online.soundEnabled;
  const activeSetSoundEnabled =
    activeSessionKind === 'bot' ? bot.setSoundEnabled : online.setSoundEnabled;
  const activeErrorMessage =
    activeSessionKind === 'bot' ? bot.errorMessage : online.errorMessage;
  const clearActiveError =
    activeSessionKind === 'bot' ? bot.clearError : online.clearError;

  const submitTournamentMatchResult = useCallback(
    async (forceRetry = false) => {
      if (online.isSpectating) return;
      const ctx = online.tournamentContext;
      const finishedGame = online.game;
      if (
        online.matchPhase !== 'finished' ||
        !ctx ||
        !finishedGame ||
        !isTerminalStatus(finishedGame.status) ||
        finishedGame.winner === null
      ) {
        return;
      }

      if (
        ctx.format === 'single_elimination' &&
        finishedGame.winner === 'draw'
      ) {
        setTournamentRecordStatus('tiebreak_required');
        setTournamentRecordError(null);
        return;
      }

      const submissionKey = `${ctx.tournamentId}:${ctx.matchId}:${finishedGame.id}:${finishedGame.createdAt}`;
      if (!forceRetry && recordedTournamentKeysRef.current.has(submissionKey)) {
        return;
      }
      recordedTournamentKeysRef.current.add(submissionKey);

      let result: Exclude<TournamentMatchResult, 'bye'>;
      if (finishedGame.winner === 'draw') {
        result = 'draw';
      } else {
        const winnerPlayerId =
          finishedGame.winner === 'w'
            ? finishedGame.white.id
            : finishedGame.black.id;
        result =
          winnerPlayerId === ctx.expectedWhiteId ? 'white_win' : 'black_win';
      }

      const analysisSession = createAnalysisFromLocalGame(finishedGame);
      analysisSession.metadata.event = `${ctx.tournamentName} — ${ctx.roundName}`;
      analysisSession.metadata.sourceLabel = `Турнирная партия (${ctx.tournamentName})`;
      analysisSession.headers.Event = analysisSession.metadata.event;
      const pgn = exportAnalysisToPgn(analysisSession, {line: 'mainline'});

      setTournamentRecordStatus('saving');
      setTournamentRecordError(null);

      if (isConfigured && supabase) {
        const res = await recordSharedTournamentMatchResult(supabase, {
          tournamentId: ctx.tournamentId,
          matchId: ctx.matchId,
          result,
          pgn,
          allowAdminUpdateFallback: isAdmin,
        });
        if (!res.ok) {
          setTournamentRecordStatus('error');
          setTournamentRecordError(res.error);
          return;
        }
        setLoadedTournament(res.data);
        setTournamentRecordStatus('saved');
        window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
        return;
      }

      const scopeKey = user ? `user:${user.id}` : 'guest';
      const localList = loadTournaments(undefined, scopeKey);
      const target = localList.find((item) => item.id === ctx.tournamentId);
      if (!target) {
        setTournamentRecordStatus('error');
        setTournamentRecordError('Локальный турнир не найден для записи результата.');
        return;
      }
      const existingMatch = target.rounds
        .flatMap((r) => r.matches)
        .find((m) => m.id === ctx.matchId);
      if (existingMatch && existingMatch.result === result) {
        setLoadedTournament(target);
        setTournamentRecordStatus('saved');
        return;
      }
      const applied = recordMatchResult(target, ctx.matchId, result, pgn);
      if (!applied.ok) {
        setTournamentRecordStatus('error');
        setTournamentRecordError(applied.error);
        return;
      }
      const nextList = localList.map((item) =>
        item.id === applied.tournament.id ? applied.tournament : item
      );
      if (!saveTournaments(nextList, Date.now(), undefined, scopeKey)) {
        setTournamentRecordStatus('error');
        setTournamentRecordError('Не удалось сохранить результат в локальное хранилище.');
        return;
      }
      setLoadedTournament(applied.tournament);
      setTournamentRecordStatus('saved');
      window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
    },
    [
      online.matchPhase,
      online.tournamentContext,
      online.game,
      isConfigured,
      isAdmin,
      user,
    ]
  );

  useEffect(() => {
    if (
      !online.isSpectating &&
      online.matchPhase === 'finished' &&
      online.tournamentContext &&
      online.game &&
      isTerminalStatus(online.game.status)
    ) {
      void submitTournamentMatchResult(false);
    } else {
      setTournamentRecordStatus('idle');
      setTournamentRecordError(null);
    }
  }, [
    online.isSpectating,
    online.matchPhase,
    online.tournamentContext,
    online.game,
    submitTournamentMatchResult,
  ]);

  const handleAnalyzeGame = () => {
    if (!activeGame) return;
    const scopeKey =
      authStatus === 'authenticated' && user ? `user:${user.id}` : 'guest';
    const session = createAnalysisFromLocalGame(activeGame);
    const isBot = activeGame.mode === 'bot';
    const tournamentCtx = online.tournamentContext;
    session.metadata.event = isBot
      ? `Партия против ${bot.difficulty.label} (Stockfish)`
      : tournamentCtx
        ? `${tournamentCtx.tournamentName} — ${tournamentCtx.roundName}`
        : 'Онлайн-партия Chessium';
    session.metadata.sourceLabel = isBot
      ? 'Игра против бота (/play)'
      : tournamentCtx
        ? `Турнирная партия (${tournamentCtx.tournamentName})`
        : 'Онлайн-игра (/play)';
    session.headers.Event = session.metadata.event;
    saveLastAnalysisSession(session, scopeKey);
    const playerSide =
      activeSessionKind === 'bot'
        ? bot.humanColor
        : online.myColor ?? online.orientation;
    setResultModalOpen(false);
    navigate(`/analysis?source=last&auto=1&side=${playerSide}`);
  };

  const handleLeaveToLobby = useCallback(() => {
    setResultModalOpen(false);
    setConfirmResign(false);
    if (activeSessionKind === 'bot') {
      bot.leaveToLobby();
    } else {
      online.leaveRoom();
    }
    if (
      searchParams.has('spectate') ||
      searchParams.has('watchUser') ||
      searchParams.has('spectateTournament') ||
      searchParams.has('match') ||
      searchParams.has('room') ||
      searchParams.has('challengeTo')
    ) {
      setSearchParams({}, {replace: true});
    }
  }, [activeSessionKind, bot, online, searchParams, setSearchParams]);

  const handleReturnToTournament = useCallback(() => {
    const targetId =
      online.tournamentContext?.tournamentId ?? urlTournamentId ?? urlSpectateTournament;
    setResultModalOpen(false);
    setConfirmResign(false);
    online.leaveRoom();
    if (targetId) {
      navigate(`/tournaments?id=${encodeURIComponent(targetId)}`);
    } else {
      navigate('/tournaments');
    }
  }, [online, urlTournamentId, urlSpectateTournament, navigate]);

  const isInRoom =
    activeSessionKind === 'bot'
      ? Boolean(bot.game && isBotMatchActive)
      : Boolean(online.game) &&
        (online.matchPhase === 'playing' ||
          online.matchPhase === 'finished' ||
          online.matchPhase === 'waiting_friend');

  const boardOrientation = isInRoom
    ? activeSessionKind === 'bot'
      ? bot.orientation
      : online.orientation
    : previewOrientation;
  const topColor = boardOrientation === 'w' ? 'b' : 'w';
  const bottomColor = boardOrientation;

  const materialBalance = useMemo(
    () => (activeGame ? computeMaterialBalance(activeDisplayedFen) : null),
    [activeGame, activeDisplayedFen]
  );

  const liveOpening = useMemo(
    () => (activeGame ? detectOpeningFromMoves(activeGame.moves) : null),
    [activeGame]
  );

  const isLivePlayable =
    activeSessionKind === 'bot'
      ? Boolean(bot.game && bot.matchPhase === 'playing' && !bot.isViewingHistory)
      : Boolean(
          isAuthenticated &&
            !online.isSpectating &&
            online.game &&
            online.matchPhase === 'playing' &&
            !online.isViewingHistory &&
            online.myColor
        );

  const isBoardInteractive =
    activeSessionKind === 'bot'
      ? Boolean(isLivePlayable && !bot.isBotThinking && bot.game?.turn === bot.humanColor)
      : Boolean(isLivePlayable && online.game?.turn === online.myColor);

  const allowPremove =
    activeSessionKind === 'bot'
      ? Boolean(isLivePlayable && bot.game && bot.game.turn !== bot.humanColor)
      : Boolean(isLivePlayable && online.game && online.game.turn !== online.myColor);

  const activeQueuedPremove =
    activeSessionKind === 'bot' ? bot.queuedPremove : online.queuedPremove;
  const activeSetQueuedPremove =
    activeSessionKind === 'bot' ? bot.setQueuedPremove : online.setQueuedPremove;

  const connectionBadge = useMemo(() => {
    if (activeSessionKind === 'bot') {
      return {
        variant: 'info' as const,
        label: `Stockfish · ${selectedBotDifficulty.rating}`,
      };
    }
    if (online.isSpectating) {
      return {
        variant: 'info' as const,
        label: `Зрителей: ${online.spectatorCount}`,
      };
    }
    if (spectateTarget && !isAuthenticated) {
      return online.connectionStatus === 'connected'
        ? {variant: 'info' as const, label: 'Трансляция'}
        : {variant: 'warning' as const, label: 'Подключение...'};
    }
    if (authStatus !== 'authenticated') {
      return {
        variant: 'default' as const,
        label: 'Нужен вход',
      };
    }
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
  }, [
    activeSessionKind,
    online.isSpectating,
    online.spectatorCount,
    spectateTarget,
    isAuthenticated,
    authStatus,
    selectedBotDifficulty.rating,
    online.connectionStatus,
    online.lobbyStats.onlinePlayers,
  ]);

  const selfPreviewName = isAuthenticated
    ? profile?.displayName || profile?.username || 'Игрок'
    : activeSessionKind === 'bot'
      ? 'Вы'
      : 'Гостевой режим (вход не выполнен)';
  const opponentPreviewName =
    activeSessionKind === 'bot'
      ? `Stockfish · ${selectedBotDifficulty.label}`
      : 'Соперник (онлайн)';
  const previewTopName =
    previewOrientation === 'w' ? opponentPreviewName : selfPreviewName;
  const previewBottomName =
    previewOrientation === 'w' ? selfPreviewName : opponentPreviewName;

  const myColor =
    activeSessionKind === 'bot' ? bot.humanColor : online.myColor;
  const opponentRequestedDraw =
    activeSessionKind === 'online' &&
    Boolean(online.drawOfferBy) &&
    Boolean(online.myColor) &&
    online.drawOfferBy !== online.myColor;
  const myDrawOfferSent =
    activeSessionKind === 'online' &&
    Boolean(online.drawOfferBy) &&
    Boolean(online.myColor) &&
    online.drawOfferBy === online.myColor;
  const myRematchSent = Boolean(
    activeSessionKind === 'online' && online.myColor && online.rematchBy[online.myColor]
  );
  const opponentRematchSent = Boolean(
    activeSessionKind === 'online' &&
      online.myColor &&
      online.rematchBy[online.myColor === 'w' ? 'b' : 'w']
  );

  const showPlayingScreen =
    activeSessionKind === 'bot'
      ? Boolean(bot.game && isBotMatchActive)
      : Boolean(
          (isAuthenticated || online.isSpectating) &&
            online.game &&
            (online.matchPhase === 'playing' || online.matchPhase === 'finished')
        );
  const activeTimeControlBadge = activeGame
    ? `${activeGame.timeControl.displayTime} · ${
        activeGame.timeControl.category === 'classical'
          ? 'Rapid'
          : activeGame.timeControl.label
      }`
    : undefined;

  const activeTournamentCtx =
    activeSessionKind === 'online' ? online.tournamentContext : null;
  const canRequestMatchRematch =
    activeSessionKind === 'bot'
      ? true
      : online.isSpectating
        ? false
        : activeTournamentCtx
          ? Boolean(
              activeTournamentCtx.format === 'single_elimination' &&
                activeGame?.winner === 'draw' &&
                online.opponentConnected
            )
          : online.opponentConnected;

  const activeRatingOutcome =
    activeSessionKind === 'bot'
      ? ({
          status: 'unrated',
          reason: 'not_configured',
          message: 'Тренировочная партия против бота — рейтинг не изменяется',
        } as const)
      : online.isSpectating
        ? ({status: 'idle'} as const)
        : online.ratingOutcome;

  return (
    <div className="w-full space-y-2.5 sm:space-y-3 pb-4 lg:pb-0">
      <h1 className="sr-only">Играть в шахматы — Chessium</h1>

      <div className="max-w-[1160px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-3 sm:gap-4 xl:gap-5">
        {/* Left: Board + Player Clocks + Utility Rail (hidden on mobile before match starts) */}
        <section
          aria-label="Шахматная доска"
          className={`${
            showPlayingScreen ? 'flex order-1' : 'hidden lg:flex order-2 lg:order-1'
          } items-stretch justify-center gap-2 lg:gap-2.5 min-w-0 lg:flex-1`}
        >
          <div className={`w-full ${getBoardMaxWidthClass(uiPrefs.boardSize, 'play')} min-w-0 flex flex-col gap-1.5 sm:gap-2`}>
            {/* Mobile-only inline connection notice when playing online */}
            {showPlayingScreen &&
              activeSessionKind === 'online' &&
              (online.connectionStatus !== 'connected' ||
                (!online.isSpectating &&
                  online.matchPhase === 'playing' &&
                  !online.opponentConnected)) && (
                <div
                  role="status"
                  className="lg:hidden px-3 py-1.5 rounded-subcard bg-warning/10 border border-warning/35 flex items-center gap-2 text-[12px] font-medium text-gold"
                >
                  <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {online.connectionStatus !== 'connected'
                      ? 'Восстановление соединения с сервером...'
                      : 'Соперник временно отключился'}
                  </span>
                </div>
              )}

            {/* Mobile-only inline alerts when playing (error / draw offer) */}
            {showPlayingScreen && activeErrorMessage && (
              <div
                role="alert"
                className="lg:hidden px-3 py-2 rounded-subcard bg-danger/15 border border-danger/40 flex items-center justify-between gap-2 text-[12.5px] text-[#f4a4a4]"
              >
                <span>{activeErrorMessage}</span>
                <button
                  type="button"
                  onClick={clearActiveError}
                  aria-label="Скрыть ошибку"
                  className="p-1 rounded hover:bg-white/10 text-[#f4a4a4] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {showPlayingScreen &&
              activeSessionKind === 'online' &&
              online.matchPhase === 'playing' &&
              opponentRequestedDraw && (
                <div className="lg:hidden p-2.5 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-between gap-2">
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

            {/* Top Player Bar */}
            {activeGame ? (
              <PlayerClockBar
                player={topColor === 'w' ? activeGame.white : activeGame.black}
                remainingMs={
                  topColor === 'w' ? activeLiveClock.whiteMs : activeLiveClock.blackMs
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
                isConnected={
                  activeSessionKind === 'bot'
                    ? true
                    : online.isSpectating
                      ? topColor === 'w'
                        ? online.whiteConnected
                        : online.blackConnected
                      : topColor === myColor
                        ? online.connectionStatus === 'connected'
                        : online.opponentConnected
                }
                timeControlLabel={activeTimeControlBadge}
                capturedPieces={
                  materialBalance
                    ? topColor === 'w'
                      ? materialBalance.capturedByWhite
                      : materialBalance.capturedByBlack
                    : undefined
                }
                capturedColor={topColor === 'w' ? 'b' : 'w'}
                materialAdvantage={
                  materialBalance
                    ? topColor === 'w'
                      ? materialBalance.whiteAdvantage
                      : materialBalance.blackAdvantage
                    : 0
                }
              />
            ) : (
              <div className="h-[40px] sm:h-[48px] px-2.5 sm:px-3 rounded-[10px] bg-surface border border-border-subtle flex items-center justify-between gap-2">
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
                fen={activeDisplayedFen}
                orientation={boardOrientation}
                mode="play"
                disabled={!isBoardInteractive && !allowPremove}
                allowedColor={myColor}
                allowPremove={allowPremove}
                queuedPremove={activeQueuedPremove}
                onPremoveChange={activeSetQueuedPremove}
                lastMove={activeDisplayedLastMove}
                boardTheme={settings.boardTheme}
                showLegalMoves={settings.showLegalMoves}
                showCoordinates={uiPrefs.showCoordinates}
                confirmMove={settings.confirmMove}
                onMove={activeSessionKind === 'bot' ? bot.makeMove : online.makeMove}
                ariaLabel={
                  activeSessionKind === 'bot'
                    ? 'Шахматная доска партии против бота'
                    : online.isSpectating
                      ? 'Шахматная доска прямой трансляции'
                      : 'Шахматная доска онлайн-партии'
                }
              />
            </div>

            {activeQueuedPremove && allowPremove && (
              <div className="px-3 py-1.5 rounded-subcard bg-[#4d9ae6]/12 border border-[#4d9ae6]/40 flex items-center justify-between gap-2 text-[12px] text-[#9acbff]">
                <span className="truncate font-medium">
                  Предход готов: {activeQueuedPremove.from.toUpperCase()} →{' '}
                  {activeQueuedPremove.to.toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => activeSetQueuedPremove(null)}
                  className="text-[11.5px] font-semibold text-[#cfe6ff] hover:underline shrink-0 cursor-pointer"
                >
                  Отменить
                </button>
              </div>
            )}

            {/* Bottom Player Bar */}
            {activeGame ? (
              <PlayerClockBar
                player={bottomColor === 'w' ? activeGame.white : activeGame.black}
                remainingMs={
                  bottomColor === 'w' ? activeLiveClock.whiteMs : activeLiveClock.blackMs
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
                isConnected={
                  activeSessionKind === 'bot'
                    ? true
                    : online.isSpectating
                      ? bottomColor === 'w'
                        ? online.whiteConnected
                        : online.blackConnected
                      : bottomColor === myColor
                        ? online.connectionStatus === 'connected'
                        : online.opponentConnected
                }
                capturedPieces={
                  materialBalance
                    ? bottomColor === 'w'
                      ? materialBalance.capturedByWhite
                      : materialBalance.capturedByBlack
                    : undefined
                }
                capturedColor={bottomColor === 'w' ? 'b' : 'w'}
                materialAdvantage={
                  materialBalance
                    ? bottomColor === 'w'
                      ? materialBalance.whiteAdvantage
                      : materialBalance.blackAdvantage
                    : 0
                }
              />
            ) : (
              <div className="h-[40px] sm:h-[48px] px-2.5 sm:px-3 rounded-[10px] bg-surface border border-border-subtle flex items-center justify-between gap-2">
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

            {/* Mobile 5-button in-game dock */}
            {showPlayingScreen && activeGame && (
              <div className="lg:hidden space-y-2 pt-0.5">
                <div className="grid grid-cols-5 gap-1.5 p-1.5 rounded-[10px] bg-surface border border-border-subtle">
                  <button
                    type="button"
                    onClick={() => activeSetViewPly(Math.max(0, activePly - 1))}
                    disabled={activePly === 0}
                    title="Предыдущий ход"
                    aria-label="Предыдущий ход"
                    className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                  >
                    <ChevronLeft className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(activeGame.moves.length, activePly + 1);
                      activeSetViewPly(next >= activeGame.moves.length ? null : next);
                    }}
                    disabled={!activeIsViewingHistory}
                    title="Следующий ход"
                    aria-label="Следующий ход"
                    className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                  >
                    <ChevronRight className="w-[18px] h-[18px]" strokeWidth={1.9} />
                  </button>

                  {activeSessionKind === 'bot' ? (
                    bot.matchPhase === 'playing' ? (
                      <button
                        type="button"
                        onClick={bot.undoLastMove}
                        disabled={!bot.canUndo}
                        title="Отменить ход"
                        aria-label="Отменить ход"
                        className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                      >
                        <RotateCcw className="w-[17px] h-[17px]" strokeWidth={1.9} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAnalyzeGame}
                        disabled={activeGame.moves.length === 0}
                        title="Разобрать партию"
                        aria-label="Разобрать партию"
                        className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-accent-text disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                      >
                        <Microscope className="w-[17px] h-[17px]" strokeWidth={1.85} />
                      </button>
                    )
                  ) : online.isSpectating ? (
                    online.matchPhase === 'playing' ? (
                      <button
                        type="button"
                        onClick={online.flipBoard}
                        title="Перевернуть доску"
                        aria-label="Перевернуть доску"
                        className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring"
                      >
                        <FlipBoardIcon className="w-[18px] h-[18px]" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAnalyzeGame}
                        disabled={activeGame.moves.length === 0}
                        title="Разобрать партию"
                        aria-label="Разобрать партию"
                        className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-accent-text disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                      >
                        <Microscope className="w-[17px] h-[17px]" strokeWidth={1.85} />
                      </button>
                    )
                  ) : online.matchPhase === 'playing' ? (
                    <button
                      type="button"
                      onClick={online.offerDraw}
                      disabled={
                        activeGame.moves.length === 0 || online.drawOfferBy !== null
                      }
                      title="Предложить ничью"
                      aria-label="Предложить ничью"
                      className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                    >
                      <DrawHandshakeIcon className="w-[18px] h-[18px]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAnalyzeGame}
                      disabled={activeGame.moves.length === 0}
                      title="Разобрать партию"
                      aria-label="Разобрать партию"
                      className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-accent-text disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer focus-ring"
                    >
                      <Microscope className="w-[17px] h-[17px]" strokeWidth={1.85} />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-expanded={mobileBoardMenuOpen}
                    onClick={() => setMobileBoardMenuOpen((prev) => !prev)}
                    title="Доска и звук"
                    aria-label="Доска и звук"
                    className={`h-[38px] rounded-control border flex items-center justify-center transition-colors cursor-pointer focus-ring ${
                      mobileBoardMenuOpen
                        ? 'bg-accent-surface border-border-accent text-accent-text'
                        : 'bg-elevated hover:bg-[#222630] border-border-subtle text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <Settings className="w-[17px] h-[17px]" strokeWidth={1.85} />
                  </button>

                  {online.isSpectating ? (
                    <button
                      type="button"
                      onClick={
                        activeTournamentCtx || urlSpectateTournament
                          ? handleReturnToTournament
                          : handleLeaveToLobby
                      }
                      title={
                        activeTournamentCtx || urlSpectateTournament
                          ? 'Вернуться в турнир'
                          : 'Выйти из трансляции'
                      }
                      aria-label={
                        activeTournamentCtx || urlSpectateTournament
                          ? 'Вернуться в турнир'
                          : 'Выйти из трансляции'
                      }
                      className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring"
                    >
                      <ArrowLeft className="w-[17px] h-[17px]" strokeWidth={1.9} />
                    </button>
                  ) : (activeSessionKind === 'bot' ? bot.matchPhase : online.matchPhase) ===
                    'playing' ? (
                    <button
                      type="button"
                      aria-expanded={confirmResign}
                      onClick={() => setConfirmResign((prev) => !prev)}
                      title="Сдаться"
                      aria-label="Сдаться"
                      className={`h-[38px] rounded-control border flex items-center justify-center transition-colors cursor-pointer focus-ring ${
                        confirmResign
                          ? 'bg-danger border-danger text-white'
                          : 'bg-elevated hover:bg-[#222630] border-border-subtle text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <ResignFlagIcon className="w-[17px] h-[17px]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLeaveToLobby}
                      title="Вернуться в лобби"
                      aria-label="Вернуться в лобби"
                      className="h-[38px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring"
                    >
                      <RefreshCw className="w-[17px] h-[17px]" strokeWidth={1.85} />
                    </button>
                  )}
                </div>

                {mobileBoardMenuOpen && (
                  <div className="grid grid-cols-3 gap-1.5 p-2 rounded-[10px] bg-surface border border-border-subtle">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label="Перевернуть доску"
                      className="px-1.5 text-[11.5px]"
                      onClick={() => {
                        if (activeSessionKind === 'bot') {
                          bot.flipBoard();
                        } else {
                          online.flipBoard();
                        }
                        setMobileBoardMenuOpen(false);
                      }}
                      leftIcon={<FlipBoardIcon className="w-4 h-4 shrink-0" />}
                    >
                      Поворот
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={activeSoundEnabled ? 'Выключить звук' : 'Включить звук'}
                      className="px-1.5 text-[11.5px]"
                      onClick={() => activeSetSoundEnabled((prev) => !prev)}
                      leftIcon={
                        activeSoundEnabled ? (
                          <SoundOnIcon className="w-4 h-4 shrink-0" />
                        ) : (
                          <SoundOffIcon className="w-4 h-4 shrink-0" />
                        )
                      }
                    >
                      {activeSoundEnabled ? 'Звук' : 'Тихо'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="px-1.5 text-[11.5px]"
                      onClick={() => {
                        setMobileBoardMenuOpen(false);
                        document
                          .getElementById('mobile-match-panel')
                          ?.scrollIntoView({behavior: 'smooth', block: 'start'});
                      }}
                    >
                      Ходы ({activeGame.moves.length})
                    </Button>
                  </div>
                )}

                {(activeSessionKind === 'bot' ? bot.matchPhase : online.matchPhase) ===
                  'finished' && (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={activeGame.moves.length === 0}
                      onClick={handleAnalyzeGame}
                      leftIcon={<Microscope className="w-3.5 h-3.5 shrink-0" />}
                    >
                      Разобрать партию
                    </Button>
                    {activeSessionKind === 'bot' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={bot.rematch}
                        leftIcon={<RefreshCw className="w-3.5 h-3.5 shrink-0" />}
                      >
                        Реванш
                      </Button>
                    ) : canRequestMatchRematch ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={myRematchSent}
                        onClick={online.requestRematch}
                        leftIcon={<RefreshCw className="w-3.5 h-3.5 shrink-0" />}
                      >
                        {activeTournamentCtx
                          ? myRematchSent
                            ? 'Ждём...'
                            : opponentRematchSent
                              ? 'Принять переигровку'
                              : 'Переигровка'
                          : myRematchSent
                            ? 'Ждём...'
                            : opponentRematchSent
                              ? 'Принять реванш'
                              : 'Реванш'}
                      </Button>
                    ) : activeTournamentCtx || urlSpectateTournament ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleReturnToTournament}
                        leftIcon={<Trophy className="w-3.5 h-3.5 shrink-0" />}
                      >
                        В турнир
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleLeaveToLobby}
                      >
                        В лобби
                      </Button>
                    )}
                  </div>
                )}

                {!online.isSpectating &&
                  (activeSessionKind === 'bot' ? bot.matchPhase : online.matchPhase) ===
                    'playing' &&
                  confirmResign && (
                    <div className="flex items-center justify-between gap-2 rounded-[10px] bg-elevated border border-danger/45 px-3 py-2">
                      <span className="text-[12.5px] font-medium text-[#f4a4a4]">
                        Сдаться в этой партии?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setConfirmResign(false);
                            if (activeSessionKind === 'bot') {
                              bot.resign();
                            } else {
                              online.resign();
                            }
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
                  )}
              </div>
            )}
          </div>

          {/* Desktop Utility Rail */}
          <div className="hidden lg:flex flex-col items-center gap-1.5 pt-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isInRoom) {
                  if (activeSessionKind === 'bot') {
                    bot.flipBoard();
                  } else {
                    online.flipBoard();
                  }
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
              onClick={() => activeSetSoundEnabled((prev) => !prev)}
              title={activeSoundEnabled ? 'Выключить звук' : 'Включить звук'}
              aria-label={activeSoundEnabled ? 'Выключить звук' : 'Включить звук'}
              className="w-8 h-8 rounded-control bg-surface border border-border-subtle hover:bg-elevated text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target"
            >
              <span aria-hidden="true" className="inline-flex">
                {activeSoundEnabled ? (
                  <SoundOnIcon className="w-[18px] h-[18px]" />
                ) : (
                  <SoundOffIcon className="w-[18px] h-[18px]" />
                )}
              </span>
            </button>
          </div>
        </section>

        {/* Right: Match Panel */}
        <aside
          id="mobile-match-panel"
          aria-label="Панель партии"
          className={`${
            showPlayingScreen
              ? 'order-2 w-full'
              : 'order-1 lg:order-2 w-full max-w-[460px] mx-auto lg:mx-0'
          } lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden`}
        >
          {/* Panel Header */}
          <div
            className={`${
              showPlayingScreen ? 'hidden lg:flex' : 'flex'
            } px-3.5 sm:px-4 py-3 sm:py-3.5 border-b border-border-divider bg-sidebar/60 items-center justify-between gap-2 shrink-0`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {activeSessionKind === 'bot' ? (
                <Bot
                  className="w-4 h-4 text-accent-text shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              ) : online.isSpectating || spectateTarget ? (
                <Eye
                  className="w-4 h-4 text-accent-text shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              ) : (
                <Globe
                  className="w-4 h-4 text-accent-text shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <h2 className="text-[15px] font-semibold text-text-primary truncate">
                {activeGame &&
                (activeSessionKind === 'bot' || online.matchPhase !== 'waiting_friend')
                  ? online.isSpectating
                    ? `Трансляция · ${activeGame.timeControl.displayTime}`
                    : `Партия · ${activeGame.timeControl.displayTime}`
                  : activeSessionKind === 'bot'
                    ? 'Игра против бота'
                    : spectateTarget
                      ? 'Прямая трансляция'
                      : 'Онлайн-игра'}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {showPlayingScreen && (
                <div className="flex sm:hidden items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (isInRoom) {
                        if (activeSessionKind === 'bot') {
                          bot.flipBoard();
                        } else {
                          online.flipBoard();
                        }
                      } else {
                        setPreviewOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
                      }
                    }}
                    title="Перевернуть доску"
                    aria-label="Перевернуть доску"
                    className="w-7 h-7 rounded-control bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target"
                  >
                    <span aria-hidden="true" className="inline-flex">
                      <FlipBoardIcon className="w-[16px] h-[16px]" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => activeSetSoundEnabled((prev) => !prev)}
                    title={activeSoundEnabled ? 'Выключить звук' : 'Включить звук'}
                    aria-label={activeSoundEnabled ? 'Выключить звук' : 'Включить звук'}
                    className="w-7 h-7 rounded-control bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target"
                  >
                    <span aria-hidden="true" className="inline-flex">
                      {activeSoundEnabled ? (
                        <SoundOnIcon className="w-[16px] h-[16px]" />
                      ) : (
                        <SoundOffIcon className="w-[16px] h-[16px]" />
                      )}
                    </span>
                  </button>
                </div>
              )}
              <Badge variant={connectionBadge.variant} size="sm">
                {connectionBadge.label}
              </Badge>
            </div>
          </div>

          {/* Opponent Mode Switcher in Lobby */}
          {online.matchPhase === 'lobby' &&
            bot.matchPhase === 'lobby' &&
            !isTournamentUrlMode &&
            !spectateTarget && (
            <div className="px-3.5 pt-3 shrink-0">
              <div
                role="tablist"
                aria-label="Режим соперника"
                className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-sidebar border border-border-subtle"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={playOpponentMode === 'online'}
                  onClick={() => setPlayOpponentMode('online')}
                  className={`h-8 px-2.5 rounded-[7px] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-ring ${
                    playOpponentMode === 'online'
                      ? 'bg-elevated text-text-primary border border-border-strong shadow-xs'
                      : 'text-text-secondary hover:text-text-primary border border-transparent'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.8} />
                  <span>Онлайн</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={playOpponentMode === 'bot'}
                  onClick={() => setPlayOpponentMode('bot')}
                  className={`h-8 px-2.5 rounded-[7px] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-ring ${
                    playOpponentMode === 'bot'
                      ? 'bg-elevated text-text-primary border border-border-strong shadow-xs'
                      : 'text-text-secondary hover:text-text-primary border border-transparent'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.8} />
                  <span>Против бота</span>
                </button>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {activeErrorMessage && (
            <div
              role="alert"
              className="mx-3 mt-3 px-3 py-2 rounded-subcard bg-danger/15 border border-danger/40 flex items-center justify-between gap-2 text-[12.5px] text-[#f4a4a4] shrink-0"
            >
              <span>{activeErrorMessage}</span>
              <button
                type="button"
                onClick={clearActiveError}
                aria-label="Скрыть ошибку"
                className="p-1 rounded hover:bg-white/10 text-[#f4a4a4] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* PHASE: LOBBY (SPECTATOR CONNECTING) */}
          {activeSessionKind === 'online' &&
            online.matchPhase === 'lobby' &&
            Boolean(spectateTarget) && (
              <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-6">
                  {online.connectionStatus === 'disconnected' ? (
                    <>
                      <WifiOff className="w-7 h-7 text-[#f08b8b]" strokeWidth={1.75} />
                      <p className="text-[13px] text-text-secondary max-w-[28ch]">
                        Не удалось подключиться к серверу трансляций.
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={online.reconnect}
                        leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                      >
                        Повторить подключение
                      </Button>
                    </>
                  ) : online.errorMessage ? (
                    <>
                      <AlertCircle className="w-7 h-7 text-[#f08b8b]" strokeWidth={1.75} />
                      <p className="text-[13px] text-text-secondary max-w-[30ch]">
                        {online.errorMessage}
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={online.refreshActiveGames}
                        leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                      >
                        Обновить список
                      </Button>
                    </>
                  ) : (
                    <>
                      <Loader2 className="w-6 h-6 text-accent-text animate-spin" />
                      <p className="text-[13px] text-text-secondary">
                        Подключение к прямой трансляции партии...
                      </p>
                    </>
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  onClick={
                    urlSpectateTournament
                      ? handleReturnToTournament
                      : handleLeaveToLobby
                  }
                  leftIcon={<ArrowLeft className="w-4 h-4" />}
                >
                  {urlSpectateTournament ? 'Вернуться в турнир' : 'Вернуться в лобби'}
                </Button>
              </div>
            )}

          {/* PHASE: LOBBY (ONLINE - LOADING AUTH) */}
          {activeSessionKind === 'online' &&
            online.matchPhase === 'lobby' &&
            !spectateTarget &&
            authStatus === 'loading' && (
            <div className="flex-1 p-5 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-6 h-6 text-accent-text animate-spin" />
              <p className="text-[13px] text-text-secondary">
                Проверка авторизации...
              </p>
            </div>
          )}

          {/* PHASE: LOBBY (TOURNAMENT LAUNCH / LOADING / VALIDATION) */}
          {activeSessionKind === 'online' &&
            online.matchPhase === 'lobby' &&
            isTournamentUrlMode &&
            authStatus !== 'loading' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col justify-between gap-4">
                {!isAuthenticated ? (
                  <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 sm:p-5 text-center space-y-3.5">
                    <div className="w-11 h-11 mx-auto rounded-full bg-accent-surface border border-border-accent flex items-center justify-center">
                      <Lock className="w-5 h-5 text-accent-text" strokeWidth={1.9} />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-[16px] font-semibold text-text-primary">
                        Войдите, чтобы сыграть турнирный матч
                      </h3>
                      <p className="text-[12.5px] text-text-secondary leading-relaxed">
                        Для участия в турнирной партии необходима авторизация в аккаунте.
                      </p>
                    </div>
                    <div className="space-y-2 pt-1">
                      {isConfigured && (
                        <>
                          <Button
                            variant="primary"
                            size="md"
                            fullWidth
                            onClick={() =>
                              navigate('/login', {state: {from: authRedirectPath}})
                            }
                            leftIcon={<LogIn className="w-4 h-4" strokeWidth={1.75} />}
                          >
                            Войти в аккаунт
                          </Button>
                          <Button
                            variant="secondary"
                            size="md"
                            fullWidth
                            onClick={() =>
                              navigate('/register', {state: {from: authRedirectPath}})
                            }
                            leftIcon={<UserPlus className="w-4 h-4" strokeWidth={1.75} />}
                          >
                            Создать аккаунт
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : tournamentLoadState === 'loading' ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-8">
                    <Loader2 className="w-6 h-6 text-accent-text animate-spin" />
                    <p className="text-[13px] text-text-secondary">
                      Загрузка данных турнирного матча...
                    </p>
                  </div>
                ) : tournamentValidationError ? (
                  <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 space-y-3">
                    <div className="flex items-start gap-2.5 text-[#f08b8b] text-[13px]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{tournamentValidationError}</span>
                    </div>
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      onClick={handleReturnToTournament}
                      leftIcon={<ArrowLeft className="w-4 h-4" />}
                    >
                      Вернуться в турнир
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[12px] text-gold font-semibold">
                        <Trophy className="w-4 h-4 shrink-0" />
                        <span className="truncate">{loadedTournament?.name}</span>
                      </div>
                      <div className="text-[14px] font-semibold text-text-primary">
                        {targetTournamentEntry?.roundName} · Контроль{' '}
                        {loadedTournament?.timeControl.displayTime}
                      </div>
                      <div className="text-[12.5px] text-text-secondary">
                        {tournamentLaunch?.expectedWhiteName} (Б) —{' '}
                        {tournamentLaunch?.expectedBlackName} (Ч)
                      </div>
                    </div>

                    {online.connectionStatus === 'disconnected' ? (
                      <div className="rounded-subcard bg-danger/10 border border-danger/35 p-3.5 space-y-2.5">
                        <p className="text-[12.5px] text-[#f4a4a4]">
                          Не удалось подключиться к игровому серверу.
                        </p>
                        <Button
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={online.reconnect}
                          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        >
                          Повторить подключение
                        </Button>
                      </div>
                    ) : online.tournamentJoinStatus === 'unsupported' ||
                      online.tournamentJoinStatus === 'stalled' ? (
                      <div className="rounded-subcard bg-warning/10 border border-warning/35 p-3.5 space-y-2.5">
                        <p className="text-[12.5px] text-text-secondary leading-relaxed">
                          {online.tournamentJoinStatus === 'unsupported'
                            ? 'Игровой сервер подключён, но не отвечает на турнирный вход (устаревшая сборка game-server).'
                            : 'Турнирная комната не ответила вовремя. Нажмите «Повторить подключение», чтобы отправить запрос заново.'}
                        </p>
                        <Button
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={online.retryTournamentJoin}
                          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        >
                          Повторить подключение
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-2 py-4 text-[13px] text-text-secondary">
                        <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
                        <span>Подключение к турнирной комнате...</span>
                      </div>
                    )}
                  </div>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  onClick={handleReturnToTournament}
                  leftIcon={<ArrowLeft className="w-4 h-4" />}
                >
                  Вернуться к турниру
                </Button>
              </div>
            )}

          {/* PHASE: LOBBY (ONLINE - UNAUTHENTICATED) */}
          {activeSessionKind === 'online' &&
            online.matchPhase === 'lobby' &&
            !isTournamentUrlMode &&
            !spectateTarget &&
            authStatus !== 'loading' &&
            !isAuthenticated && (
              <>
                <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12px] text-text-secondary tabular-nums">
                      <span>Активных партий: {online.lobbyStats.activeGames}</span>
                      <span>В поиске: {online.lobbyStats.queuedPlayers}</span>
                    </div>

                    <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 sm:p-5 text-center space-y-3.5">
                      <div className="w-11 h-11 mx-auto rounded-full bg-accent-surface border border-border-accent flex items-center justify-center">
                        <Lock className="w-5 h-5 text-accent-text" strokeWidth={1.9} />
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="text-[16px] font-semibold text-text-primary">
                          {urlRoomCode
                            ? `Войдите, чтобы присоединиться к комнате #${urlRoomCode.trim().toUpperCase()}`
                            : 'Онлайн-игра доступна с аккаунтом'}
                        </h3>
                        <p className="text-[12.5px] text-text-secondary leading-relaxed">
                          Войдите в аккаунт для матчей с игроками и рейтинга Elo — или переключитесь на вкладку «Против бота» для бесплатной тренировки без регистрации.
                        </p>
                      </div>

                      <div className="space-y-2 pt-1">
                        {isConfigured ? (
                          <>
                            <Button
                              variant="primary"
                              size="md"
                              fullWidth
                              onClick={() =>
                                navigate('/login', {state: {from: authRedirectPath}})
                              }
                              leftIcon={<LogIn className="w-4 h-4" strokeWidth={1.75} />}
                            >
                              Войти в аккаунт
                            </Button>
                            <Button
                              variant="secondary"
                              size="md"
                              fullWidth
                              onClick={() =>
                                navigate('/register', {state: {from: authRedirectPath}})
                              }
                              leftIcon={<UserPlus className="w-4 h-4" strokeWidth={1.75} />}
                            >
                              Создать аккаунт
                            </Button>
                          </>
                        ) : (
                          <div className="rounded-control bg-elevated border border-border-strong px-3 py-2.5 text-[12px] text-text-muted leading-relaxed">
                            Сервер аккаунтов не настроен в этом окружении.
                          </div>
                        )}
                        <Button
                          variant="subtle"
                          size="md"
                          fullWidth
                          onClick={() => setPlayOpponentMode('bot')}
                          leftIcon={<Bot className="w-4 h-4 text-accent-text" strokeWidth={1.75} />}
                        >
                          Тренироваться против Stockfish
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="hidden lg:grid pt-2 border-t border-border-divider grid-cols-3 gap-1.5">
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
                </div>

                <div className="px-4 py-2.5 bg-sidebar/70 border-t border-border-divider flex items-center justify-between gap-2 text-[11.5px] text-text-muted shrink-0">
                  <span className="truncate">Требуется авторизация для онлайн-режима</span>
                </div>
              </>
            )}

          {((activeSessionKind === 'online' &&
            online.matchPhase === 'lobby' &&
            !isTournamentUrlMode &&
            !spectateTarget &&
            isAuthenticated) ||
            (activeSessionKind === 'bot' && bot.matchPhase === 'lobby')) && (
            <>
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5 sm:space-y-4">
                {activeSessionKind === 'online' ? (
                  <div className="rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12px] text-text-secondary tabular-nums">
                    <span>Активных партий: {online.lobbyStats.activeGames}</span>
                    <span>В поиске: {online.lobbyStats.queuedPlayers}</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[12.5px] font-medium text-text-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <Bot className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Сложность Stockfish</span>
                      </span>
                      <span className="font-mono text-[11.5px] text-accent-text tabular-nums">
                        ~{selectedBotDifficulty.rating} Elo
                      </span>
                    </div>
                    <div className="space-y-1.5" role="radiogroup" aria-label="Уровень сложности бота">
                      {BOT_DIFFICULTY_LEVELS.map((level) => {
                        const selected = level.id === botDifficultyId;
                        return (
                          <button
                            key={level.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setBotDifficultyId(level.id)}
                            className={`w-full px-3 py-2 rounded-subcard border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer focus-ring ${
                              selected
                                ? 'bg-accent-surface border-border-accent'
                                : 'bg-elevated border-border-subtle hover:border-border-strong'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[13px] font-semibold ${
                                    selected ? 'text-accent-text' : 'text-text-primary'
                                  }`}
                                >
                                  {level.label}
                                </span>
                                <span className="text-[11px] text-text-muted truncate">
                                  · {level.description}
                                </span>
                              </div>
                            </div>
                            <span
                              className={`font-mono text-[11.5px] font-semibold tabular-nums shrink-0 ${
                                selected ? 'text-accent-text' : 'text-text-secondary'
                              }`}
                            >
                              {level.rating}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Time Control Selector */}
                <div ref={dropdownRef} className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-text-secondary">
                    <Clock className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Контроль времени</span>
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
                  <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-text-secondary">
                    <Palette className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Предпочтительный цвет</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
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
                          className={`py-2.5 px-2 rounded-subcard border text-[12px] font-medium flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer focus-ring ${
                            selected
                              ? 'bg-accent-surface border-border-accent text-accent-text'
                              : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                          }`}
                        >
                          <span aria-hidden="true" className="inline-flex items-center justify-center h-5">
                            {item.id === 'w' ? (
                              <Crown className="w-[18px] h-[18px] text-[#f2f4f8] fill-[#f2f4f8]/25" strokeWidth={1.75} />
                            ) : item.id === 'b' ? (
                              <Crown className="w-[18px] h-[18px] text-[#9aa2b1] fill-[#111318]" strokeWidth={1.75} />
                            ) : (
                              <Shuffle className="w-[18px] h-[18px]" strokeWidth={1.9} />
                            )}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Primary Match Actions */}
                {activeSessionKind === 'bot' ? (
                  <div className="space-y-2 pt-1">
                    <Button
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={Boolean(customError)}
                      onClick={handleStartBotMatch}
                      leftIcon={<Play className="w-4 h-4" fill="currentColor" strokeWidth={1.5} />}
                    >
                      Начать партию с ботом
                    </Button>
                  </div>
                ) : (
                  <>
                    {online.connectionStatus === 'disconnected' && (
                      <div className="rounded-subcard bg-danger/10 border border-danger/35 px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-[12px] text-[#f4a4a4] leading-snug">
                          Игровой сервер недоступен
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={online.reconnect}
                          leftIcon={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.9} />}
                          className="shrink-0"
                        >
                          Повторить
                        </Button>
                      </div>
                    )}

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

                    {/* Live Games Spectator List */}
                    {online.activeGamesList.length > 0 && (
                      <div className="pt-2 border-t border-border-divider space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-text-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.75} />
                            <span>Живые партии ({online.activeGamesList.length})</span>
                          </span>
                          <button
                            type="button"
                            onClick={online.refreshActiveGames}
                            className="text-[11px] text-accent-text hover:underline cursor-pointer"
                          >
                            Обновить
                          </button>
                        </div>
                        <div className="space-y-1.5 max-h-[168px] overflow-y-auto pr-0.5">
                          {online.activeGamesList.slice(0, 8).map((live) => (
                            <div
                              key={live.roomId}
                              className="rounded-subcard bg-sidebar border border-border-subtle px-2.5 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[12px] font-medium text-text-primary truncate">
                                  {live.white.username}{' '}
                                  <span className="text-text-muted">vs</span>{' '}
                                  {live.black.username}
                                </div>
                                <div className="text-[11px] text-text-muted tabular-nums truncate">
                                  {live.timeControl.displayTime} · {live.movesCount} ход.
                                  {live.spectatorCount > 0 ? ` · ${live.spectatorCount} зрит.` : ''}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="subtle"
                                size="sm"
                                onClick={() => online.spectateGame({roomId: live.roomId})}
                                leftIcon={<Eye className="w-3.5 h-3.5" />}
                                className="shrink-0"
                              >
                                Смотреть
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Quick Navigation */}
                <div className="hidden lg:grid pt-2 border-t border-border-divider grid-cols-3 gap-1.5">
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
              </div>

              <div className="px-4 py-2.5 bg-sidebar/70 border-t border-border-divider flex items-center justify-center lg:justify-between gap-2 text-[11.5px] text-text-muted shrink-0">
                <span className="inline-flex items-center gap-1.5 truncate">
                  {activeSessionKind === 'bot' ? (
                    <>
                      <Bot className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">Локальный Stockfish WASM · работает офлайн</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">Серверная проверка ходов и времени</span>
                    </>
                  )}
                </span>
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

          {/* PHASE: WAITING FOR FRIEND OR TOURNAMENT OPPONENT */}
          {online.matchPhase === 'waiting_friend' && online.roomId && (
            <div className="flex-1 p-5 flex flex-col justify-between space-y-4">
              {online.tournamentContext ? (
                <>
                  <div className="space-y-4">
                    <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 space-y-2 text-center">
                      <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-gold">
                        <Trophy className="w-4 h-4 shrink-0" />
                        <span>{online.tournamentContext.tournamentName}</span>
                      </div>
                      <div className="text-[15px] font-semibold text-text-primary">
                        {online.tournamentContext.roundName}
                      </div>
                      <div className="text-[12.5px] text-text-secondary">
                        {online.myColor === 'w'
                          ? 'Вы играете белыми'
                          : 'Вы играете чёрными'}{' '}
                        · {activeGame?.timeControl.displayTime ?? activeTimeDisplay}
                      </div>
                    </div>

                    <div className="rounded-subcard bg-elevated border border-border-subtle px-3.5 py-3 text-[12.5px] text-text-secondary text-center leading-relaxed">
                      Комната матча создана. Соперник сможет зайти прямо со страницы турнира нажатием «Играть онлайн».
                    </div>

                    <div className="flex items-center justify-center gap-2 text-[12.5px] text-text-muted pt-2">
                      <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
                      <span>Ожидание подключения соперника...</span>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    onClick={handleReturnToTournament}
                    leftIcon={<ArrowLeft className="w-4 h-4" />}
                  >
                    Вернуться в турнир
                  </Button>
                </>
              ) : (
                <>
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

                    {activeChallengeTargetName && (
                      <div className="rounded-subcard bg-accent-surface/80 border border-border-accent px-3.5 py-2.5 text-[12.5px] text-accent-text text-center leading-relaxed">
                        Вызов отправлен игроку <span className="font-semibold">{activeChallengeTargetName}</span>. Партия начнётся сразу после подтверждения.
                      </div>
                    )}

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
                </>
              )}
            </div>
          )}

          {/* PHASE: PLAYING OR FINISHED */}
          {((activeSessionKind === 'bot' && isBotMatchActive) ||
            (activeSessionKind === 'online' &&
              (online.matchPhase === 'playing' || online.matchPhase === 'finished'))) &&
            activeGame && (
              <>
                {activeTournamentCtx && (
                  <div className="px-4 py-2 border-b border-border-divider bg-gold/10 flex items-center justify-between gap-2 text-[12px] shrink-0">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-gold min-w-0 truncate">
                      <Trophy className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{activeTournamentCtx.tournamentName}</span>
                    </span>
                    <span className="text-text-secondary shrink-0">
                      {activeTournamentCtx.roundName}
                    </span>
                  </div>
                )}

                <div className="px-4 py-2.5 border-b border-border-divider bg-sidebar/40 flex items-center justify-between gap-2 text-[12px] shrink-0">
                  {online.isSpectating ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-accent-text">
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      Режим зрителя (только просмотр)
                    </span>
                  ) : (
                    <span className="font-medium text-text-secondary">
                      {myColor === 'w' ? 'Вы играете белыми' : 'Вы играете чёрными'}
                    </span>
                  )}
                  {activeSessionKind === 'bot' ? (
                    bot.isBotThinking && bot.matchPhase === 'playing' ? (
                      <span className="inline-flex items-center gap-1.5 text-accent-text font-medium">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Stockfish думает...
                      </span>
                    ) : (
                      <span className="text-text-muted font-mono">
                        {bot.difficulty.label} · {bot.difficulty.rating}
                      </span>
                    )
                  ) : online.isSpectating ? (
                    <span className="text-text-muted font-mono tabular-nums">
                      #{online.roomId} · {online.spectatorCount} зрит.
                    </span>
                  ) : online.matchPhase === 'playing' && !online.opponentConnected ? (
                    <span className="inline-flex items-center gap-1 text-gold font-medium">
                      <WifiOff className="w-3.5 h-3.5" />
                      Соперник оффлайн
                    </span>
                  ) : (
                    <span className="text-text-muted font-mono">#{online.roomId}</span>
                  )}
                </div>

                {liveOpening && (
                  <div className="px-4 py-1.5 border-b border-border-divider bg-sidebar/25 flex items-center gap-2 text-[11.5px] min-w-0 shrink-0">
                    <BookOpen
                      className="w-3.5 h-3.5 text-accent-text shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="font-mono font-semibold text-accent-text shrink-0">
                      {liveOpening.eco}
                    </span>
                    <span className="text-text-secondary truncate">
                      {liveOpening.name}
                    </span>
                  </div>
                )}

                <MoveHistoryPanel
                  moves={activeGame.moves}
                  activePly={activePly}
                  isViewingHistory={activeIsViewingHistory}
                  onSelectPly={activeSetViewPly}
                  hideNavOnMobile
                />

                {/* Draw Offer Banner (Online) */}
                {activeSessionKind === 'online' &&
                  !online.isSpectating &&
                  online.matchPhase === 'playing' &&
                  opponentRequestedDraw && (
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

                {activeSessionKind === 'online' &&
                  !online.isSpectating &&
                  online.matchPhase === 'playing' &&
                  myDrawOfferSent && (
                    <div className="mx-3 mb-2 px-3 py-2 rounded-subcard bg-elevated border border-border-subtle text-[12px] text-text-secondary text-center shrink-0">
                      Предложение ничьей отправлено сопернику
                    </div>
                  )}

                {/* Finished Match Summary & Actions */}
                {(activeSessionKind === 'bot' ? bot.matchPhase : online.matchPhase) ===
                'finished' ? (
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

                    {activeRatingOutcome.status === 'recorded' && (
                      <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                        <span className="text-text-muted">
                          Elo ({getRatingPoolLabel(activeRatingOutcome.pool)})
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-text-primary">
                          {activeRatingOutcome.ratingBefore} →{' '}
                          {activeRatingOutcome.ratingAfter}{' '}
                          <span
                            className={
                              activeRatingOutcome.delta > 0
                                ? 'text-success-text'
                                : activeRatingOutcome.delta < 0
                                  ? 'text-[#f08b8b]'
                                  : 'text-text-muted'
                            }
                          >
                            (
                            {activeRatingOutcome.delta > 0
                              ? `+${activeRatingOutcome.delta}`
                              : activeRatingOutcome.delta}
                            )
                          </span>
                        </span>
                      </div>
                    )}

                    {activeRatingOutcome.status === 'unrated' && (
                      <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-1.5 text-[11.5px] text-text-muted">
                        {activeRatingOutcome.message}
                      </div>
                    )}

                    {activeTournamentCtx && !online.isSpectating && (
                      <>
                        {tournamentRecordStatus === 'saving' && (
                          <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2 flex items-center gap-2 text-[12px] text-text-secondary">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-text shrink-0" />
                            <span>Сохранение результата в турнире...</span>
                          </div>
                        )}
                        {tournamentRecordStatus === 'saved' && (
                          <div className="rounded-subcard bg-success-surface border border-border-success px-3 py-2 flex items-center gap-2 text-[12px] text-success-text">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Результат зафиксирован в турнире</span>
                          </div>
                        )}
                        {tournamentRecordStatus === 'tiebreak_required' && (
                          <div className="rounded-subcard bg-accent-surface border border-border-accent px-3 py-2 text-[12px] text-accent-text">
                            В системе на выбывание ничья — сыграйте переигровку со сменой цветов.
                          </div>
                        )}
                        {tournamentRecordStatus === 'error' && (
                          <div className="rounded-subcard bg-danger/10 border border-danger/35 px-3 py-2 space-y-1.5 text-[11.5px] text-[#f08b8b]">
                            <div>
                              {tournamentRecordError ||
                                'Не удалось записать результат в турнир.'}
                            </div>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void submitTournamentMatchResult(true)}
                            >
                              Повторить запись
                            </Button>
                          </div>
                        )}
                      </>
                    )}

                    {activeSessionKind === 'online' &&
                      !online.isSpectating &&
                      opponentRematchSent &&
                      !myRematchSent && (
                        <div className="text-[12px] font-medium text-accent-text text-center">
                          {activeTournamentCtx
                            ? 'Соперник ждёт переигровку!'
                            : 'Соперник ждёт вас на реванш!'}
                        </div>
                      )}

                    <div className="hidden lg:grid grid-cols-2 gap-2">
                      {online.isSpectating ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={
                            activeTournamentCtx || urlSpectateTournament
                              ? handleReturnToTournament
                              : handleLeaveToLobby
                          }
                          leftIcon={
                            activeTournamentCtx || urlSpectateTournament ? (
                              <Trophy className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowLeft className="w-3.5 h-3.5" />
                            )
                          }
                        >
                          {activeTournamentCtx || urlSpectateTournament
                            ? 'В турнир'
                            : 'В лобби'}
                        </Button>
                      ) : activeSessionKind === 'bot' ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={bot.rematch}
                          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        >
                          Реванш
                        </Button>
                      ) : canRequestMatchRematch ? (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={myRematchSent || !online.opponentConnected}
                          onClick={online.requestRematch}
                          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        >
                          {activeTournamentCtx
                            ? myRematchSent
                              ? 'Ждём...'
                              : opponentRematchSent
                                ? 'Принять переигровку'
                                : 'Переигровка'
                            : myRematchSent
                              ? 'Ждём реванш...'
                              : opponentRematchSent
                                ? 'Принять реванш'
                                : 'Реванш'}
                        </Button>
                      ) : activeTournamentCtx ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleReturnToTournament}
                          leftIcon={<Trophy className="w-3.5 h-3.5" />}
                        >
                          В турнир
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleLeaveToLobby}
                        >
                          В лобби
                        </Button>
                      )}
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

                    {activeTournamentCtx || urlSpectateTournament ? (
                      <Button
                        variant="subtle"
                        size="sm"
                        fullWidth
                        onClick={handleReturnToTournament}
                        leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                      >
                        Вернуться в турнир
                      </Button>
                    ) : (
                      <Button
                        variant="subtle"
                        size="sm"
                        fullWidth
                        onClick={handleLeaveToLobby}
                      >
                        Вернуться в лобби
                      </Button>
                    )}
                  </div>
                ) : online.isSpectating ? (
                  /* Spectator Active Footer Controls (Desktop only) */
                  <div className="hidden lg:block p-3 border-t border-border-divider bg-sidebar/60 space-y-2 shrink-0">
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={online.flipBoard}
                        leftIcon={<FlipBoardIcon className="w-4 h-4" />}
                      >
                        Перевернуть
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={
                          activeTournamentCtx || urlSpectateTournament
                            ? handleReturnToTournament
                            : handleLeaveToLobby
                        }
                        leftIcon={<ArrowLeft className="w-4 h-4" />}
                      >
                        {activeTournamentCtx || urlSpectateTournament
                          ? 'В турнир'
                          : 'Выйти'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  /* Active Match Footer Controls (Desktop only — mobile uses the 5-button dock below the board) */
                  <div className="hidden lg:block p-3 border-t border-border-divider bg-sidebar/60 space-y-2 shrink-0">
                    {confirmResign ? (
                      <div className="flex items-center justify-between gap-2 rounded-subcard bg-elevated border border-danger/45 px-3 py-2">
                        <span className="text-[12.5px] font-medium text-[#f4a4a4]">
                          Сдаться в этой партии?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => {
                              setConfirmResign(false);
                              if (activeSessionKind === 'bot') {
                                bot.resign();
                              } else {
                                online.resign();
                              }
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
                        {activeSessionKind === 'bot' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!bot.canUndo}
                            onClick={bot.undoLastMove}
                            leftIcon={<RotateCcw className="w-4 h-4" />}
                          >
                            Отменить ход
                          </Button>
                        ) : (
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
                        )}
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
      {activeGame &&
        (activeSessionKind === 'bot'
          ? bot.matchPhase === 'finished'
          : online.matchPhase === 'finished') && (
          <GameResultModal
            open={resultModalOpen}
            game={activeGame}
            ratingOutcome={activeRatingOutcome}
            tournamentInfo={
              activeTournamentCtx && !online.isSpectating
                ? {
                    tournamentName: activeTournamentCtx.tournamentName,
                    roundName: activeTournamentCtx.roundName,
                    recordStatus: tournamentRecordStatus,
                    recordError: tournamentRecordError,
                    onReturnToTournament: handleReturnToTournament,
                    onRetrySave: () => void submitTournamentMatchResult(true),
                  }
                : undefined
            }
            onNewGame={handleLeaveToLobby}
            onRematch={
              activeSessionKind === 'bot'
                ? bot.rematch
                : canRequestMatchRematch
                  ? online.requestRematch
                  : undefined
            }
            rematchWaiting={myRematchSent}
            rematchOpponentRequested={opponentRematchSent}
            onAnalyzeGame={handleAnalyzeGame}
            onClose={() => setResultModalOpen(false)}
          />
        )}
    </div>
  );
};
