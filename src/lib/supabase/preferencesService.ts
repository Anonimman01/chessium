import type {SupabaseClient} from '@supabase/supabase-js';
import {
  type ChessiumSettings,
  createDefaultSettings,
  isValidBoardTheme,
  type StorageLike,
} from '../../chess';
import {translateAuthError} from './authErrors';
import type {Database, Json, ProfileRow} from './database.types';

export const PREFERENCES_SYNC_META_KEY = 'chessium.sync_preferences_meta.v1';
export const CLOUD_PREFERENCES_CACHE_KEY = 'chessium.cloud_preferences_cache.v1';

export interface PreferencesSyncMeta {
  localUpdatedAt: string | null;
  pendingUserId: string | null;
  pendingSettings: ChessiumSettings | null;
  lastSyncedAt: string | null;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadCloudCachedSettings(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): ChessiumSettings | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(CLOUD_PREFERENCES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return null;
    const userEntry = parsed[userId];
    if (!isPlainObject(userEntry)) return null;
    const extracted = extractSettingsFromPreferences(userEntry);
    return extracted.hasAnyCloudSetting ? extracted.settings : null;
  } catch {
    return null;
  }
}

export function saveCloudCachedSettings(
  userId: string,
  settings: ChessiumSettings,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || !userId) return false;
  try {
    let map: Record<string, unknown> = {};
    const raw = storage.getItem(CLOUD_PREFERENCES_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed)) map = parsed;
    }
    map[userId] = settings;
    storage.setItem(CLOUD_PREFERENCES_CACHE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function areChessiumSettingsEqual(
  a: ChessiumSettings,
  b: ChessiumSettings
): boolean {
  return (
    a.boardTheme === b.boardTheme &&
    a.soundEnabled === b.soundEnabled &&
    a.showLegalMoves === b.showLegalMoves &&
    a.confirmMove === b.confirmMove
  );
}

export function extractSettingsFromPreferences(
  rawPreferences: unknown,
  fallback: ChessiumSettings = createDefaultSettings()
): {settings: ChessiumSettings; hasAnyCloudSetting: boolean; cloudUpdatedAt: string | null} {
  if (!isPlainObject(rawPreferences)) {
    return {settings: fallback, hasAnyCloudSetting: false, cloudUpdatedAt: null};
  }

  let hasAny = false;
  const boardTheme = isValidBoardTheme(rawPreferences.boardTheme)
    ? ((hasAny = true), rawPreferences.boardTheme)
    : fallback.boardTheme;

  const soundEnabled =
    typeof rawPreferences.soundEnabled === 'boolean'
      ? ((hasAny = true), rawPreferences.soundEnabled)
      : fallback.soundEnabled;

  const showLegalMoves =
    typeof rawPreferences.showLegalMoves === 'boolean'
      ? ((hasAny = true), rawPreferences.showLegalMoves)
      : fallback.showLegalMoves;

  const confirmMove =
    typeof rawPreferences.confirmMove === 'boolean'
      ? ((hasAny = true), rawPreferences.confirmMove)
      : fallback.confirmMove;

  const cloudUpdatedAt =
    typeof rawPreferences.settingsUpdatedAt === 'string' &&
    Number.isFinite(Date.parse(rawPreferences.settingsUpdatedAt))
      ? rawPreferences.settingsUpdatedAt
      : null;

  return {
    settings: {
      boardTheme,
      soundEnabled,
      showLegalMoves,
      confirmMove,
    },
    hasAnyCloudSetting: hasAny,
    cloudUpdatedAt,
  };
}

export function mergePreferencesJson(
  existingPreferences: Json | unknown,
  settings: ChessiumSettings,
  updatedAtIso: string
): {[key: string]: Json | undefined} {
  const base = isPlainObject(existingPreferences)
    ? ({...existingPreferences} as {[key: string]: Json | undefined})
    : {};

  return {
    ...base,
    boardTheme: settings.boardTheme,
    soundEnabled: settings.soundEnabled,
    showLegalMoves: settings.showLegalMoves,
    confirmMove: settings.confirmMove,
    settingsUpdatedAt: updatedAtIso,
  };
}

export function loadPreferencesSyncMeta(
  storage: StorageLike | null = getDefaultStorage()
): PreferencesSyncMeta {
  const empty: PreferencesSyncMeta = {
    localUpdatedAt: null,
    pendingUserId: null,
    pendingSettings: null,
    lastSyncedAt: null,
  };
  if (!storage) return empty;

  try {
    const raw = storage.getItem(PREFERENCES_SYNC_META_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<PreferencesSyncMeta>;
    if (!isPlainObject(parsed)) return empty;

    const pendingSettings = isPlainObject(parsed.pendingSettings)
      ? extractSettingsFromPreferences(parsed.pendingSettings).settings
      : null;

    return {
      localUpdatedAt:
        typeof parsed.localUpdatedAt === 'string' ? parsed.localUpdatedAt : null,
      pendingUserId:
        typeof parsed.pendingUserId === 'string' ? parsed.pendingUserId : null,
      pendingSettings,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return empty;
  }
}

export function savePreferencesSyncMeta(
  meta: PreferencesSyncMeta,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PREFERENCES_SYNC_META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function resolvePreferencesConflict(params: {
  localSettings: ChessiumSettings;
  cloudProfile: ProfileRow;
  meta: PreferencesSyncMeta;
  userId: string;
}): {
  source: 'cloud' | 'local_pending' | 'keep_local';
  resolvedSettings: ChessiumSettings;
  needsCloudPush: boolean;
} {
  const {localSettings, cloudProfile, meta, userId} = params;
  const extracted = extractSettingsFromPreferences(
    cloudProfile.preferences,
    localSettings
  );

  const hasPendingForUser =
    meta.pendingUserId === userId &&
    meta.pendingSettings !== null &&
    meta.localUpdatedAt !== null;

  if (hasPendingForUser && meta.pendingSettings) {
    const localMs = Date.parse(meta.localUpdatedAt!);
    const cloudMs = extracted.cloudUpdatedAt
      ? Date.parse(extracted.cloudUpdatedAt)
      : 0;

    if (!extracted.hasAnyCloudSetting || localMs >= cloudMs) {
      return {
        source: 'local_pending',
        resolvedSettings: meta.pendingSettings,
        needsCloudPush: true,
      };
    }
  }

  if (extracted.hasAnyCloudSetting) {
    return {
      source: 'cloud',
      resolvedSettings: extracted.settings,
      needsCloudPush: false,
    };
  }

  return {
    source: 'keep_local',
    resolvedSettings: localSettings,
    needsCloudPush: false,
  };
}

export async function saveCloudPreferences(
  client: SupabaseClient<Database>,
  userId: string,
  settings: ChessiumSettings,
  existingPreferences?: Json | null,
  updatedAtIso: string = new Date().toISOString()
): Promise<{ok: true; profile: ProfileRow} | {ok: false; error: string}> {
  try {
    let basePreferences: Json | unknown = existingPreferences ?? {};
    if (existingPreferences === undefined) {
      const {data: currentRow, error: readErr} = await client
        .from('profiles')
        .select('preferences')
        .eq('id', userId)
        .maybeSingle();

      if (readErr) {
        return {ok: false, error: translateAuthError(readErr)};
      }
      basePreferences = currentRow?.preferences ?? {};
    }

    const nextPreferences = mergePreferencesJson(
      basePreferences,
      settings,
      updatedAtIso
    );

    const {data, error} = await client
      .from('profiles')
      .update({preferences: nextPreferences})
      .eq('id', userId)
      .select('*')
      .single();

    if (error) {
      return {ok: false, error: translateAuthError(error)};
    }

    return {ok: true, profile: data};
  } catch (err) {
    return {ok: false, error: translateAuthError(err)};
  }
}

export async function loadAndReconcileCloudPreferences(
  client: SupabaseClient<Database>,
  userId: string,
  localSettings: ChessiumSettings,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{
  ok: boolean;
  settings: ChessiumSettings;
  profile?: ProfileRow;
  error?: string;
}> {
  try {
    const {data, error} = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return {
        ok: false,
        settings: localSettings,
        error: error ? translateAuthError(error) : 'Профиль не найден.',
      };
    }

    const meta = loadPreferencesSyncMeta(storage);
    const resolution = resolvePreferencesConflict({
      localSettings,
      cloudProfile: data,
      meta,
      userId,
    });

    if (resolution.needsCloudPush) {
      const pushResult = await saveCloudPreferences(
        client,
        userId,
        resolution.resolvedSettings,
        data.preferences,
        meta.localUpdatedAt ?? new Date().toISOString()
      );

      if (pushResult.ok) {
        savePreferencesSyncMeta(
          {
            localUpdatedAt: meta.localUpdatedAt,
            pendingUserId: null,
            pendingSettings: null,
            lastSyncedAt: new Date().toISOString(),
          },
          storage
        );
        return {
          ok: true,
          settings: resolution.resolvedSettings,
          profile: pushResult.profile,
        };
      }

      return {
        ok: false,
        settings: resolution.resolvedSettings,
        profile: data,
        error: pushResult.error,
      };
    }

    if (resolution.source === 'cloud') {
      savePreferencesSyncMeta(
        {
          localUpdatedAt: meta.localUpdatedAt,
          pendingUserId: null,
          pendingSettings: null,
          lastSyncedAt: new Date().toISOString(),
        },
        storage
      );
    }

    return {
      ok: true,
      settings: resolution.resolvedSettings,
      profile: data,
    };
  } catch (err) {
    return {
      ok: false,
      settings: localSettings,
      error: translateAuthError(err),
    };
  }
}
