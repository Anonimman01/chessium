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
import type {Database, ProfileRow} from './database.types';
import {areChessiumSettingsEqual} from './preferencesService';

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

  return {
    shouldPrompt: false,
    claimedByOtherAccount: Boolean(
      store.claimedByUserId && store.claimedByUserId !== userId
    ),
    accountStatus: accountRecord?.status ?? null,
    snapshot,
  };
}

export async function runLocalToCloudMigration(_params: {
  client: SupabaseClient<Database>;
  userId: string;
  cloudProfile: ProfileRow;
  options?: MigrationOptions;
  storage?: StorageLike | null;
}): Promise<MigrationResult> {
  return {
    ok: false,
    backupCreated: false,
    migratedAnalysesCount: 0,
    migratedPuzzleSolvedCount: 0,
    migratedPreferences: false,
    migratedProfile: false,
    error: 'Перенос локальных данных в аккаунт отключён.',
  };
}
