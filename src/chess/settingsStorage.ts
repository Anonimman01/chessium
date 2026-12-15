import {StorageLike} from './localGameStorage';
import {
  BoardTheme,
  ChessiumSettings,
  PersistedSettingsV1,
} from './settingsTypes';

export const SETTINGS_STORAGE_KEY = 'chessium.settings.v1';
export const SETTINGS_STORAGE_VERSION = 1;
export const SETTINGS_UPDATED_EVENT = 'chessium:settings-updated';

const VALID_BOARD_THEMES: ReadonlySet<BoardTheme> = new Set<BoardTheme>([
  'dark-graphite',
  'emerald-classic',
  'walnut-wood',
  'ocean-blue',
  'classic-brown',
]);

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isValidBoardTheme(value: unknown): value is BoardTheme {
  return (
    typeof value === 'string' && VALID_BOARD_THEMES.has(value as BoardTheme)
  );
}

export function createDefaultSettings(): ChessiumSettings {
  return {
    boardTheme: 'emerald-classic',
    soundEnabled: true,
    showLegalMoves: true,
    confirmMove: false,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidPersistedSettingsObject(
  value: unknown
): value is ChessiumSettings {
  if (!isPlainObject(value)) return false;
  return (
    isValidBoardTheme(value.boardTheme) &&
    typeof value.soundEnabled === 'boolean' &&
    typeof value.showLegalMoves === 'boolean' &&
    typeof value.confirmMove === 'boolean'
  );
}

function normalizeSettingsPatch(
  base: ChessiumSettings,
  patch: Partial<ChessiumSettings>
): ChessiumSettings {
  return {
    boardTheme: isValidBoardTheme(patch.boardTheme)
      ? patch.boardTheme
      : base.boardTheme,
    soundEnabled:
      typeof patch.soundEnabled === 'boolean'
        ? patch.soundEnabled
        : base.soundEnabled,
    showLegalMoves:
      typeof patch.showLegalMoves === 'boolean'
        ? patch.showLegalMoves
        : base.showLegalMoves,
    confirmMove:
      typeof patch.confirmMove === 'boolean'
        ? patch.confirmMove
        : base.confirmMove,
  };
}

export function clearSettings(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(SETTINGS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadSettings(
  storage: StorageLike | null = getDefaultStorage()
): ChessiumSettings {
  if (!storage) return createDefaultSettings();

  let raw: string | null = null;
  try {
    raw = storage.getItem(SETTINGS_STORAGE_KEY);
  } catch {
    return createDefaultSettings();
  }

  if (!raw) return createDefaultSettings();

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedSettingsV1>;
    if (
      !isPlainObject(parsed) ||
      parsed.version !== SETTINGS_STORAGE_VERSION ||
      !isValidPersistedSettingsObject(parsed.settings)
    ) {
      clearSettings(storage);
      return createDefaultSettings();
    }

    return {
      boardTheme: parsed.settings.boardTheme,
      soundEnabled: parsed.settings.soundEnabled,
      showLegalMoves: parsed.settings.showLegalMoves,
      confirmMove: parsed.settings.confirmMove,
    };
  } catch {
    clearSettings(storage);
    return createDefaultSettings();
  }
}

export function saveSettings(
  settings: ChessiumSettings,
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  if (!isValidPersistedSettingsObject(settings)) {
    return false;
  }

  try {
    const payload: PersistedSettingsV1 = {
      version: SETTINGS_STORAGE_VERSION,
      savedAt: new Date(nowMs).toISOString(),
      settings: {
        boardTheme: settings.boardTheme,
        soundEnabled: settings.soundEnabled,
        showLegalMoves: settings.showLegalMoves,
        confirmMove: settings.confirmMove,
      },
    };
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function updateSettings(
  patch: Partial<ChessiumSettings>,
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): {ok: boolean; settings: ChessiumSettings} {
  const current = loadSettings(storage);
  const next = normalizeSettingsPatch(current, patch);
  const ok = saveSettings(next, nowMs, storage);
  return {
    ok,
    settings: ok ? next : current,
  };
}
