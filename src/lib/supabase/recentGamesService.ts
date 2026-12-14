import type {SupabaseClient} from '@supabase/supabase-js';
import {
  GameResultReason,
  RECENT_GAME_VIEW_MAX_MS,
  RecentPlayedGameRecord,
  StorageLike,
  isRecentGameWithinViewWindow,
  pruneExpiredRecentGames,
} from '../../chess';
import {translateAuthError} from './authErrors';
import type {
  Database,
  RecentPlayedGameInsert,
  RecentPlayedGameRow,
} from './database.types';

export const CHESSIUM_RECENT_GAMES_UPDATED_EVENT = 'chessium:recent-games-updated';
export const CLOUD_RECENT_GAMES_CACHE_KEY = 'chessium.cloud_recent_games_cache.v1';
export const RECENT_GAMES_SYNC_QUEUE_KEY = 'chessium.sync_recent_games_queue.v1';

interface QueuedRecentPlayedGame {
  userId: string;
  record: RecentPlayedGameRecord;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMissingRecentGamesTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {code?: unknown; status?: unknown; message?: unknown};
  const code = typeof err.code === 'string' ? err.code.toUpperCase() : '';
  const status = typeof err.status === 'number' ? err.status : undefined;
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';

  return (
    status === 404 ||
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache') ||
    (msg.includes('recent_played_games') && msg.includes('does not exist'))
  );
}

function isValidRecentGameRecord(value: unknown): value is RecentPlayedGameRecord {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.gameId === 'string' &&
    value.gameId.trim().length > 0 &&
    (value.pool === 'bullet' ||
      value.pool === 'blitz' ||
      value.pool === 'rapid' ||
      value.pool === 'classical') &&
    (value.playerColor === 'w' || value.playerColor === 'b') &&
    (value.result === 'win' || value.result === 'draw' || value.result === 'loss') &&
    typeof value.opponentUsername === 'string' &&
    typeof value.whiteUsername === 'string' &&
    typeof value.blackUsername === 'string' &&
    typeof value.timeControl === 'string' &&
    typeof value.movesCount === 'number' &&
    typeof value.initialFen === 'string' &&
    typeof value.pgn === 'string' &&
    typeof value.playedAt === 'string'
  );
}

export function mapRecentPlayedGameRowToRecord(
  row: RecentPlayedGameRow
): RecentPlayedGameRecord {
  return {
    id: row.id,
    gameId: row.game_id,
    pool: row.pool,
    playerColor: row.player_color,
    result: row.result,
    resultReason: (row.result_reason as GameResultReason | null) ?? null,
    opponentId: row.opponent_id,
    opponentUsername: row.opponent_username,
    opponentRating: row.opponent_rating,
    whiteUsername: row.white_username,
    blackUsername: row.black_username,
    whiteRating: row.white_rating,
    blackRating: row.black_rating,
    timeControl: row.time_control,
    movesCount: row.moves_count,
    initialFen: row.initial_fen,
    pgn: row.pgn,
    playedAt: row.played_at,
  };
}

export function dispatchRecentGamesUpdatedEvent(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHESSIUM_RECENT_GAMES_UPDATED_EVENT));
  }
}

export function loadCloudRecentGamesCache(
  userId: string,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): RecentPlayedGameRecord[] {
  if (!storage || !userId) return [];
  try {
    const raw = storage.getItem(CLOUD_RECENT_GAMES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return [];
    const list = parsed[userId];
    if (!Array.isArray(list)) return [];
    return pruneExpiredRecentGames(list.filter(isValidRecentGameRecord), nowMs);
  } catch {
    return [];
  }
}

export function saveCloudRecentGamesCache(
  userId: string,
  records: readonly RecentPlayedGameRecord[],
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): RecentPlayedGameRecord[] {
  const pruned = pruneExpiredRecentGames(records, nowMs).slice(0, 30);
  if (!storage || !userId) return pruned;
  try {
    let map: Record<string, unknown> = {};
    const raw = storage.getItem(CLOUD_RECENT_GAMES_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed)) map = parsed;
    }
    map[userId] = pruned;
    storage.setItem(CLOUD_RECENT_GAMES_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  return pruned;
}

export function mergeRecentPlayedGameIntoCache(
  userId: string,
  record: RecentPlayedGameRecord,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): RecentPlayedGameRecord[] {
  const existing = loadCloudRecentGamesCache(userId, storage, nowMs);
  const next = saveCloudRecentGamesCache(userId, [record, ...existing], storage, nowMs);
  dispatchRecentGamesUpdatedEvent();
  return next;
}

function loadPendingRecentGames(
  userId?: string,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): QueuedRecentPlayedGame[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENT_GAMES_SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is QueuedRecentPlayedGame =>
        isPlainObject(item) &&
        typeof item.userId === 'string' &&
        isValidRecentGameRecord(item.record) &&
        isRecentGameWithinViewWindow(item.record.playedAt, nowMs)
    );
    return userId ? valid.filter((item) => item.userId === userId) : valid;
  } catch {
    return [];
  }
}

function savePendingRecentGames(
  items: QueuedRecentPlayedGame[],
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): void {
  if (!storage) return;
  const active = items.filter((item) =>
    isRecentGameWithinViewWindow(item.record.playedAt, nowMs)
  );
  try {
    if (active.length === 0) {
      storage.removeItem(RECENT_GAMES_SYNC_QUEUE_KEY);
      return;
    }
    storage.setItem(RECENT_GAMES_SYNC_QUEUE_KEY, JSON.stringify(active));
  } catch {
    // ignore storage errors
  }
}

function enqueuePendingRecentGame(
  userId: string,
  record: RecentPlayedGameRecord,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): void {
  if (!isRecentGameWithinViewWindow(record.playedAt, nowMs)) return;
  const all = loadPendingRecentGames(undefined, storage, nowMs);
  const filtered = all.filter(
    (item) => !(item.userId === userId && item.record.gameId === record.gameId)
  );
  filtered.push({userId, record});
  savePendingRecentGames(filtered, storage, nowMs);
}

function removePendingRecentGame(
  userId: string,
  gameId: string,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): void {
  const all = loadPendingRecentGames(undefined, storage, nowMs);
  savePendingRecentGames(
    all.filter((item) => !(item.userId === userId && item.record.gameId === gameId)),
    storage,
    nowMs
  );
}

export async function saveRecentPlayedGame(
  client: SupabaseClient<Database> | null,
  userId: string,
  record: RecentPlayedGameRecord,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): Promise<{ok: boolean; savedLocally: boolean; error?: string}> {
  if (!userId || !isRecentGameWithinViewWindow(record.playedAt, nowMs)) {
    return {ok: false, savedLocally: false};
  }

  mergeRecentPlayedGameIntoCache(userId, record, storage, nowMs);

  if (!client) {
    return {ok: true, savedLocally: true};
  }

  const insertPayload: RecentPlayedGameInsert = {
    user_id: userId,
    game_id: record.gameId,
    pool: record.pool,
    player_color: record.playerColor,
    result: record.result,
    result_reason: record.resultReason,
    opponent_id: record.opponentId,
    opponent_username: record.opponentUsername.slice(0, 64),
    opponent_rating: record.opponentRating,
    white_username: record.whiteUsername.slice(0, 64),
    black_username: record.blackUsername.slice(0, 64),
    white_rating: record.whiteRating,
    black_rating: record.blackRating,
    time_control: record.timeControl.slice(0, 64),
    moves_count: Math.max(0, Math.min(1000, record.movesCount)),
    initial_fen: record.initialFen.slice(0, 160),
    pgn: record.pgn.slice(0, 32768),
    played_at: record.playedAt,
  };

  try {
    const {data, error} = await client
      .from('recent_played_games')
      .upsert(insertPayload, {onConflict: 'user_id,game_id'})
      .select('*')
      .maybeSingle();

    if (error) {
      if (isMissingRecentGamesTableError(error)) {
        return {ok: true, savedLocally: true};
      }
      enqueuePendingRecentGame(userId, record, storage, nowMs);
      return {
        ok: false,
        savedLocally: true,
        error: translateAuthError(error),
      };
    }

    if (data) {
      mergeRecentPlayedGameIntoCache(
        userId,
        mapRecentPlayedGameRowToRecord(data),
        storage,
        nowMs
      );
    }
    removePendingRecentGame(userId, record.gameId, storage, nowMs);
    return {ok: true, savedLocally: true};
  } catch (err) {
    enqueuePendingRecentGame(userId, record, storage, nowMs);
    return {
      ok: false,
      savedLocally: true,
      error: translateAuthError(err),
    };
  }
}

export async function flushPendingRecentGames(
  client: SupabaseClient<Database>,
  userId: string,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): Promise<number> {
  const pending = loadPendingRecentGames(userId, storage, nowMs);
  if (pending.length === 0) return 0;

  let flushed = 0;
  for (const item of pending) {
    const res = await saveRecentPlayedGame(client, userId, item.record, storage, nowMs);
    if (res.ok) {
      flushed += 1;
    }
  }
  return flushed;
}

export async function fetchCloudRecentPlayedGames(
  client: SupabaseClient<Database>,
  userId: string,
  storage: StorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): Promise<{ok: true; games: RecentPlayedGameRecord[]} | {ok: false; error: string}> {
  const cached = loadCloudRecentGamesCache(userId, storage, nowMs);
  const cutoffIso = new Date(nowMs - RECENT_GAME_VIEW_MAX_MS).toISOString();

  try {
    const {data, error} = await client
      .from('recent_played_games')
      .select('*')
      .eq('user_id', userId)
      .gte('played_at', cutoffIso)
      .order('played_at', {ascending: false})
      .limit(30);

    if (error) {
      if (isMissingRecentGamesTableError(error)) {
        return {ok: true, games: cached};
      }
      return {ok: false, error: translateAuthError(error)};
    }

    const remote = (data ?? []).map(mapRecentPlayedGameRowToRecord);
    const pending = loadPendingRecentGames(userId, storage, nowMs).map((p) => p.record);
    const merged = saveCloudRecentGamesCache(
      userId,
      [...pending, ...remote, ...cached.filter((c) => pending.some((p) => p.gameId === c.gameId))],
      storage,
      nowMs
    );
    return {ok: true, games: merged};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}
