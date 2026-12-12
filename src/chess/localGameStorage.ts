import {Chess} from 'chess.js';
import {BoardOrientation} from './boardHelpers';
import {computeLiveClock, isTerminalStatus} from './localGameLogic';
import {ChessGameState} from './types';

export const LOCAL_GAME_STORAGE_KEY = 'chessium.local_game.v1';
export const LOCAL_GAME_STORAGE_VERSION = 1;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface PersistedLocalGameV1 {
  version: number;
  savedAt: string;
  orientation: BoardOrientation;
  game: ChessGameState;
}

export type LoadSavedGameResult =
  | {ok: true; data: {game: ChessGameState; orientation: BoardOrientation; restoredFromActive: boolean}}
  | {ok: false; reason: 'empty' | 'corrupted'};

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveLocalGame(
  game: ChessGameState,
  orientation: BoardOrientation,
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;

  try {
    const live = computeLiveClock(game, nowMs);
    const snapshotGame: ChessGameState = {
      ...game,
      clock: {
        whiteMs: live.whiteMs,
        blackMs: live.blackMs,
        activeColor: isTerminalStatus(game.status) ? null : game.clock.activeColor,
        lastTickAt:
          game.status === 'in_progress' && !game.isPaused && game.clock.activeColor
            ? nowMs
            : null,
      },
    };

    const payload: PersistedLocalGameV1 = {
      version: LOCAL_GAME_STORAGE_VERSION,
      savedAt: new Date(nowMs).toISOString(),
      orientation,
      game: snapshotGame,
    };

    storage.setItem(LOCAL_GAME_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedLocalGame(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(LOCAL_GAME_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function isValidMoveArray(moves: unknown): moves is ChessGameState['moves'] {
  if (!Array.isArray(moves)) return false;
  return moves.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const m = item as Record<string, unknown>;
    return (
      typeof m.ply === 'number' &&
      typeof m.moveNumber === 'number' &&
      (m.color === 'w' || m.color === 'b') &&
      typeof m.san === 'string' &&
      typeof m.from === 'string' &&
      typeof m.to === 'string' &&
      typeof m.fenAfter === 'string'
    );
  });
}

function replayMovesFromStart(
  moves: ChessGameState['moves'],
  initialFen?: string
): {ok: true; fen: string; pgn: string} | {ok: false} {
  try {
    const chess = initialFen ? new Chess(initialFen) : new Chess();
    for (const move of moves) {
      const played = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
      if (!played) {
        return {ok: false};
      }
    }
    return {ok: true, fen: chess.fen(), pgn: chess.pgn()};
  } catch {
    return {ok: false};
  }
}

export function loadSavedLocalGame(
  storage: StorageLike | null = getDefaultStorage()
): LoadSavedGameResult {
  if (!storage) {
    return {ok: false, reason: 'empty'};
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(LOCAL_GAME_STORAGE_KEY);
  } catch {
    return {ok: false, reason: 'empty'};
  }

  if (!raw) {
    return {ok: false, reason: 'empty'};
  }

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedLocalGameV1>;
    if (
      !parsed ||
      parsed.version !== LOCAL_GAME_STORAGE_VERSION ||
      (parsed.orientation !== 'w' && parsed.orientation !== 'b') ||
      !parsed.game
    ) {
      clearSavedLocalGame(storage);
      return {ok: false, reason: 'corrupted'};
    }

    const game = parsed.game;
    if (
      typeof game.id !== 'string' ||
      typeof game.fen !== 'string' ||
      typeof game.pgn !== 'string' ||
      (game.turn !== 'w' && game.turn !== 'b') ||
      !game.timeControl ||
      typeof game.timeControl.initialSeconds !== 'number' ||
      !Number.isFinite(game.timeControl.initialSeconds) ||
      game.timeControl.initialSeconds <= 0 ||
      typeof game.timeControl.incrementSeconds !== 'number' ||
      !Number.isFinite(game.timeControl.incrementSeconds) ||
      game.timeControl.incrementSeconds < 0 ||
      !game.clock ||
      typeof game.clock.whiteMs !== 'number' ||
      !Number.isFinite(game.clock.whiteMs) ||
      game.clock.whiteMs < 0 ||
      typeof game.clock.blackMs !== 'number' ||
      !Number.isFinite(game.clock.blackMs) ||
      game.clock.blackMs < 0 ||
      !game.white ||
      !game.black ||
      !isValidMoveArray(game.moves)
    ) {
      clearSavedLocalGame(storage);
      return {ok: false, reason: 'corrupted'};
    }

    // Validate FEN strictly via chess.js
    const fenChecker = new Chess(game.fen);
    if (fenChecker.turn() !== game.turn) {
      clearSavedLocalGame(storage);
      return {ok: false, reason: 'corrupted'};
    }

    // Validate move history / PGN when moves exist, falling back to move replay if PGN headers differ
    let verifiedPgn = game.pgn;
    if (game.moves.length > 0) {
      const lastRecordedMove = game.moves[game.moves.length - 1];
      if (lastRecordedMove.fenAfter !== game.fen) {
        clearSavedLocalGame(storage);
        return {ok: false, reason: 'corrupted'};
      }

      let pgnMatches = false;
      if (game.pgn.trim().length > 0) {
        try {
          const pgnChecker = new Chess();
          pgnChecker.loadPgn(game.pgn);
          if (
            pgnChecker.history().length === game.moves.length &&
            pgnChecker.fen() === game.fen
          ) {
            pgnMatches = true;
          }
        } catch {
          pgnMatches = false;
        }
      }

      if (!pgnMatches) {
        const replayed = replayMovesFromStart(game.moves, game.initialFen);
        if (!replayed.ok || replayed.fen !== game.fen) {
          clearSavedLocalGame(storage);
          return {ok: false, reason: 'corrupted'};
        }
        verifiedPgn = replayed.pgn;
      }
    }

    // Never auto-run the clock upon page reload: restore active games safely paused
    const isActive = game.status === 'in_progress';
    const restoredActiveColor = isTerminalStatus(game.status)
      ? null
      : game.clock.activeColor === 'w' || game.clock.activeColor === 'b'
        ? game.clock.activeColor
        : isActive
          ? game.turn
          : null;

    const restoredGame: ChessGameState = {
      ...game,
      pgn: verifiedPgn,
      isPaused: isActive ? true : Boolean(game.isPaused),
      clock: {
        whiteMs: game.clock.whiteMs,
        blackMs: game.clock.blackMs,
        activeColor: restoredActiveColor,
        lastTickAt: null,
      },
    };

    return {
      ok: true,
      data: {
        game: restoredGame,
        orientation: parsed.orientation,
        restoredFromActive: isActive,
      },
    };
  } catch {
    clearSavedLocalGame(storage);
    return {ok: false, reason: 'corrupted'};
  }
}
