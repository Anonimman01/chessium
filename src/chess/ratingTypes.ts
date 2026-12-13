export type RatingPool = 'bullet' | 'blitz' | 'rapid' | 'classical';

export type RatingGameResult = 'win' | 'draw' | 'loss';

export type RatingPeriodFilter = 'all' | '90d' | '30d' | '7d';

export interface RatingConfig {
  initialRating: number;
  kFactor: number;
}

export interface CompletedRatedGameInput {
  gameId: string;
  pool: RatingPool;
  isCompleted: boolean;
  isRated?: boolean;
  opponentId: string | null;
  opponentUsername: string | null;
  opponentRating: number | null;
  result: RatingGameResult | null;
  playedAt: string;
}

export interface RatingHistoryEntry {
  readonly id: string;
  readonly gameId: string;
  readonly pool: RatingPool;
  readonly playedAt: string;
  readonly ratingBefore: number;
  readonly ratingAfter: number;
  readonly delta: number;
  readonly result: RatingGameResult;
  readonly opponentId: string;
  readonly opponentUsername: string;
  readonly opponentRating: number;
}

export interface PlayerRatingProfile {
  pool: RatingPool;
  currentRating: number;
  initialRating: number;
  peakRating: number;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  currentWinStreak: number;
  bestWinStreak: number;
  lastUpdatedAt: string | null;
}

export interface RatingStoreState {
  profiles: Partial<Record<RatingPool, PlayerRatingProfile>>;
  history: RatingHistoryEntry[];
  processedGameIds: string[];
}

export interface LeaderboardEntryInput {
  playerId: string;
  username: string;
  avatarUrl?: string | null;
  rating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface LeaderboardRow extends LeaderboardEntryInput {
  rank: number;
  winRate: number;
  isCurrentUser: boolean;
}

export interface RatingPoolMeta {
  id: RatingPool;
  label: string;
  shortDesc: string;
}

export const RATING_POOLS: RatingPoolMeta[] = [
  {id: 'rapid', label: 'Rapid', shortDesc: 'Быстрые шахматы (10+0, 15+10)'},
  {id: 'blitz', label: 'Blitz', shortDesc: 'Блиц (3+0, 3+2, 5+0)'},
  {id: 'bullet', label: 'Bullet', shortDesc: 'Пуля (1+0, 2+1)'},
  {id: 'classical', label: 'Classical', shortDesc: 'Классика (30+0 и выше)'},
];

export const RATING_PERIOD_OPTIONS: Array<{id: RatingPeriodFilter; label: string}> = [
  {id: '7d', label: '7 дней'},
  {id: '30d', label: '30 дней'},
  {id: '90d', label: '90 дней'},
  {id: 'all', label: 'Все время'},
];

export function getRatingPoolLabel(pool: RatingPool): string {
  return RATING_POOLS.find((p) => p.id === pool)?.label ?? pool;
}
