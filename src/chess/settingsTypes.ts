export type BoardTheme = 'dark-graphite' | 'emerald-classic';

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
