import type {SupabaseClient} from '@supabase/supabase-js';
import {
  clearGuestPuzzleDraft,
  createEmptyPuzzleStats,
  isValidPuzzleAttemptDraft,
  loadGuestPuzzleDraft,
  loadPuzzleStats,
  saveGuestPuzzleDraft,
  savePuzzleStats,
  type PuzzleAttemptDraft,
  type PuzzleDefinition,
  type PuzzleHistoryEntry,
  type PuzzleOutcome,
  type PuzzleStats,
  type PuzzleTopicCategory,
  type StorageLike,
} from '../../chess';
import {translateAuthError} from './authErrors';
import type {
  Database,
  Json,
  PuzzleAttemptRow,
  PuzzleStatsRow,
} from './database.types';

export const PUZZLE_SYNC_QUEUE_KEY = 'chessium.sync_puzzles_queue.v1';
export const CLOUD_PUZZLES_CACHE_KEY = 'chessium.cloud_puzzles_cache.v1';
export const CLOUD_PUZZLES_DRAFT_KEY = 'chessium.cloud_puzzles_drafts.v1';

const resetEpochsByStorage = new WeakMap<StorageLike, Map<string, number>>();
let fallbackResetEpochs = new Map<string, number>();

function getResetEpochMap(storage: StorageLike | null): Map<string, number> {
  if (!storage) return fallbackResetEpochs;
  let map = resetEpochsByStorage.get(storage);
  if (!map) {
    map = new Map<string, number>();
    resetEpochsByStorage.set(storage, map);
  }
  return map;
}

export function getPuzzleResetEpoch(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): number {
  if (!userId) return 0;
  return getResetEpochMap(storage).get(userId) ?? 0;
}

function bumpPuzzleResetEpoch(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): number {
  const map = getResetEpochMap(storage);
  const next = (map.get(userId) ?? 0) + 1;
  map.set(userId, next);
  return next;
}

export function loadCloudPuzzleStatsCache(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): PuzzleStats | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(CLOUD_PUZZLES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    const entry = parsed[userId];
    if (!isPlainObject(entry)) return null;
    if (
      typeof entry.totalSolved !== 'number' ||
      typeof entry.correctSolutions !== 'number' ||
      typeof entry.errors !== 'number' ||
      typeof entry.currentStreak !== 'number' ||
      typeof entry.bestStreak !== 'number' ||
      typeof entry.hintsUsed !== 'number' ||
      typeof entry.sessionPoints !== 'number' ||
      !Array.isArray(entry.solvedIds) ||
      !Array.isArray(entry.recentHistory)
    ) {
      return null;
    }
    return entry as unknown as PuzzleStats;
  } catch {
    return null;
  }
}

export function saveCloudPuzzleStatsCache(
  userId: string,
  stats: PuzzleStats,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || !userId) return false;
  try {
    let map: Record<string, unknown> = {};
    const raw = storage.getItem(CLOUD_PUZZLES_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed)) map = parsed;
    }
    map[userId] = stats;
    storage.setItem(CLOUD_PUZZLES_CACHE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function loadCloudPuzzleDraft(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): PuzzleAttemptDraft | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(CLOUD_PUZZLES_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    const entry = parsed[userId];
    if (!isValidPuzzleAttemptDraft(entry)) return null;
    return entry;
  } catch {
    return null;
  }
}

export function saveCloudPuzzleDraft(
  userId: string,
  draft: PuzzleAttemptDraft,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || !userId || !isValidPuzzleAttemptDraft(draft)) return false;
  try {
    let map: Record<string, unknown> = {};
    const raw = storage.getItem(CLOUD_PUZZLES_DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed)) map = parsed;
    }
    map[userId] = draft;
    storage.setItem(CLOUD_PUZZLES_DRAFT_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function clearCloudPuzzleDraft(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || !userId) return false;
  try {
    const raw = storage.getItem(CLOUD_PUZZLES_DRAFT_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return true;
    if (!(userId in parsed)) return true;
    delete parsed[userId];
    storage.setItem(CLOUD_PUZZLES_DRAFT_KEY, JSON.stringify(parsed));
    return true;
  } catch {
    return false;
  }
}

const VALID_CATEGORIES = new Set<string>([
  'tactics',
  'mate1',
  'mate2',
  'mate3',
  'fork',
  'pin',
  'discovered_attack',
  'defense',
  'endgame',
]);

export interface PendingPuzzleAttempt {
  userId: string;
  clientAttemptId: string;
  puzzleId: string;
  puzzleTitle: string;
  category: PuzzleTopicCategory;
  puzzleRating: number;
  outcome: PuzzleOutcome;
  attemptsCount: number;
  wrongMovesCount: number;
  hintsUsed: number;
  timeSpentSeconds: number;
  completedAt: string;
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

function parseTimestampMs(iso: string | null | undefined): number | null {
  if (typeof iso !== 'string' || !iso.trim()) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

export function isTimestampAtOrBeforeReset(
  timestampIso: string | null | undefined,
  lastResetAt: string | null | undefined
): boolean {
  const resetMs = parseTimestampMs(lastResetAt);
  if (resetMs === null) return false;
  const targetMs = parseTimestampMs(timestampIso);
  if (targetMs === null) return true;
  return targetMs <= resetMs;
}

function isMissingRpcError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {code?: unknown; message?: unknown};
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('save_active_puzzle_draft') ||
    msg.includes('could not find the function')
  );
}

export function extractCloudActiveDraft(
  statsRow: PuzzleStatsRow | null,
  attemptRows: PuzzleAttemptRow[] = []
): PuzzleAttemptDraft | null {
  if (!statsRow) return null;
  const rawDraft = (statsRow as {active_draft?: unknown}).active_draft;
  if (!isValidPuzzleAttemptDraft(rawDraft)) return null;

  const lastResetAt =
    typeof (statsRow as {last_reset_at?: unknown}).last_reset_at === 'string'
      ? (statsRow as {last_reset_at: string}).last_reset_at
      : null;

  if (isTimestampAtOrBeforeReset(rawDraft.updatedAt, lastResetAt)) {
    return null;
  }

  const draftMs = parseTimestampMs(rawDraft.updatedAt);
  if (draftMs !== null) {
    const completedLater = attemptRows.some((attempt) => {
      if (attempt.puzzle_id !== rawDraft.puzzleId) return false;
      const completedMs = parseTimestampMs(attempt.completed_at);
      return completedMs !== null && completedMs >= draftMs;
    });
    if (completedLater) return null;
  }

  return rawDraft;
}

export function resolveCloudAndLocalDraft(params: {
  localDraft: PuzzleAttemptDraft | null;
  cloudDraft: PuzzleAttemptDraft | null;
  lastResetAt: string | null;
  recentAttempts: PuzzleAttemptRow[];
  cloudUpdatedAt?: string | null;
  hasActiveDraftColumn?: boolean;
}): {
  resolvedDraft: PuzzleAttemptDraft | null;
  needsCloudPush: boolean;
  shouldClearLocal: boolean;
} {
  const {
    localDraft,
    cloudDraft,
    lastResetAt,
    recentAttempts,
    cloudUpdatedAt = null,
    hasActiveDraftColumn = false,
  } = params;

  let validLocal: PuzzleAttemptDraft | null = localDraft;
  if (validLocal) {
    if (isTimestampAtOrBeforeReset(validLocal.updatedAt, lastResetAt)) {
      validLocal = null;
    } else {
      const localMs = parseTimestampMs(validLocal.updatedAt);
      const completedElsewhere =
        localMs !== null &&
        recentAttempts.some((attempt) => {
          if (attempt.puzzle_id !== validLocal!.puzzleId) return false;
          const completedMs = parseTimestampMs(attempt.completed_at);
          return completedMs !== null && completedMs >= localMs;
        });
      if (completedElsewhere) {
        validLocal = null;
      } else if (
        hasActiveDraftColumn &&
        cloudDraft === null &&
        localMs !== null
      ) {
        const cloudUpdatedMs = parseTimestampMs(cloudUpdatedAt);
        if (cloudUpdatedMs !== null && cloudUpdatedMs >= localMs) {
          validLocal = null;
        }
      }
    }
  }

  const validCloud =
    cloudDraft && !isTimestampAtOrBeforeReset(cloudDraft.updatedAt, lastResetAt)
      ? cloudDraft
      : null;

  if (validLocal && validCloud) {
    const localMs = parseTimestampMs(validLocal.updatedAt) ?? 0;
    const cloudMs = parseTimestampMs(validCloud.updatedAt) ?? 0;
    if (localMs > cloudMs) {
      return {
        resolvedDraft: validLocal,
        needsCloudPush: true,
        shouldClearLocal: false,
      };
    }
    return {
      resolvedDraft: validCloud,
      needsCloudPush: false,
      shouldClearLocal: false,
    };
  }

  if (validCloud) {
    return {
      resolvedDraft: validCloud,
      needsCloudPush: false,
      shouldClearLocal: false,
    };
  }

  if (validLocal) {
    return {
      resolvedDraft: validLocal,
      needsCloudPush: true,
      shouldClearLocal: false,
    };
  }

  return {
    resolvedDraft: null,
    needsCloudPush: false,
    shouldClearLocal: localDraft !== null,
  };
}

export function mapAttemptRowToHistoryEntry(
  row: PuzzleAttemptRow
): PuzzleHistoryEntry {
  const category: PuzzleTopicCategory = VALID_CATEGORIES.has(row.category)
    ? (row.category as PuzzleTopicCategory)
    : 'tactics';

  return {
    puzzleId: row.puzzle_id,
    title: row.puzzle_title || row.puzzle_id,
    category,
    rating: row.puzzle_rating,
    outcome: row.outcome,
    attempts: row.attempts_count,
    hintsUsed: row.hints_used,
    completedAt: row.completed_at,
  };
}

export function mapCloudPuzzleRowsToStats(
  statsRow: PuzzleStatsRow | null,
  attemptRows: PuzzleAttemptRow[]
): PuzzleStats {
  if (!statsRow && attemptRows.length === 0) {
    return createEmptyPuzzleStats();
  }

  const solvedIds = Array.isArray(statsRow?.solved_ids)
    ? [...new Set(statsRow.solved_ids)]
    : [];

  return {
    totalSolved: statsRow?.solved_count ?? solvedIds.length,
    correctSolutions: statsRow?.correct_solutions ?? 0,
    errors: statsRow?.errors_count ?? 0,
    currentStreak: statsRow?.current_streak ?? 0,
    bestStreak: statsRow?.best_streak ?? 0,
    hintsUsed: statsRow?.hints_used ?? 0,
    sessionPoints: statsRow?.session_points ?? 0,
    solvedIds,
    recentHistory: attemptRows.slice(0, 12).map(mapAttemptRowToHistoryEntry),
  };
}

export function loadPendingPuzzleAttempts(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): PendingPuzzleAttempt[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(PUZZLE_SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingPuzzleAttempt =>
        isPlainObject(item) &&
        item.userId === userId &&
        typeof item.clientAttemptId === 'string' &&
        typeof item.puzzleId === 'string'
    );
  } catch {
    return [];
  }
}

export function savePendingPuzzleAttempts(
  items: PendingPuzzleAttempt[],
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PUZZLE_SYNC_QUEUE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function enqueuePendingPuzzleAttempt(
  attempt: PendingPuzzleAttempt,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  let all: PendingPuzzleAttempt[] = [];
  try {
    const raw = storage.getItem(PUZZLE_SYNC_QUEUE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) all = parsed;
    }
  } catch {
    all = [];
  }

  if (
    all.some(
      (x) =>
        x.userId === attempt.userId &&
        x.clientAttemptId === attempt.clientAttemptId
    )
  ) {
    return;
  }

  all.push(attempt);
  savePendingPuzzleAttempts(all.slice(-100), storage);
}

export function createClientAttemptPayload(params: {
  userId: string;
  puzzle: PuzzleDefinition;
  outcome: PuzzleOutcome;
  attemptsCount: number;
  wrongMovesCount: number;
  hintsUsed: number;
  timeSpentSeconds: number;
  completedAt?: string;
}): PendingPuzzleAttempt {
  const completedAt = params.completedAt ?? new Date().toISOString();
  const suffix = Math.random().toString(36).slice(2, 8);
  return {
    userId: params.userId,
    clientAttemptId: `attempt-${params.puzzle.id}-${Date.parse(completedAt) || Date.now()}-${suffix}`,
    puzzleId: params.puzzle.id,
    puzzleTitle: params.puzzle.title,
    category: params.puzzle.category,
    puzzleRating: params.puzzle.rating,
    outcome: params.outcome,
    attemptsCount: Math.max(0, Math.min(100, Math.trunc(params.attemptsCount))),
    wrongMovesCount: Math.max(0, Math.min(100, Math.trunc(params.wrongMovesCount))),
    hintsUsed: Math.max(0, Math.min(3, Math.trunc(params.hintsUsed))),
    timeSpentSeconds: Math.max(
      0,
      Math.min(86400, Math.trunc(params.timeSpentSeconds))
    ),
    completedAt,
  };
}

export async function fetchCloudPuzzleState(
  client: SupabaseClient<Database>,
  userId: string
): Promise<
  | {
      ok: true;
      stats: PuzzleStats;
      activeDraft: PuzzleAttemptDraft | null;
      lastResetAt: string | null;
      cloudUpdatedAt: string | null;
      hasActiveDraftColumn: boolean;
      recentAttempts: PuzzleAttemptRow[];
    }
  | {ok: false; error: string}
> {
  try {
    const [statsRes, attemptsRes] = await Promise.all([
      client
        .from('puzzle_stats')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle(),
      client
        .from('puzzle_attempts')
        .select('*')
        .eq('user_id', userId)
        .order('completed_at', {ascending: false})
        .limit(12),
    ]);

    if (statsRes.error) {
      return {ok: false, error: translateAuthError(statsRes.error)};
    }
    if (attemptsRes.error) {
      return {ok: false, error: translateAuthError(attemptsRes.error)};
    }

    const statsRow = statsRes.data ?? null;
    const recentAttempts = attemptsRes.data ?? [];
    const lastResetAt =
      statsRow && typeof (statsRow as {last_reset_at?: unknown}).last_reset_at === 'string'
        ? (statsRow as {last_reset_at: string}).last_reset_at
        : null;
    const hasActiveDraftColumn = Boolean(
      statsRow && 'active_draft' in (statsRow as Record<string, unknown>)
    );

    return {
      ok: true,
      stats: mapCloudPuzzleRowsToStats(statsRow, recentAttempts),
      activeDraft: extractCloudActiveDraft(statsRow, recentAttempts),
      lastResetAt,
      cloudUpdatedAt: statsRow?.updated_at ?? null,
      hasActiveDraftColumn,
      recentAttempts,
    };
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function saveCloudActivePuzzleDraft(
  client: SupabaseClient<Database>,
  draft: PuzzleAttemptDraft | null
): Promise<
  | {ok: true; activeDraft: PuzzleAttemptDraft | null; lastResetAt: string | null}
  | {ok: false; missingRpc?: boolean; error: string}
> {
  try {
    const {data, error} = await client.rpc('save_active_puzzle_draft', {
      p_draft: (draft ?? null) as unknown as Json,
    });

    if (error) {
      if (isMissingRpcError(error)) {
        return {
          ok: false,
          missingRpc: true,
          error: translateAuthError(error),
        };
      }
      return {ok: false, error: translateAuthError(error)};
    }

    const row = data ?? null;
    const lastResetAt =
      row && typeof (row as {last_reset_at?: unknown}).last_reset_at === 'string'
        ? (row as {last_reset_at: string}).last_reset_at
        : null;

    return {
      ok: true,
      activeDraft: extractCloudActiveDraft(row, []),
      lastResetAt,
    };
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function recordCloudPuzzleAttempt(
  client: SupabaseClient<Database>,
  attempt: PendingPuzzleAttempt
): Promise<{ok: true; statsRow: PuzzleStatsRow} | {ok: false; error: string}> {
  try {
    const {data, error} = await client.rpc('record_puzzle_attempt', {
      p_client_attempt_id: attempt.clientAttemptId,
      p_puzzle_id: attempt.puzzleId,
      p_puzzle_title: attempt.puzzleTitle,
      p_category: attempt.category,
      p_puzzle_rating: attempt.puzzleRating,
      p_outcome: attempt.outcome,
      p_attempts_count: attempt.attemptsCount,
      p_wrong_moves_count: attempt.wrongMovesCount,
      p_hints_used: attempt.hintsUsed,
      p_time_spent_seconds: attempt.timeSpentSeconds,
      p_completed_at: attempt.completedAt,
    });

    if (error || !data) {
      return {
        ok: false,
        error: translateAuthError(error ?? {message: 'Failed to record attempt'}),
      };
    }

    return {ok: true, statsRow: data};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export function clearPendingPuzzleAttemptsForUser(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!userId) return false;
  bumpPuzzleResetEpoch(userId, storage);
  if (!storage) return false;
  try {
    const raw = storage.getItem(PUZZLE_SYNC_QUEUE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return true;
    const preserved = parsed.filter(
      (item): item is PendingPuzzleAttempt =>
        isPlainObject(item) && item.userId !== userId
    );
    return savePendingPuzzleAttempts(preserved, storage);
  } catch {
    return false;
  }
}

async function fetchServerLastResetAt(
  client: SupabaseClient<Database>,
  userId: string
): Promise<string | null> {
  try {
    const fromFn = (client as unknown as {from?: unknown}).from;
    if (typeof fromFn !== 'function') return null;
    const {data, error} = await client
      .from('puzzle_stats')
      .select('last_reset_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return typeof (data as {last_reset_at?: unknown}).last_reset_at === 'string'
      ? (data as {last_reset_at: string}).last_reset_at
      : null;
  } catch {
    return null;
  }
}

export async function flushPendingPuzzleAttempts(
  client: SupabaseClient<Database>,
  userId: string,
  storage: StorageLike | null = getDefaultStorage(),
  options?: {lastResetAt?: string | null}
): Promise<{
  flushedCount: number;
  remainingCount: number;
  droppedPreResetCount?: number;
  lastResetAt?: string | null;
  abortedByReset?: boolean;
  lastError?: string;
}> {
  const startEpoch = getPuzzleResetEpoch(userId, storage);
  const pending = loadPendingPuzzleAttempts(userId, storage);
  if (pending.length === 0) {
    return {
      flushedCount: 0,
      remainingCount: 0,
      droppedPreResetCount: 0,
      lastResetAt: options?.lastResetAt ?? null,
    };
  }

  let effectiveLastResetAt =
    options?.lastResetAt !== undefined
      ? options.lastResetAt
      : await fetchServerLastResetAt(client, userId);

  if (getPuzzleResetEpoch(userId, storage) !== startEpoch) {
    return {
      flushedCount: 0,
      remainingCount: 0,
      droppedPreResetCount: 0,
      lastResetAt: effectiveLastResetAt,
      abortedByReset: true,
    };
  }

  const pendingIds = new Set(pending.map((item) => item.clientAttemptId));
  let flushedCount = 0;
  let droppedPreResetCount = 0;
  const remaining: PendingPuzzleAttempt[] = [];
  let lastError: string | undefined;

  for (const item of pending) {
    if (getPuzzleResetEpoch(userId, storage) !== startEpoch) {
      return {
        flushedCount,
        remainingCount: 0,
        droppedPreResetCount,
        lastResetAt: effectiveLastResetAt,
        abortedByReset: true,
      };
    }

    if (isTimestampAtOrBeforeReset(item.completedAt, effectiveLastResetAt)) {
      droppedPreResetCount += 1;
      continue;
    }

    const res = await recordCloudPuzzleAttempt(client, item);

    if (getPuzzleResetEpoch(userId, storage) !== startEpoch) {
      return {
        flushedCount,
        remainingCount: 0,
        droppedPreResetCount,
        lastResetAt: effectiveLastResetAt,
        abortedByReset: true,
      };
    }

    if (res.ok) {
      const rowLastResetAt =
        typeof (res.statsRow as {last_reset_at?: unknown}).last_reset_at === 'string'
          ? (res.statsRow as {last_reset_at: string}).last_reset_at
          : null;
      if (rowLastResetAt) {
        effectiveLastResetAt = rowLastResetAt;
      }

      if (isTimestampAtOrBeforeReset(item.completedAt, effectiveLastResetAt)) {
        droppedPreResetCount += 1;
      } else {
        flushedCount += 1;
      }
    } else {
      remaining.push(item);
      lastError = res.error;
    }
  }

  let otherItems: PendingPuzzleAttempt[] = [];
  let newlyEnqueuedForUser: PendingPuzzleAttempt[] = [];
  const stillPresentUserIds = new Set<string>();

  if (storage) {
    try {
      const raw = storage.getItem(PUZZLE_SYNC_QUEUE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const x of parsed) {
            if (!isPlainObject(x) || typeof x.clientAttemptId !== 'string') {
              continue;
            }
            if (x.userId !== userId) {
              otherItems.push(x as unknown as PendingPuzzleAttempt);
            } else {
              stillPresentUserIds.add(x.clientAttemptId);
              if (
                !pendingIds.has(x.clientAttemptId) &&
                !isTimestampAtOrBeforeReset(
                  typeof x.completedAt === 'string' ? x.completedAt : null,
                  effectiveLastResetAt
                )
              ) {
                newlyEnqueuedForUser.push(x as unknown as PendingPuzzleAttempt);
              }
            }
          }
        }
      }
    } catch {
      otherItems = [];
      newlyEnqueuedForUser = [];
    }
  }

  if (getPuzzleResetEpoch(userId, storage) !== startEpoch) {
    return {
      flushedCount,
      remainingCount: 0,
      droppedPreResetCount,
      lastResetAt: effectiveLastResetAt,
      abortedByReset: true,
    };
  }

  const filteredRemaining = (
    storage
      ? remaining.filter((item) => stillPresentUserIds.has(item.clientAttemptId))
      : remaining
  ).filter(
    (item) => !isTimestampAtOrBeforeReset(item.completedAt, effectiveLastResetAt)
  );

  savePendingPuzzleAttempts(
    [...otherItems, ...filteredRemaining, ...newlyEnqueuedForUser],
    storage
  );

  if (droppedPreResetCount > 0 && effectiveLastResetAt) {
    const localDraft = loadCloudPuzzleDraft(userId, storage);
    if (
      localDraft &&
      isTimestampAtOrBeforeReset(localDraft.updatedAt, effectiveLastResetAt)
    ) {
      clearCloudPuzzleDraft(userId, storage);
    }
  }

  return {
    flushedCount,
    remainingCount: filteredRemaining.length + newlyEnqueuedForUser.length,
    droppedPreResetCount,
    lastResetAt: effectiveLastResetAt,
    lastError,
  };
}

export async function resetCloudPuzzleStats(
  client: SupabaseClient<Database>,
  userId?: string,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ok: true; stats: PuzzleStats} | {ok: false; error: string}> {
  try {
    const {data, error} = await client.rpc('reset_own_puzzle_stats');
    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }
    const emptyStats = mapCloudPuzzleRowsToStats(data ?? null, []);
    if (userId) {
      // Clear ONLY this user's pending queue, draft, and cloud cache after confirmed server reset.
      clearPendingPuzzleAttemptsForUser(userId, storage);
      clearCloudPuzzleDraft(userId, storage);
      saveCloudPuzzleStatsCache(userId, emptyStats, storage);
    }
    return {
      ok: true,
      stats: emptyStats,
    };
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export function getPuzzleScopeKey(
  authStatus: 'loading' | 'authenticated' | 'unauthenticated' | 'error',
  userId?: string | null
): string {
  if (authStatus === 'loading') return 'loading';
  if (authStatus === 'authenticated' && userId) return `user:${userId}`;
  if (authStatus === 'unauthenticated') return 'guest';
  return 'error';
}

export function parseUserIdFromScopeKey(scopeKey: string): string | null {
  return scopeKey.startsWith('user:') ? scopeKey.slice(5) : null;
}

export function loadInitialScopedPuzzleState(
  scopeKey: string,
  storage: StorageLike | null = getDefaultStorage()
): {
  scopeKey: string;
  stats: PuzzleStats;
  draft: PuzzleAttemptDraft | null;
} {
  if (scopeKey === 'guest') {
    return {
      scopeKey,
      stats: loadPuzzleStats(storage),
      draft: loadGuestPuzzleDraft(storage),
    };
  }

  const userId = parseUserIdFromScopeKey(scopeKey);
  if (userId) {
    return {
      scopeKey,
      stats: loadCloudPuzzleStatsCache(userId, storage) ?? createEmptyPuzzleStats(),
      draft: loadCloudPuzzleDraft(userId, storage),
    };
  }

  // 'loading' or 'error': never read or overwrite guest storage
  return {
    scopeKey,
    stats: createEmptyPuzzleStats(),
    draft: null,
  };
}

export function persistScopedPuzzleStats(
  stateScopeKey: string,
  activeScopeKey: string,
  stats: PuzzleStats,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (stateScopeKey !== activeScopeKey) return false;
  if (activeScopeKey === 'guest') {
    return savePuzzleStats(stats, Date.now(), storage);
  }
  const userId = parseUserIdFromScopeKey(activeScopeKey);
  if (userId) {
    return saveCloudPuzzleStatsCache(userId, stats, storage);
  }
  return false;
}

export function persistScopedPuzzleDraft(
  stateScopeKey: string,
  activeScopeKey: string,
  draft: PuzzleAttemptDraft | null,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (stateScopeKey !== activeScopeKey) return false;
  if (activeScopeKey === 'guest') {
    if (draft) {
      return saveGuestPuzzleDraft(draft, storage);
    }
    clearGuestPuzzleDraft(storage);
    return true;
  }
  const userId = parseUserIdFromScopeKey(activeScopeKey);
  if (userId) {
    if (draft) {
      return saveCloudPuzzleDraft(userId, draft, storage);
    }
    return clearCloudPuzzleDraft(userId, storage);
  }
  return false;
}
