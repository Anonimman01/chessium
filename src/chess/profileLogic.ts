import {
  PROFILE_AVATAR_OPTIONS,
  PROFILE_CONSTRAINTS,
  PlayerProfile,
  ProfileRatedStatsSummary,
  ProfileRatingPoolOverview,
  ProfileStatsScope,
  ProfileUpdateInput,
  ProfileValidationErrors,
} from './profileTypes';
import {computePoolStatsSummary, filterHistoryByPoolAndPeriod} from './ratingLogic';
import {
  RATING_POOLS,
  RatingHistoryEntry,
  RatingStoreState,
} from './ratingTypes';

const USERNAME_PATTERN = /^[a-zA-Z0-9_-]+$/;
const ALLOWED_AVATAR_SET: ReadonlySet<string> = new Set(
  PROFILE_AVATAR_OPTIONS.map((item) => item.src)
);

export const DEFAULT_AVATAR_URL = PROFILE_AVATAR_OPTIONS[0].src;

export function createDefaultProfile(): PlayerProfile {
  return {
    displayName: 'ChessPlayer',
    username: 'chessplayer',
    bio: '',
    avatarUrl: DEFAULT_AVATAR_URL,
    registeredAt: null,
    updatedAt: null,
  };
}

export function isAllowedAvatarUrl(url: string): boolean {
  return ALLOWED_AVATAR_SET.has(url);
}

export function validateProfileUpdate(input: ProfileUpdateInput): {
  ok: true;
  normalized: ProfileUpdateInput;
} | {
  ok: false;
  errors: ProfileValidationErrors;
} {
  const errors: ProfileValidationErrors = {};
  const displayName = input.displayName.trim();
  const username = input.username.trim().replace(/^@+/, '');
  const bio = input.bio.trim();
  const avatarUrl = input.avatarUrl.trim();

  if (!displayName) {
    errors.displayName = 'Введите отображаемое имя';
  } else if (displayName.length < PROFILE_CONSTRAINTS.displayNameMin) {
    errors.displayName = `Минимум ${PROFILE_CONSTRAINTS.displayNameMin} символа`;
  } else if (displayName.length > PROFILE_CONSTRAINTS.displayNameMax) {
    errors.displayName = `Максимум ${PROFILE_CONSTRAINTS.displayNameMax} символа`;
  }

  if (!username) {
    errors.username = 'Введите username';
  } else if (username.length < PROFILE_CONSTRAINTS.usernameMin) {
    errors.username = `Минимум ${PROFILE_CONSTRAINTS.usernameMin} символа`;
  } else if (username.length > PROFILE_CONSTRAINTS.usernameMax) {
    errors.username = `Максимум ${PROFILE_CONSTRAINTS.usernameMax} символов`;
  } else if (!USERNAME_PATTERN.test(username)) {
    errors.username = 'Допустимы только латинские буквы, цифры, _ и -';
  }

  if (bio.length > PROFILE_CONSTRAINTS.bioMax) {
    errors.bio = `Максимум ${PROFILE_CONSTRAINTS.bioMax} символов`;
  }

  if (!isAllowedAvatarUrl(avatarUrl)) {
    errors.avatarUrl = 'Выберите аватар из доступного списка Chessium';
  }

  if (Object.keys(errors).length > 0) {
    return {ok: false, errors};
  }

  return {
    ok: true,
    normalized: {
      displayName,
      username,
      bio,
      avatarUrl,
    },
  };
}

export function applyProfileUpdate(
  current: PlayerProfile,
  input: ProfileUpdateInput,
  nowMs: number = Date.now()
):
  | {ok: true; profile: PlayerProfile}
  | {ok: false; errors: ProfileValidationErrors} {
  const validation = validateProfileUpdate(input);
  if (!validation.ok) {
    return validation;
  }

  return {
    ok: true,
    profile: {
      ...current,
      ...validation.normalized,
      updatedAt: new Date(nowMs).toISOString(),
    },
  };
}

/**
 * Reuses Stage 5.3 ratingLogic directly — zero Elo calculation duplication.
 */
export function buildProfileRatingOverview(
  ratingStore: RatingStoreState
): ProfileRatingPoolOverview[] {
  return RATING_POOLS.map((meta) => {
    const profile = ratingStore.profiles[meta.id];
    const poolHistory = filterHistoryByPoolAndPeriod(
      ratingStore.history,
      meta.id,
      'all'
    );
    const summary = computePoolStatsSummary(profile, poolHistory);

    return {
      pool: meta.id,
      label: meta.label,
      shortDesc: meta.shortDesc,
      hasRating: summary.hasRating,
      currentRating: summary.currentRating,
      peakRating: summary.peakRating,
      totalDelta: summary.periodDelta,
      gamesPlayed: summary.gamesPlayed,
    };
  });
}

function computeWinStreaksFromHistory(
  history: readonly RatingHistoryEntry[]
): {currentWinStreak: number; bestWinStreak: number} {
  if (history.length === 0) {
    return {currentWinStreak: 0, bestWinStreak: 0};
  }

  const ordered = [...history].sort(
    (a, b) => Date.parse(a.playedAt) - Date.parse(b.playedAt)
  );

  let current = 0;
  let best = 0;
  for (const entry of ordered) {
    if (entry.result === 'win') {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }

  return {currentWinStreak: current, bestWinStreak: best};
}

export function buildProfileStatsSummary(
  ratingStore: RatingStoreState,
  scope: ProfileStatsScope
): ProfileRatedStatsSummary {
  if (scope !== 'all') {
    const poolProfile = ratingStore.profiles[scope];
    const poolHistory = filterHistoryByPoolAndPeriod(
      ratingStore.history,
      scope,
      'all'
    );
    const summary = computePoolStatsSummary(poolProfile, poolHistory);
    return {
      scope,
      hasGames: summary.gamesPlayed > 0,
      gamesPlayed: summary.gamesPlayed,
      wins: summary.wins,
      losses: summary.losses,
      draws: summary.draws,
      winRate: summary.winRate,
      currentWinStreak: summary.currentWinStreak,
      bestWinStreak: summary.bestWinStreak,
    };
  }

  let wins = 0;
  let losses = 0;
  let draws = 0;
  let gamesPlayed = 0;

  for (const meta of RATING_POOLS) {
    const p = ratingStore.profiles[meta.id];
    if (!p) continue;
    wins += p.wins;
    losses += p.losses;
    draws += p.draws;
    gamesPlayed += p.gamesPlayed;
  }

  const winRate =
    gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0;
  const streaks = computeWinStreaksFromHistory(ratingStore.history);

  return {
    scope: 'all',
    hasGames: gamesPlayed > 0,
    gamesPlayed,
    wins,
    losses,
    draws,
    winRate,
    currentWinStreak: streaks.currentWinStreak,
    bestWinStreak: streaks.bestWinStreak,
  };
}

export function getRecentRatedGames(
  ratingStore: RatingStoreState,
  limit: number = 10
): RatingHistoryEntry[] {
  if (ratingStore.history.length === 0 || limit <= 0) {
    return [];
  }

  return [...ratingStore.history]
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt))
    .slice(0, limit);
}
