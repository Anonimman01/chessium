import {useCallback, useEffect, useState} from 'react';
import {
  ChessiumSettings,
  SETTINGS_STORAGE_KEY,
  SETTINGS_UPDATED_EVENT,
  loadSettings,
  saveSettings,
  updateSettings,
} from '../chess';

function areSettingsEqual(a: ChessiumSettings, b: ChessiumSettings): boolean {
  return (
    a.boardTheme === b.boardTheme &&
    a.soundEnabled === b.soundEnabled &&
    a.showLegalMoves === b.showLegalMoves &&
    a.confirmMove === b.confirmMove
  );
}

export function useChessiumSettings() {
  const [settings, setSettingsState] = useState<ChessiumSettings>(() =>
    loadSettings()
  );

  useEffect(() => {
    const sync = () => {
      const latest = loadSettings();
      setSettingsState((prev) => (areSettingsEqual(prev, latest) ? prev : latest));
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === SETTINGS_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(SETTINGS_UPDATED_EVENT, sync);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(SETTINGS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateSetting = useCallback(
    <K extends keyof ChessiumSettings>(key: K, value: ChessiumSettings[K]) => {
      const result = updateSettings({[key]: value});
      if (result.ok) {
        setSettingsState(result.settings);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
        }
      }
      return result.ok;
    },
    []
  );

  const setSettings = useCallback(
    (
      nextOrUpdater:
        | ChessiumSettings
        | ((prev: ChessiumSettings) => ChessiumSettings)
    ) => {
      const current = loadSettings();
      const next =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(current)
          : nextOrUpdater;

      const ok = saveSettings(next);
      if (ok) {
        setSettingsState(next);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
        }
      }
      return ok;
    },
    []
  );

  return {
    settings,
    updateSetting,
    setSettings,
  };
}
