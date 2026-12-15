import {buildProfileRatingOverview, buildProfileStatsSummary} from './profileLogic';
import {PuzzleStats} from './puzzleTypes';
import {RatingStoreState} from './ratingTypes';

export type AchievementCategory = 'games' | 'puzzles' | 'rating';
export type AchievementTier = 'bronze' | 'silver' | 'gold';

export interface PlayerAchievement {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  current: number;
  target: number;
  progressPct: number;
  unlocked: boolean;
}

export interface AchievementsSummary {
  items: PlayerAchievement[];
  unlockedCount: number;
  totalCount: number;
  completionPct: number;
}

function buildAchievementItem(params: {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  current: number;
  target: number;
}): PlayerAchievement {
  const safeTarget = Math.max(1, params.target);
  const clampedCurrent = Math.max(0, Math.min(safeTarget, Math.floor(params.current)));
  const unlocked = params.current >= safeTarget;
  const progressPct = unlocked
    ? 100
    : Math.min(99, Math.round((clampedCurrent / safeTarget) * 100));

  return {
    id: params.id,
    title: params.title,
    description: params.description,
    category: params.category,
    tier: params.tier,
    current: clampedCurrent,
    target: safeTarget,
    progressPct,
    unlocked,
  };
}

export function computePlayerAchievements(
  ratingStore: RatingStoreState,
  puzzleStats: PuzzleStats
): AchievementsSummary {
  const stats = buildProfileStatsSummary(ratingStore, 'all');
  const ratings = buildProfileRatingOverview(ratingStore);

  let highestElo = 0;
  for (const pool of ratings) {
    if (!pool.hasRating) continue;
    const best = Math.max(pool.peakRating ?? 0, pool.currentRating ?? 0);
    if (best > highestElo) {
      highestElo = best;
    }
  }

  const items: PlayerAchievement[] = [
    buildAchievementItem({
      id: 'first-win',
      title: 'Первая победа',
      description: 'Выиграйте свою первую рейтинговую партию',
      category: 'games',
      tier: 'bronze',
      current: stats.wins,
      target: 1,
    }),
    buildAchievementItem({
      id: 'win-streak-3',
      title: 'Серия из 3 побед',
      description: 'Одержите 3 победы подряд в рейтинговых партиях',
      category: 'games',
      tier: 'silver',
      current: stats.bestWinStreak,
      target: 3,
    }),
    buildAchievementItem({
      id: 'games-10',
      title: 'Активный участник',
      description: 'Сыграйте 10 рейтинговых партий',
      category: 'games',
      tier: 'silver',
      current: stats.gamesPlayed,
      target: 10,
    }),
    buildAchievementItem({
      id: 'win-streak-5',
      title: 'Непобедимая серия',
      description: 'Выиграйте 5 партий подряд без поражений',
      category: 'games',
      tier: 'gold',
      current: stats.bestWinStreak,
      target: 5,
    }),
    buildAchievementItem({
      id: 'puzzles-10',
      title: 'Тактический старт',
      description: 'Решите 10 шахматных задач',
      category: 'puzzles',
      tier: 'bronze',
      current: puzzleStats.totalSolved,
      target: 10,
    }),
    buildAchievementItem({
      id: 'puzzle-streak-5',
      title: 'Острый взгляд',
      description: 'Решите 5 задач подряд с первой попытки',
      category: 'puzzles',
      tier: 'silver',
      current: puzzleStats.bestStreak,
      target: 5,
    }),
    buildAchievementItem({
      id: 'puzzles-50',
      title: 'Мастер тактики',
      description: 'Решите 50 шахматных задач',
      category: 'puzzles',
      tier: 'gold',
      current: puzzleStats.totalSolved,
      target: 50,
    }),
    buildAchievementItem({
      id: 'elo-1300',
      title: 'Рубеж 1300 Elo',
      description: 'Достигните рейтинга 1300 Elo в любом контроле',
      category: 'rating',
      tier: 'silver',
      current: highestElo,
      target: 1300,
    }),
    buildAchievementItem({
      id: 'elo-1500',
      title: 'Кандидат 1500 Elo',
      description: 'Достигните рейтинга 1500 Elo в любом контроле',
      category: 'rating',
      tier: 'gold',
      current: highestElo,
      target: 1500,
    }),
  ];

  // Sort unlocked first, then highest progress
  items.sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    if (a.progressPct !== b.progressPct) return b.progressPct - a.progressPct;
    return 0;
  });

  const unlockedCount = items.filter((item) => item.unlocked).length;
  const totalCount = items.length;
  const completionPct =
    totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  return {
    items,
    unlockedCount,
    totalCount,
    completionPct,
  };
}
