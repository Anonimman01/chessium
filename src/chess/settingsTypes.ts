export type BoardTheme =
  | 'emerald-classic'
  | 'dark-graphite'
  | 'walnut-wood'
  | 'ocean-blue'
  | 'classic-brown';

export interface BoardThemeMeta {
  id: BoardTheme;
  label: string;
  lightHex: string;
  darkHex: string;
}

export const BOARD_THEME_OPTIONS: readonly BoardThemeMeta[] = [
  {
    id: 'emerald-classic',
    label: 'Изумрудный',
    lightHex: '#f0ecd2',
    darkHex: '#749e52',
  },
  {
    id: 'classic-brown',
    label: 'Коричневый',
    lightHex: '#f0d9b5',
    darkHex: '#b58863',
  },
  {
    id: 'walnut-wood',
    label: 'Дерево',
    lightHex: '#e8cfa6',
    darkHex: '#8d5b34',
  },
  {
    id: 'ocean-blue',
    label: 'Синий',
    lightHex: '#dee3e6',
    darkHex: '#5a7ea3',
  },
  {
    id: 'dark-graphite',
    label: 'Графит',
    lightHex: '#9ba3b0',
    darkHex: '#4f5665',
  },
] as const;

export interface ChessiumSettings {
  boardTheme: BoardTheme;
  soundEnabled: boolean;
  showLegalMoves: boolean;
  confirmMove: boolean;
}

export interface PersistedSettingsV1 {
  version: number;
  savedAt: string;
  settings: ChessiumSettings;
}

