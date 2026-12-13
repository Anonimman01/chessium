import {TimeControlConfig} from './types';

export type TournamentFormat =
  | 'round_robin'
  | 'single_elimination'
  | 'arena'
  | 'swiss';

export type SupportedTournamentFormat = 'round_robin' | 'single_elimination';

export type TournamentStatus =
  | 'upcoming'
  | 'registration'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type TournamentMatchResult = 'white_win' | 'black_win' | 'draw' | 'bye';

export type TournamentFilterStatus =
  | 'all'
  | 'registration'
  | 'upcoming'
  | 'in_progress'
  | 'completed'
  | 'mine';

export type TournamentFilterFormat = 'all' | TournamentFormat;

export interface TournamentParticipant {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  joinedAt: string;
  seed: number;
}

export interface TournamentMatch {
  id: string;
  roundNumber: number;
  matchIndex: number;
  whiteId: string | null;
  blackId: string | null;
  isBye: boolean;
  result: TournamentMatchResult | null;
  winnerId: string | null;
  pgn: string | null;
  playedAt: string | null;
  nextMatchId: string | null;
  nextMatchSlot: 'white' | 'black' | null;
}

export interface TournamentRound {
  roundNumber: number;
  name: string;
  matches: TournamentMatch[];
}

export interface TournamentStandingRow {
  rank: number;
  participantId: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  gamesPlayed: number;
}

export interface TournamentResult {
  championId: string | null;
  championName: string | null;
  completedAt: string;
}

export interface Tournament {
  id: string;
  name: string;
  description: string;
  format: TournamentFormat;
  timeControl: TimeControlConfig;
  maxParticipants: number;
  allowRegistration: boolean;
  participants: TournamentParticipant[];
  status: TournamentStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  createdBy: string;
  rounds: TournamentRound[];
  standings: TournamentStandingRow[];
  result: TournamentResult | null;
  isLocal: boolean;
}

export interface CreateTournamentInput {
  name: string;
  description: string;
  format: TournamentFormat;
  timeControlId: string;
  maxParticipants: number;
  allowRegistration: boolean;
}

export interface TournamentValidationErrors {
  name?: string;
  description?: string;
  format?: string;
  timeControlId?: string;
  maxParticipants?: string;
}

export const TOURNAMENT_CONSTRAINTS = {
  nameMin: 3,
  nameMax: 48,
  descriptionMax: 240,
  minParticipants: 2,
  maxParticipants: 32,
} as const;

export const TOURNAMENT_TIME_CONTROLS: readonly TimeControlConfig[] = [
  {id: '1+0', category: 'bullet', initialSeconds: 60, incrementSeconds: 0, displayTime: '1+0', label: 'Bullet'},
  {id: '3+0', category: 'blitz', initialSeconds: 180, incrementSeconds: 0, displayTime: '3+0', label: 'Blitz'},
  {id: '3+2', category: 'blitz', initialSeconds: 180, incrementSeconds: 2, displayTime: '3+2', label: 'Blitz'},
  {id: '5+0', category: 'blitz', initialSeconds: 300, incrementSeconds: 0, displayTime: '5+0', label: 'Blitz'},
  {id: '5+3', category: 'blitz', initialSeconds: 300, incrementSeconds: 3, displayTime: '5+3', label: 'Blitz'},
  {id: '10+0', category: 'rapid', initialSeconds: 600, incrementSeconds: 0, displayTime: '10+0', label: 'Rapid'},
  {id: '10+5', category: 'rapid', initialSeconds: 600, incrementSeconds: 5, displayTime: '10+5', label: 'Rapid'},
  {id: '15+10', category: 'rapid', initialSeconds: 900, incrementSeconds: 10, displayTime: '15+10', label: 'Rapid'},
];

export interface TournamentFormatMeta {
  id: TournamentFormat;
  label: string;
  shortDesc: string;
  supportedLocally: boolean;
}

export const TOURNAMENT_FORMAT_META: readonly TournamentFormatMeta[] = [
  {
    id: 'round_robin',
    label: 'Round Robin',
    shortDesc: 'Круговая система — каждый участник играет с каждым один раз.',
    supportedLocally: true,
  },
  {
    id: 'single_elimination',
    label: 'Single Elimination',
    shortDesc: 'Олимпийская система на выбывание с автоматическим учётом BYE.',
    supportedLocally: true,
  },
  {
    id: 'swiss',
    label: 'Swiss',
    shortDesc: 'Швейцарская система (доступна после подключения сервера).',
    supportedLocally: false,
  },
  {
    id: 'arena',
    label: 'Arena',
    shortDesc: 'Турнир-арена с непрерывными парингами (доступен с онлайн-сервером).',
    supportedLocally: false,
  },
];

export interface TournamentStatusMeta {
  id: TournamentStatus;
  label: string;
  badgeVariant: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'premium';
}

export const TOURNAMENT_STATUS_META: Record<TournamentStatus, TournamentStatusMeta> = {
  upcoming: {id: 'upcoming', label: 'Ожидается', badgeVariant: 'info'},
  registration: {id: 'registration', label: 'Регистрация', badgeVariant: 'success'},
  in_progress: {id: 'in_progress', label: 'Идёт', badgeVariant: 'premium'},
  completed: {id: 'completed', label: 'Завершён', badgeVariant: 'default'},
  cancelled: {id: 'cancelled', label: 'Отменён', badgeVariant: 'danger'},
};

export function getTournamentFormatMeta(format: TournamentFormat): TournamentFormatMeta {
  return (
    TOURNAMENT_FORMAT_META.find((item) => item.id === format) ??
    TOURNAMENT_FORMAT_META[0]
  );
}

export function getTournamentTimeControl(id: string): TimeControlConfig | undefined {
  return TOURNAMENT_TIME_CONTROLS.find((tc) => tc.id === id);
}
