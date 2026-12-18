export type NavKey =
  | 'home'
  | 'play'
  | 'learn'
  | 'puzzles'
  | 'tournaments'
  | 'rating'
  | 'analysis'
  | 'friends'
  | 'messages'
  | 'settings'
  | 'logout';

export const NAV_PATH_MAP: Record<Exclude<NavKey, 'logout'>, string> = {
  home: '/',
  play: '/play',
  learn: '/learn',
  puzzles: '/puzzles',
  tournaments: '/tournaments',
  rating: '/rating',
  analysis: '/analysis',
  friends: '/friends',
  messages: '/messages',
  settings: '/settings',
};

export type TimeControlId = 'bullet' | 'blitz' | 'rapid' | 'classical';

export interface TimeControlOption {
  id: TimeControlId;
  time: string;
  label: string;
}

export interface OnlinePlayer {
  id: string;
  name: string;
  username?: string;
  avatarUrl: string;
  isCrown?: boolean;
  isOnline: boolean;
  activity?: 'online' | 'in_game';
}

export interface RecentGame {
  id: string;
  whiteName: string;
  whiteAvatarUrl: string;
  blackName: string;
  blackAvatarUrl: string;
  score: string;
  outcome: 'win' | 'loss' | 'draw';
  timeAgo: string;
  pgn: string;
}

export interface RatingPoint {
  x: number;
  y: number;
  value: number;
}

export type HeroActionTarget = 'play' | 'puzzles' | 'analysis';

export interface HeroSlide {
  id: number;
  titleTop: string;
  titleBrand: string;
  titleSuffix: string;
  subtitle: string;
  primaryLabel: string;
  primaryTarget: HeroActionTarget;
  secondaryLabel: string;
  secondaryTarget: HeroActionTarget;
}

export const TIME_CONTROLS: TimeControlOption[] = [
  {id: 'bullet', time: '1+0', label: 'Bullet'},
  {id: 'blitz', time: '3+0', label: 'Blitz'},
  {id: 'rapid', time: '10+0', label: 'Rapid'},
  {id: 'classical', time: '15+10', label: 'Classical'},
];

export const ONLINE_PLAYERS: OnlinePlayer[] = [];

export const RECENT_GAMES: RecentGame[] = [];

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 0,
    titleTop: 'Играйте в шахматы',
    titleBrand: 'Chessium',
    titleSuffix: '',
    subtitle: 'Онлайн-матчи с рейтингом и историей ходов появятся после подключения игрового сервера.',
    primaryLabel: 'К разделу игры',
    primaryTarget: 'play',
    secondaryLabel: 'Задачи',
    secondaryTarget: 'puzzles',
  },
  {
    id: 1,
    titleTop: 'Тренируйте тактику',
    titleBrand: 'Chessium',
    titleSuffix: '',
    subtitle: 'Решайте комбинации и матовые атаки с подсказками и статистикой.',
    primaryLabel: 'Решать задачи',
    primaryTarget: 'puzzles',
    secondaryLabel: 'Анализ',
    secondaryTarget: 'analysis',
  },
  {
    id: 2,
    titleTop: 'Разбирайте партии',
    titleBrand: 'Chessium',
    titleSuffix: '',
    subtitle: 'Импорт и экспорт PGN, дерево вариантов и настройка любой позиции.',
    primaryLabel: 'Открыть анализ',
    primaryTarget: 'analysis',
    secondaryLabel: 'Задачи',
    secondaryTarget: 'puzzles',
  },
];

export function filterOnlinePlayers(players: OnlinePlayer[], query: string): OnlinePlayer[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return players;
  }
  return players.filter((player) => player.name.toLowerCase().includes(normalized));
}

export function formatParticipantCount(count: number): string {
  return count.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function toggleTournamentParticipation(
  joined: boolean,
  baseCount: number
): {joined: boolean; count: number} {
  if (joined) {
    return {joined: false, count: baseCount};
  }
  return {joined: true, count: baseCount + 1};
}

export function nextHeroSlide(currentIndex: number, totalSlides: number): number {
  if (totalSlides <= 0) return 0;
  return (currentIndex + 1) % totalSlides;
}
