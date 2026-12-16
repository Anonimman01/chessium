import {MoveClassification} from '../../chess';

export interface MoveClassificationMeta {
  key: MoveClassification;
  label: string;
  shortLabel: string;
  symbol: string;
  badgeBg: string;
  badgeText: string;
  textClass: string;
  cardBorderClass: string;
  cardBgClass: string;
  dotColor: string;
}

export const MOVE_CLASSIFICATION_META: Record<
  MoveClassification,
  MoveClassificationMeta
> = {
  great: {
    key: 'great',
    label: 'Отличный ход',
    shortLabel: 'Отличный',
    symbol: '!',
    badgeBg: '#4d9ae6',
    badgeText: '#0C0D10',
    textClass: 'text-[#70b8ff]',
    cardBorderClass: 'border-[#4d9ae6]/40',
    cardBgClass: 'bg-[#121e2b]/90',
    dotColor: '#4d9ae6',
  },
  best: {
    key: 'best',
    label: 'Лучший ход',
    shortLabel: 'Лучший',
    symbol: '★',
    badgeBg: '#66B85A',
    badgeText: '#0C0D10',
    textClass: 'text-accent-text',
    cardBorderClass: 'border-[#66B85A]/35',
    cardBgClass: 'bg-[#172316]/90',
    dotColor: '#66B85A',
  },
  good: {
    key: 'good',
    label: 'Хороший ход',
    shortLabel: 'Хороший',
    symbol: '✓',
    badgeBg: '#4aa876',
    badgeText: '#0C0D10',
    textClass: 'text-success-text',
    cardBorderClass: 'border-[#269968]/35',
    cardBgClass: 'bg-[#13231C]/90',
    dotColor: '#56CF93',
  },
  book: {
    key: 'book',
    label: 'Теоретический ход',
    shortLabel: 'Теоретический',
    symbol: '📖',
    badgeBg: '#a88964',
    badgeText: '#14110e',
    textClass: 'text-[#d4b083]',
    cardBorderClass: 'border-[#a88964]/40',
    cardBgClass: 'bg-[#211b15]/90',
    dotColor: '#a88964',
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Неточность',
    shortLabel: 'Неточность',
    symbol: '?!',
    badgeBg: '#d8b454',
    badgeText: '#0C0D10',
    textClass: 'text-gold',
    cardBorderClass: 'border-[#d8b454]/35',
    cardBgClass: 'bg-[#241f12]/90',
    dotColor: '#d8b454',
  },
  mistake: {
    key: 'mistake',
    label: 'Ошибка',
    shortLabel: 'Ошибка',
    symbol: '?',
    badgeBg: '#e59454',
    badgeText: '#0C0D10',
    textClass: 'text-[#e59454]',
    cardBorderClass: 'border-[#e59454]/35',
    cardBgClass: 'bg-[#261a12]/90',
    dotColor: '#e59454',
  },
  miss: {
    key: 'miss',
    label: 'Упущенный шанс',
    shortLabel: 'Упущ. шанс',
    symbol: '×',
    badgeBg: '#e06c75',
    badgeText: '#0C0D10',
    textClass: 'text-[#ef8e96]',
    cardBorderClass: 'border-[#e06c75]/40',
    cardBgClass: 'bg-[#261618]/90',
    dotColor: '#e06c75',
  },
  blunder: {
    key: 'blunder',
    label: 'Зевок',
    shortLabel: 'Зевок',
    symbol: '??',
    badgeBg: '#d45757',
    badgeText: '#ffffff',
    textClass: 'text-[#f08b8b]',
    cardBorderClass: 'border-[#d45757]/40',
    cardBgClass: 'bg-[#271416]/90',
    dotColor: '#d45757',
  },
};
