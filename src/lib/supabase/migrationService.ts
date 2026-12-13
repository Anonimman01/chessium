import type {SupabaseClient} from '@supabase/supabase-js';
import {
  ANALYSIS_SAVED_LIST_KEY,
  type ChessiumSettings,
  createDefaultProfile,
  createDefaultSettings,
  loadLastAnalysisSession,
  loadPlayerProfile,
  loadPuzzleStats,
  loadSettings,
  listSavedAnalyses,
  PROFILE_STORAGE_KEY,
  PUZZLE_STATS_STORAGE_KEY,
  type PlayerProfile,
  type PuzzleStats,
  type SavedAnalysisEntry,
  SETTINGS_STORAGE_KEY,
  type StorageLike,
} from '../../chess';
import {translateAuthError} from './authErrors';
import type {Database, ProfileRow} from './database.types';
import {
  fetchCloudSavedAnalyses,
  upsertCloudSavedAnalysis,
} from './analysisService';
import {
  areChessiumSettingsEqual,
  saveCloudCachedSettings,
  saveCloudPreferences,
  savePreferencesSyncMeta,
} from './preferencesService';
import {updateCloudProfile} from './profileService';

export const MIGRATION_BACKUP_STORAGE_KEY = 'chessium.migration_backup.v1';
export const MIGRATION_STATE_STORAGE_KEY = 'chessium.migration_state.v1';

export interface LocalDataSnapshot {
  hasCustomProfile: boolean;
  hasCustomSettings: boolean;
  hasPuzzleStats: boolean;
  savedAnalysesCount: number;
  hasTemporaryAnalysisSession: boolean;
  hasAnyMigratableData: boolean;
  profile: PlayerProfile;
  settings: ChessiumSettings;
  puzzleStats: PuzzleStats;
  savedAnalyses: SavedAnalysisEntry[];
}

export interface MigrationBackupV1 {
  version: 1;
  createdAt: string;
  userId: string;
  rawLocalStorage: Record<string, string | null>;
  parsedSnapshot: {
    profile: PlayerProfile;
    settings: ChessiumSettings;
    puzzleStats: PuzzleStats;
    savedAnalyses: SavedAnalysisEntry[];
  };
}

export interface AccountMigrationRecord {
  status: 'in_progress' | 'completed' | 'failed' | 'dismissed';
  updatedAt: string;
  backupCreatedAt: string | null;
  verifiedAt: string | null;
  lastError: string | null;
  migratedAnalysesCount: number;
  migratedPuzzleSolvedCount: number;
  migratedPreferences: boolean;
  migratedProfile: boolean;
}

export interface MigrationStoreV1 {
  version: 1;
  claimedByUserId: string | null;
  accounts: Record<string, AccountMigrationRecord>;
}

export interface MigrationOptions {
  applyLocalProfile?: boolean;
  applyLocalSettings?: boolean;
  uploadSavedAnalyses?: boolean;
  uploadPuzzleStats?: boolean;
}

export interface MigrationResult {
  ok: boolean;
  alreadyMigrated?: boolean;
  backupCreated: boolean;
  migratedAnalysesCount: number;
  migratedPuzzleSolvedCount: number;
  migratedPreferences: boolean;
  migratedProfile: boolean;
  error?: string;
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

export function detectMigratableLocalData(
  storage: StorageLike | null = getDefaultStorage()
): LocalDataSnapshot {
  const defaultProfile = createDefaultProfile();
  const defaultSettings = createDefaultSettings();

  const profile = loadPlayerProfile(storage);
  const settings = loadSettings(storage);
  const puzzleStats = loadPuzzleStats(storage);
  const savedAnalyses = storage === getDefaultStorage()
    ? listSavedAnalyses()
    : readSavedAnalysesFromStorage(storage);
  const tempSession = storage === getDefaultStorage() ? loadLastAnalysisSession() : null;

  const hasCustomProfile =
    profile.displayName !== defaultProfile.displayName ||
    profile.username !== defaultProfile.username ||
    profile.bio !== defaultProfile.bio ||
    profile.avatarUrl !== defaultProfile.avatarUrl;

  const hasCustomSettings = !areChessiumSettingsEqual(settings, defaultSettings);

  const hasPuzzleStats =
    puzzleStats.totalSolved > 0 ||
    puzzleStats.correctSolutions > 0 ||
    puzzleStats.errors > 0 ||
    puzzleStats.hintsUsed > 0 ||
    puzzleStats.recentHistory.length > 0;

  const savedAnalysesCount = savedAnalyses.length;
  const hasAnyMigratableData =
    hasCustomProfile ||
    hasCustomSettings ||
    hasPuzzleStats ||
    savedAnalysesCount > 0;

  return {
    hasCustomProfile,
    hasCustomSettings,
    hasPuzzleStats,
    savedAnalysesCount,
    hasTemporaryAnalysisSession: Boolean(tempSession),
    hasAnyMigratableData,
    profile,
    settings,
    puzzleStats,
    savedAnalyses,
  };
}

function readSavedAnalysesFromStorage(
  storage: StorageLike | null
): SavedAnalysisEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(ANALYSIS_SAVED_LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedAnalysisEntry =>
        isPlainObject(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.savedAt === 'string' &&
        isPlainObject(item.session)
    );
  } catch {
    return [];
  }
}

export function loadMigrationStore(
  storage: StorageLike | null = getDefaultStorage()
): MigrationStoreV1 {
  const empty: MigrationStoreV1 = {
    version: 1,
    claimedByUserId: null,
    accounts: {},
  };
  if (!storage) return empty;
  try {
    const raw = storage.getItem(MIGRATION_STATE_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<MigrationStoreV1>;
    if (
      !isPlainObject(parsed) ||
      parsed.version !== 1 ||
      !isPlainObject(parsed.accounts)
    ) {
      return empty;
    }
    return {
      version: 1,
      claimedByUserId:
        typeof parsed.claimedByUserId === 'string'
          ? parsed.claimedByUserId
          : null,
      accounts: parsed.accounts as Record<string, AccountMigrationRecord>,
    };
  } catch {
    return empty;
  }
}

export function saveMigrationStore(
  store: MigrationStoreV1,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(MIGRATION_STATE_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function loadMigrationBackup(
  storage: StorageLike | null = getDefaultStorage()
): MigrationBackupV1 | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(MIGRATION_BACKUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MigrationBackupV1>;
    if (!isPlainObject(parsed) || parsed.version !== 1) return null;
    return parsed as MigrationBackupV1;
  } catch {
    return null;
  }
}

export function createMigrationBackup(
  userId: string,
  snapshot: LocalDataSnapshot,
  storage: StorageLike | null = getDefaultStorage(),
  nowIso: string = new Date().toISOString()
): {ok: true; backup: MigrationBackupV1} | {ok: false; error: string} {
  if (!storage) {
    return {
      ok: false,
      error: 'Локальное хранилище недоступно для создания резервной копии.',
    };
  }

  const backup: MigrationBackupV1 = {
    version: 1,
    createdAt: nowIso,
    userId,
    rawLocalStorage: {
      [PROFILE_STORAGE_KEY]: storage.getItem(PROFILE_STORAGE_KEY),
      [SETTINGS_STORAGE_KEY]: storage.getItem(SETTINGS_STORAGE_KEY),
      [PUZZLE_STATS_STORAGE_KEY]: storage.getItem(PUZZLE_STATS_STORAGE_KEY),
      [ANALYSIS_SAVED_LIST_KEY]: storage.getItem(ANALYSIS_SAVED_LIST_KEY),
    },
    parsedSnapshot: {
      profile: snapshot.profile,
      settings: snapshot.settings,
      puzzleStats: snapshot.puzzleStats,
      savedAnalyses: snapshot.savedAnalyses,
    },
  };

  try {
    storage.setItem(MIGRATION_BACKUP_STORAGE_KEY, JSON.stringify(backup));
    return {ok: true, backup};
  } catch {
    return {
      ok: false,
      error: 'Не удалось сохранить резервную копию перед переносом данных.',
    };
  }
}

export function dismissMigrationForAccount(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const store = loadMigrationStore(storage);
  const existing = store.accounts[userId];
  if (existing?.status === 'completed') return;

  store.accounts[userId] = {
    status: 'dismissed',
    updatedAt: new Date().toISOString(),
    backupCreatedAt: existing?.backupCreatedAt ?? null,
    verifiedAt: existing?.verifiedAt ?? null,
    lastError: null,
    migratedAnalysesCount: existing?.migratedAnalysesCount ?? 0,
    migratedPuzzleSolvedCount: existing?.migratedPuzzleSolvedCount ?? 0,
    migratedPreferences: existing?.migratedPreferences ?? false,
    migratedProfile: existing?.migratedProfile ?? false,
  };
  saveMigrationStore(store, storage);
}

export function shouldPromptLocalMigration(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): {
  shouldPrompt: boolean;
  claimedByOtherAccount: boolean;
  accountStatus: AccountMigrationRecord['status'] | null;
  snapshot: LocalDataSnapshot;
} {
  const snapshot = detectMigratableLocalData(storage);
  const store = loadMigrationStore(storage);
  const accountRecord = store.accounts[userId] ?? null;

  if (!snapshot.hasAnyMigratableData) {
    return {
      shouldPrompt: false,
      claimedByOtherAccount: false,
      accountStatus: accountRecord?.status ?? null,
      snapshot,
    };
  }

  if (store.claimedByUserId && store.claimedByUserId !== userId) {
    return {
      shouldPrompt: false,
      claimedByOtherAccount: true,
      accountStatus: accountRecord?.status ?? null,
      snapshot,
    };
  }

  if (
    accountRecord?.status === 'completed' ||
    accountRecord?.status === 'dismissed'
  ) {
    return {
      shouldPrompt: false,
      claimedByOtherAccount: false,
      accountStatus: accountRecord.status,
      snapshot,
    };
  }

  return {
    shouldPrompt: true,
    claimedByOtherAccount: false,
    accountStatus: accountRecord?.status ?? null,
    snapshot,
  };
}

export async function runLocalToCloudMigration(params: {
  client: SupabaseClient<Database>;
  userId: string;
  cloudProfile: ProfileRow;
  options?: MigrationOptions;
  storage?: StorageLike | null;
}): Promise<MigrationResult> {
  const {client, userId, cloudProfile} = params;
  const storage = params.storage ?? getDefaultStorage();
  const options: Required<MigrationOptions> = {
    applyLocalProfile: params.options?.applyLocalProfile ?? false,
    applyLocalSettings: params.options?.applyLocalSettings ?? true,
    uploadSavedAnalyses: params.options?.uploadSavedAnalyses ?? true,
    uploadPuzzleStats: params.options?.uploadPuzzleStats ?? true,
  };

  const store = loadMigrationStore(storage);
  const existingRecord = store.accounts[userId];

  if (existingRecord?.status === 'completed') {
    return {
      ok: true,
      alreadyMigrated: true,
      backupCreated: Boolean(loadMigrationBackup(storage)),
      migratedAnalysesCount: existingRecord.migratedAnalysesCount,
      migratedPuzzleSolvedCount: existingRecord.migratedPuzzleSolvedCount,
      migratedPreferences: existingRecord.migratedPreferences,
      migratedProfile: existingRecord.migratedProfile,
    };
  }

  if (store.claimedByUserId && store.claimedByUserId !== userId) {
    return {
      ok: false,
      backupCreated: Boolean(loadMigrationBackup(storage)),
      migratedAnalysesCount: 0,
      migratedPuzzleSolvedCount: 0,
      migratedPreferences: false,
      migratedProfile: false,
      error: 'Локальные данные этого браузера уже привязаны к другому аккаунту.',
    };
  }

  const snapshot = detectMigratableLocalData(storage);
  const backupRes = createMigrationBackup(userId, snapshot, storage);
  if (!backupRes.ok) {
    return {
      ok: false,
      backupCreated: false,
      migratedAnalysesCount: 0,
      migratedPuzzleSolvedCount: 0,
      migratedPreferences: false,
      migratedProfile: false,
      error: backupRes.error,
    };
  }

  const nowIso = new Date().toISOString();
  store.accounts[userId] = {
    status: 'in_progress',
    updatedAt: nowIso,
    backupCreatedAt: backupRes.backup.createdAt,
    verifiedAt: null,
    lastError: null,
    migratedAnalysesCount: 0,
    migratedPuzzleSolvedCount: 0,
    migratedPreferences: false,
    migratedProfile: false,
  };
  saveMigrationStore(store, storage);

  let migratedProfile = false;
  let migratedPreferences = false;
  let migratedAnalysesCount = 0;
  let migratedPuzzleSolvedCount = 0;

  try {
    // 1. Optional profile migration (never blindly overwrites cloud unless opted-in)
    if (options.applyLocalProfile && snapshot.hasCustomProfile) {
      const profRes = await updateCloudProfile(client, userId, {
        username: snapshot.profile.username,
        displayName: snapshot.profile.displayName,
        bio: snapshot.profile.bio,
        avatarUrl: snapshot.profile.avatarUrl,
      });
      if (!profRes.ok) {
        throw new Error(profRes.error ?? 'Не удалось перенести профиль.');
      }
      migratedProfile = true;
    }

    // 2. Preferences migration into profiles.preferences (pass undefined to merge with freshest DB row)
    if (options.applyLocalSettings && snapshot.hasCustomSettings) {
      const prefRes = await saveCloudPreferences(
        client,
        userId,
        snapshot.settings,
        undefined,
        nowIso
      );
      if (!prefRes.ok) {
        throw new Error(prefRes.error);
      }
      saveCloudCachedSettings(userId, snapshot.settings, storage);
      savePreferencesSyncMeta(
        {
          localUpdatedAt: nowIso,
          pendingUserId: null,
          pendingSettings: null,
          lastSyncedAt: nowIso,
        },
        storage
      );
      migratedPreferences = true;
    }

    // 3. Saved analyses idempotent upload (matched by client_sync_id)
    if (options.uploadSavedAnalyses && snapshot.savedAnalyses.length > 0) {
      for (const entry of snapshot.savedAnalyses) {
        const upRes = await upsertCloudSavedAnalysis(client, userId, entry);
        if (!upRes.ok) {
          throw new Error(upRes.error);
        }
        migratedAnalysesCount += 1;
      }

      // Verify cloud persistence readback
      const verifyAnalyses = await fetchCloudSavedAnalyses(client, userId);
      if (!verifyAnalyses.ok) {
        throw new Error(verifyAnalyses.error);
      }
      const cloudIds = new Set(verifyAnalyses.entries.map((e) => e.id));
      for (const entry of snapshot.savedAnalyses) {
        if (!cloudIds.has(entry.id)) {
          throw new Error(
            'Не удалось подтвердить сохранение всех анализов в облаке.'
          );
        }
      }
    }

    // 4. Puzzle stats & recent history transactional RPC migration
    if (options.uploadPuzzleStats && snapshot.hasPuzzleStats) {
      const attemptsPayload = snapshot.puzzleStats.recentHistory.map((item, idx) => ({
        clientAttemptId: `migrated-${item.puzzleId}-${Date.parse(item.completedAt) || 0}-${idx}`,
        puzzleId: item.puzzleId,
        title: item.title,
        category: item.category,
        rating: item.rating,
        outcome: item.outcome,
        attempts: item.attempts,
        hintsUsed: item.hintsUsed,
        completedAt: item.completedAt,
      }));

      const {data: rpcStats, error: rpcErr} = await client.rpc(
        'migrate_local_puzzle_stats',
        {
          p_solved_ids: snapshot.puzzleStats.solvedIds,
          p_correct_solutions: snapshot.puzzleStats.correctSolutions,
          p_errors: snapshot.puzzleStats.errors,
          p_current_streak: snapshot.puzzleStats.currentStreak,
          p_best_streak: snapshot.puzzleStats.bestStreak,
          p_hints_used: snapshot.puzzleStats.hintsUsed,
          p_session_points: snapshot.puzzleStats.sessionPoints,
          p_attempts: attemptsPayload,
        }
      );

      if (rpcErr || !rpcStats) {
        throw new Error(translateAuthError(rpcErr ?? {message: 'RPC failed'}));
      }

      migratedPuzzleSolvedCount = rpcStats.solved_count;
    }

    const verifiedAt = new Date().toISOString();
    store.claimedByUserId = userId;
    store.accounts[userId] = {
      status: 'completed',
      updatedAt: verifiedAt,
      backupCreatedAt: backupRes.backup.createdAt,
      verifiedAt,
      lastError: null,
      migratedAnalysesCount,
      migratedPuzzleSolvedCount,
      migratedPreferences,
      migratedProfile,
    };
    saveMigrationStore(store, storage);

    return {
      ok: true,
      alreadyMigrated: false,
      backupCreated: true,
      migratedAnalysesCount,
      migratedPuzzleSolvedCount,
      migratedPreferences,
      migratedProfile,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : translateAuthError(err);

    store.accounts[userId] = {
      status: 'failed',
      updatedAt: new Date().toISOString(),
      backupCreatedAt: backupRes.backup.createdAt,
      verifiedAt: null,
      lastError: message,
      migratedAnalysesCount,
      migratedPuzzleSolvedCount,
      migratedPreferences,
      migratedProfile,
    };
    saveMigrationStore(store, storage);

    return {
      ok: false,
      backupCreated: true,
      migratedAnalysesCount,
      migratedPuzzleSolvedCount,
      migratedPreferences,
      migratedProfile,
      error: message,
    };
  }
}
