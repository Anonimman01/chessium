export type InterfaceThemeVariant = 'dark' | 'midnight' | 'contrast';
export type BoardSizeOption = 'compact' | 'standard' | 'large';
export type PieceSetId = 'staunton' | 'minimal' | 'neo';

export interface PieceSetOption {
  id: PieceSetId;
  label: string;
  description: string;
}

export const PIECE_SET_OPTIONS: readonly PieceSetOption[] = [
  {
    id: 'staunton',
    label: 'Классика',
    description: 'Традиционный Стаунтон',
  },
  {
    id: 'minimal',
    label: 'Минимализм',
    description: 'Чистые силуэты',
  },
  {
    id: 'neo',
    label: 'Турнирный',
    description: 'Современный контур',
  },
];

export interface ChessiumUiPreferences {
  interfaceTheme: InterfaceThemeVariant;
  boardSize: BoardSizeOption;
  pieceSet: PieceSetId;
  showCoordinates: boolean;
  notifyGames: boolean;
  notifyPuzzles: boolean;
  notifyTournaments: boolean;
  notifyUpdates: boolean;
}

export const UI_PREFERENCES_KEY = 'chessium.ui_preferences.v1';
export const UI_PREFERENCES_UPDATED_EVENT = 'chessium:ui-preferences-updated';

export const DEFAULT_UI_PREFERENCES: ChessiumUiPreferences = {
  interfaceTheme: 'dark',
  boardSize: 'standard',
  pieceSet: 'staunton',
  showCoordinates: true,
  notifyGames: true,
  notifyPuzzles: true,
  notifyTournaments: false,
  notifyUpdates: true,
};

export function loadUiPreferences(): ChessiumUiPreferences {
  if (typeof window === 'undefined') return DEFAULT_UI_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(UI_PREFERENCES_KEY);
    if (!raw) return DEFAULT_UI_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<ChessiumUiPreferences>;
    return {
      interfaceTheme:
        parsed.interfaceTheme === 'dark' ||
        parsed.interfaceTheme === 'midnight' ||
        parsed.interfaceTheme === 'contrast'
          ? parsed.interfaceTheme
          : DEFAULT_UI_PREFERENCES.interfaceTheme,
      boardSize:
        parsed.boardSize === 'compact' ||
        parsed.boardSize === 'standard' ||
        parsed.boardSize === 'large'
          ? parsed.boardSize
          : DEFAULT_UI_PREFERENCES.boardSize,
      pieceSet:
        parsed.pieceSet === 'staunton' ||
        parsed.pieceSet === 'minimal' ||
        parsed.pieceSet === 'neo'
          ? parsed.pieceSet
          : DEFAULT_UI_PREFERENCES.pieceSet,
      showCoordinates:
        typeof parsed.showCoordinates === 'boolean'
          ? parsed.showCoordinates
          : DEFAULT_UI_PREFERENCES.showCoordinates,
      notifyGames:
        typeof parsed.notifyGames === 'boolean'
          ? parsed.notifyGames
          : DEFAULT_UI_PREFERENCES.notifyGames,
      notifyPuzzles:
        typeof parsed.notifyPuzzles === 'boolean'
          ? parsed.notifyPuzzles
          : DEFAULT_UI_PREFERENCES.notifyPuzzles,
      notifyTournaments:
        typeof parsed.notifyTournaments === 'boolean'
          ? parsed.notifyTournaments
          : DEFAULT_UI_PREFERENCES.notifyTournaments,
      notifyUpdates:
        typeof parsed.notifyUpdates === 'boolean'
          ? parsed.notifyUpdates
          : DEFAULT_UI_PREFERENCES.notifyUpdates,
    };
  } catch {
    return DEFAULT_UI_PREFERENCES;
  }
}

export function saveUiPreferences(prefs: ChessiumUiPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_PREFERENCES_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new Event(UI_PREFERENCES_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function applyInterfaceTheme(theme: InterfaceThemeVariant): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.uiTheme = theme;
}

export function getBoardMaxWidthClass(
  boardSize: BoardSizeOption,
  context: 'play' | 'analysis' | 'puzzle' = 'play'
): string {
  if (boardSize === 'compact') {
    if (context === 'puzzle') {
      return 'max-w-[min(430px,calc(100dvh-310px))] sm:max-w-[440px] lg:max-w-[min(480px,calc(100vh-220px))]';
    }
    return 'max-w-[min(440px,calc(100dvh-276px))] sm:max-w-[440px] lg:max-w-[min(480px,calc(100vh-220px))]';
  }
  if (boardSize === 'large') {
    if (context === 'puzzle') {
      return 'max-w-[min(580px,calc(100dvh-260px))] sm:max-w-[620px] lg:max-w-[min(680px,calc(100vh-156px))]';
    }
    return 'max-w-[min(580px,calc(100dvh-235px))] sm:max-w-[620px] lg:max-w-[min(680px,calc(100vh-156px))]';
  }
  if (context === 'puzzle') {
    return 'max-w-[min(540px,calc(100dvh-300px))] sm:max-w-[540px] lg:max-w-[min(600px,calc(100vh-196px))]';
  }
  if (context === 'analysis') {
    return 'max-w-[540px] lg:max-w-[min(600px,calc(100vh-196px))]';
  }
  return 'max-w-[min(540px,calc(100dvh-268px))] sm:max-w-[540px] lg:max-w-[min(600px,calc(100vh-204px))]';
}
