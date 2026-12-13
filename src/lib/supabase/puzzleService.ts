import type {SupabaseClient} from '@supabase/supabase-js';
import {
  createEmptyPuzzleStats,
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
  PuzzleAttemptRow,
  PuzzleStatsRow,
} from './database.types';

export const PUZZLE_SYNC_QUEUE_KEY = 'chessium.sync_puzzles_queue.v1';
export const CLOUD_PUZZLES_CACHE_KEY = 'chessium.cloud_puzzles_cache.v1';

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
): Promise<{ok: true; stats: PuzzleStats} | {ok: false; error: string}> {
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

    return {
      ok: true,
      stats: mapCloudPuzzleRowsToStats(
        statsRes.data ?? null,
        attemptsRes.data ?? []
      ),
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

export async function flushPendingPuzzleAttempts(
  client: SupabaseClient<Database>,
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{flushedCount: number; remainingCount: number; lastError?: string}> {
  const pending = loadPendingPuzzleAttempts(userId, storage);
  if (pending.length === 0) {
    return {flushedCount: 0, remainingCount: 0};
  }

  let flushedCount = 0;
  const remaining: PendingPuzzleAttempt[] = [];
  let lastError: string | undefined;

  for (const item of pending) {
    const res = await recordCloudPuzzleAttempt(client, item);
    if (res.ok) {
      flushedCount += 1;
    } else {
      remaining.push(item);
      lastError = res.error;
    }
  }

  let otherItems: PendingPuzzleAttempt[] = [];
  if (storage) {
    try {
      const raw = storage.getItem(PUZZLE_SYNC_QUEUE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          otherItems = parsed.filter(
            (x): x is PendingPuzzleAttempt =>
              isPlainObject(x) && x.userId !== userId
          );
        }
      }
    } catch {
      otherItems = [];
    }
  }

  savePendingPuzzleAttempts([...otherItems, ...remaining], storage);
  return {
    flushedCount,
    remainingCount: remaining.length,
    lastError,
  };
}

export async function resetCloudPuzzleStats(
  client: SupabaseClient<Database>
): Promise<{ok: true; stats: PuzzleStats} | {ok: false; error: string}> {
  try {
    const {data, error} = await client.rpc('reset_own_puzzle_stats');
    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }
    return {
      ok: true,
      stats: mapCloudPuzzleRowsToStats(data ?? null, []),
    };
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}
