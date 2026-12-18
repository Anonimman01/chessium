import {randomBytes} from 'node:crypto';
import type {Server as HttpServer} from 'node:http';
import {WebSocket, WebSocketServer} from 'ws';
import {
  ChessGameState,
  MoveInput,
  PieceColor,
  TIME_CONTROL_PRESETS,
  TOURNAMENT_TIME_CONTROLS,
  TimeControlConfig,
  acceptDrawAgreementState,
  applyLocalMove,
  computeLiveClock,
  createCustomTimeControl,
  createInitialGameState,
  isTerminalStatus,
  resignLocalMatch,
  resolveTimeoutState,
} from '../src/chess';
import type {LiveWsActivity, LiveWsUserPresence} from '../src/utils/presenceHelpers';

export type PreferredSide = 'w' | 'b' | 'random';

export interface PlayerIdentityPayload {
  id: string;
  username: string;
  rating: number | null;
  avatarUrl?: string;
  isGuest?: boolean;
}

export interface RoomTimeControlInput {
  presetId?: string;
  customMinutes?: number;
  customIncrement?: number;
}

interface ConnectedSocketMeta {
  socketId: string;
  ws: WebSocket;
  roomId: string | null;
  playerToken: string | null;
  spectatingRoomId: string | null;
  identity: PlayerIdentityPayload;
  isGuest: boolean;
  alive: boolean;
}

interface QueueEntry {
  socketId: string;
  timeControl: TimeControlConfig;
  preferredColor: PreferredSide;
  identity: PlayerIdentityPayload;
  enqueuedAt: number;
}

interface RoomPlayerSlot {
  token: string;
  socketId: string | null;
  identity: PlayerIdentityPayload;
  connected: boolean;
}

export interface TournamentMatchContext {
  tournamentId: string;
  tournamentName: string;
  format: 'round_robin' | 'single_elimination';
  matchId: string;
  roundName: string;
  expectedWhiteId: string;
  expectedBlackId: string;
}

export interface GameRoomRecord {
  id: string;
  inviteOnly: boolean;
  game: ChessGameState;
  whiteSlot: RoomPlayerSlot | null;
  blackSlot: RoomPlayerSlot | null;
  spectators: Set<string>;
  preferredHostColor: PreferredSide;
  drawOfferBy: PieceColor | null;
  rematchBy: {w: boolean; b: boolean};
  tournamentContext?: TournamentMatchContext;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LiveGameSummary {
  roomId: string;
  mode: ChessGameState['mode'];
  timeControl: TimeControlConfig;
  white: PlayerIdentityPayload;
  black: PlayerIdentityPayload;
  movesCount: number;
  spectatorCount: number;
  tournamentContext?: TournamentMatchContext;
  startedAtMs: number;
}

export interface LobbyStatsPayload {
  onlinePlayers: number;
  activeGames: number;
  queuedPlayers: number;
}

function generateId(bytes = 4): string {
  return randomBytes(bytes).toString('hex').toUpperCase();
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[buf[i] % alphabet.length];
  }
  return code;
}

function isGuestIdentityPayload(
  id: string,
  rawObj: Record<string, unknown>
): boolean {
  if (rawObj.isGuest === true) return true;
  const trimmed = id.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('guest-') ||
    lower === 'guest' ||
    lower === 'ssr-guest' ||
    lower === 'waiting-opponent'
  ) {
    return true;
  }
  return false;
}

function parseSocketIdentity(
  raw: unknown,
  fallbackId: string
): {identity: PlayerIdentityPayload; isGuest: boolean} {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawId = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
  const id = rawId || fallbackId;
  const isGuest = isGuestIdentityPayload(rawId, obj);
  const username =
    typeof obj.username === 'string' && obj.username.trim()
      ? obj.username.trim().slice(0, 32)
      : 'Игрок';
  const rating =
    typeof obj.rating === 'number' && Number.isFinite(obj.rating)
      ? Math.round(obj.rating)
      : null;
  const avatarUrl =
    typeof obj.avatarUrl === 'string' && obj.avatarUrl.trim()
      ? obj.avatarUrl.trim().slice(0, 256)
      : undefined;
  return {
    identity: {id, username, rating, avatarUrl},
    isGuest,
  };
}

export function resolveRoomTimeControl(
  input: RoomTimeControlInput | undefined
): TimeControlConfig {
  if (
    typeof input?.customMinutes === 'number' &&
    typeof input?.customIncrement === 'number'
  ) {
    const custom = createCustomTimeControl(
      input.customMinutes,
      input.customIncrement
    );
    if (custom.ok) return custom.config;
  }
  if (typeof input?.presetId === 'string') {
    const matched = TIME_CONTROL_PRESETS.find((p) => p.id === input.presetId);
    if (matched) return matched;
  }
  return TIME_CONTROL_PRESETS[2]; // 3+0 Blitz default
}

export function resolveTournamentTimeControl(raw: unknown): TimeControlConfig {
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.id === 'string') {
      const tPreset = TOURNAMENT_TIME_CONTROLS.find((p) => p.id === obj.id);
      if (tPreset) return tPreset;
      const rPreset = TIME_CONTROL_PRESETS.find((p) => p.id === obj.id);
      if (rPreset) return rPreset;
    }
    if (
      typeof obj.initialSeconds === 'number' &&
      Number.isFinite(obj.initialSeconds) &&
      obj.initialSeconds >= 60
    ) {
      const minutes = Math.max(1, Math.round(obj.initialSeconds / 60));
      const increment =
        typeof obj.incrementSeconds === 'number' &&
        Number.isFinite(obj.incrementSeconds)
          ? Math.max(0, Math.round(obj.incrementSeconds))
          : 0;
      const custom = createCustomTimeControl(minutes, increment);
      if (custom.ok) return custom.config;
    }
  }
  return resolveRoomTimeControl(raw as RoomTimeControlInput | undefined);
}

function chooseMatchColors(
  prefA: PreferredSide,
  prefB: PreferredSide
): {aColor: PieceColor; bColor: PieceColor} {
  if (prefA === 'w' && prefB !== 'w') return {aColor: 'w', bColor: 'b'};
  if (prefA === 'b' && prefB !== 'b') return {aColor: 'b', bColor: 'w'};
  if (prefB === 'w' && prefA !== 'w') return {aColor: 'b', bColor: 'w'};
  if (prefB === 'b' && prefA !== 'b') return {aColor: 'w', bColor: 'b'};
  const flip = randomBytes(1)[0] % 2 === 0;
  return flip ? {aColor: 'w', bColor: 'b'} : {aColor: 'b', bColor: 'w'};
}

export class ChessGameServerManager {
  private readonly clients = new Map<string, ConnectedSocketMeta>();
  private readonly rooms = new Map<string, GameRoomRecord>();
  private readonly tournamentRoomIds = new Map<string, string>();
  private readonly queue: QueueEntry[] = [];
  private clockInterval: ReturnType<typeof setInterval> | null = null;

  public startTimers(): void {
    if (this.clockInterval) return;
    this.clockInterval = setInterval(() => {
      this.checkClockTimeoutsAndCleanup(Date.now());
    }, 250);
  }

  public stopTimers(): void {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
  }

  public getStats(): LobbyStatsPayload {
    let activeGames = 0;
    for (const room of this.rooms.values()) {
      if (room.game.status === 'in_progress') {
        activeGames += 1;
      }
    }
    return {
      onlinePlayers: this.clients.size,
      activeGames,
      queuedPlayers: this.queue.length,
    };
  }

  public getActiveGamesSnapshot(limit = 25): LiveGameSummary[] {
    const items: Array<LiveGameSummary & {updatedAtMs: number}> = [];
    for (const room of this.rooms.values()) {
      if (room.game.status !== 'in_progress') continue;
      items.push({
        roomId: room.id,
        mode: room.game.mode,
        timeControl: room.game.timeControl,
        white: room.whiteSlot?.identity ?? {
          id: room.game.white.id,
          username: room.game.white.username,
          rating: room.game.white.rating ?? null,
          avatarUrl: room.game.white.avatarUrl,
        },
        black: room.blackSlot?.identity ?? {
          id: room.game.black.id,
          username: room.game.black.username,
          rating: room.game.black.rating ?? null,
          avatarUrl: room.game.black.avatarUrl,
        },
        movesCount: room.game.moves.length,
        spectatorCount: room.spectators.size,
        ...(room.tournamentContext ? {tournamentContext: room.tournamentContext} : {}),
        startedAtMs: room.createdAtMs,
        updatedAtMs: room.updatedAtMs,
      });
    }
    items.sort(
      (a, b) =>
        b.spectatorCount - a.spectatorCount ||
        b.updatedAtMs - a.updatedAtMs
    );
    return items.slice(0, limit).map(({updatedAtMs: _ignored, ...rest}) => rest);
  }

  public getConnectedUsersSnapshot(): LiveWsUserPresence[] {
    const activityPriority: Record<LiveWsActivity, number> = {
      in_game: 3,
      waiting_room: 2,
      searching: 1,
      online: 0,
    };
    const byUserId = new Map<string, LiveWsUserPresence>();

    for (const client of this.clients.values()) {
      if (client.isGuest || !client.identity.id) continue;

      let activity: LiveWsActivity = 'online';
      let timeControl: string | undefined;
      let roomId: string | undefined;

      if (client.roomId) {
        const room = this.rooms.get(client.roomId);
        if (room) {
          if (room.game.status === 'in_progress') {
            activity = 'in_game';
            timeControl = room.game.timeControl.displayTime;
            roomId = room.id;
          } else if (room.game.status === 'waiting') {
            activity = 'waiting_room';
            timeControl = room.game.timeControl.displayTime;
            roomId = room.id;
          }
        }
      }

      if (activity === 'online') {
        const queued = this.queue.find((entry) => entry.socketId === client.socketId);
        if (queued) {
          activity = 'searching';
          timeControl = queued.timeControl.displayTime;
        }
      }

      const existing = byUserId.get(client.identity.id);
      if (!existing) {
        byUserId.set(client.identity.id, {
          userId: client.identity.id,
          username: client.identity.username,
          avatarUrl: client.identity.avatarUrl,
          activity,
          timeControl,
          roomId,
          connectionsCount: 1,
        });
      } else {
        existing.connectionsCount += 1;
        if (activityPriority[activity] > activityPriority[existing.activity]) {
          existing.activity = activity;
          existing.timeControl = timeControl;
          existing.roomId = roomId;
        }
        if (!existing.avatarUrl && client.identity.avatarUrl) {
          existing.avatarUrl = client.identity.avatarUrl;
        }
      }
    }

    return Array.from(byUserId.values());
  }

  public registerConnection(ws: WebSocket): string {
    const socketId = generateId(8);
    const meta: ConnectedSocketMeta = {
      socketId,
      ws,
      roomId: null,
      playerToken: null,
      spectatingRoomId: null,
      identity: {id: `guest-${socketId}`, username: 'Игрок', rating: null},
      isGuest: true,
      alive: true,
    };
    this.clients.set(socketId, meta);
    this.sendToClient(meta, {
      type: 'connected',
      socketId,
      capabilities: ['tournament_match', 'spectate_room'],
      stats: this.getStats(),
      activeGamesList: this.getActiveGamesSnapshot(),
      serverNow: Date.now(),
    });
    this.broadcastLobbyStats();
    return socketId;
  }

  public markAlive(socketId: string): void {
    const client = this.clients.get(socketId);
    if (client) client.alive = true;
  }

  public handleDisconnect(socketId: string): void {
    const client = this.clients.get(socketId);
    if (!client) return;

    this.removeFromQueue(socketId);
    this.detachClientFromSpectatingRoom(client);

    if (client.roomId && client.playerToken) {
      const room = this.rooms.get(client.roomId);
      if (room) {
        if (room.whiteSlot?.token === client.playerToken) {
          room.whiteSlot.connected = false;
          room.whiteSlot.socketId = null;
          this.broadcastRoomState(room);
        } else if (room.blackSlot?.token === client.playerToken) {
          room.blackSlot.connected = false;
          room.blackSlot.socketId = null;
          this.broadcastRoomState(room);
        }
        if (
          room.game.status === 'waiting' &&
          !room.whiteSlot?.connected &&
          !room.blackSlot?.connected
        ) {
          this.deleteRoom(room.id);
        }
      }
    }

    this.clients.delete(socketId);
    this.broadcastLobbyStats();
  }

  public handleMessage(socketId: string, rawData: string): void {
    const client = this.clients.get(socketId);
    if (!client) return;

    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawData);
      if (typeof parsed !== 'object' || parsed === null) return;
      msg = parsed as Record<string, unknown>;
    } catch {
      this.sendError(client, 'Некорректное сообщение.');
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';
    if (msg.identity !== undefined) {
      const parsed = parseSocketIdentity(msg.identity, `guest-${socketId}`);
      client.identity = parsed.identity;
      client.isGuest = parsed.isGuest;
    }

    switch (type) {
      case 'ping':
        this.sendToClient(client, {type: 'pong', serverNow: Date.now()});
        break;
      case 'get_active_games':
        this.sendToClient(client, {
          type: 'active_games_list',
          activeGamesList: this.getActiveGamesSnapshot(),
          serverNow: Date.now(),
        });
        break;
      case 'spectate_room':
        this.handleSpectateRoom(client, msg);
        break;
      case 'leave_spectate':
        this.handleLeaveSpectate(client);
        break;
      case 'join_queue':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleJoinQueue(client, msg);
        break;
      case 'leave_queue':
        this.removeFromQueue(socketId);
        this.sendToClient(client, {type: 'queue_left'});
        this.broadcastLobbyStats();
        break;
      case 'create_room':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleCreateRoom(client, msg);
        break;
      case 'join_room':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleJoinRoom(client, msg);
        break;
      case 'join_tournament_match':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleJoinTournamentMatch(client, msg);
        break;
      case 'rejoin_room':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleRejoinRoom(client, msg);
        break;
      case 'leave_room':
        this.handleLeaveRoom(client);
        break;
      case 'make_move':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleMakeMove(client, msg);
        break;
      case 'resign':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleResign(client);
        break;
      case 'offer_draw':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleOfferDraw(client);
        break;
      case 'accept_draw':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleAcceptDraw(client);
        break;
      case 'decline_draw':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleDeclineDraw(client);
        break;
      case 'request_rematch':
        if (!this.requireAuthenticatedClient(client)) return;
        this.handleRequestRematch(client);
        break;
      default:
        break;
    }
  }

  private requireAuthenticatedClient(client: ConnectedSocketMeta): boolean {
    if (!client.isGuest) return true;
    this.sendError(client, 'Для игры необходимо войти в аккаунт.');
    return false;
  }

  private removeFromQueue(socketId: string): void {
    const idx = this.queue.findIndex((entry) => entry.socketId === socketId);
    if (idx >= 0) {
      this.queue.splice(idx, 1);
    }
  }

  private handleJoinQueue(
    client: ConnectedSocketMeta,
    msg: Record<string, unknown>
  ): void {
    this.detachClientFromSpectatingRoom(client);
    this.detachClientFromWaitingRoom(client);
    this.removeFromQueue(client.socketId);

    const timeControl = resolveRoomTimeControl(
      msg.timeControl as RoomTimeControlInput | undefined
    );
    const preferredColor: PreferredSide =
      msg.preferredColor === 'w' || msg.preferredColor === 'b'
        ? msg.preferredColor
        : 'random';

    // Find compatible waiting opponent with same timeControl displayTime
    const opponentIdx = this.queue.findIndex(
      (entry) =>
        entry.socketId !== client.socketId &&
        entry.timeControl.id === timeControl.id &&
        entry.identity.id !== client.identity.id
    );

    if (opponentIdx === -1) {
      this.queue.push({
        socketId: client.socketId,
        timeControl,
        preferredColor,
        identity: client.identity,
        enqueuedAt: Date.now(),
      });
      this.sendToClient(client, {
        type: 'queue_joined',
        timeControl,
        stats: this.getStats(),
      });
      this.broadcastLobbyStats();
      return;
    }

    const [opponentEntry] = this.queue.splice(opponentIdx, 1);
    const opponentClient = this.clients.get(opponentEntry.socketId);
    if (!opponentClient) {
      this.handleJoinQueue(client, msg);
      return;
    }

    const {aColor} = chooseMatchColors(
      opponentEntry.preferredColor,
      preferredColor
    );

    const whiteClient = aColor === 'w' ? opponentClient : client;
    const blackClient = aColor === 'w' ? client : opponentClient;
    const whiteIdentity = aColor === 'w' ? opponentEntry.identity : client.identity;
    const blackIdentity = aColor === 'w' ? client.identity : opponentEntry.identity;

    const room = this.createActiveRoom({
      timeControl,
      inviteOnly: false,
      whiteClient,
      blackClient,
      whiteIdentity,
      blackIdentity,
    });

    this.notifyRoomJoined(room, whiteClient, 'w', room.whiteSlot!.token, true);
    this.notifyRoomJoined(room, blackClient, 'b', room.blackSlot!.token, true);
    this.broadcastLobbyStats();
  }

  private handleCreateRoom(
    client: ConnectedSocketMeta,
    msg: Record<string, unknown>
  ): void {
    this.detachClientFromSpectatingRoom(client);
    this.detachClientFromWaitingRoom(client);
    this.removeFromQueue(client.socketId);

    const timeControl = resolveRoomTimeControl(
      msg.timeControl as RoomTimeControlInput | undefined
    );
    const preferredColor: PreferredSide =
      msg.preferredColor === 'w' || msg.preferredColor === 'b'
        ? msg.preferredColor
        : 'random';

    const assignedHostColor: PieceColor =
      preferredColor === 'random'
        ? randomBytes(1)[0] % 2 === 0
          ? 'w'
          : 'b'
        : preferredColor;

    let roomId = generateRoomCode();
    while (this.rooms.has(roomId)) {
      roomId = generateRoomCode();
    }

    const hostToken = generateId(12);
    const placeholderOpponent = {
      id: 'waiting-opponent',
      username: 'Ожидание соперника...',
      rating: null,
    };

    const game = createInitialGameState({
      id: roomId,
      mode: 'casual',
      timeControl,
      white: assignedHostColor === 'w' ? client.identity : placeholderOpponent,
      black: assignedHostColor === 'b' ? client.identity : placeholderOpponent,
    });

    const hostSlot: RoomPlayerSlot = {
      token: hostToken,
      socketId: client.socketId,
      identity: client.identity,
      connected: true,
    };

    const room: GameRoomRecord = {
      id: roomId,
      inviteOnly: true,
      game,
      whiteSlot: assignedHostColor === 'w' ? hostSlot : null,
      blackSlot: assignedHostColor === 'b' ? hostSlot : null,
      spectators: new Set<string>(),
      preferredHostColor: preferredColor,
      drawOfferBy: null,
      rematchBy: {w: false, b: false},
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };

    this.rooms.set(roomId, room);
    client.roomId = roomId;
    client.playerToken = hostToken;

    this.notifyRoomJoined(room, client, assignedHostColor, hostToken, false);
    this.broadcastLobbyStats();
  }

  private handleJoinRoom(
    client: ConnectedSocketMeta,
    msg: Record<string, unknown>
  ): void {
    this.detachClientFromSpectatingRoom(client);
    const rawRoomId =
      typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
    const room = this.rooms.get(rawRoomId);
    if (!room) {
      this.sendError(client, 'Комната не найдена или уже закрыта.');
      return;
    }

    // Rejoin if caller already owns a slot via token
    const token =
      typeof msg.playerToken === 'string' ? msg.playerToken.trim() : '';
    if (token) {
      if (room.whiteSlot?.token === token) {
        this.rebindSlot(room, room.whiteSlot, 'w', client);
        return;
      }
      if (room.blackSlot?.token === token) {
        this.rebindSlot(room, room.blackSlot, 'b', client);
        return;
      }
    }

    if (room.game.status !== 'waiting') {
      this.sendError(client, 'В этой комнате уже идёт или завершена партия.');
      return;
    }

    if (
      room.whiteSlot?.socketId === client.socketId ||
      room.blackSlot?.socketId === client.socketId
    ) {
      return;
    }

    this.removeFromQueue(client.socketId);
    const guestColor: PieceColor = room.whiteSlot ? 'b' : 'w';
    const guestToken = generateId(12);
    const guestSlot: RoomPlayerSlot = {
      token: guestToken,
      socketId: client.socketId,
      identity: client.identity,
      connected: true,
    };

    if (guestColor === 'w') {
      room.whiteSlot = guestSlot;
      room.game = {
        ...room.game,
        white: {...client.identity, color: 'w'},
      };
    } else {
      room.blackSlot = guestSlot;
      room.game = {
        ...room.game,
        black: {...client.identity, color: 'b'},
      };
    }

    room.game = {
      ...room.game,
      status: 'in_progress',
      isPaused: false,
      clock: {
        ...room.game.clock,
        activeColor: 'w',
        lastTickAt: null, // Clocks start ticking as soon as White plays move 1
      },
    };
    room.updatedAtMs = Date.now();

    client.roomId = room.id;
    client.playerToken = guestToken;

    if (room.whiteSlot) {
      const wClient = room.whiteSlot.socketId
        ? this.clients.get(room.whiteSlot.socketId)
        : undefined;
      if (wClient) {
        this.notifyRoomJoined(room, wClient, 'w', room.whiteSlot.token, true);
      }
    }
    if (room.blackSlot) {
      const bClient = room.blackSlot.socketId
        ? this.clients.get(room.blackSlot.socketId)
        : undefined;
      if (bClient) {
        this.notifyRoomJoined(room, bClient, 'b', room.blackSlot.token, true);
      }
    }
    this.broadcastLobbyStats();
  }

  private handleRejoinRoom(
    client: ConnectedSocketMeta,
    msg: Record<string, unknown>
  ): void {
    this.detachClientFromSpectatingRoom(client);
    const rawRoomId =
      typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
    const token =
      typeof msg.playerToken === 'string' ? msg.playerToken.trim() : '';
    if (!rawRoomId || !token) return;

    const room = this.rooms.get(rawRoomId);
    if (!room) {
      this.sendToClient(client, {type: 'room_expired', roomId: rawRoomId});
      return;
    }

    if (room.whiteSlot?.token === token) {
      this.rebindSlot(room, room.whiteSlot, 'w', client);
      return;
    }
    if (room.blackSlot?.token === token) {
      this.rebindSlot(room, room.blackSlot, 'b', client);
      return;
    }
    this.sendToClient(client, {type: 'room_expired', roomId: rawRoomId});
  }

  private rebindSlot(
    room: GameRoomRecord,
    slot: RoomPlayerSlot,
    color: PieceColor,
    client: ConnectedSocketMeta
  ): void {
    slot.socketId = client.socketId;
    slot.connected = true;
    client.roomId = room.id;
    client.playerToken = slot.token;
    this.notifyRoomJoined(
      room,
      client,
      color,
      slot.token,
      room.game.status !== 'waiting'
    );
    this.broadcastRoomState(room);
  }

  private buildTournamentRoomKey(tournamentId: string, matchId: string): string {
    return `${tournamentId}::${matchId}`;
  }

  private deleteRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (room) {
      for (const specSocketId of room.spectators) {
        const specClient = this.clients.get(specSocketId);
        if (specClient) {
          specClient.spectatingRoomId = null;
          this.sendToClient(specClient, {type: 'room_expired', roomId});
        }
      }
      room.spectators.clear();
      if (room.tournamentContext) {
        const key = this.buildTournamentRoomKey(
          room.tournamentContext.tournamentId,
          room.tournamentContext.matchId
        );
        if (this.tournamentRoomIds.get(key) === roomId) {
          this.tournamentRoomIds.delete(key);
        }
      }
    }
    this.rooms.delete(roomId);
  }

  private handleJoinTournamentMatch(
    client: ConnectedSocketMeta,
    msg: Record<string, unknown>
  ): void {
    this.detachClientFromSpectatingRoom(client);
    const tournamentId =
      typeof msg.tournamentId === 'string' ? msg.tournamentId.trim().slice(0, 128) : '';
    const matchId =
      typeof msg.matchId === 'string' ? msg.matchId.trim().slice(0, 128) : '';
    const tournamentName =
      typeof msg.tournamentName === 'string' && msg.tournamentName.trim()
        ? msg.tournamentName.trim().slice(0, 120)
        : 'Турнир';
    const roundName =
      typeof msg.roundName === 'string' && msg.roundName.trim()
        ? msg.roundName.trim().slice(0, 64)
        : 'Матч';
    const format =
      msg.format === 'single_elimination'
        ? 'single_elimination'
        : msg.format === 'round_robin'
          ? 'round_robin'
          : null;
    const expectedWhiteId =
      typeof msg.expectedWhiteId === 'string'
        ? msg.expectedWhiteId.trim().slice(0, 128)
        : '';
    const expectedBlackId =
      typeof msg.expectedBlackId === 'string'
        ? msg.expectedBlackId.trim().slice(0, 128)
        : '';

    if (
      !tournamentId ||
      !matchId ||
      !format ||
      !expectedWhiteId ||
      !expectedBlackId ||
      expectedWhiteId === expectedBlackId
    ) {
      this.sendError(client, 'Некорректные данные турнирного матча.');
      return;
    }

    if (
      client.identity.id !== expectedWhiteId &&
      client.identity.id !== expectedBlackId
    ) {
      this.sendError(client, 'Вы не являетесь участником этого турнирного матча.');
      return;
    }

    const myColor: PieceColor =
      client.identity.id === expectedWhiteId ? 'w' : 'b';
    const key = this.buildTournamentRoomKey(tournamentId, matchId);
    const existingRoomId = this.tournamentRoomIds.get(key);
    const existingRoom = existingRoomId ? this.rooms.get(existingRoomId) : undefined;

    if (existingRoomId && !existingRoom) {
      this.tournamentRoomIds.delete(key);
    }

    if (existingRoom) {
      if (existingRoom.whiteSlot?.identity.id === client.identity.id) {
        if (client.roomId && client.roomId !== existingRoom.id) {
          this.detachClientFromWaitingRoom(client);
        }
        this.removeFromQueue(client.socketId);
        this.rebindSlot(existingRoom, existingRoom.whiteSlot, 'w', client);
        return;
      }

      if (existingRoom.blackSlot?.identity.id === client.identity.id) {
        if (client.roomId && client.roomId !== existingRoom.id) {
          this.detachClientFromWaitingRoom(client);
        }
        this.removeFromQueue(client.socketId);
        this.rebindSlot(existingRoom, existingRoom.blackSlot, 'b', client);
        return;
      }

      if (existingRoom.game.status !== 'waiting') {
        this.sendError(client, 'Этот турнирный матч уже идёт или завершён.');
        return;
      }

      const targetSlotAlreadyOccupied =
        (myColor === 'w' && existingRoom.whiteSlot !== null) ||
        (myColor === 'b' && existingRoom.blackSlot !== null);
      if (targetSlotAlreadyOccupied) {
        this.sendError(client, 'Место в турнирном матче уже занято.');
        return;
      }

      if (client.roomId && client.roomId !== existingRoom.id) {
        this.detachClientFromWaitingRoom(client);
      }
      this.removeFromQueue(client.socketId);

      const joinToken = generateId(12);
      const joinSlot: RoomPlayerSlot = {
        token: joinToken,
        socketId: client.socketId,
        identity: client.identity,
        connected: true,
      };

      if (myColor === 'w') {
        existingRoom.whiteSlot = joinSlot;
        existingRoom.game = {
          ...existingRoom.game,
          white: {...client.identity, color: 'w'},
        };
      } else {
        existingRoom.blackSlot = joinSlot;
        existingRoom.game = {
          ...existingRoom.game,
          black: {...client.identity, color: 'b'},
        };
      }

      existingRoom.game = {
        ...existingRoom.game,
        status: 'in_progress',
        isPaused: false,
        clock: {
          ...existingRoom.game.clock,
          activeColor: 'w',
          lastTickAt: null,
        },
      };
      existingRoom.updatedAtMs = Date.now();

      client.roomId = existingRoom.id;
      client.playerToken = joinToken;

      if (existingRoom.whiteSlot?.socketId) {
        const wClient = this.clients.get(existingRoom.whiteSlot.socketId);
        if (wClient) {
          this.notifyRoomJoined(
            existingRoom,
            wClient,
            'w',
            existingRoom.whiteSlot.token,
            true
          );
        }
      }
      if (existingRoom.blackSlot?.socketId) {
        const bClient = this.clients.get(existingRoom.blackSlot.socketId);
        if (bClient) {
          this.notifyRoomJoined(
            existingRoom,
            bClient,
            'b',
            existingRoom.blackSlot.token,
            true
          );
        }
      }
      this.broadcastLobbyStats();
      return;
    }

    this.detachClientFromWaitingRoom(client);
    this.removeFromQueue(client.socketId);

    const timeControl = resolveTournamentTimeControl(msg.timeControl);
    let roomId = generateRoomCode();
    while (this.rooms.has(roomId)) {
      roomId = generateRoomCode();
    }

    const hostToken = generateId(12);
    const opponentName =
      myColor === 'w'
        ? typeof msg.expectedBlackName === 'string' && msg.expectedBlackName.trim()
          ? msg.expectedBlackName.trim().slice(0, 48)
          : 'Ожидание соперника...'
        : typeof msg.expectedWhiteName === 'string' && msg.expectedWhiteName.trim()
          ? msg.expectedWhiteName.trim().slice(0, 48)
          : 'Ожидание соперника...';

    const placeholderOpponent: PlayerIdentityPayload = {
      id: myColor === 'w' ? expectedBlackId : expectedWhiteId,
      username: opponentName,
      rating: null,
    };

    const game = createInitialGameState({
      id: roomId,
      mode: 'tournament',
      timeControl,
      white: myColor === 'w' ? client.identity : placeholderOpponent,
      black: myColor === 'b' ? client.identity : placeholderOpponent,
    });

    const hostSlot: RoomPlayerSlot = {
      token: hostToken,
      socketId: client.socketId,
      identity: client.identity,
      connected: true,
    };

    const tournamentContext: TournamentMatchContext = {
      tournamentId,
      tournamentName,
      format,
      matchId,
      roundName,
      expectedWhiteId,
      expectedBlackId,
    };

    const room: GameRoomRecord = {
      id: roomId,
      inviteOnly: true,
      game,
      whiteSlot: myColor === 'w' ? hostSlot : null,
      blackSlot: myColor === 'b' ? hostSlot : null,
      spectators: new Set<string>(),
      preferredHostColor: myColor,
      drawOfferBy: null,
      rematchBy: {w: false, b: false},
      tournamentContext,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };

    this.rooms.set(roomId, room);
    this.tournamentRoomIds.set(key, roomId);
    client.roomId = roomId;
    client.playerToken = hostToken;

    this.notifyRoomJoined(room, client, myColor, hostToken, false);
    this.broadcastLobbyStats();
  }

  private handleSpectateRoom(
    client: ConnectedSocketMeta,
    msg: Record<string, unknown>
  ): void {
    const rawRoomId =
      typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
    const tournamentId =
      typeof msg.tournamentId === 'string' ? msg.tournamentId.trim() : '';
    const matchId =
      typeof msg.matchId === 'string' ? msg.matchId.trim() : '';
    const targetUserId =
      typeof msg.targetUserId === 'string' ? msg.targetUserId.trim() : '';

    let room: GameRoomRecord | undefined;
    if (rawRoomId) {
      room = this.rooms.get(rawRoomId);
    } else if (tournamentId && matchId) {
      const mappedId = this.tournamentRoomIds.get(
        this.buildTournamentRoomKey(tournamentId, matchId)
      );
      if (mappedId) {
        room = this.rooms.get(mappedId);
      }
    } else if (targetUserId) {
      for (const candidate of this.rooms.values()) {
        const matchesUser =
          candidate.whiteSlot?.identity.id === targetUserId ||
          candidate.blackSlot?.identity.id === targetUserId;
        if (!matchesUser) continue;
        if (candidate.game.status === 'in_progress') {
          room = candidate;
          break;
        }
        if (!room && candidate.game.status !== 'waiting') {
          room = candidate;
        }
      }
    }

    if (!room) {
      this.sendError(client, 'Активная партия не найдена или уже завершена.');
      return;
    }

    if (room.game.status === 'waiting') {
      this.sendError(client, 'Партия ещё не началась — ожидание второго игрока.');
      return;
    }

    if (
      !client.isGuest &&
      (room.whiteSlot?.identity.id === client.identity.id ||
        room.blackSlot?.identity.id === client.identity.id)
    ) {
      this.sendError(client, 'Вы участник этой партии — подключитесь как игрок.');
      return;
    }

    this.detachClientFromWaitingRoom(client);
    this.removeFromQueue(client.socketId);
    this.detachClientFromSpectatingRoom(client, room.id);

    room.spectators.add(client.socketId);
    client.spectatingRoomId = room.id;

    this.sendToClient(client, this.buildSpectatorPayload('spectating_started', room));
    this.broadcastRoomState(room);
    this.broadcastLobbyStats();
  }

  private handleLeaveSpectate(client: ConnectedSocketMeta): void {
    const hadSpectating = Boolean(client.spectatingRoomId);
    this.detachClientFromSpectatingRoom(client);
    this.sendToClient(client, {type: 'room_left'});
    if (hadSpectating) {
      this.broadcastLobbyStats();
    }
  }

  private detachClientFromSpectatingRoom(
    client: ConnectedSocketMeta,
    keepRoomId?: string
  ): void {
    const prevRoomId = client.spectatingRoomId;
    if (!prevRoomId || prevRoomId === keepRoomId) return;
    client.spectatingRoomId = null;
    const room = this.rooms.get(prevRoomId);
    if (!room) return;
    if (room.spectators.delete(client.socketId)) {
      this.broadcastRoomState(room);
    }
  }

  private handleLeaveRoom(client: ConnectedSocketMeta): void {
    this.detachClientFromSpectatingRoom(client);
    this.detachClientFromWaitingRoom(client);
    client.roomId = null;
    client.playerToken = null;
    this.sendToClient(client, {type: 'room_left'});
    this.broadcastLobbyStats();
  }

  private detachClientFromWaitingRoom(client: ConnectedSocketMeta): void {
    if (!client.roomId || !client.playerToken) return;
    const room = this.rooms.get(client.roomId);
    if (!room) return;
    if (room.game.status === 'waiting') {
      this.deleteRoom(room.id);
    }
    client.roomId = null;
    client.playerToken = null;
  }

  private createActiveRoom(params: {
    timeControl: TimeControlConfig;
    inviteOnly: boolean;
    whiteClient: ConnectedSocketMeta;
    blackClient: ConnectedSocketMeta;
    whiteIdentity: PlayerIdentityPayload;
    blackIdentity: PlayerIdentityPayload;
  }): GameRoomRecord {
    let roomId = generateRoomCode();
    while (this.rooms.has(roomId)) {
      roomId = generateRoomCode();
    }

    const whiteToken = generateId(12);
    const blackToken = generateId(12);

    const baseGame = createInitialGameState({
      id: roomId,
      mode: 'casual',
      timeControl: params.timeControl,
      white: params.whiteIdentity,
      black: params.blackIdentity,
    });

    const game: ChessGameState = {
      ...baseGame,
      status: 'in_progress',
      isPaused: false,
      clock: {
        ...baseGame.clock,
        activeColor: 'w',
        lastTickAt: null,
      },
    };

    const room: GameRoomRecord = {
      id: roomId,
      inviteOnly: params.inviteOnly,
      game,
      whiteSlot: {
        token: whiteToken,
        socketId: params.whiteClient.socketId,
        identity: params.whiteIdentity,
        connected: true,
      },
      blackSlot: {
        token: blackToken,
        socketId: params.blackClient.socketId,
        identity: params.blackIdentity,
        connected: true,
      },
      spectators: new Set<string>(),
      preferredHostColor: 'random',
      drawOfferBy: null,
      rematchBy: {w: false, b: false},
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };

    this.rooms.set(roomId, room);
    params.whiteClient.roomId = roomId;
    params.whiteClient.playerToken = whiteToken;
    params.blackClient.roomId = roomId;
    params.blackClient.playerToken = blackToken;
    return room;
  }

  private getClientRoomAndColor(
    client: ConnectedSocketMeta
  ): {room: GameRoomRecord; color: PieceColor} | null {
    if (!client.roomId || !client.playerToken) return null;
    const room = this.rooms.get(client.roomId);
    if (!room) return null;
    if (room.whiteSlot?.token === client.playerToken) return {room, color: 'w'};
    if (room.blackSlot?.token === client.playerToken) return {room, color: 'b'};
    return null;
  }

  private handleMakeMove(
    client: ConnectedSocketMeta,
    msg: Record<string, unknown>
  ): void {
    const ctx = this.getClientRoomAndColor(client);
    if (!ctx) {
      this.sendError(client, 'Активная партия не найдена.');
      return;
    }

    const {room, color} = ctx;
    if (room.game.status !== 'in_progress') {
      this.sendError(client, 'Партия ещё не началась или уже завершена.');
      return;
    }

    if (room.game.turn !== color) {
      this.sendError(client, 'Сейчас ход соперника.');
      this.broadcastRoomState(room);
      return;
    }

    const rawMove = msg.move as MoveInput | undefined;
    if (
      !rawMove ||
      typeof rawMove.from !== 'string' ||
      typeof rawMove.to !== 'string'
    ) {
      this.sendError(client, 'Некорректный формат хода.');
      return;
    }

    const nowMs = Date.now();
    const liveBefore = computeLiveClock(room.game, nowMs);
    if (liveBefore.expiredColor) {
      room.game = resolveTimeoutState(room.game, liveBefore.expiredColor);
      room.updatedAtMs = nowMs;
      this.broadcastRoomState(room);
      return;
    }

    const res = applyLocalMove(
      room.game,
      {
        from: rawMove.from,
        to: rawMove.to,
        promotion: rawMove.promotion,
      },
      nowMs
    );

    if (!res.ok) {
      this.sendError(client, res.error);
      this.broadcastRoomState(room);
      return;
    }

    room.game = res.state;
    room.drawOfferBy = null;
    room.updatedAtMs = nowMs;
    this.broadcastRoomState(room);
    if (isTerminalStatus(room.game.status)) {
      this.broadcastLobbyStats();
    }
  }

  private handleResign(client: ConnectedSocketMeta): void {
    const ctx = this.getClientRoomAndColor(client);
    if (!ctx) return;
    const {room, color} = ctx;
    if (room.game.status !== 'in_progress') return;

    const nowMs = Date.now();
    room.game = resignLocalMatch(room.game, color, nowMs);
    room.drawOfferBy = null;
    room.updatedAtMs = nowMs;
    this.broadcastRoomState(room);
    this.broadcastLobbyStats();
  }

  private handleOfferDraw(client: ConnectedSocketMeta): void {
    const ctx = this.getClientRoomAndColor(client);
    if (!ctx) return;
    const {room, color} = ctx;
    if (room.game.status !== 'in_progress' || room.game.moves.length === 0) {
      return;
    }
    if (room.drawOfferBy !== null) return;
    room.drawOfferBy = color;
    room.updatedAtMs = Date.now();
    this.broadcastRoomState(room);
  }

  private handleAcceptDraw(client: ConnectedSocketMeta): void {
    const ctx = this.getClientRoomAndColor(client);
    if (!ctx) return;
    const {room, color} = ctx;
    if (room.game.status !== 'in_progress') return;
    if (room.drawOfferBy === null || room.drawOfferBy === color) return;

    const nowMs = Date.now();
    room.game = acceptDrawAgreementState(room.game, nowMs);
    room.drawOfferBy = null;
    room.updatedAtMs = nowMs;
    this.broadcastRoomState(room);
    this.broadcastLobbyStats();
  }

  private handleDeclineDraw(client: ConnectedSocketMeta): void {
    const ctx = this.getClientRoomAndColor(client);
    if (!ctx) return;
    const {room, color} = ctx;
    if (room.drawOfferBy === null || room.drawOfferBy === color) return;
    room.drawOfferBy = null;
    room.updatedAtMs = Date.now();
    this.broadcastRoomState(room);
  }

  private handleRequestRematch(client: ConnectedSocketMeta): void {
    const ctx = this.getClientRoomAndColor(client);
    if (!ctx) return;
    const {room, color} = ctx;
    if (!isTerminalStatus(room.game.status)) return;
    if (!room.whiteSlot || !room.blackSlot) return;

    if (
      room.tournamentContext &&
      (room.tournamentContext.format !== 'single_elimination' ||
        room.game.winner !== 'draw')
    ) {
      this.sendError(
        client,
        'В турнирном матче переигровка доступна только после ничьей в системе на выбывание.'
      );
      return;
    }

    room.rematchBy[color] = true;
    room.updatedAtMs = Date.now();

    if (room.rematchBy.w && room.rematchBy.b) {
      // Swap colors for rematch
      const prevWhite = room.whiteSlot;
      const prevBlack = room.blackSlot;
      room.whiteSlot = prevBlack;
      room.blackSlot = prevWhite;

      const fresh = createInitialGameState({
        id: room.id,
        mode: room.game.mode,
        timeControl: room.game.timeControl,
        white: room.whiteSlot.identity,
        black: room.blackSlot.identity,
      });

      room.game = {
        ...fresh,
        status: 'in_progress',
        isPaused: false,
        clock: {
          ...fresh.clock,
          activeColor: 'w',
          lastTickAt: null,
        },
      };
      room.drawOfferBy = null;
      room.rematchBy = {w: false, b: false};

      const wClient = room.whiteSlot.socketId
        ? this.clients.get(room.whiteSlot.socketId)
        : undefined;
      const bClient = room.blackSlot.socketId
        ? this.clients.get(room.blackSlot.socketId)
        : undefined;

      if (wClient) {
        this.notifyRoomJoined(room, wClient, 'w', room.whiteSlot.token, true);
      }
      if (bClient) {
        this.notifyRoomJoined(room, bClient, 'b', room.blackSlot.token, true);
      }
      for (const specSocketId of room.spectators) {
        const specClient = this.clients.get(specSocketId);
        if (specClient) {
          this.sendToClient(
            specClient,
            this.buildSpectatorPayload('spectating_started', room)
          );
        }
      }
      this.broadcastLobbyStats();
      return;
    }

    this.broadcastRoomState(room);
  }

  public checkClockTimeoutsAndCleanup(nowMs: number): void {
    const staleThresholdMs = 30 * 60 * 1000;
    let statsDirty = false;

    for (const [roomId, room] of this.rooms.entries()) {
      if (room.game.status === 'in_progress') {
        const live = computeLiveClock(room.game, nowMs);
        if (live.expiredColor) {
          room.game = resolveTimeoutState(room.game, live.expiredColor);
          room.drawOfferBy = null;
          room.updatedAtMs = nowMs;
          this.broadcastRoomState(room);
          statsDirty = true;
        }
      }

      if (
        nowMs - room.updatedAtMs > staleThresholdMs &&
        !room.whiteSlot?.connected &&
        !room.blackSlot?.connected &&
        room.spectators.size === 0
      ) {
        this.deleteRoom(roomId);
      }
    }

    if (statsDirty) {
      this.broadcastLobbyStats();
    }
  }

  private buildSpectatorPayload(
    type: 'spectating_started' | 'spectate_updated',
    room: GameRoomRecord
  ) {
    return {
      type,
      roomId: room.id,
      game: room.game,
      drawOfferBy: room.drawOfferBy,
      rematchBy: room.rematchBy,
      ...(room.tournamentContext
        ? {tournamentContext: room.tournamentContext}
        : {}),
      whiteConnected: Boolean(room.whiteSlot?.connected),
      blackConnected: Boolean(room.blackSlot?.connected),
      spectatorCount: room.spectators.size,
      serverNow: Date.now(),
    };
  }

  private notifyRoomJoined(
    room: GameRoomRecord,
    client: ConnectedSocketMeta,
    myColor: PieceColor,
    playerToken: string,
    started: boolean
  ): void {
    this.sendToClient(client, {
      type: started ? 'match_started' : 'room_created',
      roomId: room.id,
      myColor,
      playerToken,
      game: room.game,
      drawOfferBy: room.drawOfferBy,
      rematchBy: room.rematchBy,
      ...(room.tournamentContext
        ? {tournamentContext: room.tournamentContext}
        : {}),
      opponentConnected:
        myColor === 'w'
          ? Boolean(room.blackSlot?.connected)
          : Boolean(room.whiteSlot?.connected),
      spectatorCount: room.spectators.size,
      serverNow: Date.now(),
    });
  }

  private broadcastRoomState(room: GameRoomRecord): void {
    const now = Date.now();
    const sendForSlot = (
      slot: RoomPlayerSlot | null,
      myColor: PieceColor,
      opponentSlot: RoomPlayerSlot | null
    ) => {
      if (!slot?.socketId) return;
      const client = this.clients.get(slot.socketId);
      if (!client) return;
      this.sendToClient(client, {
        type: 'game_updated',
        roomId: room.id,
        myColor,
        game: room.game,
        drawOfferBy: room.drawOfferBy,
        rematchBy: room.rematchBy,
        ...(room.tournamentContext
          ? {tournamentContext: room.tournamentContext}
          : {}),
        opponentConnected: Boolean(opponentSlot?.connected),
        spectatorCount: room.spectators.size,
        serverNow: now,
      });
    };

    sendForSlot(room.whiteSlot, 'w', room.blackSlot);
    sendForSlot(room.blackSlot, 'b', room.whiteSlot);

    if (room.spectators.size > 0) {
      const spectatorPayload = this.buildSpectatorPayload('spectate_updated', room);
      for (const specSocketId of Array.from(room.spectators)) {
        const specClient = this.clients.get(specSocketId);
        if (!specClient) {
          room.spectators.delete(specSocketId);
          continue;
        }
        this.sendToClient(specClient, spectatorPayload);
      }
    }
  }

  private broadcastLobbyStats(): void {
    const payload = {
      type: 'lobby_stats',
      stats: this.getStats(),
      activeGamesList: this.getActiveGamesSnapshot(),
      serverNow: Date.now(),
    };
    for (const client of this.clients.values()) {
      this.sendToClient(client, payload);
    }
  }

  private sendError(client: ConnectedSocketMeta, message: string): void {
    this.sendToClient(client, {type: 'error', message});
  }

  private sendToClient(client: ConnectedSocketMeta, data: unknown): void {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    try {
      client.ws.send(JSON.stringify(data));
    } catch {
      // ignore closed socket error
    }
  }
}

export function attachChessGameWebSocketServer(
  httpServer: HttpServer,
  path = '/ws'
): {wss: WebSocketServer; manager: ChessGameServerManager} {
  const manager = new ChessGameServerManager();
  manager.startTimers();

  const wss = new WebSocketServer({server: httpServer, path});

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 25_000);

  wss.on('connection', (ws) => {
    const socketId = manager.registerConnection(ws);

    ws.on('pong', () => {
      manager.markAlive(socketId);
    });

    ws.on('message', (data) => {
      manager.handleMessage(socketId, data.toString());
    });

    ws.on('close', () => {
      manager.handleDisconnect(socketId);
    });

    ws.on('error', () => {
      manager.handleDisconnect(socketId);
    });
  });

  wss.on('close', () => {
    clearInterval(heartbeat);
    manager.stopTimers();
  });

  return {wss, manager};
}
