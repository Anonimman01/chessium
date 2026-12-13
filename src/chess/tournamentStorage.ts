import {StorageLike} from './localGameStorage';
import {computeRoundRobinStandings} from './tournamentLogic';
import {
  Tournament,
  TournamentFormat,
  TournamentMatch,
  TournamentParticipant,
  TournamentRound,
  TournamentStatus,
} from './tournamentTypes';

export const TOURNAMENTS_STORAGE_KEY = 'chessium.tournaments.v1';
export const TOURNAMENTS_STORAGE_VERSION = 1;
export const TOURNAMENTS_UPDATED_EVENT = 'chessium:tournaments-updated';

interface PersistedTournamentsV1 {
  version: number;
  savedAt: string;
  tournaments: Tournament[];
}

const VALID_FORMATS: ReadonlySet<string> = new Set<TournamentFormat>([
  'round_robin',
  'single_elimination',
  'arena',
  'swiss',
]);

const VALID_STATUSES: ReadonlySet<string> = new Set<TournamentStatus>([
  'upcoming',
  'registration',
  'in_progress',
  'completed',
  'cancelled',
]);

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidParticipant(value: unknown): value is TournamentParticipant {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    typeof p.username === 'string' &&
    typeof p.displayName === 'string' &&
    typeof p.avatarUrl === 'string' &&
    typeof p.joinedAt === 'string' &&
    isFiniteNonNeg(p.seed)
  );
}

function isValidMatch(value: unknown): value is TournamentMatch {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === 'string' &&
    isFiniteNonNeg(m.roundNumber) &&
    isFiniteNonNeg(m.matchIndex) &&
    (m.whiteId === null || typeof m.whiteId === 'string') &&
    (m.blackId === null || typeof m.blackId === 'string') &&
    typeof m.isBye === 'boolean' &&
    (m.result === null ||
      m.result === 'white_win' ||
      m.result === 'black_win' ||
      m.result === 'draw' ||
      m.result === 'bye') &&
    (m.winnerId === null || typeof m.winnerId === 'string') &&
    (m.pgn === null || typeof m.pgn === 'string') &&
    (m.playedAt === null || typeof m.playedAt === 'string') &&
    (m.nextMatchId === null || typeof m.nextMatchId === 'string') &&
    (m.nextMatchSlot === null ||
      m.nextMatchSlot === 'white' ||
      m.nextMatchSlot === 'black')
  );
}

function isValidRound(value: unknown): value is TournamentRound {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    isFiniteNonNeg(r.roundNumber) &&
    typeof r.name === 'string' &&
    Array.isArray(r.matches) &&
    r.matches.every(isValidMatch)
  );
}

function isValidTournament(value: unknown): value is Tournament {
  if (!value || typeof value !== 'object') return false;
  const t = value as Record<string, unknown>;
  if (
    typeof t.id !== 'string' ||
    t.id.trim().length === 0 ||
    typeof t.name !== 'string' ||
    typeof t.description !== 'string' ||
    typeof t.format !== 'string' ||
    !VALID_FORMATS.has(t.format) ||
    !t.timeControl ||
    typeof t.timeControl !== 'object' ||
    !isFiniteNonNeg(t.maxParticipants) ||
    t.maxParticipants < 2 ||
    typeof t.allowRegistration !== 'boolean' ||
    !Array.isArray(t.participants) ||
    !t.participants.every(isValidParticipant) ||
    typeof t.status !== 'string' ||
    !VALID_STATUSES.has(t.status) ||
    typeof t.createdAt !== 'string' ||
    (t.startedAt !== null && typeof t.startedAt !== 'string') ||
    (t.completedAt !== null && typeof t.completedAt !== 'string') ||
    typeof t.createdBy !== 'string' ||
    !Array.isArray(t.rounds) ||
    !t.rounds.every(isValidRound) ||
    t.isLocal !== true
  ) {
    return false;
  }

  return true;
}

function dedupeParticipants(
  participants: TournamentParticipant[]
): TournamentParticipant[] {
  const seen = new Set<string>();
  const out: TournamentParticipant[] = [];
  for (const p of participants) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({...p, seed: out.length + 1});
  }
  return out;
}

export function getTournamentsStorageKey(scopeKey?: string): string {
  if (!scopeKey || scopeKey === 'guest') {
    return TOURNAMENTS_STORAGE_KEY;
  }
  return `${TOURNAMENTS_STORAGE_KEY}:${scopeKey}`;
}

export function saveTournaments(
  tournaments: readonly Tournament[],
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage(),
  scopeKey?: string
): boolean {
  if (!storage) return false;
  try {
    // Deduplicate by ID and omit derived standings so storage stays single-source-of-truth
    const seen = new Set<string>();
    const sanitized: Tournament[] = [];
    for (const t of tournaments) {
      if (!t.id || seen.has(t.id)) continue;
      seen.add(t.id);
      sanitized.push({
        ...t,
        participants: dedupeParticipants(t.participants),
        standings: [],
      });
    }

    const payload: PersistedTournamentsV1 = {
      version: TOURNAMENTS_STORAGE_VERSION,
      savedAt: new Date(nowMs).toISOString(),
      tournaments: sanitized,
    };
    storage.setItem(getTournamentsStorageKey(scopeKey), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearTournaments(
  storage: StorageLike | null = getDefaultStorage(),
  scopeKey?: string
): void {
  if (!storage) return;
  try {
    storage.removeItem(getTournamentsStorageKey(scopeKey));
  } catch {
    // ignore storage errors
  }
}

export function loadTournaments(
  storage: StorageLike | null = getDefaultStorage(),
  scopeKey?: string
): Tournament[] {
  if (!storage) return [];

  let raw: string | null = null;
  try {
    raw = storage.getItem(getTournamentsStorageKey(scopeKey));
  } catch {
    return [];
  }

  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedTournamentsV1>;
    if (
      !parsed ||
      parsed.version !== TOURNAMENTS_STORAGE_VERSION ||
      !Array.isArray(parsed.tournaments) ||
      !parsed.tournaments.every(isValidTournament)
    ) {
      clearTournaments(storage, scopeKey);
      return [];
    }

    const seen = new Set<string>();
    const restored: Tournament[] = [];

    for (const t of parsed.tournaments) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      const participants = dedupeParticipants(t.participants);
      const standings =
        t.format === 'round_robin' && t.rounds.length > 0
          ? computeRoundRobinStandings(participants, t.rounds)
          : [];
      restored.push({
        ...t,
        participants,
        standings,
        result: t.result ?? null,
      });
    }

    return restored;
  } catch {
    clearTournaments(storage, scopeKey);
    return [];
  }
}
