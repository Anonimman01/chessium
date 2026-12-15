import {Chess} from 'chess.js';
import {applyFenMove} from './boardHelpers';
import {MoveInput, validateFenString} from './gameModel';
import {
  PuzzleAttemptDraft,
  PuzzleCategory,
  PuzzleDefinition,
  PuzzleDifficulty,
  PuzzleHintLevel,
  PuzzleOutcome,
  PuzzleSessionState,
  PuzzleStats,
  PuzzleStepMove,
  PuzzleValidationResult,
} from './puzzleTypes';
import {MoveRecord, PromotionPieceType} from './types';

const RECENT_HISTORY_LIMIT = 12;

export function createEmptyPuzzleStats(): PuzzleStats {
  return {
    totalSolved: 0,
    correctSolutions: 0,
    errors: 0,
    currentStreak: 0,
    bestStreak: 0,
    hintsUsed: 0,
    sessionPoints: 0,
    solvedIds: [],
    recentHistory: [],
  };
}

export function validatePuzzleDefinition(
  puzzle: PuzzleDefinition
): PuzzleValidationResult {
  if (!puzzle || typeof puzzle.id !== 'string' || !puzzle.id.trim()) {
    return {puzzleId: puzzle?.id ?? 'unknown', valid: false, error: 'Отсутствует ID задачи'};
  }

  const fenCheck = validateFenString(puzzle.fen);
  if (!fenCheck.valid) {
    return {
      puzzleId: puzzle.id,
      valid: false,
      error: `Некорректный FEN: ${fenCheck.error ?? 'ошибка формата'}`,
    };
  }

  if (fenCheck.turn !== puzzle.sideToMove) {
    return {
      puzzleId: puzzle.id,
      valid: false,
      error: 'Сторона хода в задаче не совпадает с очередью хода в FEN',
    };
  }

  if (!Array.isArray(puzzle.solutionMoves) || puzzle.solutionMoves.length === 0) {
    return {
      puzzleId: puzzle.id,
      valid: false,
      error: 'Последовательность решения не может быть пустой',
    };
  }

  if (puzzle.solutionMoves.length % 2 === 0) {
    return {
      puzzleId: puzzle.id,
      valid: false,
      error: 'Решение должно завершаться ходом решающей стороны (нечётное число полуходов)',
    };
  }

  try {
    const chess = new Chess(puzzle.fen.trim());
    const steps: PuzzleStepMove[] = [];

    for (let i = 0; i < puzzle.solutionMoves.length; i += 1) {
      const san = puzzle.solutionMoves[i];
      const fenBefore = chess.fen();
      const moveNumber = Number(fenBefore.split(/\s+/)[5]) || 1;
      const executed = chess.move(san);
      if (!executed) {
        return {
          puzzleId: puzzle.id,
          valid: false,
          error: `Нелегальный ход #${i + 1}: ${san}`,
        };
      }

      steps.push({
        ply: i + 1,
        moveNumber,
        color: executed.color,
        san: executed.san,
        from: executed.from,
        to: executed.to,
        promotion: executed.promotion as PromotionPieceType | undefined,
        fenBefore,
        fenAfter: chess.fen(),
        isCheck: chess.inCheck(),
        isCheckmate: chess.isCheckmate(),
      });
    }

    if (
      (puzzle.category === 'mate1' ||
        puzzle.category === 'mate2' ||
        puzzle.category === 'mate3') &&
      !chess.isCheckmate()
    ) {
      return {
        puzzleId: puzzle.id,
        valid: false,
        error: `Задача категории «${puzzle.category}» должна завершаться матом`,
      };
    }

    return {
      puzzleId: puzzle.id,
      valid: true,
      steps,
    };
  } catch (err) {
    return {
      puzzleId: puzzle.id,
      valid: false,
      error: err instanceof Error ? err.message : 'Ошибка проверки последовательности ходов',
    };
  }
}

export function validatePuzzleDataset(puzzles: PuzzleDefinition[]): {
  valid: boolean;
  results: PuzzleValidationResult[];
  errors: string[];
} {
  const seenIds = new Set<string>();
  const results: PuzzleValidationResult[] = [];
  const errors: string[] = [];

  for (const puzzle of puzzles) {
    if (seenIds.has(puzzle.id)) {
      const msg = `Дублирующийся ID задачи: ${puzzle.id}`;
      results.push({puzzleId: puzzle.id, valid: false, error: msg});
      errors.push(msg);
      continue;
    }
    seenIds.add(puzzle.id);

    const check = validatePuzzleDefinition(puzzle);
    results.push(check);
    if (!check.valid) {
      errors.push(`${puzzle.id}: ${check.error}`);
    }
  }

  return {
    valid: errors.length === 0,
    results,
    errors,
  };
}

export function filterPuzzles(
  puzzles: PuzzleDefinition[],
  category: PuzzleCategory = 'all',
  difficulty: PuzzleDifficulty | 'all' = 'all'
): PuzzleDefinition[] {
  return puzzles.filter((puzzle) => {
    const matchCategory = category === 'all' || puzzle.category === category;
    const matchDifficulty = difficulty === 'all' || puzzle.difficulty === difficulty;
    return matchCategory && matchDifficulty;
  });
}

export function getValidPuzzles(puzzles: PuzzleDefinition[]): PuzzleDefinition[] {
  return puzzles.filter((puzzle) => validatePuzzleDefinition(puzzle).valid);
}

export function createPuzzleSession(puzzle: PuzzleDefinition): PuzzleSessionState {
  const validation = validatePuzzleDefinition(puzzle);
  if (!validation.valid || !validation.steps) {
    throw new Error(validation.error ?? `Некорректная задача: ${puzzle.id}`);
  }

  return {
    puzzle,
    solutionSteps: validation.steps,
    orientation: puzzle.sideToMove,
    fen: puzzle.fen.trim(),
    currentPly: 0,
    reviewPly: null,
    status: 'solving',
    attempts: 0,
    wrongMoves: 0,
    hintLevel: 0,
    hintsUsed: 0,
    lastMove: null,
    pendingOpponentMove: null,
    playedMoves: [],
    feedback: null,
    solutionRevealed: false,
    pointsAwarded: null,
  };
}

function stepToMoveRecord(step: PuzzleStepMove): MoveRecord {
  return {
    ply: step.ply,
    moveNumber: step.moveNumber,
    color: step.color,
    san: step.san,
    from: step.from,
    to: step.to,
    promotion: step.promotion,
    fenAfter: step.fenAfter,
    isCheck: step.isCheck,
    isCheckmate: step.isCheckmate,
  };
}

export function calculatePuzzleSessionPoints(
  rating: number,
  wrongMoves: number,
  hintsUsed: number
): number {
  const base = Math.max(10, Math.round(rating / 40));
  const penalty = wrongMoves * 6 + hintsUsed * 5;
  return Math.max(5, base - penalty);
}

export interface SubmitPuzzleMoveResult {
  session: PuzzleSessionState;
  outcome: 'ignored' | 'correct_continue' | 'solved' | 'incorrect';
  attemptedSan?: string;
}

function findForcedMateInOneOpponentReply(
  fenAfterPlayerMove: string,
  nextPlyNumber: number
): PuzzleStepMove | null {
  try {
    const oppChess = new Chess(fenAfterPlayerMove);
    const oppMoves = oppChess.moves({verbose: true});
    // Stalemate or draw is NOT a forced mate
    if (oppMoves.length === 0) return null;

    let selectedReply: PuzzleStepMove | null = null;
    for (const oppMove of oppMoves) {
      const afterOpp = new Chess(fenAfterPlayerMove);
      const executed = afterOpp.move(oppMove);
      if (!executed) return null;
      const fenAfterOpp = afterOpp.fen();

      // Check whether the player has an immediate checkmate against this reply
      const playerReplies = afterOpp.moves({verbose: true});
      let hasMateInOne = false;
      for (const pReply of playerReplies) {
        const testMate = new Chess(fenAfterOpp);
        testMate.move(pReply);
        if (testMate.isCheckmate()) {
          hasMateInOne = true;
          break;
        }
      }
      if (!hasMateInOne) {
        return null;
      }

      if (!selectedReply) {
        const moveNumber = Number(fenAfterPlayerMove.split(/\s+/)[5]) || 1;
        selectedReply = {
          ply: nextPlyNumber,
          moveNumber,
          color: executed.color,
          san: executed.san,
          from: executed.from,
          to: executed.to,
          promotion: executed.promotion as PromotionPieceType | undefined,
          fenBefore: fenAfterPlayerMove,
          fenAfter: fenAfterOpp,
          isCheck: afterOpp.inCheck(),
          isCheckmate: afterOpp.isCheckmate(),
        };
      }
    }

    return selectedReply;
  } catch {
    return null;
  }
}

function buildPlayedStepMove(
  session: PuzzleSessionState,
  applied: Extract<ReturnType<typeof applyFenMove>, {ok: true}>
): PuzzleStepMove {
  const moveNumber = Number(session.fen.split(/\s+/)[5]) || 1;
  return {
    ply: session.currentPly + 1,
    moveNumber,
    color: session.puzzle.sideToMove,
    san: applied.san,
    from: applied.from,
    to: applied.to,
    promotion: applied.promotion as PromotionPieceType | undefined,
    fenBefore: session.fen,
    fenAfter: applied.fenAfter,
    isCheck: applied.isCheck,
    isCheckmate: applied.isCheckmate,
  };
}

export function submitPuzzlePlayerMove(
  session: PuzzleSessionState,
  input: MoveInput
): SubmitPuzzleMoveResult {
  if (session.status !== 'solving' && session.status !== 'incorrect') {
    return {session, outcome: 'ignored'};
  }

  const expectedStep = session.solutionSteps[session.currentPly];
  if (!expectedStep) {
    return {session, outcome: 'ignored'};
  }

  // Strictly enforce turn of solving player
  if (expectedStep.color !== session.puzzle.sideToMove) {
    return {session, outcome: 'ignored'};
  }

  const applied = applyFenMove(session.fen, input);
  if (!applied.ok) {
    return {session, outcome: 'ignored'};
  }

  const matchesSequence =
    applied.from === expectedStep.from &&
    applied.to === expectedStep.to &&
    (applied.promotion ?? undefined) === (expectedStep.promotion ?? undefined) &&
    applied.fenAfter === expectedStep.fenAfter;

  const altSanList = session.puzzle.alternativeMoves?.[session.currentPly] ?? [];
  const normalizeSan = (san: string) => san.replace(/[+#!?]+$/g, '').trim();
  const matchesExplicitAlternative =
    !matchesSequence &&
    altSanList.some((alt) => normalizeSan(alt) === normalizeSan(applied.san));

  const nextAttempts = session.attempts + 1;

  // Any legal checkmate ALWAYS solves the puzzle (even if alternate mate square)
  if (applied.isCheckmate) {
    const actualStep = matchesSequence
      ? expectedStep
      : buildPlayedStepMove(session, applied);
    const nextPly = session.currentPly + 1;
    const nextPlayedMoves = [...session.playedMoves, stepToMoveRecord(actualStep)];
    const points = calculatePuzzleSessionPoints(
      session.puzzle.rating,
      session.wrongMoves,
      session.hintsUsed
    );
    return {
      outcome: 'solved',
      attemptedSan: actualStep.san,
      session: {
        ...session,
        fen: actualStep.fenAfter,
        currentPly: nextPly,
        reviewPly: nextPly,
        status: 'solved',
        attempts: nextAttempts,
        lastMove: {from: actualStep.from, to: actualStep.to},
        pendingOpponentMove: null,
        playedMoves: nextPlayedMoves,
        pointsAwarded: points,
        feedback: {
          tone: 'success',
          title: 'Задача решена',
          message: matchesSequence
            ? `Точный ход ${actualStep.san} завершает комбинацию.`
            : `Отличный мат! Ход ${actualStep.san} тоже решает задачу.`,
          attemptedSan: actualStep.san,
        },
      },
    };
  }

  // If player deviates from the single canonical line in a mate-in-2 puzzle,
  // accept any alternative that forces checkmate in 1 on every legal reply.
  const remainingPlies = session.solutionSteps.length - session.currentPly;
  const lastStep = session.solutionSteps[session.solutionSteps.length - 1];
  const altForcedMateReply =
    !matchesSequence && remainingPlies === 3 && lastStep?.isCheckmate
      ? findForcedMateInOneOpponentReply(
          applied.fenAfter,
          session.currentPly + 2
        )
      : null;

  if (!matchesSequence && !matchesExplicitAlternative && !altForcedMateReply) {
    const nextWrong = session.wrongMoves + 1;
    return {
      outcome: 'incorrect',
      attemptedSan: applied.san,
      session: {
        ...session,
        // Keep board FEN strictly unchanged so user cannot continue down a wrong branch
        status: 'incorrect',
        attempts: nextAttempts,
        wrongMoves: nextWrong,
        feedback: {
          tone: 'error',
          title: 'Неверный ход',
          message: `Ход ${applied.san} не ведёт к лучшему решению. Попробуйте ещё раз.`,
          attemptedSan: applied.san,
        },
      },
    };
  }

  const actualStep = matchesSequence
    ? expectedStep
    : buildPlayedStepMove(session, applied);
  const nextPly = session.currentPly + 1;
  const nextPlayedMoves = [...session.playedMoves, stepToMoveRecord(actualStep)];
  const nextLastMove = {from: actualStep.from, to: actualStep.to};

  // All plies complete -> Puzzle solved!
  if (nextPly >= session.solutionSteps.length) {
    const points = calculatePuzzleSessionPoints(
      session.puzzle.rating,
      session.wrongMoves,
      session.hintsUsed
    );
    return {
      outcome: 'solved',
      attemptedSan: expectedStep.san,
      session: {
        ...session,
        fen: expectedStep.fenAfter,
        currentPly: nextPly,
        reviewPly: nextPly,
        status: 'solved',
        attempts: nextAttempts,
        lastMove: nextLastMove,
        pendingOpponentMove: null,
        playedMoves: nextPlayedMoves,
        pointsAwarded: points,
        feedback: {
          tone: 'success',
          title: 'Задача решена',
          message: `Точный ход ${expectedStep.san} завершает комбинацию.`,
          attemptedSan: expectedStep.san,
        },
      },
    };
  }

  // Opponent reply exists -> stage pendingOpponentMove for controlled auto-play
  const opponentStep = altForcedMateReply ?? session.solutionSteps[nextPly];
  return {
    outcome: 'correct_continue',
    attemptedSan: actualStep.san,
    session: {
      ...session,
      fen: actualStep.fenAfter,
      currentPly: nextPly,
      status: 'waiting_opponent',
      attempts: nextAttempts,
      lastMove: nextLastMove,
      pendingOpponentMove: opponentStep,
      playedMoves: nextPlayedMoves,
      feedback: {
        tone: 'success',
        title: 'Верный ход',
        message: altForcedMateReply
          ? `${actualStep.san} — альтернативный форсированный мат! Ожидайте ответ соперника…`
          : `${actualStep.san} — точно! Ожидайте ответ соперника…`,
        attemptedSan: actualStep.san,
      },
    },
  };
}

export function applyPendingOpponentMove(
  session: PuzzleSessionState
): PuzzleSessionState {
  if (session.status !== 'waiting_opponent' || !session.pendingOpponentMove) {
    return session;
  }

  const reply = session.pendingOpponentMove;
  const nextPly = session.currentPly + 1;

  return {
    ...session,
    fen: reply.fenAfter,
    currentPly: nextPly,
    status: 'solving',
    lastMove: {from: reply.from, to: reply.to},
    pendingOpponentMove: null,
    playedMoves: [...session.playedMoves, stepToMoveRecord(reply)],
    feedback: {
      tone: 'info',
      title: `Ответ соперника: ${reply.san}`,
      message: 'Продолжайте комбинацию.',
    },
  };
}

export function advancePuzzleHint(session: PuzzleSessionState): {
  session: PuzzleSessionState;
  hintAdded: boolean;
} {
  if (
    session.status === 'solved' ||
    session.status === 'revealed' ||
    session.status === 'failed' ||
    session.status === 'waiting_opponent'
  ) {
    return {session, hintAdded: false};
  }

  if (session.hintLevel >= 3) {
    return {session, hintAdded: false};
  }

  const nextLevel = (session.hintLevel + 1) as PuzzleHintLevel;
  const nextHintsUsed = Math.max(session.hintsUsed + 1, nextLevel);
  return {
    hintAdded: true,
    session: {
      ...session,
      hintLevel: nextLevel,
      hintsUsed: nextHintsUsed,
      status: session.status === 'incorrect' ? 'solving' : session.status,
      feedback: null,
    },
  };
}

export function getActiveHintLines(session: PuzzleSessionState): string[] {
  const lines: string[] = [];
  if (session.hintLevel >= 1) {
    lines.push(session.puzzle.hints.theme);
  }
  if (session.hintLevel >= 2) {
    lines.push(session.puzzle.hints.piece);
  }
  if (session.hintLevel >= 3) {
    const targetStep =
      session.solutionSteps[session.currentPly] ??
      session.solutionSteps[session.solutionSteps.length - 1];
    if (targetStep) {
      lines.push(
        session.puzzle.hints.moveNote ??
          `Решающий ход: с поля ${targetStep.from} на ${targetStep.to} (${targetStep.san}).`
      );
    }
  }
  return lines;
}

export function revealPuzzleSolution(
  session: PuzzleSessionState
): PuzzleSessionState {
  if (session.solutionSteps.length === 0) return session;
  const lastStep = session.solutionSteps[session.solutionSteps.length - 1];
  const fullRecords = session.solutionSteps.map(stepToMoveRecord);

  return {
    ...session,
    fen: lastStep.fenAfter,
    currentPly: session.solutionSteps.length,
    reviewPly: session.solutionSteps.length,
    status: 'revealed',
    pendingOpponentMove: null,
    playedMoves: fullRecords,
    lastMove: {from: lastStep.from, to: lastStep.to},
    solutionRevealed: true,
    pointsAwarded: null,
    feedback: {
      tone: 'warning',
      title: 'Решение показано',
      message: `Правильная последовательность: ${session.puzzle.solutionMoves.join(' ')}.`,
    },
  };
}

export function giveUpPuzzle(session: PuzzleSessionState): PuzzleSessionState {
  const lastStep = session.solutionSteps[session.solutionSteps.length - 1];
  const fullRecords = session.solutionSteps.map(stepToMoveRecord);

  return {
    ...session,
    fen: lastStep ? lastStep.fenAfter : session.puzzle.fen,
    currentPly: session.solutionSteps.length,
    reviewPly: session.solutionSteps.length,
    status: 'failed',
    pendingOpponentMove: null,
    playedMoves: fullRecords,
    lastMove: lastStep ? {from: lastStep.from, to: lastStep.to} : null,
    solutionRevealed: true,
    pointsAwarded: 0,
    feedback: {
      tone: 'error',
      title: 'Задача не засчитана',
      message: `Вы сдались. Решение: ${session.puzzle.solutionMoves.join(' ')}.`,
    },
  };
}

export function retryPuzzle(session: PuzzleSessionState): PuzzleSessionState {
  const fresh = createPuzzleSession(session.puzzle);
  const isFinished =
    session.status === 'solved' ||
    session.status === 'revealed' ||
    session.status === 'failed';

  if (isFinished) {
    return {
      ...fresh,
      orientation: session.orientation,
    };
  }

  // Unfinished retry preserves cumulative wrongMoves, hintsUsed, hintLevel, and attempts
  // for the active attempt so server & client stats stay exact when the puzzle finishes.
  return {
    ...fresh,
    orientation: session.orientation,
    attempts: session.attempts,
    wrongMoves: session.wrongMoves,
    hintLevel: session.hintLevel,
    hintsUsed: session.hintsUsed,
  };
}

export function stepBackPuzzleView(
  session: PuzzleSessionState
): PuzzleSessionState {
  // If user just made a wrong move, clear error feedback so they can retry cleanly
  if (session.status === 'incorrect') {
    return {
      ...session,
      status: 'solving',
      feedback: null,
    };
  }

  // In finished / revealed / failed state, allow stepping backward through the solution sequence
  if (
    session.status === 'solved' ||
    session.status === 'revealed' ||
    session.status === 'failed'
  ) {
    const reviewLine =
      session.status === 'solved' && session.playedMoves.length > 0
        ? session.playedMoves
        : session.solutionSteps;
    const activePly = session.reviewPly ?? reviewLine.length;
    if (activePly <= 0) return session;
    const prevPly = activePly - 1;
    if (prevPly === 0) {
      return {
        ...session,
        reviewPly: 0,
        fen: session.puzzle.fen.trim(),
        lastMove: null,
      };
    }
    const step = reviewLine[prevPly - 1];
    return {
      ...session,
      reviewPly: prevPly,
      fen: step.fenAfter,
      lastMove: {from: step.from, to: step.to},
    };
  }

  return session;
}

export function stepForwardPuzzleView(
  session: PuzzleSessionState
): PuzzleSessionState {
  if (
    session.status !== 'solved' &&
    session.status !== 'revealed' &&
    session.status !== 'failed'
  ) {
    return session;
  }

  const reviewLine =
    session.status === 'solved' && session.playedMoves.length > 0
      ? session.playedMoves
      : session.solutionSteps;
  const activePly = session.reviewPly ?? reviewLine.length;
  if (activePly >= reviewLine.length) return session;
  const nextPly = activePly + 1;
  const step = reviewLine[nextPly - 1];
  return {
    ...session,
    reviewPly: nextPly,
    fen: step.fenAfter,
    lastMove: {from: step.from, to: step.to},
  };
}

export function recordHintInStats(stats: PuzzleStats): PuzzleStats {
  return {
    ...stats,
    hintsUsed: stats.hintsUsed + 1,
  };
}

export function recordPuzzleOutcomeInStats(
  stats: PuzzleStats,
  puzzle: PuzzleDefinition,
  outcome: PuzzleOutcome,
  attempts: number,
  hintsUsed: number,
  pointsAwarded: number = 0,
  nowIso: string = new Date().toISOString()
): PuzzleStats {
  const isSolved = outcome === 'solved';
  const nextCurrentStreak = isSolved ? stats.currentStreak + 1 : 0;
  const nextBestStreak = Math.max(stats.bestStreak, nextCurrentStreak);
  const nextSolvedIds =
    isSolved && !stats.solvedIds.includes(puzzle.id)
      ? [...stats.solvedIds, puzzle.id]
      : stats.solvedIds;

  const entry = {
    puzzleId: puzzle.id,
    title: puzzle.title,
    category: puzzle.category,
    rating: puzzle.rating,
    outcome,
    attempts,
    hintsUsed,
    completedAt: nowIso,
  };

  return {
    totalSolved: nextSolvedIds.length,
    correctSolutions: stats.correctSolutions + (isSolved ? 1 : 0),
    errors: stats.errors + (isSolved ? 0 : 1),
    currentStreak: nextCurrentStreak,
    bestStreak: nextBestStreak,
    hintsUsed: stats.hintsUsed,
    sessionPoints: stats.sessionPoints + (isSolved ? pointsAwarded : 0),
    solvedIds: nextSolvedIds,
    recentHistory: [entry, ...stats.recentHistory].slice(0, RECENT_HISTORY_LIMIT),
  };
}

export function recordWrongMoveInStats(stats: PuzzleStats): PuzzleStats {
  return {
    ...stats,
    errors: stats.errors + 1,
    currentStreak: 0,
  };
}

export function getAdjacentPuzzle(
  pool: PuzzleDefinition[],
  currentPuzzleId: string,
  direction: 'next' | 'prev'
): PuzzleDefinition | null {
  if (pool.length === 0) return null;
  const index = pool.findIndex((p) => p.id === currentPuzzleId);
  if (index === -1) return pool[0];
  const nextIndex =
    direction === 'next'
      ? (index + 1) % pool.length
      : (index - 1 + pool.length) % pool.length;
  return pool[nextIndex];
}

export function hasUnfinishedDraftProgress(session: PuzzleSessionState): boolean {
  if (
    session.status === 'solved' ||
    session.status === 'revealed' ||
    session.status === 'failed'
  ) {
    return false;
  }
  return (
    session.attempts > 0 ||
    session.wrongMoves > 0 ||
    session.hintsUsed > 0 ||
    session.currentPly > 0
  );
}

export function createPuzzleAttemptDraft(
  session: PuzzleSessionState,
  elapsedSeconds: number = 0,
  nowIso: string = new Date().toISOString()
): PuzzleAttemptDraft | null {
  if (!hasUnfinishedDraftProgress(session)) {
    return null;
  }

  const normalized =
    session.status === 'waiting_opponent' && session.pendingOpponentMove
      ? applyPendingOpponentMove(session)
      : session;

  if (
    normalized.status !== 'solving' &&
    normalized.status !== 'incorrect'
  ) {
    return null;
  }

  return {
    puzzleId: normalized.puzzle.id,
    fen: normalized.fen,
    orientation: normalized.orientation,
    currentPly: normalized.currentPly,
    status: normalized.status,
    attempts: normalized.attempts,
    wrongMoves: normalized.wrongMoves,
    hintLevel: normalized.hintLevel,
    hintsUsed: Math.max(0, Math.min(3, normalized.hintsUsed)),
    elapsedSeconds: Math.max(0, Math.trunc(elapsedSeconds)),
    lastMove: normalized.lastMove,
    playedMoves: normalized.playedMoves,
    feedback: normalized.feedback,
    updatedAt: nowIso,
  };
}

export function restorePuzzleSessionFromDraft(
  puzzle: PuzzleDefinition,
  draft: PuzzleAttemptDraft
): PuzzleSessionState | null {
  if (!draft || draft.puzzleId !== puzzle.id) {
    return null;
  }

  try {
    const base = createPuzzleSession(puzzle);
    const ply = draft.currentPly;
    if (
      !Number.isInteger(ply) ||
      ply < 0 ||
      ply >= base.solutionSteps.length ||
      ply % 2 !== 0
    ) {
      return null;
    }

    const expectedFen =
      ply === 0 ? puzzle.fen.trim() : base.solutionSteps[ply - 1].fenAfter;
    if (draft.fen.trim() !== expectedFen) {
      return null;
    }

    const wrongMoves = Math.max(0, Math.trunc(draft.wrongMoves));
    const attempts = Math.max(wrongMoves, Math.trunc(draft.attempts));
    const hintLevel = ([0, 1, 2, 3].includes(draft.hintLevel)
      ? draft.hintLevel
      : 0) as PuzzleHintLevel;
    const hintsUsed = Math.max(
      hintLevel,
      Math.min(3, Math.trunc(draft.hintsUsed))
    );

    const playedMoves = base.solutionSteps.slice(0, ply).map(stepToMoveRecord);
    const lastMove =
      ply > 0
        ? {
            from: base.solutionSteps[ply - 1].from,
            to: base.solutionSteps[ply - 1].to,
          }
        : null;

    return {
      ...base,
      orientation: draft.orientation === 'b' ? 'b' : 'w',
      fen: expectedFen,
      currentPly: ply,
      reviewPly: null,
      status: draft.status === 'incorrect' ? 'incorrect' : 'solving',
      attempts,
      wrongMoves,
      hintLevel,
      hintsUsed,
      lastMove,
      pendingOpponentMove: null,
      playedMoves,
      feedback: draft.feedback ?? null,
      solutionRevealed: false,
      pointsAwarded: null,
    };
  } catch {
    return null;
  }
}

export function applyPuzzleAttemptDraftToStats(
  committedStats: PuzzleStats,
  draft: PuzzleAttemptDraft | null
): PuzzleStats {
  if (!draft) return committedStats;
  const pendingErrors = Math.max(0, Math.trunc(draft.wrongMoves));
  const pendingHints = Math.max(0, Math.trunc(draft.hintsUsed));
  if (pendingErrors === 0 && pendingHints === 0) {
    return committedStats;
  }

  return {
    ...committedStats,
    errors: committedStats.errors + pendingErrors,
    hintsUsed: committedStats.hintsUsed + pendingHints,
    currentStreak: pendingErrors > 0 ? 0 : committedStats.currentStreak,
  };
}

export function commitPuzzleAttemptToStats(
  committedStats: PuzzleStats,
  puzzle: PuzzleDefinition,
  outcome: PuzzleOutcome,
  attempts: number,
  wrongMoves: number,
  hintsUsed: number,
  pointsAwarded: number = 0,
  nowIso: string = new Date().toISOString()
): PuzzleStats {
  const isSolved = outcome === 'solved';
  const cleanWrongMoves = Math.max(0, Math.trunc(wrongMoves));
  const cleanHintsUsed = Math.max(0, Math.trunc(hintsUsed));
  const nextCurrentStreak = isSolved
    ? cleanWrongMoves === 0
      ? committedStats.currentStreak + 1
      : 1
    : 0;
  const nextBestStreak = Math.max(committedStats.bestStreak, nextCurrentStreak);
  const nextSolvedIds =
    isSolved && !committedStats.solvedIds.includes(puzzle.id)
      ? [...committedStats.solvedIds, puzzle.id]
      : committedStats.solvedIds;

  const entry = {
    puzzleId: puzzle.id,
    title: puzzle.title,
    category: puzzle.category,
    rating: puzzle.rating,
    outcome,
    attempts: Math.max(0, Math.trunc(attempts)),
    hintsUsed: cleanHintsUsed,
    completedAt: nowIso,
  };

  return {
    totalSolved: nextSolvedIds.length,
    correctSolutions: committedStats.correctSolutions + (isSolved ? 1 : 0),
    errors: committedStats.errors + cleanWrongMoves + (isSolved ? 0 : 1),
    currentStreak: nextCurrentStreak,
    bestStreak: nextBestStreak,
    hintsUsed: committedStats.hintsUsed + cleanHintsUsed,
    sessionPoints: committedStats.sessionPoints + (isSolved ? pointsAwarded : 0),
    solvedIds: nextSolvedIds,
    recentHistory: [entry, ...committedStats.recentHistory].slice(
      0,
      RECENT_HISTORY_LIMIT
    ),
  };
}
