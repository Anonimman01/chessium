import type {SupabaseClient} from '@supabase/supabase-js';
import {
  DEFAULT_RATING_CONFIG,
  createEmptyRatingStore,
  type LeaderboardRow,
  type PlayerRatingProfile,
  type RatingGameResult,
  type RatingHistoryEntry,
  type RatingPool,
  type RatingStoreState,
  type StorageLike,
  type TimeControlConfig,
} from '../../chess';
import {translateAuthError} from './authErrors';
import type {
  Database,
  PlayerRatingRow,
  RatingHistoryRow,
} from './database.types';

export const CHESSIUM_RATINGS_UPDATED_EVENT = 'chessium:ratings-updated';
export const CLOUD_RATINGS_CACHE_KEY = 'chessium.cloud_ratings_cache.v1';
export const RATING_SYNC_QUEUE_KEY = 'chessium.sync_ratings_queue.v1';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_POOLS = new Set<string>(['bullet', 'blitz', 'rapid', 'classical']);

export interface OnlineRatedGamePayload {
  gameId: string;
  pool: RatingPool;
  result: RatingGameResult;
  opponentId: string;
  opponentUsername: string;
  opponentRating: number;
  movesCount: number;
  playedAt: string;
}

export interface PendingRatedGameItem extends OnlineRatedGamePayload {
  userId: string;
}

export interface RecordOnlineRatedGameOutcome {
  ok: true;
  profile: PlayerRatingProfile;
  entry: RatingHistoryEntry;
  alreadyRecorded: boolean;
}

export type RecordOnlineRatedGameResult =
  | RecordOnlineRatedGameOutcome
  | {ok: false; queued: boolean; error: string};

export interface GlobalLeaderboardResult {
  ok: true;
  rows: LeaderboardRow[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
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

export function isValidUuid(id: string | null | undefined): id is string {
  return typeof id === 'string' && UUID_REGEX.test(id.trim());
}

export function resolveRatingPoolFromTimeControl(
  tc: TimeControlConfig | null | undefined
): RatingPool {
  if (!tc) return 'blitz';
  if (
    tc.category === 'bullet' ||
    tc.category === 'blitz' ||
    tc.category === 'rapid' ||
    tc.category === 'classical'
  ) {
    return tc.category;
  }
  const estimatedSeconds =
    Math.max(0, tc.initialSeconds) + 40 * Math.max(0, tc.incrementSeconds);
  if (estimatedSeconds < 180) return 'bullet';
  if (estimatedSeconds < 600) return 'blitz';
  if (estimatedSeconds < 1800) return 'rapid';
  return 'classical';
}

export function mapPlayerRatingRowToProfile(
  row: PlayerRatingRow
): PlayerRatingProfile {
  return {
    pool: row.pool,
    currentRating: row.current_rating,
    initialRating: row.initial_rating,
    peakRating: row.peak_rating,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
    gamesPlayed: row.games_played,
    currentWinStreak: row.current_win_streak,
    bestWinStreak: row.best_win_streak,
    lastUpdatedAt: row.last_updated_at,
  };
}

export function mapRatingHistoryRowToEntry(
  row: RatingHistoryRow
): RatingHistoryEntry {
  return Object.freeze({
    id: row.id,
    gameId: row.game_id,
    pool: row.pool,
    playedAt: row.played_at,
    ratingBefore: row.rating_before,
    ratingAfter: row.rating_after,
    delta: row.delta,
    result: row.result,
    opponentId: row.opponent_id,
    opponentUsername: row.opponent_username,
    opponentRating: row.opponent_rating,
  });
}

export function loadCloudRatingCache(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): RatingStoreState | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(CLOUD_RATINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    const entry = parsed[userId];
    if (!isPlainObject(entry)) return null;
    if (
      !isPlainObject(entry.profiles) ||
      !Array.isArray(entry.history) ||
      !Array.isArray(entry.processedGameIds)
    ) {
      return null;
    }
    return {
      profiles: entry.profiles as RatingStoreState['profiles'],
      history: (entry.history as RatingHistoryEntry[]).map((item) =>
        Object.freeze({...item})
      ),
      processedGameIds: entry.processedGameIds.filter(
        (id): id is string => typeof id === 'string'
      ),
    };
  } catch {
    return null;
  }
}

export function saveCloudRatingCache(
  userId: string,
  state: RatingStoreState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || !userId) return false;
  try {
    let map: Record<string, unknown> = {};
    const raw = storage.getItem(CLOUD_RATINGS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed)) map = parsed;
    }
    map[userId] = state;
    storage.setItem(CLOUD_RATINGS_CACHE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function mergeCloudRatingRecordIntoStore(
  current: RatingStoreState,
  profile: PlayerRatingProfile,
  entry: RatingHistoryEntry
): RatingStoreState {
  const existingIdx = current.history.findIndex(
    (item) => item.gameId === entry.gameId
  );
  const nextHistory =
    existingIdx >= 0
      ? current.history.map((item, idx) => (idx === existingIdx ? entry : item))
      : [...current.history, entry];

  const nextProcessed = current.processedGameIds.includes(entry.gameId)
    ? current.processedGameIds
    : [...current.processedGameIds, entry.gameId];

  return {
    profiles: {
      ...current.profiles,
      [profile.pool]: profile,
    },
    history: nextHistory,
    processedGameIds: nextProcessed,
  };
}

export function dispatchRatingsUpdatedEvent(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHESSIUM_RATINGS_UPDATED_EVENT));
  }
}

export function loadPendingRatedGames(
  userId?: string,
  storage: StorageLike | null = getDefaultStorage()
): PendingRatedGameItem[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RATING_SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter(
      (item): item is PendingRatedGameItem =>
        isPlainObject(item) &&
        typeof item.userId === 'string' &&
        typeof item.gameId === 'string' &&
        typeof item.pool === 'string' &&
        VALID_POOLS.has(item.pool) &&
        (item.result === 'win' ||
          item.result === 'draw' ||
          item.result === 'loss') &&
        typeof item.opponentId === 'string' &&
        typeof item.opponentUsername === 'string'
    );
    return userId ? items.filter((item) => item.userId === userId) : items;
  } catch {
    return [];
  }
}

function savePendingRatedGames(
  items: PendingRatedGameItem[],
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    if (items.length === 0) {
      storage.removeItem(RATING_SYNC_QUEUE_KEY);
    } else {
      storage.setItem(RATING_SYNC_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // ignore storage errors
  }
}

export function enqueuePendingRatedGame(
  item: PendingRatedGameItem,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const existing = loadPendingRatedGames(undefined, storage);
  const alreadyQueued = existing.some(
    (entry) => entry.userId === item.userId && entry.gameId === item.gameId
  );
  if (alreadyQueued) return;
  savePendingRatedGames([...existing, item], storage);
}

function removePendingRatedGame(
  userId: string,
  gameId: string,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const existing = loadPendingRatedGames(undefined, storage);
  const filtered = existing.filter(
    (entry) => !(entry.userId === userId && entry.gameId === gameId)
  );
  savePendingRatedGames(filtered, storage);
}

function isNonRetryableRatingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as {code?: unknown}).code;
  const msg = String((error as {message?: unknown}).message ?? '').toLowerCase();
  return (
    code === '22023' ||
    code === '42501' ||
    msg.includes('зарегистрированного игрока') ||
    msg.includes('самим собой') ||
    msg.includes('недостаточно ходов')
  );
}

function reconcileRatingProfilesFromHistory(
  baseProfiles: RatingStoreState['profiles'],
  history: readonly RatingHistoryEntry[]
): RatingStoreState['profiles'] {
  const next: RatingStoreState['profiles'] = {...baseProfiles};
  const grouped = new Map<RatingPool, RatingHistoryEntry[]>();

  for (const entry of history) {
    if (!VALID_POOLS.has(entry.pool)) continue;
    const list = grouped.get(entry.pool) ?? [];
    list.push(entry);
    grouped.set(entry.pool, list);
  }

  for (const [pool, entries] of grouped.entries()) {
    const existing = next[pool];
    const sorted = [...entries].sort(
      (a, b) => Date.parse(a.playedAt) - Date.parse(b.playedAt)
    );
    if (existing && existing.gamesPlayed >= sorted.length) {
      continue;
    }

    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let currentWinStreak = 0;
    let bestWinStreak = 0;
    let peakRating = existing?.initialRating ?? first.ratingBefore;

    for (const item of sorted) {
      if (item.result === 'win') {
        wins += 1;
        currentWinStreak += 1;
        if (currentWinStreak > bestWinStreak) {
          bestWinStreak = currentWinStreak;
        }
      } else {
        currentWinStreak = 0;
        if (item.result === 'draw') {
          draws += 1;
        } else {
          losses += 1;
        }
      }
      if (item.ratingAfter > peakRating) {
        peakRating = item.ratingAfter;
      }
      if (item.ratingBefore > peakRating) {
        peakRating = item.ratingBefore;
      }
    }

    next[pool] = {
      pool,
      currentRating: last.ratingAfter,
      initialRating: existing?.initialRating ?? DEFAULT_RATING_CONFIG.initialRating,
      peakRating: Math.max(peakRating, existing?.peakRating ?? 0),
      wins,
      losses,
      draws,
      gamesPlayed: sorted.length,
      currentWinStreak,
      bestWinStreak: Math.max(bestWinStreak, existing?.bestWinStreak ?? 0),
      lastUpdatedAt: last.playedAt,
    };
  }

  return next;
}

export async function fetchCloudRatingState(
  client: SupabaseClient<Database>,
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ok: true; state: RatingStoreState} | {ok: false; error: string}> {
  if (!userId) {
    return {ok: false, error: 'Требуется вход в аккаунт.'};
  }

  const [ratingsRes, historyRes] = await Promise.all([
    client.from('player_ratings').select('*').eq('user_id', userId),
    client
      .from('rating_history')
      .select('*')
      .eq('user_id', userId)
      .order('played_at', {ascending: false})
      .limit(200),
  ]);

  if (ratingsRes.error) {
    return {
      ok: false,
      error: translateAuthError(ratingsRes.error),
    };
  }
  if (historyRes.error) {
    return {
      ok: false,
      error: translateAuthError(historyRes.error),
    };
  }

  const baseProfiles: RatingStoreState['profiles'] = {};
  for (const row of ratingsRes.data ?? []) {
    if (VALID_POOLS.has(row.pool)) {
      baseProfiles[row.pool] = mapPlayerRatingRowToProfile(row);
    }
  }

  const history = [...(historyRes.data ?? [])]
    .reverse()
    .map(mapRatingHistoryRowToEntry);

  const profiles = reconcileRatingProfilesFromHistory(baseProfiles, history);

  const state: RatingStoreState = {
    profiles,
    history,
    processedGameIds: history.map((entry) => entry.gameId),
  };

  saveCloudRatingCache(userId, state, storage);
  return {ok: true, state};
}

export async function recordOnlineRatedGame(
  client: SupabaseClient<Database>,
  userId: string,
  payload: OnlineRatedGamePayload,
  storage: StorageLike | null = getDefaultStorage()
): Promise<RecordOnlineRatedGameResult> {
  if (!userId) {
    return {ok: false, queued: false, error: 'Требуется вход в аккаунт.'};
  }

  const {data, error} = await client.rpc('record_online_rated_game', {
    p_game_id: payload.gameId,
    p_pool: payload.pool,
    p_result: payload.result,
    p_opponent_id: payload.opponentId,
    p_opponent_username: payload.opponentUsername,
    p_opponent_rating: Math.round(
      payload.opponentRating || DEFAULT_RATING_CONFIG.initialRating
    ),
    p_moves_count: payload.movesCount,
    p_played_at: payload.playedAt,
  });

  if (error || !isPlainObject(data)) {
    const canQueue = error && !isNonRetryableRatingError(error);
    if (canQueue) {
      enqueuePendingRatedGame({...payload, userId}, storage);
    }
    return {
      ok: false,
      queued: Boolean(canQueue),
      error: translateAuthError(
        error ?? new Error('Некорректный ответ сервера рейтинга')
      ),
    };
  }

  const rawProfile = data.profile as PlayerRatingRow | undefined;
  const rawEntry = data.history_entry as RatingHistoryRow | undefined;
  if (!rawProfile || !rawEntry) {
    return {
      ok: false,
      queued: false,
      error: 'Сервер вернул неполные данные рейтинга.',
    };
  }

  const profile = mapPlayerRatingRowToProfile(rawProfile);
  const entry = mapRatingHistoryRowToEntry(rawEntry);
  const alreadyRecorded = Boolean(data.already_recorded);

  const cached = loadCloudRatingCache(userId, storage) ?? createEmptyRatingStore();
  const nextState = mergeCloudRatingRecordIntoStore(cached, profile, entry);
  saveCloudRatingCache(userId, nextState, storage);
  removePendingRatedGame(userId, payload.gameId, storage);
  dispatchRatingsUpdatedEvent();

  return {
    ok: true,
    profile,
    entry,
    alreadyRecorded,
  };
}

export async function flushPendingRatedGames(
  client: SupabaseClient<Database>,
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): Promise<number> {
  const pending = loadPendingRatedGames(userId, storage);
  if (pending.length === 0) return 0;

  let flushed = 0;
  for (const item of pending) {
    const res = await recordOnlineRatedGame(client, userId, item, storage);
    if (res.ok) {
      flushed += 1;
    } else if (!res.queued) {
      removePendingRatedGame(userId, item.gameId, storage);
    }
  }
  return flushed;
}

export async function fetchGlobalLeaderboard(
  client: SupabaseClient<Database>,
  pool: RatingPool,
  page: number = 1,
  pageSize: number = 10,
  currentUserId: string | null = null
): Promise<GlobalLeaderboardResult | {ok: false; error: string}> {
  const safePageSize = Math.max(1, Math.min(100, Math.floor(pageSize)));
  const safePage = Math.max(1, Math.floor(page));
  const offset = (safePage - 1) * safePageSize;

  const {data, error} = await client.rpc('get_global_leaderboard', {
    p_pool: pool,
    p_limit: safePageSize,
    p_offset: offset,
  });

  if (error) {
    return {
      ok: false,
      error: translateAuthError(error),
    };
  }

  const rawRows = Array.isArray(data) ? data : [];
  const totalCount =
    rawRows.length > 0 ? Number(rawRows[0].total_count ?? rawRows.length) : 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));

  const rows: LeaderboardRow[] = rawRows.map((row, idx) => {
    const gamesPlayed = Number(row.games_played ?? 0);
    const wins = Number(row.wins ?? 0);
    const displayName =
      typeof row.display_name === 'string' && row.display_name.trim()
        ? row.display_name.trim()
        : row.username;

    return {
      playerId: row.player_id,
      username: displayName,
      avatarUrl: row.avatar_url ?? null,
      rating: Number(row.current_rating ?? DEFAULT_RATING_CONFIG.initialRating),
      gamesPlayed,
      wins,
      losses: Number(row.losses ?? 0),
      draws: Number(row.draws ?? 0),
      rank: offset + idx + 1,
      winRate: gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0,
      isCurrentUser: Boolean(currentUserId && row.player_id === currentUserId),
    };
  });

  return {
    ok: true,
    rows,
    totalCount,
    totalPages,
    currentPage: Math.min(safePage, totalPages),
  };
}
