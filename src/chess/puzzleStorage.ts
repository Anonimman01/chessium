import {StorageLike} from './localGameStorage';
import {createEmptyPuzzleStats} from './puzzleLogic';
import {
  PuzzleAttemptDraft,
  PuzzleHistoryEntry,
  PuzzleStats,
  PuzzleTopicCategory,
} from './puzzleTypes';

export const PUZZLE_STATS_STORAGE_KEY = 'chessium.puzzles_stats.v1';
export const PUZZLE_STATS_STORAGE_VERSION = 1;
export const PUZZLE_DRAFT_STORAGE_KEY = 'chessium.puzzles_draft.v1';
export const PUZZLE_DRAFT_STORAGE_VERSION = 1;

interface PersistedPuzzleStatsV1 {
  version: number;
  savedAt: string;
  stats: PuzzleStats;
}

interface PersistedPuzzleDraftV1 {
  version: number;
  draft: PuzzleAttemptDraft;
}

const VALID_TOPIC_CATEGORIES: ReadonlySet<string> = new Set<PuzzleTopicCategory>([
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

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isNonNegativeFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidHistoryEntry(entry: unknown): entry is PuzzleHistoryEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Record<string, unknown>;
  return (
    typeof e.puzzleId === 'string' &&
    typeof e.title === 'string' &&
    typeof e.category === 'string' &&
    VALID_TOPIC_CATEGORIES.has(e.category) &&
    isNonNegativeFiniteInt(e.rating) &&
    (e.outcome === 'solved' || e.outcome === 'failed' || e.outcome === 'revealed') &&
    isNonNegativeFiniteInt(e.attempts) &&
    isNonNegativeFiniteInt(e.hintsUsed) &&
    typeof e.completedAt === 'string'
  );
}

export function isValidPuzzleAttemptDraft(
  draft: unknown
): draft is PuzzleAttemptDraft {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return false;
  const d = draft as Record<string, unknown>;
  if (
    typeof d.puzzleId !== 'string' ||
    !d.puzzleId.trim() ||
    typeof d.fen !== 'string' ||
    !d.fen.trim() ||
    (d.orientation !== 'w' && d.orientation !== 'b') ||
    !isNonNegativeFiniteInt(d.currentPly) ||
    (d.status !== 'solving' && d.status !== 'incorrect') ||
    !isNonNegativeFiniteInt(d.attempts) ||
    !isNonNegativeFiniteInt(d.wrongMoves) ||
    typeof d.hintLevel !== 'number' ||
    ![0, 1, 2, 3].includes(d.hintLevel) ||
    typeof d.hintsUsed !== 'number' ||
    !Number.isInteger(d.hintsUsed) ||
    d.hintsUsed < 0 ||
    d.hintsUsed > 3 ||
    !isNonNegativeFiniteInt(d.elapsedSeconds) ||
    !Array.isArray(d.playedMoves) ||
    typeof d.updatedAt !== 'string'
  ) {
    return false;
  }

  if (d.lastMove !== null) {
    if (!d.lastMove || typeof d.lastMove !== 'object') return false;
    const lm = d.lastMove as Record<string, unknown>;
    if (typeof lm.from !== 'string' || typeof lm.to !== 'string') return false;
  }

  return true;
}

export function savePuzzleStats(
  stats: PuzzleStats,
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    const payload: PersistedPuzzleStatsV1 = {
      version: PUZZLE_STATS_STORAGE_VERSION,
      savedAt: new Date(nowMs).toISOString(),
      stats,
    };
    storage.setItem(PUZZLE_STATS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearPuzzleStats(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(PUZZLE_STATS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadPuzzleStats(
  storage: StorageLike | null = getDefaultStorage()
): PuzzleStats {
  if (!storage) return createEmptyPuzzleStats();

  let raw: string | null = null;
  try {
    raw = storage.getItem(PUZZLE_STATS_STORAGE_KEY);
  } catch {
    return createEmptyPuzzleStats();
  }

  if (!raw) return createEmptyPuzzleStats();

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedPuzzleStatsV1>;
    if (
      !parsed ||
      parsed.version !== PUZZLE_STATS_STORAGE_VERSION ||
      !parsed.stats ||
      typeof parsed.stats !== 'object'
    ) {
      clearPuzzleStats(storage);
      return createEmptyPuzzleStats();
    }

    const s = parsed.stats as Partial<PuzzleStats>;
    if (
      !isNonNegativeFiniteInt(s.totalSolved) ||
      !isNonNegativeFiniteInt(s.correctSolutions) ||
      !isNonNegativeFiniteInt(s.errors) ||
      !isNonNegativeFiniteInt(s.currentStreak) ||
      !isNonNegativeFiniteInt(s.bestStreak) ||
      !isNonNegativeFiniteInt(s.hintsUsed) ||
      !isNonNegativeFiniteInt(s.sessionPoints) ||
      !Array.isArray(s.solvedIds) ||
      !s.solvedIds.every((id) => typeof id === 'string') ||
      !Array.isArray(s.recentHistory) ||
      !s.recentHistory.every(isValidHistoryEntry)
    ) {
      clearPuzzleStats(storage);
      return createEmptyPuzzleStats();
    }

    return {
      totalSolved: s.totalSolved,
      correctSolutions: s.correctSolutions,
      errors: s.errors,
      currentStreak: s.currentStreak,
      bestStreak: s.bestStreak,
      hintsUsed: s.hintsUsed,
      sessionPoints: s.sessionPoints,
      solvedIds: [...new Set(s.solvedIds)],
      recentHistory: s.recentHistory.slice(0, 12),
    };
  } catch {
    clearPuzzleStats(storage);
    return createEmptyPuzzleStats();
  }
}

export function saveGuestPuzzleDraft(
  draft: PuzzleAttemptDraft,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || !isValidPuzzleAttemptDraft(draft)) return false;
  try {
    const payload: PersistedPuzzleDraftV1 = {
      version: PUZZLE_DRAFT_STORAGE_VERSION,
      draft,
    };
    storage.setItem(PUZZLE_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearGuestPuzzleDraft(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(PUZZLE_DRAFT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadGuestPuzzleDraft(
  storage: StorageLike | null = getDefaultStorage()
): PuzzleAttemptDraft | null {
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(PUZZLE_DRAFT_STORAGE_KEY);
  } catch {
    return null;
  }

  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedPuzzleDraftV1>;
    if (
      !parsed ||
      parsed.version !== PUZZLE_DRAFT_STORAGE_VERSION ||
      !isValidPuzzleAttemptDraft(parsed.draft)
    ) {
      clearGuestPuzzleDraft(storage);
      return null;
    }
    return parsed.draft;
  } catch {
    clearGuestPuzzleDraft(storage);
    return null;
  }
}
