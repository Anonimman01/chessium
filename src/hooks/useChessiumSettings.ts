import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ChessiumSettings,
  SETTINGS_STORAGE_KEY,
  SETTINGS_UPDATED_EVENT,
  createDefaultSettings,
  loadSettings,
  saveSettings,
  updateSettings,
} from '../chess';
import {useAuth} from '../contexts/AuthContext';
import {supabase} from '../lib/supabase/client';
import {
  CLOUD_PREFERENCES_CACHE_KEY,
  areChessiumSettingsEqual,
  extractSettingsFromPreferences,
  loadAndReconcileCloudPreferences,
  loadCloudCachedSettings,
  loadPreferencesSyncMeta,
  saveCloudCachedSettings,
  saveCloudPreferences,
  savePreferencesSyncMeta,
} from '../lib/supabase/preferencesService';

export function useChessiumSettings() {
  const {authStatus, user, profile, applyProfileRow} = useAuth();
  const isAuthenticated =
    authStatus === 'authenticated' && Boolean(user) && Boolean(supabase);

  const [settings, setSettingsState] = useState<ChessiumSettings>(() => {
    if (authStatus === 'authenticated' && user) {
      return loadCloudCachedSettings(user.id) ?? createDefaultSettings();
    }
    return loadSettings();
  });
  const [syncError, setSyncError] = useState<string | null>(null);
  const lastReconciledUserIdRef = useRef<string | null>(null);
  const seqRef = useRef(0);
  const cloudPushChainRef = useRef<Promise<void>>(Promise.resolve());

  // Sync across hook instances & tabs without mixing guest localStorage and cloud user cache
  useEffect(() => {
    const syncFromStore = () => {
      const latest =
        isAuthenticated && user
          ? loadCloudCachedSettings(user.id) ?? createDefaultSettings()
          : loadSettings();
      setSettingsState((prev) =>
        areChessiumSettingsEqual(prev, latest) ? prev : latest
      );
    };

    syncFromStore();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null) {
        syncFromStore();
        return;
      }
      if (isAuthenticated && event.key === CLOUD_PREFERENCES_CACHE_KEY) {
        syncFromStore();
        return;
      }
      if (!isAuthenticated && event.key === SETTINGS_STORAGE_KEY) {
        syncFromStore();
      }
    };

    window.addEventListener(SETTINGS_UPDATED_EVENT, syncFromStore);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(SETTINGS_UPDATED_EVENT, syncFromStore);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isAuthenticated, user]);

  // Reconcile cloud preferences when user signs in or reconnects online
  useEffect(() => {
    if (!isAuthenticated || !user || !supabase) {
      lastReconciledUserIdRef.current = null;
      setSyncError(null);
      return;
    }

    const client = supabase;
    const userId = user.id;

    const reconcile = async () => {
      const seq = ++seqRef.current;
      const baseCloud =
        loadCloudCachedSettings(userId) ?? createDefaultSettings();
      const res = await loadAndReconcileCloudPreferences(
        client,
        userId,
        baseCloud
      );
      if (seq !== seqRef.current) return;

      if (!res.ok && res.error) {
        setSyncError(res.error);
      } else {
        setSyncError(null);
      }

      if (res.profile) {
        applyProfileRow(res.profile);
      }

      const cached = loadCloudCachedSettings(userId);
      if (!cached || !areChessiumSettingsEqual(cached, res.settings)) {
        saveCloudCachedSettings(userId, res.settings);
        setSettingsState(res.settings);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
        }
      }
    };

    if (lastReconciledUserIdRef.current !== userId) {
      lastReconciledUserIdRef.current = userId;
      void reconcile();
    }

    const handleOnline = () => {
      void reconcile();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isAuthenticated, user, applyProfileRow]);

  // Reflect explicit profile.preferences updates (e.g. after LocalMigrationDialog refreshProfile)
  useEffect(() => {
    if (!isAuthenticated || !user || !profile) return;
    const meta = loadPreferencesSyncMeta();
    if (meta.pendingUserId === user.id && meta.pendingSettings) {
      return;
    }
    const extracted = extractSettingsFromPreferences(profile.preferences);
    if (!extracted.hasAnyCloudSetting) return;

    const cached = loadCloudCachedSettings(user.id);
    if (!cached || !areChessiumSettingsEqual(cached, extracted.settings)) {
      saveCloudCachedSettings(user.id, extracted.settings);
      setSettingsState(extracted.settings);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
      }
    }
  }, [isAuthenticated, user, profile]);

  const pushToCloudSerialized = useCallback(
    (userId: string, next: ChessiumSettings, existingPrefs: unknown) => {
      const nowIso = new Date().toISOString();
      const existingMeta = loadPreferencesSyncMeta();

      savePreferencesSyncMeta({
        ...existingMeta,
        localUpdatedAt: nowIso,
        pendingUserId: userId,
        pendingSettings: next,
      });

      cloudPushChainRef.current = cloudPushChainRef.current.then(async () => {
        if (!supabase) return;
        const res = await saveCloudPreferences(
          supabase,
          userId,
          next,
          existingPrefs === undefined ? undefined : (existingPrefs as never),
          nowIso
        );

        if (res.ok) {
          setSyncError(null);
          applyProfileRow(res.profile);
          const latestMeta = loadPreferencesSyncMeta();
          if (
            latestMeta.pendingUserId === userId &&
            latestMeta.localUpdatedAt === nowIso
          ) {
            savePreferencesSyncMeta({
              localUpdatedAt: nowIso,
              pendingUserId: null,
              pendingSettings: null,
              lastSyncedAt: new Date().toISOString(),
            });
          }
        } else {
          setSyncError(res.error);
        }
      });
    },
    [applyProfileRow]
  );

  const updateSetting = useCallback(
    <K extends keyof ChessiumSettings>(key: K, value: ChessiumSettings[K]) => {
      if (isAuthenticated && user && supabase) {
        const current =
          loadCloudCachedSettings(user.id) ?? createDefaultSettings();
        if (current[key] === value) {
          return true;
        }
        const next: ChessiumSettings = {
          ...current,
          [key]: value,
        };
        const ok = saveCloudCachedSettings(user.id, next);
        if (ok) {
          setSettingsState(next);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
          }
          pushToCloudSerialized(user.id, next, undefined);
        }
        return ok;
      }

      const current = loadSettings();
      if (current[key] === value) {
        return true;
      }

      const result = updateSettings({[key]: value});
      if (result.ok) {
        setSettingsState(result.settings);
        const existingMeta = loadPreferencesSyncMeta();
        savePreferencesSyncMeta({
          ...existingMeta,
          localUpdatedAt: new Date().toISOString(),
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
        }
      }
      return result.ok;
    },
    [isAuthenticated, user, pushToCloudSerialized]
  );

  const setSettings = useCallback(
    (
      nextOrUpdater:
        | ChessiumSettings
        | ((prev: ChessiumSettings) => ChessiumSettings)
    ) => {
      if (isAuthenticated && user && supabase) {
        const current =
          loadCloudCachedSettings(user.id) ?? createDefaultSettings();
        const next =
          typeof nextOrUpdater === 'function'
            ? nextOrUpdater(current)
            : nextOrUpdater;
        if (areChessiumSettingsEqual(current, next)) {
          return true;
        }
        const ok = saveCloudCachedSettings(user.id, next);
        if (ok) {
          setSettingsState(next);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
          }
          pushToCloudSerialized(user.id, next, undefined);
        }
        return ok;
      }

      const current = loadSettings();
      const next =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(current)
          : nextOrUpdater;

      if (areChessiumSettingsEqual(current, next)) {
        return true;
      }

      const ok = saveSettings(next);
      if (ok) {
        setSettingsState(next);
        const existingMeta = loadPreferencesSyncMeta();
        savePreferencesSyncMeta({
          ...existingMeta,
          localUpdatedAt: new Date().toISOString(),
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
        }
      }
      return ok;
    },
    [isAuthenticated, user, pushToCloudSerialized]
  );

  return {
    settings,
    syncError,
    updateSetting,
    setSettings,
  };
}
