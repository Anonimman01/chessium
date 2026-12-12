import {Chess} from 'chess.js';
import {
  ApplyMoveResult,
  MoveInput,
  applyChessMove,
  createInitialGameState,
  formatClockSeconds,
} from './gameModel';
import {
  ChessGameState,
  GameStatus,
  PieceColor,
  TimeControlConfig,
} from './types';

export const CUSTOM_TIME_LIMITS = {
  minMinutes: 1,
  maxMinutes: 180,
  minIncrementSeconds: 0,
  maxIncrementSeconds: 60,
} as const;

export function isTerminalStatus(status: GameStatus): boolean {
  return (
    status === 'checkmate' ||
    status === 'stalemate' ||
    status === 'draw' ||
    status === 'resigned' ||
    status === 'timeout'
  );
}

export function createCustomTimeControl(
  minutesInput: number | string,
  incrementInput: number | string
): {ok: true; config: TimeControlConfig} | {ok: false; error: string} {
  const minutes = Number(minutesInput);
  const increment = Number(incrementInput);

  if (
    !Number.isFinite(minutes) ||
    !Number.isInteger(minutes) ||
    minutes < CUSTOM_TIME_LIMITS.minMinutes ||
    minutes > CUSTOM_TIME_LIMITS.maxMinutes
  ) {
    return {
      ok: false,
      error: `Время должно быть целым числом от ${CUSTOM_TIME_LIMITS.minMinutes} до ${CUSTOM_TIME_LIMITS.maxMinutes} мин.`,
    };
  }

  if (
    !Number.isFinite(increment) ||
    !Number.isInteger(increment) ||
    increment < CUSTOM_TIME_LIMITS.minIncrementSeconds ||
    increment > CUSTOM_TIME_LIMITS.maxIncrementSeconds
  ) {
    return {
      ok: false,
      error: `Добавление должно быть целым числом от ${CUSTOM_TIME_LIMITS.minIncrementSeconds} до ${CUSTOM_TIME_LIMITS.maxIncrementSeconds} сек.`,
    };
  }

  return {
    ok: true,
    config: {
      id: `custom-${minutes}-${increment}`,
      category: 'custom',
      initialSeconds: minutes * 60,
      incrementSeconds: increment,
      displayTime: `${minutes}+${increment}`,
      label: 'Свой',
    },
  };
}

export interface LiveClockSnapshot {
  whiteMs: number;
  blackMs: number;
  expiredColor: PieceColor | null;
}

export function computeLiveClock(
  state: ChessGameState,
  nowMs: number
): LiveClockSnapshot {
  const {whiteMs, blackMs, activeColor, lastTickAt} = state.clock;

  if (
    state.status !== 'in_progress' ||
    state.isPaused ||
    activeColor === null ||
    lastTickAt === null
  ) {
    return {
      whiteMs: Math.max(0, whiteMs),
      blackMs: Math.max(0, blackMs),
      expiredColor: null,
    };
  }

  const elapsed = Math.max(0, nowMs - lastTickAt);
  const nextWhiteMs =
    activeColor === 'w' ? Math.max(0, whiteMs - elapsed) : Math.max(0, whiteMs);
  const nextBlackMs =
    activeColor === 'b' ? Math.max(0, blackMs - elapsed) : Math.max(0, blackMs);

  let expiredColor: PieceColor | null = null;
  if (activeColor === 'w' && nextWhiteMs <= 0) {
    expiredColor = 'w';
  } else if (activeColor === 'b' && nextBlackMs <= 0) {
    expiredColor = 'b';
  }

  return {
    whiteMs: nextWhiteMs,
    blackMs: nextBlackMs,
    expiredColor,
  };
}

export function startLocalMatch(state: ChessGameState, nowMs: number): ChessGameState {
  if (state.status !== 'waiting') {
    return state;
  }

  return {
    ...state,
    status: 'in_progress',
    isPaused: false,
    clock: {
      ...state.clock,
      activeColor: state.turn,
      lastTickAt: nowMs,
    },
  };
}

export function hasSufficientMaterialToMate(fen: string, color: PieceColor): boolean {
  try {
    const chess = new Chess(fen.trim());
    const board = chess.board();
    let bishops = 0;
    let knights = 0;
    let opponentHasNonKing = false;

    for (const row of board) {
      for (const cell of row) {
        if (!cell) continue;
        if (cell.color === color) {
          if (cell.type === 'p' || cell.type === 'r' || cell.type === 'q') {
            return true;
          }
          if (cell.type === 'b') bishops += 1;
          if (cell.type === 'n') knights += 1;
        } else if (cell.type !== 'k') {
          opponentHasNonKing = true;
        }
      }
    }

    if (bishops >= 2) return true;
    if (bishops >= 1 && knights >= 1) return true;
    if (knights >= 2 && opponentHasNonKing) return true;
    return false;
  } catch {
    return true;
  }
}

export function resolveTimeoutState(
  state: ChessGameState,
  timedOutColor: PieceColor
): ChessGameState {
  if (isTerminalStatus(state.status)) {
    return state;
  }

  const opponent: PieceColor = timedOutColor === 'w' ? 'b' : 'w';
  const opponentCanMate = hasSufficientMaterialToMate(state.fen, opponent);

  return {
    ...state,
    status: opponentCanMate ? 'timeout' : 'draw',
    winner: opponentCanMate ? opponent : 'draw',
    resultReason: opponentCanMate ? 'timeout' : 'timeout_insufficient_material',
    isPaused: false,
    clock: {
      whiteMs: timedOutColor === 'w' ? 0 : Math.max(0, state.clock.whiteMs),
      blackMs: timedOutColor === 'b' ? 0 : Math.max(0, state.clock.blackMs),
      activeColor: null,
      lastTickAt: null,
    },
  };
}

export function applyLocalMove(
  state: ChessGameState,
  input: MoveInput,
  nowMs: number
): ApplyMoveResult {
  if (isTerminalStatus(state.status)) {
    return {ok: false, error: 'Партия уже завершена'};
  }
  if (state.isPaused) {
    return {ok: false, error: 'Партия поставлена на паузу'};
  }

  const live = computeLiveClock(state, nowMs);
  if (live.expiredColor) {
    return {ok: false, error: 'Время вышло'};
  }

  const stateWithSettledClock: ChessGameState = {
    ...state,
    clock: {
      ...state.clock,
      whiteMs: live.whiteMs,
      blackMs: live.blackMs,
    },
  };

  const result = applyChessMove(stateWithSettledClock, input);
  if (!result.ok) {
    return result;
  }

  const {state: movedState, move} = result;
  const incrementMs = state.timeControl.incrementSeconds * 1000;
  const nextWhiteMs =
    move.color === 'w' ? live.whiteMs + incrementMs : live.whiteMs;
  const nextBlackMs =
    move.color === 'b' ? live.blackMs + incrementMs : live.blackMs;

  const gameEnded = isTerminalStatus(movedState.status);

  return {
    ok: true,
    move,
    state: {
      ...movedState,
      isPaused: false,
      clock: {
        whiteMs: nextWhiteMs,
        blackMs: nextBlackMs,
        activeColor: gameEnded ? null : movedState.turn,
        lastTickAt: gameEnded ? null : nowMs,
      },
    },
  };
}

export function pauseLocalMatch(state: ChessGameState, nowMs: number): ChessGameState {
  if (state.status !== 'in_progress' || state.isPaused) {
    return state;
  }

  const live = computeLiveClock(state, nowMs);
  if (live.expiredColor) {
    return resolveTimeoutState(state, live.expiredColor);
  }

  return {
    ...state,
    isPaused: true,
    clock: {
      ...state.clock,
      whiteMs: live.whiteMs,
      blackMs: live.blackMs,
      lastTickAt: null,
    },
  };
}

export function resumeLocalMatch(state: ChessGameState, nowMs: number): ChessGameState {
  if (state.status !== 'in_progress' || !state.isPaused) {
    return state;
  }

  return {
    ...state,
    isPaused: false,
    clock: {
      ...state.clock,
      activeColor: state.turn,
      lastTickAt: nowMs,
    },
  };
}

export function resignLocalMatch(
  state: ChessGameState,
  resigningColor: PieceColor,
  nowMs: number
): ChessGameState {
  if (isTerminalStatus(state.status)) {
    return state;
  }

  const live = computeLiveClock(state, nowMs);
  const winner: PieceColor = resigningColor === 'w' ? 'b' : 'w';

  return {
    ...state,
    status: 'resigned',
    winner,
    resultReason: 'resignation',
    isPaused: false,
    clock: {
      whiteMs: live.whiteMs,
      blackMs: live.blackMs,
      activeColor: null,
      lastTickAt: null,
    },
  };
}

export function acceptDrawAgreementState(
  state: ChessGameState,
  nowMs: number
): ChessGameState {
  if (isTerminalStatus(state.status)) {
    return state;
  }

  const live = computeLiveClock(state, nowMs);

  return {
    ...state,
    status: 'draw',
    winner: 'draw',
    resultReason: 'agreement',
    isPaused: false,
    clock: {
      whiteMs: live.whiteMs,
      blackMs: live.blackMs,
      activeColor: null,
      lastTickAt: null,
    },
  };
}

export function restartLocalMatch(state: ChessGameState): ChessGameState {
  return createInitialGameState({
    id: `local-${Date.now()}`,
    mode: state.mode,
    timeControl: state.timeControl,
    white: {
      id: state.white.id,
      username: state.white.username,
      rating: state.white.rating,
    },
    black: {
      id: state.black.id,
      username: state.black.username,
      rating: state.black.rating,
    },
    initialFen: state.initialFen,
  });
}

export function formatGameResultText(state: ChessGameState): string {
  switch (state.resultReason) {
    case 'checkmate':
      return state.winner === 'w'
        ? 'Белые победили матом.'
        : 'Чёрные победили матом.';
    case 'timeout':
      return state.winner === 'w'
        ? 'Белые победили по времени.'
        : 'Чёрные победили по времени.';
    case 'resignation':
      return state.winner === 'w' ? 'Чёрные сдались.' : 'Белые сдались.';
    case 'stalemate':
      return 'Ничья — пат.';
    case 'insufficient_material':
    case 'timeout_insufficient_material':
      return 'Ничья — недостаточно материала.';
    case 'threefold_repetition':
      return 'Ничья — троекратное повторение.';
    case 'fifty_move_rule':
      return 'Ничья — правило 50 ходов.';
    case 'agreement':
      return 'Ничья по соглашению.';
    default:
      if (state.status === 'checkmate') {
        return state.winner === 'w'
          ? 'Белые победили матом.'
          : 'Чёрные победили матом.';
      }
      if (state.status === 'stalemate') return 'Ничья — пат.';
      if (state.status === 'draw') return 'Ничья.';
      if (state.status === 'resigned') {
        return state.winner === 'w' ? 'Чёрные сдались.' : 'Белые сдались.';
      }
      if (state.status === 'timeout') {
        return state.winner === 'w'
          ? 'Белые победили по времени.'
          : 'Чёрные победили по времени.';
      }
      return '';
  }
}

export function formatScoreBadge(state: ChessGameState): string {
  if (state.winner === 'w') return '1–0';
  if (state.winner === 'b') return '0–1';
  if (state.winner === 'draw') return '½–½';
  return '•';
}

export function formatClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped === 0) return '0:00';

  if (clamped < 20_000) {
    const totalTenths = Math.floor(clamped / 100);
    const secs = Math.floor(totalTenths / 10);
    const tenths = totalTenths % 10;
    return `0:${secs.toString().padStart(2, '0')}.${tenths}`;
  }

  return formatClockSeconds(Math.ceil(clamped / 1000));
}
