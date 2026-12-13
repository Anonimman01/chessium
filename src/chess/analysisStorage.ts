import {AnalysisSessionState} from './analysisLogic';
import {StorageLike} from './localGameStorage';

export const LAST_ANALYSIS_KEY = 'chessium:analysis:last-session:v1';
export const ANALYSIS_SAVED_LIST_KEY = 'chessium:analysis:saved-list:v1';
export const ANALYSIS_UPDATED_EVENT = 'chessium:analysis-updated';
const SAVED_ANALYSES_KEY = ANALYSIS_SAVED_LIST_KEY;

export function getLastAnalysisKey(scopeKey?: string): string {
  if (!scopeKey || scopeKey === 'guest') {
    return LAST_ANALYSIS_KEY;
  }
  return `${LAST_ANALYSIS_KEY}:${scopeKey}`;
}

export interface SavedAnalysisEntry {
  id: string;
  title: string;
  savedAt: string;
  movesCount: number;
  openingName?: string;
  result: string;
  session: AnalysisSessionState;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeGetItem(key: string, storage?: StorageLike | null): string | null {
  try {
    const target = resolveStorage(storage);
    return target ? target.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string, storage?: StorageLike | null): void {
  try {
    const target = resolveStorage(storage);
    target?.setItem(key, value);
  } catch {
    // Ignore quota / privacy mode errors
  }
}

function isValidSession(candidate: unknown): candidate is AnalysisSessionState {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Partial<AnalysisSessionState>;
  return (
    typeof obj.initialFen === 'string' &&
    Array.isArray(obj.moves) &&
    typeof obj.currentPly === 'number' &&
    Array.isArray(obj.variations) &&
    typeof obj.metadata === 'object' &&
    obj.metadata !== null
  );
}

export function saveLastAnalysisSession(
  state: AnalysisSessionState,
  scopeKey?: string,
  storage?: StorageLike | null
): void {
  if (state.moves.length === 0 && state.variations.length === 0 && state.source === 'empty') {
    return;
  }
  safeSetItem(getLastAnalysisKey(scopeKey), JSON.stringify(state), storage);
}

export function loadLastAnalysisSession(
  scopeKey?: string,
  storage?: StorageLike | null
): AnalysisSessionState | null {
  const raw = safeGetItem(getLastAnalysisKey(scopeKey), storage);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return isValidSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function listSavedAnalyses(): SavedAnalysisEntry[] {
  const raw = safeGetItem(SAVED_ANALYSES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedAnalysisEntry =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.savedAt === 'string' &&
        isValidSession(item.session)
    );
  } catch {
    return [];
  }
}

export function saveNamedAnalysis(
  title: string,
  state: AnalysisSessionState,
  openingName?: string
): SavedAnalysisEntry[] {
  const existing = listSavedAnalyses();
  const cleanTitle =
    title.trim() ||
    (state.metadata.white !== 'Не указан' && state.metadata.black !== 'Не указан'
      ? `${state.metadata.white} — ${state.metadata.black}`
      : openingName || 'Разбор партии');

  const entry: SavedAnalysisEntry = {
    id: `analysis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    savedAt: new Date().toISOString(),
    movesCount: state.moves.length,
    openingName,
    result: state.metadata.result,
    session: state,
  };

  const next = [entry, ...existing].slice(0, 20);
  safeSetItem(SAVED_ANALYSES_KEY, JSON.stringify(next));
  return next;
}

export function deleteSavedAnalysis(id: string): SavedAnalysisEntry[] {
  const next = listSavedAnalyses().filter((item) => item.id !== id);
  safeSetItem(SAVED_ANALYSES_KEY, JSON.stringify(next));
  return next;
}
