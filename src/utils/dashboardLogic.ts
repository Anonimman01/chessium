export type NavKey =
  | 'home'
  | 'play'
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
  avatarUrl: string;
  isCrown?: boolean;
  isOnline: boolean;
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

export const ONLINE_PLAYERS: OnlinePlayer[] = [
  {
    id: 'chessmaster',
    name: 'ChessMaster',
    avatarUrl: 'knight-emblem',
    isCrown: true,
    isOnline: true,
  },
  {
    id: 'knightrider',
    name: 'KnightRider',
    avatarUrl: '/assets/chessium/avatar-knightrider.png',
    isOnline: true,
  },
  {
    id: 'matein1',
    name: 'MateIn1',
    avatarUrl: 'knight-emblem',
    isOnline: true,
  },
  {
    id: 'rookmaster',
    name: 'RookMaster',
    avatarUrl: '/assets/chessium/avatar-rookmaster.png',
    isOnline: true,
  },
  {
    id: 'queendream',
    name: 'QueenDream',
    avatarUrl: '/assets/chessium/avatar-queendream.png',
    isOnline: true,
  },
];

export const RECENT_GAMES: RecentGame[] = [
  {
    id: 'g1',
    whiteName: 'ChessPlayer',
    whiteAvatarUrl: 'knight-emblem',
    blackName: 'KnightRider',
    blackAvatarUrl: '/assets/chessium/avatar-knightrider.png',
    score: '1 - 0',
    outcome: 'win',
    timeAgo: 'Демо-партия',
    pgn: `[Event "Демо-партия Chessium"]
[Site "Chessium"]
[Date "2026.12.11"]
[White "ChessPlayer"]
[Black "KnightRider"]
[Result "1-0"]
[TimeControl "180+0"]

1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0`,
  },
  {
    id: 'g2',
    whiteName: 'MateIn1',
    whiteAvatarUrl: 'knight-emblem',
    blackName: 'ChessPlayer',
    blackAvatarUrl: 'knight-emblem',
    score: '0 - 1',
    outcome: 'loss',
    timeAgo: 'Демо-партия',
    pgn: `[Event "Демо-партия Chessium"]
[Site "Chessium"]
[Date "2026.12.11"]
[White "MateIn1"]
[Black "ChessPlayer"]
[Result "0-1"]
[TimeControl "300+0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`,
  },
  {
    id: 'g3',
    whiteName: 'ChessPlayer',
    whiteAvatarUrl: 'knight-emblem',
    blackName: 'QueenDream',
    blackAvatarUrl: '/assets/chessium/avatar-queendream.png',
    score: '½ - ½',
    outcome: 'draw',
    timeAgo: 'Демо-партия',
    pgn: `[Event "Демо-партия Chessium"]
[Site "Chessium"]
[Date "2026.12.11"]
[White "ChessPlayer"]
[Black "QueenDream"]
[Result "1/2-1/2"]
[TimeControl "600+0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O Nxe4 5. d4 Nd6 6. Bxc6 dxc6 7. dxe5 Nf5 8. Qxd8+ Kxd8 1/2-1/2`,
  },
];

export const RATING_CURVE: RatingPoint[] = [
  {x: 0, y: 78, value: 1212},
  {x: 16, y: 74, value: 1219},
  {x: 34, y: 58, value: 1244},
  {x: 49, y: 63, value: 1236},
  {x: 68, y: 40, value: 1265},
  {x: 84, y: 40, value: 1266},
  {x: 100, y: 20, value: 1287},
];

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 0,
    titleTop: 'Локальные партии',
    titleBrand: 'Chessium',
    titleSuffix: '',
    subtitle: 'Играйте за одной доской с часами, историей ходов и автосохранением.',
    primaryLabel: 'Начать игру',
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
    secondaryLabel: 'Быстрая партия',
    secondaryTarget: 'play',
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
