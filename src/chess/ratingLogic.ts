import {
  CompletedRatedGameInput,
  LeaderboardEntryInput,
  LeaderboardRow,
  PlayerRatingProfile,
  RatingConfig,
  RatingGameResult,
  RatingHistoryEntry,
  RatingPeriodFilter,
  RatingPool,
  RatingStoreState,
} from './ratingTypes';

export const DEFAULT_RATING_CONFIG: RatingConfig = {
  initialRating: 1200,
  kFactor: 32,
};

export type ApplyRatingErrorReason =
  | 'incomplete_game'
  | 'unrated_game'
  | 'invalid_result'
  | 'missing_game_id'
  | 'missing_opponent'
  | 'invalid_opponent_rating'
  | 'duplicate_game';

export type ApplyRatedGameResult =
  | {ok: true; state: RatingStoreState; entry: RatingHistoryEntry}
  | {ok: false; reason: ApplyRatingErrorReason; error: string};

export function createEmptyRatingStore(): RatingStoreState {
  return {
    profiles: {},
    history: [],
    processedGameIds: [],
  };
}

export function createInitialRatingProfile(
  pool: RatingPool,
  config: RatingConfig = DEFAULT_RATING_CONFIG
): PlayerRatingProfile {
  return {
    pool,
    currentRating: config.initialRating,
    initialRating: config.initialRating,
    peakRating: config.initialRating,
    wins: 0,
    losses: 0,
    draws: 0,
    gamesPlayed: 0,
    currentWinStreak: 0,
    bestWinStreak: 0,
    lastUpdatedAt: null,
  };
}

export function resultToScore(result: RatingGameResult): 0 | 0.5 | 1 {
  switch (result) {
    case 'win':
      return 1;
    case 'draw':
      return 0.5;
    case 'loss':
      return 0;
  }
}

/**
 * Standard Elo expected score:
 * E = 1 / (1 + 10 ^ ((Rb - Ra) / 400))
 */
export function calculateExpectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

/**
 * Standard Elo delta rounded to nearest integer:
 * delta = round(K * (S - E))
 */
export function calculateEloDelta(
  ratingA: number,
  ratingB: number,
  score: 0 | 0.5 | 1,
  config: RatingConfig = DEFAULT_RATING_CONFIG
): number {
  const expected = calculateExpectedScore(ratingA, ratingB);
  return Math.round(config.kFactor * (score - expected));
}

export function calculateNewRating(
  ratingA: number,
  ratingB: number,
  result: RatingGameResult,
  config: RatingConfig = DEFAULT_RATING_CONFIG
): {expectedScore: number; delta: number; ratingAfter: number} {
  const expectedScore = calculateExpectedScore(ratingA, ratingB);
  const score = resultToScore(result);
  const delta = Math.round(config.kFactor * (score - expectedScore));
  return {
    expectedScore,
    delta,
    ratingAfter: ratingA + delta,
  };
}

export function validateRatedGameInput(
  input: CompletedRatedGameInput,
  processedGameIds: readonly string[]
): {ok: true} | {ok: false; reason: ApplyRatingErrorReason; error: string} {
  if (!input.gameId || !input.gameId.trim()) {
    return {
      ok: false,
      reason: 'missing_game_id',
      error: 'Отсутствует идентификатор партии',
    };
  }

  if (processedGameIds.includes(input.gameId)) {
    return {
      ok: false,
      reason: 'duplicate_game',
      error: 'Результат этой партии уже был учтён в рейтинге',
    };
  }

  if (input.isRated === false) {
    return {
      ok: false,
      reason: 'unrated_game',
      error: 'Партия не является рейтинговой',
    };
  }

  if (!input.isCompleted) {
    return {
      ok: false,
      reason: 'incomplete_game',
      error: 'Нельзя начислить рейтинг за незавершённую партию',
    };
  }

  if (input.result !== 'win' && input.result !== 'draw' && input.result !== 'loss') {
    return {
      ok: false,
      reason: 'invalid_result',
      error: 'Результат партии не определён',
    };
  }

  if (!input.opponentId || !input.opponentId.trim() || !input.opponentUsername || !input.opponentUsername.trim()) {
    return {
      ok: false,
      reason: 'missing_opponent',
      error: 'Невозможно однозначно идентифицировать соперника',
    };
  }

  if (
    typeof input.opponentRating !== 'number' ||
    !Number.isFinite(input.opponentRating) ||
    input.opponentRating <= 0
  ) {
    return {
      ok: false,
      reason: 'invalid_opponent_rating',
      error: 'Отсутствует достоверный рейтинг соперника',
    };
  }

  return {ok: true};
}

export function applyRatedGameResult(
  store: RatingStoreState,
  input: CompletedRatedGameInput,
  config: RatingConfig = DEFAULT_RATING_CONFIG
): ApplyRatedGameResult {
  const validation = validateRatedGameInput(input, store.processedGameIds);
  if (!validation.ok) {
    return validation;
  }

  const existingProfile =
    store.profiles[input.pool] ?? createInitialRatingProfile(input.pool, config);
  const ratingBefore = existingProfile.currentRating;
  const opponentRating = Math.round(input.opponentRating!);
  const result = input.result!;

  const {delta, ratingAfter} = calculateNewRating(
    ratingBefore,
    opponentRating,
    result,
    config
  );

  const isWin = result === 'win';
  const isDraw = result === 'draw';
  const isLoss = result === 'loss';

  const nextWinStreak = isWin ? existingProfile.currentWinStreak + 1 : 0;
  const nextBestWinStreak = Math.max(existingProfile.bestWinStreak, nextWinStreak);

  const updatedProfile: PlayerRatingProfile = {
    ...existingProfile,
    currentRating: ratingAfter,
    peakRating:
      existingProfile.gamesPlayed === 0
        ? Math.max(existingProfile.initialRating, ratingAfter)
        : Math.max(existingProfile.peakRating, ratingAfter),
    wins: existingProfile.wins + (isWin ? 1 : 0),
    draws: existingProfile.draws + (isDraw ? 1 : 0),
    losses: existingProfile.losses + (isLoss ? 1 : 0),
    gamesPlayed: existingProfile.gamesPlayed + 1,
    currentWinStreak: nextWinStreak,
    bestWinStreak: nextBestWinStreak,
    lastUpdatedAt: input.playedAt,
  };

  const entry: RatingHistoryEntry = Object.freeze({
    id: `rh-${input.gameId}`,
    gameId: input.gameId,
    pool: input.pool,
    playedAt: input.playedAt,
    ratingBefore,
    ratingAfter,
    delta,
    result,
    opponentId: input.opponentId!,
    opponentUsername: input.opponentUsername!,
    opponentRating,
  });

  return {
    ok: true,
    entry,
    state: {
      profiles: {
        ...store.profiles,
        [input.pool]: updatedProfile,
      },
      history: [...store.history, entry],
      processedGameIds: [...store.processedGameIds, input.gameId],
    },
  };
}

export function filterHistoryByPoolAndPeriod(
  history: readonly RatingHistoryEntry[],
  pool: RatingPool,
  period: RatingPeriodFilter,
  nowMs: number = Date.now()
): RatingHistoryEntry[] {
  const byPool = history.filter((item) => item.pool === pool);
  if (period === 'all') {
    return byPool;
  }

  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const windowMs = days * 24 * 60 * 60 * 1000;
  const threshold = nowMs - windowMs;

  return byPool.filter((item) => {
    const t = Date.parse(item.playedAt);
    return Number.isFinite(t) && t >= threshold;
  });
}

export function computePoolStatsSummary(
  profile: PlayerRatingProfile | undefined,
  filteredHistory: readonly RatingHistoryEntry[]
): {
  hasRating: boolean;
  currentRating: number | null;
  peakRating: number | null;
  periodDelta: number;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  winRate: number;
  currentWinStreak: number;
  bestWinStreak: number;
} {
  if (!profile || profile.gamesPlayed === 0) {
    return {
      hasRating: false,
      currentRating: null,
      peakRating: null,
      periodDelta: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      gamesPlayed: 0,
      winRate: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
    };
  }

  const periodDelta = filteredHistory.reduce((sum, entry) => sum + entry.delta, 0);
  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.wins / profile.gamesPlayed) * 100)
      : 0;

  return {
    hasRating: true,
    currentRating: profile.currentRating,
    peakRating: profile.peakRating,
    periodDelta,
    wins: profile.wins,
    losses: profile.losses,
    draws: profile.draws,
    gamesPlayed: profile.gamesPlayed,
    winRate,
    currentWinStreak: profile.currentWinStreak,
    bestWinStreak: profile.bestWinStreak,
  };
}

export function buildLeaderboardRows(
  entries: readonly LeaderboardEntryInput[],
  currentUserId: string | null = null,
  page: number = 1,
  pageSize: number = 10
): {rows: LeaderboardRow[]; totalCount: number; totalPages: number; currentPage: number} {
  const sorted = [...entries].sort((a, b) => {
    if (b.rating !== a.rating) return b.rating - a.rating;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.gamesPlayed - b.gamesPlayed;
  });

  const safePageSize = Math.max(1, pageSize);
  const totalCount = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
  const currentPage = Math.max(1, Math.min(totalPages, page));
  const offset = (currentPage - 1) * safePageSize;

  const rows: LeaderboardRow[] = sorted
    .slice(offset, offset + safePageSize)
    .map((entry, idx) => ({
      ...entry,
      rank: offset + idx + 1,
      winRate:
        entry.gamesPlayed > 0
          ? Math.round((entry.wins / entry.gamesPlayed) * 100)
          : 0,
      isCurrentUser: Boolean(currentUserId && entry.playerId === currentUserId),
    }));

  return {rows, totalCount, totalPages, currentPage};
}

export function buildLocalLeaderboardEntries(
  store: RatingStoreState,
  pool: RatingPool,
  currentUser: {id: string; username: string; avatarUrl?: string | null}
): LeaderboardEntryInput[] {
  const profile = store.profiles[pool];
  if (!profile || profile.gamesPlayed === 0) {
    return [];
  }

  return [
    {
      playerId: currentUser.id,
      username: currentUser.username,
      avatarUrl: currentUser.avatarUrl ?? null,
      rating: profile.currentRating,
      gamesPlayed: profile.gamesPlayed,
      wins: profile.wins,
      losses: profile.losses,
      draws: profile.draws,
    },
  ];
}
