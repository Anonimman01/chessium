import {detectOpeningFromPgn} from './analysisEvaluator';
import {createAnalysisFromLocalGame, exportAnalysisToPgn} from './analysisLogic';
import {STANDARD_INITIAL_FEN} from './boardHelpers';
import {
  RatingGameResult,
  RatingHistoryEntry,
  RatingPool,
  RatingStoreState,
} from './ratingTypes';
import {
  ChessGameState,
  GameResultReason,
  PieceColor,
  TimeControlConfig,
} from './types';

export const RECENT_GAME_VIEW_MAX_DAYS = 5;
export const RECENT_GAME_VIEW_MAX_MS = RECENT_GAME_VIEW_MAX_DAYS * 24 * 60 * 60 * 1000;

export interface RecentPlayedGameRecord {
  id: string;
  gameId: string;
  pool: RatingPool;
  playerColor: PieceColor;
  result: RatingGameResult;
  resultReason: GameResultReason | null;
  opponentId: string | null;
  opponentUsername: string;
  opponentRating: number | null;
  whiteUsername: string;
  blackUsername: string;
  whiteRating: number | null;
  blackRating: number | null;
  timeControl: string;
  movesCount: number;
  initialFen: string;
  pgn: string;
  playedAt: string;
}

export type RecentGameReplayStatus = 'available' | 'expired' | 'unavailable';

export interface ProfileRecentGameViewItem {
  id: string;
  gameId: string;
  pool: RatingPool;
  playedAt: string;
  result: RatingGameResult;
  opponentUsername: string;
  opponentRating: number | null;
  playerColor: PieceColor | null;
  timeControl: string | null;
  isRated: boolean;
  ratingBefore: number | null;
  ratingAfter: number | null;
  delta: number | null;
  replayStatus: RecentGameReplayStatus;
  replayRecord: RecentPlayedGameRecord | null;
  openingEco: string | null;
  openingName: string | null;
}

export function resolvePoolFromTimeControl(tc: TimeControlConfig): RatingPool {
  if (
    tc.category === 'bullet' ||
    tc.category === 'blitz' ||
    tc.category === 'rapid' ||
    tc.category === 'classical'
  ) {
    return tc.category;
  }
  const estimatedSeconds =
    Math.max(0, tc.initialSeconds) + 40 * Math.max(0, tc.incrementSeconds);
  if (estimatedSeconds < 180) return 'bullet';
  if (estimatedSeconds < 600) return 'blitz';
  if (estimatedSeconds < 1800) return 'rapid';
  return 'classical';
}

export function isRecentGameWithinViewWindow(
  playedAtIso: string,
  nowMs: number = Date.now()
): boolean {
  const playedAtMs = Date.parse(playedAtIso);
  if (Number.isNaN(playedAtMs)) return false;
  const ageMs = nowMs - playedAtMs;
  if (ageMs < -60_000) return false;
  return ageMs <= RECENT_GAME_VIEW_MAX_MS;
}

export function getRemainingReplayDaysLabel(
  playedAtIso: string,
  nowMs: number = Date.now()
): string {
  const playedAtMs = Date.parse(playedAtIso);
  if (Number.isNaN(playedAtMs)) return '';
  const remainingMs = RECENT_GAME_VIEW_MAX_MS - Math.max(0, nowMs - playedAtMs);
  if (remainingMs <= 0) return 'Срок просмотра истёк';
  const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  if (remainingHours < 24) {
    return `Осталось ${remainingHours} ч.`;
  }
  const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  return `Осталось ${Math.min(RECENT_GAME_VIEW_MAX_DAYS, remainingDays)} дн.`;
}

export function pruneExpiredRecentGames(
  records: readonly RecentPlayedGameRecord[],
  nowMs: number = Date.now()
): RecentPlayedGameRecord[] {
  const byGameId = new Map<string, RecentPlayedGameRecord>();

  for (const record of records) {
    if (!record || !record.gameId || !record.pgn.trim()) continue;
    if (!isRecentGameWithinViewWindow(record.playedAt, nowMs)) continue;

    const existing = byGameId.get(record.gameId);
    if (!existing || Date.parse(record.playedAt) >= Date.parse(existing.playedAt)) {
      byGameId.set(record.gameId, record);
    }
  }

  return Array.from(byGameId.values()).sort(
    (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)
  );
}

export function buildRecentPlayedGameRecord(
  game: ChessGameState,
  playerColor: PieceColor,
  playedAtIso: string = new Date().toISOString()
): RecentPlayedGameRecord | null {
  if (game.winner === null || game.moves.length === 0) {
    return null;
  }

  const session = createAnalysisFromLocalGame(game);
  session.metadata.event = 'Онлайн-партия Chessium';
  session.metadata.sourceLabel = 'Онлайн-игра (/play)';
  session.headers.Event = 'Онлайн-партия Chessium';

  const pgn = exportAnalysisToPgn(session, {line: 'mainline'});
  if (!pgn.trim()) return null;

  const gameId = `${game.id}:${game.createdAt}`;
  const opponent = playerColor === 'w' ? game.black : game.white;
  const result: RatingGameResult =
    game.winner === 'draw' ? 'draw' : game.winner === playerColor ? 'win' : 'loss';

  return {
    id: gameId,
    gameId,
    pool: resolvePoolFromTimeControl(game.timeControl),
    playerColor,
    result,
    resultReason: game.resultReason ?? null,
    opponentId: opponent.id ?? null,
    opponentUsername: opponent.username || 'Соперник',
    opponentRating: typeof opponent.rating === 'number' ? opponent.rating : null,
    whiteUsername: game.white.username || 'Белые',
    blackUsername: game.black.username || 'Чёрные',
    whiteRating: typeof game.white.rating === 'number' ? game.white.rating : null,
    blackRating: typeof game.black.rating === 'number' ? game.black.rating : null,
    timeControl: `${game.timeControl.displayTime} (${game.timeControl.label})`,
    movesCount: game.moves.length,
    initialFen: game.initialFen ?? STANDARD_INITIAL_FEN,
    pgn,
    playedAt: playedAtIso,
  };
}

export function buildProfileRecentGameItems(
  ratingStore: RatingStoreState,
  recentReplays: readonly RecentPlayedGameRecord[],
  limit: number = 15,
  nowMs: number = Date.now()
): ProfileRecentGameViewItem[] {
  const validReplays = pruneExpiredRecentGames(recentReplays, nowMs);
  const replayByGameId = new Map<string, RecentPlayedGameRecord>();
  for (const r of validReplays) {
    replayByGameId.set(r.gameId, r);
  }

  const items: ProfileRecentGameViewItem[] = [];
  const seenGameIds = new Set<string>();

  const sortedHistory = [...ratingStore.history].sort(
    (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)
  );

  for (const entry of sortedHistory) {
    seenGameIds.add(entry.gameId);
    const withinWindow = isRecentGameWithinViewWindow(entry.playedAt, nowMs);
    const replay = withinWindow ? (replayByGameId.get(entry.gameId) ?? null) : null;
    const replayForOpening = replayByGameId.get(entry.gameId) ?? null;
    const detectedOpening = replayForOpening ? detectOpeningFromPgn(replayForOpening.pgn) : null;
    const replayStatus: RecentGameReplayStatus = !withinWindow
      ? 'expired'
      : replay
        ? 'available'
        : 'unavailable';

    items.push({
      id: entry.id,
      gameId: entry.gameId,
      pool: entry.pool,
      playedAt: entry.playedAt,
      result: entry.result,
      opponentUsername: entry.opponentUsername,
      opponentRating: entry.opponentRating,
      playerColor: replay?.playerColor ?? null,
      timeControl: replay?.timeControl ?? null,
      isRated: true,
      ratingBefore: entry.ratingBefore,
      ratingAfter: entry.ratingAfter,
      delta: entry.delta,
      replayStatus,
      replayRecord: replay,
      openingEco: detectedOpening?.eco ?? null,
      openingName: detectedOpening?.name ?? null,
    });
  }

  // Also include unrated online games played within the 5-day window
  for (const replay of validReplays) {
    if (seenGameIds.has(replay.gameId)) continue;
    const detectedOpening = detectOpeningFromPgn(replay.pgn);
    items.push({
      id: replay.id,
      gameId: replay.gameId,
      pool: replay.pool,
      playedAt: replay.playedAt,
      result: replay.result,
      opponentUsername: replay.opponentUsername,
      opponentRating: replay.opponentRating,
      playerColor: replay.playerColor,
      timeControl: replay.timeControl,
      isRated: false,
      ratingBefore: null,
      ratingAfter: null,
      delta: null,
      replayStatus: 'available',
      replayRecord: replay,
      openingEco: detectedOpening?.eco ?? null,
      openingName: detectedOpening?.name ?? null,
    });
  }

  return items
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt))
    .slice(0, Math.max(0, limit));
}

export function formatGameResultReasonLabel(reason: GameResultReason | null): string {
  switch (reason) {
    case 'checkmate':
      return 'Мат';
    case 'resignation':
      return 'Сдача';
    case 'timeout':
      return 'Время вышло';
    case 'agreement':
      return 'Ничья по соглашению';
    case 'stalemate':
      return 'Пат';
    case 'threefold_repetition':
      return 'Троекратное повторение';
    case 'insufficient_material':
    case 'timeout_insufficient_material':
      return 'Недостаточно материала';
    case 'fifty_move_rule':
      return 'Правило 50 ходов';
    default:
      return 'Партия завершена';
  }
}
