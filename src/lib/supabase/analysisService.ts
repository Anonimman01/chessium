import type {SupabaseClient} from '@supabase/supabase-js';
import {
  type AnalysisSessionState,
  type SavedAnalysisEntry,
  type StorageLike,
} from '../../chess';
import {translateAuthError} from './authErrors';
import type {Database, Json, SavedAnalysisRow} from './database.types';
import {executeWithJwtRetry} from './sessionGuard';

export const ANALYSIS_SYNC_QUEUE_KEY = 'chessium.sync_analyses_queue.v1';
export const CLOUD_ANALYSES_CACHE_KEY = 'chessium.cloud_analyses_cache.v1';

const MAX_GAME_DATA_BYTES = 32768;
const MAX_ANALYSIS_DATA_BYTES = 524288;

export interface PendingAnalysisOp {
  type: 'upsert' | 'delete';
  userId: string;
  entryId: string;
  entry?: SavedAnalysisEntry;
  queuedAt: string;
}

export function loadCloudAnalysesCache(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): SavedAnalysisEntry[] {
  if (!storage || !userId) return [];
  try {
    const raw = storage.getItem(CLOUD_ANALYSES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return [];
    const list = parsed[userId];
    if (!Array.isArray(list)) return [];
    return list.filter(
      (item): item is SavedAnalysisEntry =>
        isPlainObject(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.savedAt === 'string' &&
        isValidSessionPayload(item.session)
    );
  } catch {
    return [];
  }
}

export function saveCloudAnalysesCache(
  userId: string,
  entries: SavedAnalysisEntry[],
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || !userId) return false;
  try {
    let map: Record<string, unknown> = {};
    const raw = storage.getItem(CLOUD_ANALYSES_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed)) map = parsed;
    }
    map[userId] = entries.slice(0, 50);
    storage.setItem(CLOUD_ANALYSES_CACHE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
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

function isValidSessionPayload(candidate: unknown): candidate is AnalysisSessionState {
  if (!isPlainObject(candidate)) return false;
  return (
    typeof candidate.initialFen === 'string' &&
    Array.isArray(candidate.moves) &&
    typeof candidate.currentPly === 'number' &&
    Array.isArray(candidate.variations) &&
    isPlainObject(candidate.metadata)
  );
}

export function serializeAnalysisEntryForCloud(
  userId: string,
  entry: SavedAnalysisEntry
):
  | {
      ok: true;
      payload: {
        user_id: string;
        client_sync_id: string;
        title: string;
        moves_count: number;
        opening_name: string | null;
        result: string;
        game_data: Json;
        analysis_data: Json;
      };
    }
  | {ok: false; error: string} {
  if (!entry.id || typeof entry.id !== 'string' || entry.id.trim().length > 128) {
    return {ok: false, error: 'Некорректный идентификатор анализа.'};
  }
  if (!isValidSessionPayload(entry.session)) {
    return {ok: false, error: 'Некорректная структура данных анализа.'};
  }

  const cleanTitle = (entry.title || 'Разбор партии')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 160);

  if (!cleanTitle) {
    return {ok: false, error: 'Название анализа не может быть пустым.'};
  }

  const gameData = {
    savedAt: entry.savedAt,
    source: entry.session.source,
    initialFen: entry.session.initialFen,
    metadata: entry.session.metadata,
    headers: entry.session.headers ?? {},
  };

  const analysisData = {
    moves: entry.session.moves,
    variations: entry.session.variations,
    currentPly: entry.session.currentPly,
    activeVariationId: entry.session.activeVariationId,
  };

  const gameBytes = new TextEncoder().encode(JSON.stringify(gameData)).length;
  const analysisBytes = new TextEncoder().encode(JSON.stringify(analysisData)).length;

  if (gameBytes > MAX_GAME_DATA_BYTES || analysisBytes > MAX_ANALYSIS_DATA_BYTES) {
    return {
      ok: false,
      error: 'Размер анализа превышает допустимый лимит для сохранения в облаке.',
    };
  }

  return {
    ok: true,
    payload: {
      user_id: userId,
      client_sync_id: entry.id.trim(),
      title: cleanTitle,
      moves_count: Math.max(0, Math.min(2000, Math.trunc(entry.movesCount || entry.session.moves.length))),
      opening_name: entry.openingName ? entry.openingName.slice(0, 160) : null,
      result: (entry.result || entry.session.metadata.result || '*').slice(0, 16),
      game_data: gameData as unknown as Json,
      analysis_data: analysisData as unknown as Json,
    },
  };
}

export function mapSavedAnalysisRowToEntry(
  row: SavedAnalysisRow
): SavedAnalysisEntry | null {
  if (!isPlainObject(row.game_data) || !isPlainObject(row.analysis_data)) {
    return null;
  }

  const g = row.game_data;
  const a = row.analysis_data;

  const sessionCandidate: unknown = {
    source: typeof g.source === 'string' ? g.source : 'pgn',
    initialFen: typeof g.initialFen === 'string' ? g.initialFen : '',
    moves: Array.isArray(a.moves) ? a.moves : [],
    currentPly: typeof a.currentPly === 'number' ? a.currentPly : 0,
    variations: Array.isArray(a.variations) ? a.variations : [],
    activeVariationId:
      typeof a.activeVariationId === 'string' ? a.activeVariationId : null,
    metadata: isPlainObject(g.metadata) ? g.metadata : null,
    headers: isPlainObject(g.headers) ? g.headers : {},
  };

  if (!isValidSessionPayload(sessionCandidate)) {
    return null;
  }

  return {
    id: row.client_sync_id,
    title: row.title,
    savedAt: typeof g.savedAt === 'string' ? g.savedAt : row.updated_at,
    movesCount: row.moves_count,
    openingName: row.opening_name ?? undefined,
    result: row.result,
    session: sessionCandidate,
  };
}

export function loadAnalysisSyncQueue(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): PendingAnalysisOp[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(ANALYSIS_SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingAnalysisOp =>
        isPlainObject(item) &&
        item.userId === userId &&
        typeof item.entryId === 'string' &&
        (item.type === 'upsert' || item.type === 'delete')
    );
  } catch {
    return [];
  }
}

export function saveAnalysisSyncQueue(
  ops: PendingAnalysisOp[],
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(ANALYSIS_SYNC_QUEUE_KEY, JSON.stringify(ops));
    return true;
  } catch {
    return false;
  }
}

export function enqueueAnalysisOp(
  op: PendingAnalysisOp,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  let allOps: PendingAnalysisOp[] = [];
  try {
    const raw = storage.getItem(ANALYSIS_SYNC_QUEUE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) allOps = parsed;
    }
  } catch {
    allOps = [];
  }

  const filtered = allOps.filter(
    (item) => !(item.userId === op.userId && item.entryId === op.entryId)
  );
  filtered.push(op);
  saveAnalysisSyncQueue(filtered, storage);
}

export function mergeSavedAnalysesLists(
  cloudEntries: SavedAnalysisEntry[],
  pendingOps: PendingAnalysisOp[],
  extraLocalEntries: SavedAnalysisEntry[] = []
): SavedAnalysisEntry[] {
  const map = new Map<string, SavedAnalysisEntry>();

  for (const entry of cloudEntries) {
    map.set(entry.id, entry);
  }

  for (const localEntry of extraLocalEntries) {
    const existing = map.get(localEntry.id);
    if (!existing) {
      map.set(localEntry.id, localEntry);
      continue;
    }
    const existingTime = Date.parse(existing.savedAt) || 0;
    const localTime = Date.parse(localEntry.savedAt) || 0;
    if (localTime > existingTime) {
      map.set(localEntry.id, localEntry);
    } else if (
      localTime === existingTime &&
      localEntry.movesCount !== existing.movesCount
    ) {
      // Preserve ambiguous divergent copy under deterministic suffix rather than destroying data
      const forkId = `${localEntry.id}-local-copy`;
      if (!map.has(forkId)) {
        map.set(forkId, {
          ...localEntry,
          id: forkId,
          title: `${localEntry.title} (копия)`,
        });
      }
    }
  }

  for (const op of pendingOps) {
    if (op.type === 'delete') {
      map.delete(op.entryId);
    } else if (op.type === 'upsert' && op.entry) {
      map.set(op.entry.id, op.entry);
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0)
  );
}

export async function fetchCloudSavedAnalyses(
  client: SupabaseClient<Database>,
  userId: string
): Promise<{ok: true; entries: SavedAnalysisEntry[]} | {ok: false; error: string}> {
  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('saved_analyses')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', {ascending: false})
        .limit(100)
    );

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }

    const entries = (data ?? [])
      .map(mapSavedAnalysisRowToEntry)
      .filter((item): item is SavedAnalysisEntry => item !== null);

    return {ok: true, entries};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function upsertCloudSavedAnalysis(
  client: SupabaseClient<Database>,
  userId: string,
  entry: SavedAnalysisEntry
): Promise<{ok: true; entry: SavedAnalysisEntry} | {ok: false; error: string}> {
  const serialized = serializeAnalysisEntryForCloud(userId, entry);
  if (!serialized.ok) {
    return serialized;
  }

  try {
    const {data, error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('saved_analyses')
        .upsert(serialized.payload, {onConflict: 'user_id,client_sync_id'})
        .select('*')
        .single()
    );

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }

    const mapped = mapSavedAnalysisRowToEntry(data);
    return {ok: true, entry: mapped ?? entry};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function deleteCloudSavedAnalysis(
  client: SupabaseClient<Database>,
  userId: string,
  clientSyncId: string
): Promise<{ok: true} | {ok: false; error: string}> {
  try {
    const {error} = await executeWithJwtRetry(client, async () =>
      await client
        .from('saved_analyses')
        .delete()
        .eq('user_id', userId)
        .eq('client_sync_id', clientSyncId)
    );

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }
    return {ok: true};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function flushPendingAnalysisOps(
  client: SupabaseClient<Database>,
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{remaining: PendingAnalysisOp[]; lastError?: string}> {
  const pending = loadAnalysisSyncQueue(userId, storage);
  if (pending.length === 0) return {remaining: []};

  const remaining: PendingAnalysisOp[] = [];
  let lastError: string | undefined;

  for (const op of pending) {
    if (op.type === 'upsert' && op.entry) {
      const res = await upsertCloudSavedAnalysis(client, userId, op.entry);
      if (!res.ok) {
        remaining.push(op);
        lastError = res.error;
      }
    } else if (op.type === 'delete') {
      const res = await deleteCloudSavedAnalysis(client, userId, op.entryId);
      if (!res.ok) {
        remaining.push(op);
        lastError = res.error;
      }
    }
  }

  // Preserve ops belonging to any other userId if present
  let otherOps: PendingAnalysisOp[] = [];
  if (storage) {
    try {
      const raw = storage.getItem(ANALYSIS_SYNC_QUEUE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          otherOps = parsed.filter(
            (item): item is PendingAnalysisOp =>
              isPlainObject(item) && item.userId !== userId
          );
        }
      }
    } catch {
      otherOps = [];
    }
  }

  saveAnalysisSyncQueue([...otherOps, ...remaining], storage);
  return {remaining, lastError};
}
