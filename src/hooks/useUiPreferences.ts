import {useCallback, useEffect, useState} from 'react';
import {
  ChessiumUiPreferences,
  UI_PREFERENCES_KEY,
  UI_PREFERENCES_UPDATED_EVENT,
  applyInterfaceTheme,
  loadUiPreferences,
  saveUiPreferences,
} from '../chess/uiPreferences';

function areUiPreferencesEqual(
  a: ChessiumUiPreferences,
  b: ChessiumUiPreferences
): boolean {
  return (
    a.interfaceTheme === b.interfaceTheme &&
    a.boardSize === b.boardSize &&
    a.showCoordinates === b.showCoordinates &&
    a.notifyGames === b.notifyGames &&
    a.notifyPuzzles === b.notifyPuzzles &&
    a.notifyTournaments === b.notifyTournaments
  );
}

export function useUiPreferences() {
  const [uiPrefs, setUiPrefs] = useState<ChessiumUiPreferences>(() =>
    loadUiPreferences()
  );

  useEffect(() => {
    applyInterfaceTheme(uiPrefs.interfaceTheme);
  }, [uiPrefs.interfaceTheme]);

  useEffect(() => {
    const syncFromStore = () => {
      const latest = loadUiPreferences();
      setUiPrefs((prev) => (areUiPreferencesEqual(prev, latest) ? prev : latest));
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === UI_PREFERENCES_KEY) {
        syncFromStore();
      }
    };

    window.addEventListener(UI_PREFERENCES_UPDATED_EVENT, syncFromStore);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(UI_PREFERENCES_UPDATED_EVENT, syncFromStore);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateUiPref = useCallback(
    <K extends keyof ChessiumUiPreferences>(
      key: K,
      value: ChessiumUiPreferences[K]
    ) => {
      setUiPrefs((prev) => {
        if (prev[key] === value) return prev;
        const next = {...prev, [key]: value};
        saveUiPreferences(next);
        return next;
      });
    },
    []
  );

  return {
    uiPrefs,
    updateUiPref,
  };
}
