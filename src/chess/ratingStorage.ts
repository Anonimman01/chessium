import {StorageLike} from './localGameStorage';
import {createEmptyRatingStore} from './ratingLogic';
import {
  PlayerRatingProfile,
  RatingHistoryEntry,
  RatingPool,
  RatingStoreState,
} from './ratingTypes';

export const RATING_STORAGE_KEY = 'chessium.rating.v1';
export const RATING_STORAGE_VERSION = 1;

interface PersistedRatingStoreV1 {
  version: number;
  savedAt: string;
  data: RatingStoreState;
}

const VALID_POOLS: ReadonlySet<string> = new Set<RatingPool>([
  'bullet',
  'blitz',
  'rapid',
  'classical',
]);

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isValidProfile(value: unknown, expectedPool: string): value is PlayerRatingProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    p.pool === expectedPool &&
    isFiniteNumber(p.currentRating) &&
    isFiniteNumber(p.initialRating) &&
    isFiniteNumber(p.peakRating) &&
    isNonNegativeNumber(p.wins) &&
    isNonNegativeNumber(p.losses) &&
    isNonNegativeNumber(p.draws) &&
    isNonNegativeNumber(p.gamesPlayed) &&
    isNonNegativeNumber(p.currentWinStreak) &&
    isNonNegativeNumber(p.bestWinStreak) &&
    (p.lastUpdatedAt === null || typeof p.lastUpdatedAt === 'string')
  );
}

function isValidHistoryEntry(value: unknown): value is RatingHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const h = value as Record<string, unknown>;
  return (
    typeof h.id === 'string' &&
    typeof h.gameId === 'string' &&
    typeof h.pool === 'string' &&
    VALID_POOLS.has(h.pool) &&
    typeof h.playedAt === 'string' &&
    isFiniteNumber(h.ratingBefore) &&
    isFiniteNumber(h.ratingAfter) &&
    isFiniteNumber(h.delta) &&
    (h.result === 'win' || h.result === 'draw' || h.result === 'loss') &&
    typeof h.opponentId === 'string' &&
    typeof h.opponentUsername === 'string' &&
    isFiniteNumber(h.opponentRating)
  );
}

export function saveRatingStore(
  data: RatingStoreState,
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    const payload: PersistedRatingStoreV1 = {
      version: RATING_STORAGE_VERSION,
      savedAt: new Date(nowMs).toISOString(),
      data,
    };
    storage.setItem(RATING_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearRatingStore(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(RATING_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadRatingStore(
  storage: StorageLike | null = getDefaultStorage()
): RatingStoreState {
  if (!storage) return createEmptyRatingStore();

  let raw: string | null = null;
  try {
    raw = storage.getItem(RATING_STORAGE_KEY);
  } catch {
    return createEmptyRatingStore();
  }

  if (!raw) return createEmptyRatingStore();

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedRatingStoreV1>;
    if (
      !parsed ||
      parsed.version !== RATING_STORAGE_VERSION ||
      !parsed.data ||
      typeof parsed.data !== 'object'
    ) {
      clearRatingStore(storage);
      return createEmptyRatingStore();
    }

    const d = parsed.data as Partial<RatingStoreState>;
    if (
      !d.profiles ||
      typeof d.profiles !== 'object' ||
      !Array.isArray(d.history) ||
      !d.history.every(isValidHistoryEntry) ||
      !Array.isArray(d.processedGameIds) ||
      !d.processedGameIds.every((id) => typeof id === 'string')
    ) {
      clearRatingStore(storage);
      return createEmptyRatingStore();
    }

    const validatedProfiles: RatingStoreState['profiles'] = {};
    for (const [poolKey, profileVal] of Object.entries(d.profiles)) {
      if (!VALID_POOLS.has(poolKey) || !isValidProfile(profileVal, poolKey)) {
        clearRatingStore(storage);
        return createEmptyRatingStore();
      }
      validatedProfiles[poolKey as RatingPool] = profileVal;
    }

    return {
      profiles: validatedProfiles,
      history: d.history.map((entry) => Object.freeze({...entry})),
      processedGameIds: [...new Set(d.processedGameIds)],
    };
  } catch {
    clearRatingStore(storage);
    return createEmptyRatingStore();
  }
}
