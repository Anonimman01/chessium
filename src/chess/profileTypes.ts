import {RatingPool} from './ratingTypes';

export interface ProfileAvatarOption {
  id: string;
  label: string;
  src: string;
}

export const PROFILE_AVATAR_OPTIONS: readonly ProfileAvatarOption[] = [
  {id: 'player', label: 'Классика', src: '/assets/chessium/avatar-player.png'},
  {id: 'knight', label: 'Конь', src: '/assets/chessium/avatar-knight.png'},
  {id: 'knightrider', label: 'Всадник', src: '/assets/chessium/avatar-knightrider.png'},
  {id: 'queendream', label: 'Ферзь', src: '/assets/chessium/avatar-queendream.png'},
  {id: 'rookmaster', label: 'Ладья', src: '/assets/chessium/avatar-rookmaster.png'},
  {id: 'emblem', label: 'Эмблема', src: 'knight-emblem'},
];

export const PROFILE_CONSTRAINTS = {
  displayNameMin: 2,
  displayNameMax: 32,
  usernameMin: 3,
  usernameMax: 20,
  bioMax: 180,
} as const;

export interface PlayerProfile {
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
  /** Real registration ISO date when accounts are connected; null in local MVP. */
  registeredAt: string | null;
  updatedAt: string | null;
}

export interface ProfileUpdateInput {
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
}

export interface ProfileValidationErrors {
  displayName?: string;
  username?: string;
  bio?: string;
  avatarUrl?: string;
}

export interface ProfileRatingPoolOverview {
  pool: RatingPool;
  label: string;
  shortDesc: string;
  hasRating: boolean;
  currentRating: number | null;
  peakRating: number | null;
  totalDelta: number;
  gamesPlayed: number;
}

export type ProfileStatsScope = 'all' | RatingPool;

export interface ProfileRatedStatsSummary {
  scope: ProfileStatsScope;
  hasGames: boolean;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  currentWinStreak: number;
  bestWinStreak: number;
}
