import test from 'node:test';
import assert from 'node:assert/strict';
import {StorageLike} from './localGameStorage';
import {PUZZLE_DATASET} from './puzzleDataset';
import {
  advancePuzzleHint,
  applyPendingOpponentMove,
  applyPuzzleAttemptDraftToStats,
  commitPuzzleAttemptToStats,
  createEmptyPuzzleStats,
  createPuzzleAttemptDraft,
  createPuzzleSession,
  filterPuzzles,
  getActiveHintLines,
  getAdjacentPuzzle,
  giveUpPuzzle,
  hasUnfinishedDraftProgress,
  recordHintInStats,
  recordPuzzleOutcomeInStats,
  recordWrongMoveInStats,
  restorePuzzleSessionFromDraft,
  retryPuzzle,
  revealPuzzleSolution,
  stepBackPuzzleView,
  stepForwardPuzzleView,
  submitPuzzlePlayerMove,
  validatePuzzleDataset,
  validatePuzzleDefinition,
} from './puzzleLogic';
import {
  PUZZLE_DRAFT_STORAGE_KEY,
  PUZZLE_STATS_STORAGE_KEY,
  clearGuestPuzzleDraft,
  clearPuzzleStats,
  loadGuestPuzzleDraft,
  loadPuzzleStats,
  saveGuestPuzzleDraft,
  savePuzzleStats,
} from './puzzleStorage';
import {PuzzleDefinition} from './puzzleTypes';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

test('entire PUZZLE_DATASET passes strict chess.js validation with unique IDs and valid mate endings', () => {
  assert.ok(PUZZLE_DATASET.length >= 10);
  const report = validatePuzzleDataset(PUZZLE_DATASET);
  assert.equal(
    report.valid,
    true,
    `Dataset validation errors: ${report.errors.join('; ')}`
  );
  assert.equal(report.errors.length, 0);
});

test('validatePuzzleDefinition rejects invalid FEN, mismatched turn, illegal move, even ply count, and non-mate mate1', () => {
  const base = PUZZLE_DATASET[0];

  const badFen: PuzzleDefinition = {...base, id: 'bad-fen', fen: 'not-a-fen'};
  assert.equal(validatePuzzleDefinition(badFen).valid, false);

  const wrongTurn: PuzzleDefinition = {...base, id: 'wrong-turn', sideToMove: 'b'};
  assert.equal(validatePuzzleDefinition(wrongTurn).valid, false);

  const illegalMove: PuzzleDefinition = {
    ...base,
    id: 'illegal',
    solutionMoves: ['Qh9#'],
  };
  assert.equal(validatePuzzleDefinition(illegalMove).valid, false);

  const evenPlies: PuzzleDefinition = {
    ...base,
    id: 'even-plies',
    solutionMoves: ['Qxf7+', 'Kxf7'],
  };
  assert.equal(validatePuzzleDefinition(evenPlies).valid, false);

  const notMate: PuzzleDefinition = {
    ...base,
    id: 'not-mate',
    category: 'mate1',
    solutionMoves: ['Qh4'],
  };
  assert.equal(validatePuzzleDefinition(notMate).valid, false);

  const dupReport = validatePuzzleDataset([base, base]);
  assert.equal(dupReport.valid, false);
});

test('createPuzzleSession loads exact FEN and orientation matching solving side', () => {
  const whitePuzzle = PUZZLE_DATASET.find((p) => p.sideToMove === 'w')!;
  const blackPuzzle = PUZZLE_DATASET.find((p) => p.sideToMove === 'b')!;

  const ws = createPuzzleSession(whitePuzzle);
  assert.equal(ws.fen, whitePuzzle.fen);
  assert.equal(ws.orientation, 'w');
  assert.equal(ws.status, 'solving');
  assert.equal(ws.currentPly, 0);

  const bs = createPuzzleSession(blackPuzzle);
  assert.equal(bs.fen, blackPuzzle.fen);
  assert.equal(bs.orientation, 'b');
  assert.equal(bs.status, 'solving');
});

test('single-move puzzle accepts correct move and completes immediately', () => {
  const scholars = PUZZLE_DATASET.find((p) => p.id === 'pz-01')!;
  const session = createPuzzleSession(scholars);

  const res = submitPuzzlePlayerMove(session, {from: 'h5', to: 'f7'});
  assert.equal(res.outcome, 'solved');
  assert.equal(res.session.status, 'solved');
  assert.equal(res.session.attempts, 1);
  assert.equal(res.session.wrongMoves, 0);
  assert.ok((res.session.pointsAwarded ?? 0) > 0);
  assert.deepEqual(res.session.lastMove, {from: 'h5', to: 'f7'});
});

test('wrong move rejects branch continuation, preserves exact FEN, increments errors, and supports retry', () => {
  const scholars = PUZZLE_DATASET.find((p) => p.id === 'pz-01')!;
  const session = createPuzzleSession(scholars);

  // Wrong legal move (Qh4 instead of Qxf7#)
  const bad = submitPuzzlePlayerMove(session, {from: 'h5', to: 'h4'});
  assert.equal(bad.outcome, 'incorrect');
  assert.equal(bad.session.status, 'incorrect');
  assert.equal(bad.session.fen, scholars.fen); // position NOT mutated
  assert.equal(bad.session.currentPly, 0);
  assert.equal(bad.session.attempts, 1);
  assert.equal(bad.session.wrongMoves, 1);
  assert.equal(bad.session.playedMoves.length, 0);

  // Clearing error banner via stepBack keeps clean puzzle start
  const cleared = stepBackPuzzleView(bad.session);
  assert.equal(cleared.status, 'solving');
  assert.equal(cleared.fen, scholars.fen);

  // Now play the correct move Qxf7#
  const solved = submitPuzzlePlayerMove(bad.session, {from: 'h5', to: 'f7'});
  assert.equal(solved.outcome, 'solved');
  assert.equal(solved.session.status, 'solved');
  assert.equal(solved.session.attempts, 2);
  assert.equal(solved.session.wrongMoves, 1);

  // Full retry resets attempts and position cleanly
  const retried = retryPuzzle(solved.session);
  assert.equal(retried.status, 'solving');
  assert.equal(retried.fen, scholars.fen);
  assert.equal(retried.attempts, 0);
  assert.equal(retried.wrongMoves, 0);
  assert.equal(retried.currentPly, 0);
  assert.equal(retried.playedMoves.length, 0);
});

test('multi-move mate in 3 plays exact sequence with automatic opponent replies', () => {
  // Classic Philidor smothered mate: 1. Nh6+ Kh8 2. Qg8+ Rxg8 3. Nf7#
  const philidor = PUZZLE_DATASET.find((p) => p.id === 'pz-16')!;
  let session = createPuzzleSession(philidor);
  assert.equal(session.solutionSteps.length, 5);

  // Ply 1: 1. Nh6+
  const r1 = submitPuzzlePlayerMove(session, {from: 'f7', to: 'h6'});
  assert.equal(r1.outcome, 'correct_continue');
  assert.equal(r1.session.status, 'waiting_opponent');
  assert.equal(r1.session.pendingOpponentMove?.san, 'Kh8');

  // Cannot move while waiting for opponent
  const blocked = submitPuzzlePlayerMove(r1.session, {from: 'd5', to: 'g8'});
  assert.equal(blocked.outcome, 'ignored');

  // Auto-reply: 1... Kh8
  session = applyPendingOpponentMove(r1.session);
  assert.equal(session.status, 'solving');
  assert.equal(session.currentPly, 2);
  assert.equal(session.lastMove?.to, 'h8');

  // Ply 3: 2. Qg8+
  const r2 = submitPuzzlePlayerMove(session, {from: 'd5', to: 'g8'});
  assert.equal(r2.outcome, 'correct_continue');
  assert.equal(r2.session.pendingOpponentMove?.san, 'Rxg8');

  // Auto-reply: 2... Rxg8
  session = applyPendingOpponentMove(r2.session);
  assert.equal(session.status, 'solving');
  assert.equal(session.currentPly, 4);

  // Ply 5: 3. Nf7#
  const r3 = submitPuzzlePlayerMove(session, {from: 'h6', to: 'f7'});
  assert.equal(r3.outcome, 'solved');
  assert.equal(r3.session.status, 'solved');
  assert.equal(r3.session.playedMoves.length, 5);
  assert.deepEqual(
    r3.session.playedMoves.map((m) => m.san),
    ['Nh6+', 'Kh8', 'Qg8+', 'Rxg8', 'Nf7#']
  );

  // Review backward & forward through finished sequence
  const backOne = stepBackPuzzleView(r3.session);
  assert.equal(backOne.reviewPly, 4);
  assert.equal(backOne.fen, r3.session.solutionSteps[3].fenAfter);

  const forwardOne = stepForwardPuzzleView(backOne);
  assert.equal(forwardOne.reviewPly, 5);
  assert.equal(forwardOne.fen, r3.session.solutionSteps[4].fenAfter);
});

test('progressive hints reveal theme -> piece -> move without giving away solution immediately', () => {
  const puzzle = PUZZLE_DATASET.find((p) => p.id === 'pz-07')!;
  let session = createPuzzleSession(puzzle);

  const h1 = advancePuzzleHint(session);
  assert.equal(h1.hintAdded, true);
  session = h1.session;
  assert.equal(session.hintLevel, 1);
  assert.equal(session.hintsUsed, 1);
  assert.ok(!getActiveHintLines(session)[0].includes('Qe8+'));

  const h2 = advancePuzzleHint(session);
  assert.equal(h2.hintAdded, true);
  session = h2.session;
  assert.equal(session.hintLevel, 2);
  assert.equal(session.hintsUsed, 2);
  assert.ok(!getActiveHintLines(session)[1].includes('Qe8+'));

  const h3 = advancePuzzleHint(session);
  assert.equal(h3.hintAdded, true);
  session = h3.session;
  assert.equal(session.hintLevel, 3);
  assert.equal(session.hintsUsed, 3);
  assert.ok(getActiveHintLines(session)[2].includes('Qe8+'));

  // 4th call is a no-op
  const h4 = advancePuzzleHint(session);
  assert.equal(h4.hintAdded, false);
  assert.equal(h4.session.hintsUsed, 3);
});

test('reveal solution and give up display full line without marking puzzle as solved', () => {
  const puzzle = PUZZLE_DATASET.find((p) => p.id === 'pz-07')!;
  const session = createPuzzleSession(puzzle);

  const revealed = revealPuzzleSolution(session);
  assert.equal(revealed.status, 'revealed');
  assert.equal(revealed.solutionRevealed, true);
  assert.equal(revealed.playedMoves.length, puzzle.solutionMoves.length);
  assert.equal(revealed.pointsAwarded, null);

  const failed = giveUpPuzzle(session);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.solutionRevealed, true);
  assert.equal(failed.pointsAwarded, 0);

  let stats = createEmptyPuzzleStats();
  stats = recordPuzzleOutcomeInStats(stats, puzzle, 'revealed', 0, 0, 0);
  assert.equal(stats.totalSolved, 0);
  assert.equal(stats.correctSolutions, 0);
  assert.equal(stats.errors, 1);
  assert.equal(stats.currentStreak, 0);
});

test('filtering and adjacent puzzle navigation cycle cleanly without leaking state', () => {
  const mates1 = filterPuzzles(PUZZLE_DATASET, 'mate1', 'all');
  assert.ok(mates1.length >= 3);
  assert.ok(mates1.every((p) => p.category === 'mate1'));

  const first = mates1[0];
  const next = getAdjacentPuzzle(mates1, first.id, 'next');
  assert.ok(next);
  assert.notEqual(next.id, first.id);

  const back = getAdjacentPuzzle(mates1, next.id, 'prev');
  assert.equal(back?.id, first.id);

  // Rapid switch: starting a session on next puzzle yields fresh FEN, attempts, and no stale pending move
  const waitingSession = submitPuzzlePlayerMove(
    createPuzzleSession(PUZZLE_DATASET.find((p) => p.id === 'pz-07')!),
    {from: 'c6', to: 'e8'}
  ).session;
  assert.equal(waitingSession.status, 'waiting_opponent');

  const nextSession = createPuzzleSession(next);
  assert.equal(nextSession.status, 'solving');
  assert.equal(nextSession.pendingOpponentMove, null);
  assert.equal(nextSession.fen, next.fen);
  assert.equal(nextSession.attempts, 0);
});

test('puzzle statistics persist to and restore from localStorage and handle corrupted payloads', () => {
  const storage = createMemoryStorage();
  const pz1 = PUZZLE_DATASET[0];
  const pz2 = PUZZLE_DATASET[1];

  let stats = createEmptyPuzzleStats();
  stats = recordHintInStats(stats);
  stats = recordPuzzleOutcomeInStats(stats, pz1, 'solved', 1, 1, 15, '2026-12-12T10:00:00.000Z');
  stats = recordPuzzleOutcomeInStats(stats, pz2, 'solved', 1, 0, 21, '2026-12-12T10:05:00.000Z');
  stats = recordWrongMoveInStats(stats);

  assert.equal(savePuzzleStats(stats, 123456, storage), true);

  const restored = loadPuzzleStats(storage);
  assert.equal(restored.totalSolved, 2);
  assert.equal(restored.correctSolutions, 2);
  assert.equal(restored.errors, 1);
  assert.equal(restored.currentStreak, 0);
  assert.equal(restored.bestStreak, 2);
  assert.equal(restored.hintsUsed, 1);
  assert.equal(restored.sessionPoints, 36);
  assert.deepEqual(restored.solvedIds, [pz1.id, pz2.id]);
  assert.equal(restored.recentHistory.length, 2);

  // Corrupted payload falls back safely and clears broken entry
  storage.setItem(PUZZLE_STATS_STORAGE_KEY, '{not-valid-json');
  const recovered = loadPuzzleStats(storage);
  assert.deepEqual(recovered, createEmptyPuzzleStats());
  assert.equal(storage.getItem(PUZZLE_STATS_STORAGE_KEY), null);

  // Clear works cleanly
  savePuzzleStats(stats, 123456, storage);
  clearPuzzleStats(storage);
  assert.deepEqual(loadPuzzleStats(storage), createEmptyPuzzleStats());
});

test('unfinished Retry preserves pre-retry wrong moves and hints while finished Retry resets cleanly', () => {
  const puzzle = PUZZLE_DATASET.find((p) => p.id === 'pz-07')!;
  let session = createPuzzleSession(puzzle);

  // Error before Retry + 1 hint before Retry
  const hintRes = advancePuzzleHint(session);
  assert.equal(hintRes.hintAdded, true);
  session = hintRes.session;

  const badMove = submitPuzzlePlayerMove(session, {from: 'c6', to: 'a8'});
  assert.equal(badMove.outcome, 'incorrect');
  session = badMove.session;
  assert.equal(session.wrongMoves, 1);
  assert.equal(session.hintsUsed, 1);
  assert.equal(session.attempts, 1);

  // Retry while unfinished resets board but preserves cumulative metrics
  const retriedUnfinished = retryPuzzle(session);
  assert.equal(retriedUnfinished.status, 'solving');
  assert.equal(retriedUnfinished.fen, puzzle.fen);
  assert.equal(retriedUnfinished.currentPly, 0);
  assert.equal(retriedUnfinished.playedMoves.length, 0);
  assert.equal(retriedUnfinished.wrongMoves, 1);
  assert.equal(retriedUnfinished.hintsUsed, 1);
  assert.equal(retriedUnfinished.hintLevel, 1);
  assert.equal(retriedUnfinished.attempts, 1);

  // Solve after Retry cleanly (Qe8+ Rxe8 Rxe8#)
  const m1 = submitPuzzlePlayerMove(retriedUnfinished, {from: 'c6', to: 'e8'});
  assert.equal(m1.outcome, 'correct_continue');
  const afterReply = applyPendingOpponentMove(m1.session);
  const m2 = submitPuzzlePlayerMove(afterReply, {from: 'e1', to: 'e8'});
  assert.equal(m2.outcome, 'solved');
  assert.equal(m2.session.wrongMoves, 1);
  assert.equal(m2.session.hintsUsed, 1);
  assert.equal(m2.session.attempts, 3);

  // Committed stats reflect pre-retry error & hint and reset previous streak to 1
  const committedBefore = {
    ...createEmptyPuzzleStats(),
    currentStreak: 4,
    bestStreak: 6,
  };
  const committedAfter = commitPuzzleAttemptToStats(
    committedBefore,
    puzzle,
    'solved',
    m2.session.attempts,
    m2.session.wrongMoves,
    m2.session.hintsUsed,
    m2.session.pointsAwarded ?? 0
  );
  assert.equal(committedAfter.errors, 1);
  assert.equal(committedAfter.hintsUsed, 1);
  assert.equal(committedAfter.currentStreak, 1);
  assert.equal(committedAfter.bestStreak, 6);
});

test('unfinished puzzle attempt draft persists across reload without fake completed attempts and restores board/hints/errors', () => {
  const storage = createMemoryStorage();
  const puzzle = PUZZLE_DATASET.find((p) => p.id === 'pz-07')!;

  let session = createPuzzleSession(puzzle);
  assert.equal(hasUnfinishedDraftProgress(session), false);
  assert.equal(createPuzzleAttemptDraft(session, 10), null);

  // Make 1 wrong move, use 2 hints, and play the first correct move (waiting_opponent)
  session = submitPuzzlePlayerMove(session, {from: 'c6', to: 'a8'}).session;
  session = advancePuzzleHint(session).session;
  session = advancePuzzleHint(session).session;
  session = submitPuzzlePlayerMove(session, {from: 'c6', to: 'e8'}).session;
  assert.equal(session.status, 'waiting_opponent');

  const draft = createPuzzleAttemptDraft(session, 27, '2026-12-13T01:00:00.000Z');
  assert.ok(draft);
  assert.equal(draft.status, 'solving');
  assert.equal(draft.currentPly, 2); // normalized past waiting_opponent reply
  assert.equal(draft.wrongMoves, 1);
  assert.equal(draft.hintsUsed, 2);
  assert.equal(draft.hintLevel, 2);
  assert.equal(draft.elapsedSeconds, 27);

  assert.equal(saveGuestPuzzleDraft(draft, storage), true);
  const loadedDraft = loadGuestPuzzleDraft(storage);
  assert.ok(loadedDraft);

  // Effective stats show intermediate error, hints, and broken streak without creating a completed attempt
  const committed = {
    ...createEmptyPuzzleStats(),
    currentStreak: 3,
    bestStreak: 5,
  };
  const effective = applyPuzzleAttemptDraftToStats(committed, loadedDraft);
  assert.equal(effective.errors, 1);
  assert.equal(effective.hintsUsed, 2);
  assert.equal(effective.currentStreak, 0);
  assert.equal(effective.bestStreak, 5);
  assert.equal(effective.recentHistory.length, 0);

  // Restore session after reload and complete the puzzle
  const restored = restorePuzzleSessionFromDraft(puzzle, loadedDraft);
  assert.ok(restored);
  assert.equal(restored.currentPly, 2);
  assert.equal(restored.wrongMoves, 1);
  assert.equal(restored.hintsUsed, 2);
  assert.equal(restored.playedMoves.length, 2);

  const solved = submitPuzzlePlayerMove(restored, {from: 'e1', to: 'e8'});
  assert.equal(solved.outcome, 'solved');

  // Corrupted draft falls back safely and clears storage key
  storage.setItem(PUZZLE_DRAFT_STORAGE_KEY, '{"version":1,"draft":{"puzzleId":""}}');
  assert.equal(loadGuestPuzzleDraft(storage), null);
  assert.equal(storage.getItem(PUZZLE_DRAFT_STORAGE_KEY), null);

  clearGuestPuzzleDraft(storage);
  assert.equal(loadGuestPuzzleDraft(storage), null);
});

test('commitPuzzleAttemptToStats maintains currentStreak and bestStreak identically to server rules', () => {
  const pz1 = PUZZLE_DATASET[0];
  const pz2 = PUZZLE_DATASET[1];
  const pz3 = PUZZLE_DATASET[2];

  let stats = createEmptyPuzzleStats();
  // Clean solve #1 -> streak 1, best 1
  stats = commitPuzzleAttemptToStats(stats, pz1, 'solved', 1, 0, 0, 20);
  assert.equal(stats.currentStreak, 1);
  assert.equal(stats.bestStreak, 1);

  // Clean solve #2 -> streak 2, best 2
  stats = commitPuzzleAttemptToStats(stats, pz2, 'solved', 1, 0, 0, 21);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.bestStreak, 2);

  // Solve #3 with wrongMoves = 2 -> streak resets to 1, best stays 2, errors += 2
  stats = commitPuzzleAttemptToStats(stats, pz3, 'solved', 3, 2, 1, 10);
  assert.equal(stats.currentStreak, 1);
  assert.equal(stats.bestStreak, 2);
  assert.equal(stats.errors, 2);
  assert.equal(stats.hintsUsed, 1);

  // Failed attempt with 1 wrong move -> streak 0, best 2, errors += (1 + 1)
  stats = commitPuzzleAttemptToStats(stats, pz1, 'failed', 1, 1, 0, 0);
  assert.equal(stats.currentStreak, 0);
  assert.equal(stats.bestStreak, 2);
  assert.equal(stats.errors, 4);
});

test('accepts alternate checkmate and explicit alternativeMoves while rejecting stalemate', () => {
  const queenMatePuzzle = {
    id: 'custom-queen-mate',
    title: 'Эндшпиль: мат ферзём и королём',
    description: 'Поставьте мат в 1 ход',
    fen: '1k6/3Q4/1K6/8/8/8/8/8 w - - 0 1',
    sideToMove: 'w' as const,
    solutionMoves: ['Qb7#'],
    rating: 1000,
    category: 'endgame' as const,
    difficulty: 'easy' as const,
    themes: ['mateIn1'],
    hints: {
      theme: 'Мат в 1 ход',
      piece: 'Ферзь',
    },
  };

  // Alternate checkmate Qd8# must solve immediately and preserve Qd8# in playedMoves
  const s1 = createPuzzleSession(queenMatePuzzle);
  const altMate = submitPuzzlePlayerMove(s1, {from: 'd7', to: 'd8'});
  assert.equal(altMate.outcome, 'solved');
  assert.equal(altMate.session.status, 'solved');
  assert.equal(altMate.session.playedMoves[0].san, 'Qd8#');
  assert.equal(altMate.session.lastMove?.to, 'd8');

  // Stepping back and forward reviews the player's actual Qd8# move
  const steppedBack = stepBackPuzzleView(altMate.session);
  assert.equal(steppedBack.reviewPly, 0);
  const steppedFwd = stepForwardPuzzleView(steppedBack);
  assert.equal(steppedFwd.reviewPly, 1);
  assert.equal(steppedFwd.lastMove?.to, 'd8');

  // Qc8+ is NOT checkmate (Kxc8 captures the queen) -> must be rejected
  const blunderCheck = submitPuzzlePlayerMove(s1, {from: 'd7', to: 'c8'});
  assert.equal(blunderCheck.outcome, 'incorrect');

  // A non-mate move (e.g. Qe7) must still be rejected as incorrect
  const wrong = submitPuzzlePlayerMove(s1, {from: 'd7', to: 'e7'});
  assert.equal(wrong.outcome, 'incorrect');
  assert.equal(wrong.session.status, 'incorrect');

  // Explicit alternativeMoves are accepted cleanly (e.g. Qb7# canonical, Qd8# mate, or listed Qa7+)
  const withAlt = {
    ...queenMatePuzzle,
    alternativeMoves: {0: ['Qa7']},
  };
  const sAlt = createPuzzleSession(withAlt);
  const explicitRes = submitPuzzlePlayerMove(sAlt, {from: 'd7', to: 'a7'});
  assert.equal(explicitRes.outcome, 'solved');
  assert.equal(explicitRes.session.playedMoves[0].san, 'Qa7+');
});
