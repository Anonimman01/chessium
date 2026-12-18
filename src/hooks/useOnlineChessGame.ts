import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BoardOrientation,
  ChessGameState,
  DEFAULT_RATING_CONFIG,
  PieceColor,
  RatingPool,
  RatingStoreState,
  STANDARD_INITIAL_FEN,
  TimeControlConfig,
  buildRecentPlayedGameRecord,
  computeLiveClock,
  createEmptyRatingStore,
  getLegalMoveTargets,
  isTerminalStatus,
  loadRatingStore,
  loadSettings,
} from '../chess';
import {ChessMovePayload, LastMoveHighlight} from '../components/chess';
import {useAuth} from '../contexts/AuthContext';
import {supabase} from '../lib/supabase/client';
import {
  CHESSIUM_RATINGS_UPDATED_EVENT,
  fetchCloudRatingState,
  flushPendingRatedGames,
  isValidUuid,
  loadCloudRatingCache,
  mergeCloudRatingRecordIntoStore,
  recordOnlineRatedGame,
  resolveRatingPoolFromTimeControl,
} from '../lib/supabase/ratingService';
import {
  flushPendingRecentGames,
  saveRecentPlayedGame,
} from '../lib/supabase/recentGamesService';
import {playChessSound} from '../utils/chessAudio';
import {useChessiumSettings} from './useChessiumSettings';
import {PreferredColor} from './useLocalChessGame';
import {usePlayerProfile} from './usePlayerProfile';

export type OnlineConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export type OnlineMatchPhase =
  | 'lobby'
  | 'searching'
  | 'waiting_friend'
  | 'playing'
  | 'finished';

export type TournamentJoinStatus =
  | 'idle'
  | 'joining'
  | 'stalled'
  | 'unsupported';

export interface OnlineLobbyStats {
  onlinePlayers: number;
  activeGames: number;
  queuedPlayers: number;
}

export interface LiveSpectatorGameItem {
  roomId: string;
  mode: ChessGameState['mode'];
  timeControl: TimeControlConfig;
  white: {
    id: string;
    username: string;
    rating: number | null;
    avatarUrl?: string;
  };
  black: {
    id: string;
    username: string;
    rating: number | null;
    avatarUrl?: string;
  };
  movesCount: number;
  spectatorCount: number;
  tournamentContext?: OnlineTournamentContext;
  startedAtMs: number;
}

export type SpectateTarget =
  | {roomId: string}
  | {targetUserId: string}
  | {tournamentId: string; matchId: string};

export interface RoomTimeControlRequest {
  presetId?: string;
  customMinutes?: number;
  customIncrement?: number;
}

export interface OnlineTournamentContext {
  tournamentId: string;
  tournamentName: string;
  format: 'round_robin' | 'single_elimination';
  matchId: string;
  roundName: string;
  expectedWhiteId: string;
  expectedBlackId: string;
}

export interface TournamentMatchLaunchConfig extends OnlineTournamentContext {
  expectedWhiteName: string;
  expectedBlackName: string;
  timeControl: TimeControlConfig;
}

export type OnlineMatchRatingOutcome =
  | {status: 'idle'}
  | {status: 'pending'; pool: RatingPool}
  | {
      status: 'recorded';
      pool: RatingPool;
      ratingBefore: number;
      ratingAfter: number;
      delta: number;
    }
  | {
      status: 'unrated';
      reason:
        | 'guest_self'
        | 'guest_opponent'
        | 'too_short'
        | 'not_configured'
        | 'tournament';
      message: string;
    }
  | {status: 'error'; message: string; queued: boolean};

interface StoredRoomSession {
  roomId: string;
  playerToken: string;
}

const ROOM_SESSION_STORAGE_KEY = 'chessium.online_room.v1';
const AUTH_REQUIRED_PLAY_ERROR = 'Для игры необходимо войти в аккаунт.';

function loadStoredRoomSession(): StoredRoomSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ROOM_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
    if (
      typeof parsed.roomId === 'string' &&
      parsed.roomId.trim() &&
      typeof parsed.playerToken === 'string' &&
      parsed.playerToken.trim()
    ) {
      return {
        roomId: parsed.roomId.trim().toUpperCase(),
        playerToken: parsed.playerToken.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredRoomSession(session: StoredRoomSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(ROOM_SESSION_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(ROOM_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function resolveGameServerWsUrl(): string {
  const configured = (import.meta.env.VITE_GAME_SERVER_URL ?? '').trim();
  if (configured) {
    let normalized = configured;
    if (normalized.startsWith('https://')) {
      normalized = `wss://${normalized.slice('https://'.length)}`;
    } else if (normalized.startsWith('http://')) {
      normalized = `ws://${normalized.slice('http://'.length)}`;
    } else if (!normalized.startsWith('ws://') && !normalized.startsWith('wss://')) {
      const isLocal =
        normalized.startsWith('localhost') || normalized.startsWith('127.0.0.1');
      normalized = `${isLocal ? 'ws://' : 'wss://'}${normalized}`;
    }

    try {
      const parsed = new URL(normalized);
      if (parsed.pathname === '/' || parsed.pathname === '') {
        parsed.pathname = '/ws';
      }
      return parsed.toString();
    } catch {
      return normalized.endsWith('/ws')
        ? normalized
        : `${normalized.replace(/\/+$/, '')}/ws`;
    }
  }

  if (typeof window === 'undefined') return 'ws://localhost:3000/ws';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function resolveGameServerHttpUrl(): string | null {
  const configured = (import.meta.env.VITE_GAME_SERVER_URL ?? '').trim();
  if (!configured) return null;

  let normalized = configured;
  if (normalized.startsWith('wss://')) {
    normalized = `https://${normalized.slice('wss://'.length)}`;
  } else if (normalized.startsWith('ws://')) {
    normalized = `http://${normalized.slice('ws://'.length)}`;
  } else if (!normalized.startsWith('https://') && !normalized.startsWith('http://')) {
    const isLocal =
      normalized.startsWith('localhost') || normalized.startsWith('127.0.0.1');
    normalized = `${isLocal ? 'http://' : 'https://'}${normalized}`;
  }

  try {
    return new URL(normalized).origin;
  } catch {
    return null;
  }
}

const MAX_INITIAL_WS_RETRIES = 2;
const MAX_SESSION_WS_RETRIES = 5;

function parseTournamentContext(raw: unknown): OnlineTournamentContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.tournamentId !== 'string' ||
    typeof obj.matchId !== 'string' ||
    (obj.format !== 'round_robin' && obj.format !== 'single_elimination') ||
    typeof obj.expectedWhiteId !== 'string' ||
    typeof obj.expectedBlackId !== 'string'
  ) {
    return null;
  }
  return {
    tournamentId: obj.tournamentId,
    tournamentName:
      typeof obj.tournamentName === 'string' ? obj.tournamentName : 'Турнир',
    format: obj.format,
    matchId: obj.matchId,
    roundName: typeof obj.roundName === 'string' ? obj.roundName : 'Матч',
    expectedWhiteId: obj.expectedWhiteId,
    expectedBlackId: obj.expectedBlackId,
  };
}

function parseActiveGamesList(raw: unknown): LiveSpectatorGameItem[] {
  if (!Array.isArray(raw)) return [];
  const items: LiveSpectatorGameItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const roomId = typeof obj.roomId === 'string' ? obj.roomId.trim() : '';
    const white = obj.white as Record<string, unknown> | undefined;
    const black = obj.black as Record<string, unknown> | undefined;
    const tc = obj.timeControl as TimeControlConfig | undefined;
    if (!roomId || !white || !black || !tc || typeof tc.displayTime !== 'string') {
      continue;
    }
    items.push({
      roomId,
      mode:
        obj.mode === 'tournament' || obj.mode === 'rated' || obj.mode === 'casual'
          ? obj.mode
          : 'casual',
      timeControl: tc,
      white: {
        id: typeof white.id === 'string' ? white.id : '',
        username: typeof white.username === 'string' ? white.username : 'Белые',
        rating: typeof white.rating === 'number' ? white.rating : null,
        avatarUrl: typeof white.avatarUrl === 'string' ? white.avatarUrl : undefined,
      },
      black: {
        id: typeof black.id === 'string' ? black.id : '',
        username: typeof black.username === 'string' ? black.username : 'Чёрные',
        rating: typeof black.rating === 'number' ? black.rating : null,
        avatarUrl: typeof black.avatarUrl === 'string' ? black.avatarUrl : undefined,
      },
      movesCount: typeof obj.movesCount === 'number' ? obj.movesCount : 0,
      spectatorCount: typeof obj.spectatorCount === 'number' ? obj.spectatorCount : 0,
      tournamentContext: parseTournamentContext(obj.tournamentContext) ?? undefined,
      startedAtMs: typeof obj.startedAtMs === 'number' ? obj.startedAtMs : Date.now(),
    });
  }
  return items;
}

export function useOnlineChessGame(
  initialRoomCode: string | null,
  preferredPool: RatingPool = 'blitz',
  shouldConnect = true,
  tournamentLaunch: TournamentMatchLaunchConfig | null = null,
  suppressStoredRoomRejoin = false,
  spectateTarget: SpectateTarget | null = null
) {
  const {authStatus, user, isConfigured} = useAuth();
  const profile = usePlayerProfile();
  const {settings, updateSetting} = useChessiumSettings();

  const soundEnabled = settings.soundEnabled;
  const setSoundEnabled = useCallback(
    (nextOrUpdater: boolean | ((prev: boolean) => boolean)) => {
      const current = loadSettings().soundEnabled;
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(current) : nextOrUpdater;
      updateSetting('soundEnabled', next);
    },
    [updateSetting]
  );

  const [connectionStatus, setConnectionStatus] =
    useState<OnlineConnectionStatus>('connecting');
  const [lobbyStats, setLobbyStats] = useState<OnlineLobbyStats>({
    onlinePlayers: 0,
    activeGames: 0,
    queuedPlayers: 0,
  });
  const [activeGamesList, setActiveGamesList] = useState<LiveSpectatorGameItem[]>([]);
  const [matchPhase, setMatchPhase] = useState<OnlineMatchPhase>('lobby');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [myColor, setMyColor] = useState<PieceColor | null>(null);
  const [isSpectating, setIsSpectating] = useState(false);
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [whiteConnected, setWhiteConnected] = useState(false);
  const [blackConnected, setBlackConnected] = useState(false);
  const [opponentConnected, setOpponentConnected] = useState(false);
  const [drawOfferBy, setDrawOfferBy] = useState<PieceColor | null>(null);
  const [rematchBy, setRematchBy] = useState<{w: boolean; b: boolean}>({
    w: false,
    b: false,
  });
  const [tournamentContext, setTournamentContext] =
    useState<OnlineTournamentContext | null>(null);
  const [game, setGame] = useState<ChessGameState | null>(null);
  const [liveClock, setLiveClock] = useState<{whiteMs: number; blackMs: number}>({
    whiteMs: 180_000,
    blackMs: 180_000,
  });
  const [orientation, setOrientation] = useState<BoardOrientation>('w');
  const [viewPly, setViewPlyState] = useState<number | null>(null);
  const [queuedPremove, setQueuedPremoveState] = useState<ChessMovePayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tournamentJoinStatus, setTournamentJoinStatus] =
    useState<TournamentJoinStatus>('idle');
  const [cloudRatingStore, setCloudRatingStore] = useState<RatingStoreState>(() =>
    createEmptyRatingStore()
  );
  const [ratingOutcome, setRatingOutcome] = useState<OnlineMatchRatingOutcome>({
    status: 'idle',
  });

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const hasEverConnectedRef = useRef(false);
  const connectFnRef = useRef<(() => void) | null>(null);
  const disposedRef = useRef(false);
  const serverOffsetMsRef = useRef(0);
  const serverCapabilitiesRef = useRef<string[] | null>(null);

  const gameRef = useRef<ChessGameState | null>(null);
  const roomIdRef = useRef<string | null>(null);
  const myColorRef = useRef<PieceColor | null>(null);
  const isSpectatingRef = useRef(false);
  const queuedPremoveRef = useRef<ChessMovePayload | null>(null);
  const tournamentContextRef = useRef<OnlineTournamentContext | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const recordedGameKeysRef = useRef<Set<string>>(new Set());
  const recordedReplayKeysRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);
  const lastAutoJoinKeyRef = useRef<string | null>(null);
  const lastSpectateKeyRef = useRef<string | null>(null);
  const lastRegisteredSocketUserRef = useRef<string | null>(null);

  const isAuthenticated = authStatus === 'authenticated' && Boolean(user);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  gameRef.current = game;
  roomIdRef.current = roomId;
  myColorRef.current = myColor;
  isSpectatingRef.current = isSpectating;
  tournamentContextRef.current = tournamentContext;
  soundEnabledRef.current = soundEnabled;

  const setQueuedPremove = useCallback((next: ChessMovePayload | null) => {
    if (next) {
      const current = gameRef.current;
      if (
        isSpectatingRef.current ||
        !current ||
        current.status !== 'in_progress' ||
        !myColorRef.current ||
        current.turn === myColorRef.current
      ) {
        queuedPremoveRef.current = null;
        setQueuedPremoveState(null);
        return;
      }
    }
    queuedPremoveRef.current = next;
    setQueuedPremoveState(next);
  }, []);

  const clearQueuedPremove = useCallback(() => {
    queuedPremoveRef.current = null;
    setQueuedPremoveState(null);
  }, []);

  // Load and sync authenticated user's cloud rating store
  useEffect(() => {
    const client = supabase;
    if (authStatus !== 'authenticated' || !user || !isConfigured || !client) {
      setCloudRatingStore(createEmptyRatingStore());
      return;
    }

    let cancelled = false;
    const cached = loadCloudRatingCache(user.id);
    if (cached) {
      setCloudRatingStore(cached);
    }

    const syncCloudRatings = async () => {
      await Promise.all([
        flushPendingRatedGames(client, user.id),
        flushPendingRecentGames(client, user.id),
      ]);
      const res = await fetchCloudRatingState(client, user.id);
      if (!cancelled && res.ok) {
        setCloudRatingStore(res.state);
      }
    };

    void syncCloudRatings();

    const handleUpdated = () => {
      const nextCached = loadCloudRatingCache(user.id);
      if (nextCached) {
        setCloudRatingStore(nextCached);
      }
    };
    window.addEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);
    };
  }, [authStatus, user, isConfigured]);

  const activePool: RatingPool = game
    ? resolveRatingPoolFromTimeControl(game.timeControl)
    : preferredPool;

  const clientIdentity = useMemo(() => {
    const isAuthUser = authStatus === 'authenticated' && Boolean(user);
    if (!isAuthUser || !user) {
      return {
        id: 'guest-unauthenticated',
        username: 'Гость',
        rating: null,
        isGuest: true,
      };
    }

    let rating: number | null = null;

    if (isConfigured) {
      const cloudPoolProfile = cloudRatingStore.profiles[activePool];
      rating =
        cloudPoolProfile && cloudPoolProfile.gamesPlayed > 0
          ? cloudPoolProfile.currentRating
          : DEFAULT_RATING_CONFIG.initialRating;
    } else {
      const scopeKey = `user:${user.id}`;
      const localStore = loadRatingStore(undefined, scopeKey);
      const localProfile = localStore.profiles[activePool];
      rating =
        localProfile && localProfile.gamesPlayed > 0
          ? localProfile.currentRating
          : null;
    }

    return {
      id: user.id,
      username:
        profile?.displayName ||
        profile?.username ||
        user.email?.split('@')[0] ||
        'Игрок',
      rating,
      avatarUrl: profile?.avatarUrl,
      isGuest: false,
    };
  }, [
    authStatus,
    user,
    isConfigured,
    cloudRatingStore,
    activePool,
    profile,
  ]);

  const identityRef = useRef(clientIdentity);
  identityRef.current = clientIdentity;

  const sendPayload = useCallback((payload: Record<string, unknown>): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    const payloadType = typeof payload.type === 'string' ? payload.type : '';
    const isPassiveControl =
      payloadType === 'ping' ||
      payloadType === 'leave_queue' ||
      payloadType === 'leave_room' ||
      payloadType === 'spectate_room' ||
      payloadType === 'leave_spectate' ||
      payloadType === 'get_active_games';

    if (!isPassiveControl && !isAuthenticatedRef.current) {
      return false;
    }

    try {
      ws.send(
        JSON.stringify({
          ...payload,
          identity: identityRef.current,
        })
      );
      return true;
    } catch {
      return false;
    }
  }, []);

  const applyServerGameState = useCallback(
    (nextGame: ChessGameState, prevGame: ChessGameState | null, forceResetView: boolean) => {
      const prevMoves = prevGame?.moves.length ?? 0;
      const nextMoves = nextGame.moves.length;

      gameRef.current = nextGame;
      setGame(nextGame);

      const live = computeLiveClock(
        nextGame,
        Date.now() + serverOffsetMsRef.current
      );
      setLiveClock({whiteMs: live.whiteMs, blackMs: live.blackMs});

      if (forceResetView || nextMoves !== prevMoves) {
        setViewPlyState(null);
      }

      if (nextMoves > prevMoves) {
        const lastMove = nextGame.moves[nextMoves - 1];
        if (isTerminalStatus(nextGame.status)) {
          playChessSound('end', soundEnabledRef.current);
        } else if (lastMove?.isCheck) {
          playChessSound('check', soundEnabledRef.current);
        } else if (lastMove?.captured) {
          playChessSound('capture', soundEnabledRef.current);
        } else {
          playChessSound('move', soundEnabledRef.current);
        }
      } else if (
        prevGame &&
        !isTerminalStatus(prevGame.status) &&
        isTerminalStatus(nextGame.status)
      ) {
        playChessSound('end', soundEnabledRef.current);
      }

      if (isTerminalStatus(nextGame.status)) {
        clearQueuedPremove();
        return;
      }

      if (
        !isSpectatingRef.current &&
        nextGame.status === 'in_progress' &&
        myColorRef.current &&
        nextGame.turn === myColorRef.current &&
        queuedPremoveRef.current
      ) {
        const pendingPremove = queuedPremoveRef.current;
        queuedPremoveRef.current = null;
        setQueuedPremoveState(null);

        const legalMatch = getLegalMoveTargets(nextGame.fen, pendingPremove.from).find(
          (t) => t.to === pendingPremove.to
        );
        if (legalMatch) {
          const moveToSend: ChessMovePayload = legalMatch.isPromotion
            ? {
                from: pendingPremove.from,
                to: pendingPremove.to,
                promotion: pendingPremove.promotion ?? 'q',
              }
            : {from: pendingPremove.from, to: pendingPremove.to};
          sendPayload({type: 'make_move', move: moveToSend});
        }
      }
    },
    [clearQueuedPremove, sendPayload]
  );

  const wsEnabled =
    shouldConnect &&
    (authStatus === 'authenticated' ||
      matchPhase !== 'lobby' ||
      Boolean(spectateTarget));

  // WebSocket connection + bounded auto-reconnect lifecycle
  useEffect(() => {
    if (!wsEnabled) {
      disposedRef.current = true;
      connectFnRef.current = null;
      reconnectAttemptRef.current = 0;
      hasEverConnectedRef.current = false;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current !== null) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnectionStatus('disconnected');
      return;
    }

    disposedRef.current = false;
    reconnectAttemptRef.current = 0;
    hasEverConnectedRef.current = false;

    const clearTimers = () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current !== null) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
    };

    const connect = () => {
      if (disposedRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        clearTimers();
        setConnectionStatus('disconnected');
        return;
      }
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      clearTimers();
      setConnectionStatus(
        reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting'
      );

      let ws: WebSocket;
      try {
        ws = new WebSocket(resolveGameServerWsUrl());
      } catch {
        setConnectionStatus('disconnected');
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        if (disposedRef.current) {
          ws.close();
          return;
        }
        hasEverConnectedRef.current = true;
        reconnectAttemptRef.current = 0;
        lastAutoJoinKeyRef.current = null;
        lastRegisteredSocketUserRef.current = null;
        serverCapabilitiesRef.current = null;
        setConnectionStatus('connected');
        setErrorMessage(null);

        if (isAuthenticatedRef.current && !identityRef.current.isGuest) {
          if (sendPayload({type: 'ping'})) {
            lastRegisteredSocketUserRef.current = identityRef.current.id;
          }
        }

        pingTimerRef.current = window.setInterval(() => {
          sendPayload({type: 'ping'});
        }, 20_000);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (typeof msg.serverNow === 'number' && Number.isFinite(msg.serverNow)) {
          serverOffsetMsRef.current = msg.serverNow - Date.now();
        }

        if (msg.stats && typeof msg.stats === 'object') {
          const statsObj = msg.stats as Partial<OnlineLobbyStats>;
          setLobbyStats({
            onlinePlayers: Number(statsObj.onlinePlayers ?? 0),
            activeGames: Number(statsObj.activeGames ?? 0),
            queuedPlayers: Number(statsObj.queuedPlayers ?? 0),
          });
        }

        if (Array.isArray(msg.activeGamesList)) {
          setActiveGamesList(parseActiveGamesList(msg.activeGamesList));
        }

        switch (msg.type) {
          case 'connected':
            serverCapabilitiesRef.current = Array.isArray(msg.capabilities)
              ? msg.capabilities.filter((item): item is string => typeof item === 'string')
              : [];
            break;
          case 'lobby_stats':
          case 'active_games_list':
          case 'pong':
            break;

          case 'queue_joined':
            setMatchPhase('searching');
            setErrorMessage(null);
            break;

          case 'queue_left':
            setMatchPhase((prev) => (prev === 'searching' ? 'lobby' : prev));
            break;

          case 'room_created': {
            const nextRoomId = String(msg.roomId ?? '');
            const token = String(msg.playerToken ?? '');
            const color = msg.myColor === 'b' ? 'b' : 'w';
            const nextGame = msg.game as ChessGameState | undefined;

            if (nextRoomId && token) {
              saveStoredRoomSession({roomId: nextRoomId, playerToken: token});
            }
            isSpectatingRef.current = false;
            setIsSpectating(false);
            myColorRef.current = color;
            setRoomId(nextRoomId || null);
            setMyColor(color);
            setOrientation(color);
            setOpponentConnected(Boolean(msg.opponentConnected));
            setSpectatorCount(
              typeof msg.spectatorCount === 'number' ? msg.spectatorCount : 0
            );
            setDrawOfferBy(null);
            setRematchBy({w: false, b: false});
            setTournamentContext(parseTournamentContext(msg.tournamentContext));
            clearQueuedPremove();
            setErrorMessage(null);
            setMatchPhase('waiting_friend');
            if (nextGame) {
              applyServerGameState(nextGame, null, true);
            }
            break;
          }

          case 'match_started': {
            const nextRoomId = String(msg.roomId ?? '');
            const token = String(msg.playerToken ?? '');
            const color = msg.myColor === 'b' ? 'b' : 'w';
            const nextGame = msg.game as ChessGameState | undefined;

            if (nextRoomId && token) {
              saveStoredRoomSession({roomId: nextRoomId, playerToken: token});
            }
            isSpectatingRef.current = false;
            setIsSpectating(false);
            myColorRef.current = color;
            setRoomId(nextRoomId || null);
            setMyColor(color);
            setOrientation(color);
            setOpponentConnected(Boolean(msg.opponentConnected));
            setSpectatorCount(
              typeof msg.spectatorCount === 'number' ? msg.spectatorCount : 0
            );
            setDrawOfferBy(
              msg.drawOfferBy === 'w' || msg.drawOfferBy === 'b'
                ? msg.drawOfferBy
                : null
            );
            setRematchBy(
              (msg.rematchBy as {w: boolean; b: boolean}) ?? {w: false, b: false}
            );
            setTournamentContext(parseTournamentContext(msg.tournamentContext));
            clearQueuedPremove();
            setErrorMessage(null);
            if (nextGame) {
              setMatchPhase(
                isTerminalStatus(nextGame.status) ? 'finished' : 'playing'
              );
              applyServerGameState(nextGame, null, true);
            } else {
              setMatchPhase('playing');
            }
            break;
          }

          case 'game_updated': {
            const nextGame = msg.game as ChessGameState | undefined;
            const color = msg.myColor === 'b' ? 'b' : 'w';
            isSpectatingRef.current = false;
            setIsSpectating(false);
            myColorRef.current = color;
            setMyColor(color);
            setOpponentConnected(Boolean(msg.opponentConnected));
            if (typeof msg.spectatorCount === 'number') {
              setSpectatorCount(msg.spectatorCount);
            }
            setDrawOfferBy(
              msg.drawOfferBy === 'w' || msg.drawOfferBy === 'b'
                ? msg.drawOfferBy
                : null
            );
            setRematchBy(
              (msg.rematchBy as {w: boolean; b: boolean}) ?? {w: false, b: false}
            );
            if (msg.tournamentContext !== undefined) {
              setTournamentContext(parseTournamentContext(msg.tournamentContext));
            }
            if (nextGame) {
              setMatchPhase(
                nextGame.status === 'waiting'
                  ? 'waiting_friend'
                  : isTerminalStatus(nextGame.status)
                    ? 'finished'
                    : 'playing'
              );
              applyServerGameState(nextGame, gameRef.current, false);
            }
            break;
          }

          case 'spectating_started':
          case 'spectate_updated': {
            const isStart = msg.type === 'spectating_started';
            const nextRoomId = String(msg.roomId ?? '');
            const nextGame = msg.game as ChessGameState | undefined;
            isSpectatingRef.current = true;
            setIsSpectating(true);
            myColorRef.current = null;
            setMyColor(null);
            clearQueuedPremove();
            if (nextRoomId) {
              setRoomId(nextRoomId);
            }
            if (isStart) {
              setOrientation('w');
              setErrorMessage(null);
            }
            setWhiteConnected(Boolean(msg.whiteConnected));
            setBlackConnected(Boolean(msg.blackConnected));
            setSpectatorCount(
              typeof msg.spectatorCount === 'number' ? msg.spectatorCount : 1
            );
            setDrawOfferBy(
              msg.drawOfferBy === 'w' || msg.drawOfferBy === 'b'
                ? msg.drawOfferBy
                : null
            );
            setRematchBy(
              (msg.rematchBy as {w: boolean; b: boolean}) ?? {w: false, b: false}
            );
            if (msg.tournamentContext !== undefined) {
              setTournamentContext(parseTournamentContext(msg.tournamentContext));
            } else if (isStart) {
              setTournamentContext(null);
            }
            if (nextGame) {
              setMatchPhase(
                isTerminalStatus(nextGame.status) ? 'finished' : 'playing'
              );
              applyServerGameState(nextGame, isStart ? null : gameRef.current, isStart);
            }
            break;
          }

          case 'room_left':
          case 'room_expired':
            if (!isSpectatingRef.current) {
              saveStoredRoomSession(null);
            }
            isSpectatingRef.current = false;
            setIsSpectating(false);
            setSpectatorCount(0);
            setWhiteConnected(false);
            setBlackConnected(false);
            myColorRef.current = null;
            clearQueuedPremove();
            gameRef.current = null;
            setGame(null);
            setRoomId(null);
            setMyColor(null);
            setDrawOfferBy(null);
            setRematchBy({w: false, b: false});
            setTournamentContext(null);
            setOpponentConnected(false);
            setViewPlyState(null);
            setMatchPhase('lobby');
            if (msg.type === 'room_expired') {
              setErrorMessage('Комната закрыта или срок сессии истёк.');
            }
            break;

          case 'error':
            if (typeof msg.message === 'string') {
              setErrorMessage(msg.message);
            }
            break;
        }
      };

      ws.onclose = () => {
        if (disposedRef.current) return;
        clearTimers();
        wsRef.current = null;

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setConnectionStatus('disconnected');
          return;
        }

        const maxRetries = hasEverConnectedRef.current
          ? MAX_SESSION_WS_RETRIES
          : MAX_INITIAL_WS_RETRIES;
        if (reconnectAttemptRef.current >= maxRetries) {
          setConnectionStatus('disconnected');
          return;
        }

        reconnectAttemptRef.current += 1;
        setConnectionStatus('reconnecting');
        const delayMs = Math.min(8000, 1500 * 2 ** Math.min(reconnectAttemptRef.current - 1, 3));
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        // onclose handles bounded reconnect
      };
    };

    connectFnRef.current = connect;
    connect();

    const handleOnline = () => {
      if (disposedRef.current) return;
      reconnectAttemptRef.current = 0;
      connect();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      disposedRef.current = true;
      connectFnRef.current = null;
      window.removeEventListener('online', handleOnline);
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [wsEnabled, applyServerGameState, sendPayload]);

  const reconnect = useCallback(() => {
    if (!wsEnabled || !connectFnRef.current) return;
    reconnectAttemptRef.current = 0;
    connectFnRef.current();
  }, [wsEnabled]);

  // Sync authenticated identity to WebSocket immediately when auth completes after socket opened
  useEffect(() => {
    if (
      authStatus === 'authenticated' &&
      user &&
      connectionStatus === 'connected' &&
      lastRegisteredSocketUserRef.current !== user.id
    ) {
      if (sendPayload({type: 'ping'})) {
        lastRegisteredSocketUserRef.current = user.id;
      }
    }
  }, [authStatus, user, connectionStatus, sendPayload]);

  // Auto-join spectator target whenever URL requests ?spectate= / ?watchUser= / ?spectateTournament=
  useEffect(() => {
    if (!spectateTarget) {
      lastSpectateKeyRef.current = null;
      return;
    }
    if (connectionStatus !== 'connected') return;

    const spectateKey =
      'roomId' in spectateTarget
        ? `room:${spectateTarget.roomId.trim().toUpperCase()}`
        : 'targetUserId' in spectateTarget
          ? `user:${spectateTarget.targetUserId}`
          : `tournament:${spectateTarget.tournamentId}:${spectateTarget.matchId}`;

    if (lastSpectateKeyRef.current === spectateKey) return;
    if (
      'roomId' in spectateTarget &&
      isSpectatingRef.current &&
      roomIdRef.current === spectateTarget.roomId.trim().toUpperCase()
    ) {
      lastSpectateKeyRef.current = spectateKey;
      return;
    }

    const sent = sendPayload({
      type: 'spectate_room',
      ...spectateTarget,
    });
    if (sent) {
      lastSpectateKeyRef.current = spectateKey;
    }
  }, [spectateTarget, connectionStatus, sendPayload]);

  // Reset any active player session when user is not authenticated; auto-join/rejoin only for authenticated users
  useEffect(() => {
    if (authStatus === 'unauthenticated' || authStatus === 'error') {
      lastAutoJoinKeyRef.current = null;
      lastRegisteredSocketUserRef.current = null;
      if (isSpectatingRef.current || spectateTarget) {
        return;
      }
      saveStoredRoomSession(null);
      clearQueuedPremove();
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        sendPayload({type: 'leave_queue'});
        if (roomIdRef.current) {
          sendPayload({type: 'leave_room'});
        }
      }
      if (gameRef.current || roomIdRef.current) {
        gameRef.current = null;
        setGame(null);
        setRoomId(null);
        setMyColor(null);
        myColorRef.current = null;
        setDrawOfferBy(null);
        setRematchBy({w: false, b: false});
        setTournamentContext(null);
        setOpponentConnected(false);
        setViewPlyState(null);
      }
      setMatchPhase((prev) => (prev === 'lobby' ? prev : 'lobby'));
      return;
    }

    if (
      spectateTarget ||
      authStatus !== 'authenticated' ||
      !user ||
      connectionStatus !== 'connected'
    ) {
      return;
    }

    if (tournamentLaunch) {
      const alreadyInTargetTournamentRoom =
        Boolean(gameRef.current) &&
        !isSpectatingRef.current &&
        tournamentContextRef.current?.tournamentId === tournamentLaunch.tournamentId &&
        tournamentContextRef.current?.matchId === tournamentLaunch.matchId;
      if (alreadyInTargetTournamentRoom) {
        return;
      }

      const actionKey = `tournament:${user.id}:${tournamentLaunch.tournamentId}:${tournamentLaunch.matchId}`;
      if (lastAutoJoinKeyRef.current === actionKey) return;

      const sent = sendPayload({
        type: 'join_tournament_match',
        tournamentId: tournamentLaunch.tournamentId,
        tournamentName: tournamentLaunch.tournamentName,
        format: tournamentLaunch.format,
        matchId: tournamentLaunch.matchId,
        roundName: tournamentLaunch.roundName,
        expectedWhiteId: tournamentLaunch.expectedWhiteId,
        expectedBlackId: tournamentLaunch.expectedBlackId,
        expectedWhiteName: tournamentLaunch.expectedWhiteName,
        expectedBlackName: tournamentLaunch.expectedBlackName,
        timeControl: tournamentLaunch.timeControl,
      });
      if (sent) {
        lastAutoJoinKeyRef.current = actionKey;
      }
      return;
    }

    const normalized = initialRoomCode ? initialRoomCode.trim().toUpperCase() : null;
    const stored = loadStoredRoomSession();

    if (normalized && roomIdRef.current !== normalized) {
      const actionKey =
        stored && stored.roomId === normalized
          ? `rejoin:${user.id}:${normalized}`
          : `join:${user.id}:${normalized}`;
      if (lastAutoJoinKeyRef.current === actionKey) return;

      const sent =
        stored && stored.roomId === normalized
          ? sendPayload({
              type: 'rejoin_room',
              roomId: stored.roomId,
              playerToken: stored.playerToken,
            })
          : sendPayload({
              type: 'join_room',
              roomId: normalized,
            });
      if (sent) {
        lastAutoJoinKeyRef.current = actionKey;
      }
      return;
    }

    if (!normalized && !suppressStoredRoomRejoin && stored && !roomIdRef.current) {
      const actionKey = `rejoin:${user.id}:${stored.roomId}`;
      if (lastAutoJoinKeyRef.current === actionKey) return;

      const sent = sendPayload({
        type: 'rejoin_room',
        roomId: stored.roomId,
        playerToken: stored.playerToken,
      });
      if (sent) {
        lastAutoJoinKeyRef.current = actionKey;
      }
    }
  }, [
    authStatus,
    user,
    connectionStatus,
    initialRoomCode,
    tournamentLaunch,
    suppressStoredRoomRejoin,
    spectateTarget,
    clearQueuedPremove,
    sendPayload,
  ]);

  // Monitor tournament room join progress: auto-retry once and surface clear stalled/unsupported state
  useEffect(() => {
    if (
      !tournamentLaunch ||
      authStatus !== 'authenticated' ||
      !user ||
      connectionStatus !== 'connected' ||
      matchPhase !== 'lobby'
    ) {
      setTournamentJoinStatus('idle');
      return;
    }

    if (errorMessage) {
      return;
    }

    setTournamentJoinStatus('joining');

    const caps = serverCapabilitiesRef.current;
    const missingTournamentCapability =
      Array.isArray(caps) && !caps.includes('tournament_match');

    const retryTimer = window.setTimeout(() => {
      sendPayload({
        type: 'join_tournament_match',
        tournamentId: tournamentLaunch.tournamentId,
        tournamentName: tournamentLaunch.tournamentName,
        format: tournamentLaunch.format,
        matchId: tournamentLaunch.matchId,
        roundName: tournamentLaunch.roundName,
        expectedWhiteId: tournamentLaunch.expectedWhiteId,
        expectedBlackId: tournamentLaunch.expectedBlackId,
        expectedWhiteName: tournamentLaunch.expectedWhiteName,
        expectedBlackName: tournamentLaunch.expectedBlackName,
        timeControl: tournamentLaunch.timeControl,
      });
    }, 1800);

    const stallDelay = missingTournamentCapability ? 2600 : 4800;
    const stallTimer = window.setTimeout(() => {
      if (missingTournamentCapability) {
        setTournamentJoinStatus('unsupported');
        setErrorMessage(
          'Подключённый игровой сервер не отвечает на запрос турнирной комнаты (требуется обновить и перезапустить game-server).'
        );
      } else {
        setTournamentJoinStatus('stalled');
      }
    }, stallDelay);

    return () => {
      window.clearTimeout(retryTimer);
      window.clearTimeout(stallTimer);
    };
  }, [
    tournamentLaunch,
    authStatus,
    user,
    connectionStatus,
    matchPhase,
    errorMessage,
    sendPayload,
  ]);

  const retryTournamentJoin = useCallback(() => {
    if (!tournamentLaunch || !isAuthenticatedRef.current) return;
    lastAutoJoinKeyRef.current = null;
    setErrorMessage(null);
    setTournamentJoinStatus('joining');
    const sent = sendPayload({
      type: 'join_tournament_match',
      tournamentId: tournamentLaunch.tournamentId,
      tournamentName: tournamentLaunch.tournamentName,
      format: tournamentLaunch.format,
      matchId: tournamentLaunch.matchId,
      roundName: tournamentLaunch.roundName,
      expectedWhiteId: tournamentLaunch.expectedWhiteId,
      expectedBlackId: tournamentLaunch.expectedBlackId,
      expectedWhiteName: tournamentLaunch.expectedWhiteName,
      expectedBlackName: tournamentLaunch.expectedBlackName,
      timeControl: tournamentLaunch.timeControl,
    });
    if (!sent) {
      reconnect();
    }
  }, [tournamentLaunch, sendPayload, reconnect]);

  // Smooth local clock countdown synchronized with server time
  useEffect(() => {
    if (
      !game ||
      game.status !== 'in_progress' ||
      game.isPaused ||
      game.clock.activeColor === null ||
      game.clock.lastTickAt === null
    ) {
      return;
    }

    const update = () => {
      const current = gameRef.current;
      if (!current) return;
      const live = computeLiveClock(
        current,
        Date.now() + serverOffsetMsRef.current
      );
      setLiveClock({whiteMs: live.whiteMs, blackMs: live.blackMs});
    };

    update();
    const timer = window.setInterval(update, 100);
    return () => window.clearInterval(timer);
  }, [
    game?.status,
    game?.isPaused,
    game?.clock.activeColor,
    game?.clock.lastTickAt,
    game?.clock.whiteMs,
    game?.clock.blackMs,
    game,
  ]);

  const findMatch = useCallback(
    (options: {
      timeControl: RoomTimeControlRequest;
      preferredColor: PreferredColor;
    }) => {
      if (!isAuthenticatedRef.current) {
        setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
        return;
      }
      setErrorMessage(null);
      if (
        !sendPayload({
          type: 'join_queue',
          timeControl: options.timeControl,
          preferredColor: options.preferredColor,
        })
      ) {
        setErrorMessage('Нет подключения к игровому серверу.');
      }
    },
    [sendPayload]
  );

  const cancelSearch = useCallback(() => {
    sendPayload({type: 'leave_queue'});
    setMatchPhase('lobby');
  }, [sendPayload]);

  const createInviteRoom = useCallback(
    (options: {
      timeControl: RoomTimeControlRequest;
      preferredColor: PreferredColor;
    }) => {
      if (!isAuthenticatedRef.current) {
        setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
        return;
      }
      setErrorMessage(null);
      if (
        !sendPayload({
          type: 'create_room',
          timeControl: options.timeControl,
          preferredColor: options.preferredColor,
        })
      ) {
        setErrorMessage('Нет подключения к игровому серверу.');
      }
    },
    [sendPayload]
  );

  const joinInviteRoom = useCallback(
    (code: string) => {
      if (!isAuthenticatedRef.current) {
        setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
        return;
      }
      const normalized = code.trim().toUpperCase();
      if (!normalized) {
        setErrorMessage('Введите код комнаты.');
        return;
      }
      setErrorMessage(null);
      if (!sendPayload({type: 'join_room', roomId: normalized})) {
        setErrorMessage('Нет подключения к игровому серверу.');
      }
    },
    [sendPayload]
  );

  const spectateGame = useCallback(
    (target: SpectateTarget) => {
      setErrorMessage(null);
      if (!sendPayload({type: 'spectate_room', ...target})) {
        setErrorMessage('Нет подключения к игровому серверу.');
      }
    },
    [sendPayload]
  );

  const refreshActiveGames = useCallback(() => {
    sendPayload({type: 'get_active_games'});
  }, [sendPayload]);

  const leaveRoom = useCallback(() => {
    lastAutoJoinKeyRef.current = null;
    lastSpectateKeyRef.current = null;
    if (isSpectatingRef.current) {
      sendPayload({type: 'leave_spectate'});
    } else {
      saveStoredRoomSession(null);
      sendPayload({type: 'leave_room'});
    }
    isSpectatingRef.current = false;
    setIsSpectating(false);
    setSpectatorCount(0);
    setWhiteConnected(false);
    setBlackConnected(false);
    myColorRef.current = null;
    clearQueuedPremove();
    gameRef.current = null;
    setGame(null);
    setRoomId(null);
    setMyColor(null);
    setDrawOfferBy(null);
    setRematchBy({w: false, b: false});
    setTournamentContext(null);
    setOpponentConnected(false);
    setViewPlyState(null);
    setMatchPhase('lobby');
  }, [clearQueuedPremove, sendPayload]);

  const makeMove = useCallback(
    (move: ChessMovePayload) => {
      if (isSpectatingRef.current) return;
      if (!isAuthenticatedRef.current) {
        setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
        return;
      }
      clearQueuedPremove();
      setErrorMessage(null);
      if (!sendPayload({type: 'make_move', move})) {
        setErrorMessage('Потеряна связь с сервером.');
      }
    },
    [clearQueuedPremove, sendPayload]
  );

  const resign = useCallback(() => {
    if (!isAuthenticatedRef.current) {
      setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
      return;
    }
    sendPayload({type: 'resign'});
  }, [sendPayload]);

  const offerDraw = useCallback(() => {
    if (!isAuthenticatedRef.current) {
      setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
      return;
    }
    sendPayload({type: 'offer_draw'});
  }, [sendPayload]);

  const acceptDraw = useCallback(() => {
    if (!isAuthenticatedRef.current) {
      setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
      return;
    }
    sendPayload({type: 'accept_draw'});
  }, [sendPayload]);

  const declineDraw = useCallback(() => {
    if (!isAuthenticatedRef.current) {
      setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
      return;
    }
    sendPayload({type: 'decline_draw'});
  }, [sendPayload]);

  const requestRematch = useCallback(() => {
    if (!isAuthenticatedRef.current) {
      setErrorMessage(AUTH_REQUIRED_PLAY_ERROR);
      return;
    }
    sendPayload({type: 'request_rematch'});
  }, [sendPayload]);

  const flipBoard = useCallback(() => {
    setOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
  }, []);

  const setViewPly = useCallback((ply: number | null) => {
    const total = gameRef.current?.moves.length ?? 0;
    if (ply === null || ply >= total) {
      setViewPlyState(null);
      return;
    }
    setViewPlyState(Math.max(0, ply));
  }, []);

  const moves = game?.moves ?? [];
  const activePly = viewPly === null ? moves.length : viewPly;
  const isViewingHistory = viewPly !== null && viewPly < moves.length;

  const displayedFen = useMemo(() => {
    if (!game) return STANDARD_INITIAL_FEN;
    if (!isViewingHistory) return game.fen;
    if (activePly === 0) return game.initialFen ?? STANDARD_INITIAL_FEN;
    return game.moves[activePly - 1]?.fenAfter ?? game.fen;
  }, [game, isViewingHistory, activePly]);

  const displayedLastMove = useMemo<LastMoveHighlight | null>(() => {
    if (!game || activePly === 0) return null;
    const move = game.moves[activePly - 1];
    return move ? {from: move.from, to: move.to} : null;
  }, [game, activePly]);

  // Automatically record official online Elo when a finished game meets eligibility criteria
  useEffect(() => {
    if (
      isSpectating ||
      matchPhase !== 'finished' ||
      !game ||
      !isTerminalStatus(game.status) ||
      game.winner === null
    ) {
      setRatingOutcome((prev) => (prev.status === 'idle' ? prev : {status: 'idle'}));
      return;
    }

    const uniqueGameId = `${game.id}:${game.createdAt}`;
    const finishedAtIso = new Date().toISOString();

    if (
      authStatus === 'authenticated' &&
      user &&
      myColor &&
      game.moves.length >= 1 &&
      !recordedReplayKeysRef.current.has(uniqueGameId)
    ) {
      const replayRecord = buildRecentPlayedGameRecord(game, myColor, finishedAtIso);
      if (replayRecord) {
        recordedReplayKeysRef.current.add(uniqueGameId);
        void saveRecentPlayedGame(
          isConfigured ? supabase : null,
          user.id,
          replayRecord
        );
      }
    }

    if (game.mode === 'tournament') {
      setRatingOutcome({
        status: 'unrated',
        reason: 'tournament',
        message: 'Турнирная партия — результат засчитан в турнире (без изменения Elo).',
      });
      return;
    }

    const pool = resolveRatingPoolFromTimeControl(game.timeControl);

    if (!isConfigured || !supabase) {
      setRatingOutcome({
        status: 'unrated',
        reason: 'not_configured',
        message: 'Облачный рейтинг недоступен в локальном режиме.',
      });
      return;
    }

    if (authStatus !== 'authenticated' || !user) {
      setRatingOutcome({
        status: 'unrated',
        reason: 'guest_self',
        message: 'Войдите в аккаунт, чтобы получать и сохранять онлайн-рейтинг Elo.',
      });
      return;
    }

    if (!myColor) return;

    if (game.moves.length < 2) {
      setRatingOutcome({
        status: 'unrated',
        reason: 'too_short',
        message: 'Менее 2 полуходов — рейтинг за эту партию не изменён.',
      });
      return;
    }

    const opponent = myColor === 'w' ? game.black : game.white;
    if (!isValidUuid(opponent.id) || opponent.id === user.id) {
      setRatingOutcome({
        status: 'unrated',
        reason: 'guest_opponent',
        message:
          'Товарищеская партия: соперник без аккаунта (Elo не меняется).',
      });
      return;
    }

    if (recordedGameKeysRef.current.has(uniqueGameId)) {
      return;
    }
    recordedGameKeysRef.current.add(uniqueGameId);

    const result =
      game.winner === 'draw' ? 'draw' : game.winner === myColor ? 'win' : 'loss';
    const client = supabase;

    setRatingOutcome({status: 'pending', pool});

    void recordOnlineRatedGame(client, user.id, {
      gameId: uniqueGameId,
      pool,
      result,
      opponentId: opponent.id,
      opponentUsername: opponent.username,
      opponentRating: opponent.rating ?? DEFAULT_RATING_CONFIG.initialRating,
      movesCount: game.moves.length,
      playedAt: new Date().toISOString(),
    }).then((res) => {
      if (!mountedRef.current) return;
      const currentGame = gameRef.current;
      const currentKey = currentGame
        ? `${currentGame.id}:${currentGame.createdAt}`
        : null;
      if (currentKey !== uniqueGameId) return;

      if (res.ok) {
        setCloudRatingStore((prev) =>
          mergeCloudRatingRecordIntoStore(prev, res.profile, res.entry)
        );
        setRatingOutcome({
          status: 'recorded',
          pool,
          ratingBefore: res.entry.ratingBefore,
          ratingAfter: res.entry.ratingAfter,
          delta: res.entry.delta,
        });
      } else {
        setRatingOutcome({
          status: 'error',
          message: res.error,
          queued: res.queued,
        });
      }
    });
  }, [isSpectating, matchPhase, game, myColor, authStatus, user, isConfigured]);

  const isGameOver = game ? isTerminalStatus(game.status) : false;

  const inviteUrl = useMemo(() => {
    if (!roomId || typeof window === 'undefined') return null;
    return `${window.location.origin}/play?room=${roomId}`;
  }, [roomId]);

  return {
    connectionStatus,
    lobbyStats,
    activeGamesList,
    matchPhase,
    roomId,
    inviteUrl,
    myColor,
    isSpectating,
    spectatorCount,
    whiteConnected,
    blackConnected,
    opponentConnected,
    drawOfferBy,
    rematchBy,
    tournamentContext,
    game,
    liveClock,
    orientation,
    setOrientation,
    viewPly,
    activePly,
    isViewingHistory,
    displayedFen,
    displayedLastMove,
    queuedPremove,
    setQueuedPremove,
    isGameOver,
    ratingOutcome,
    errorMessage,
    tournamentJoinStatus,
    retryTournamentJoin,
    clearError: () => setErrorMessage(null),
    soundEnabled,
    setSoundEnabled,
    findMatch,
    cancelSearch,
    createInviteRoom,
    joinInviteRoom,
    spectateGame,
    refreshActiveGames,
    leaveRoom,
    makeMove,
    resign,
    offerDraw,
    acceptDraw,
    declineDraw,
    requestRematch,
    flipBoard,
    setViewPly,
    reconnect,
  };
}
