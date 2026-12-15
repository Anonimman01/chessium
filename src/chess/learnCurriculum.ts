import {LearnCategoryMeta, LearnLesson} from './learnTypes';

export const LEARN_CATEGORIES: readonly LearnCategoryMeta[] = [
  {
    id: 'basics',
    label: 'Основы',
    description: 'Базовые правила, рокировка, взятие на проходе и превращение пешек',
  },
  {
    id: 'tactics',
    label: 'Тактика',
    description: 'Вилки, связки, сквозные удары и тактические комбинации',
  },
  {
    id: 'openings',
    label: 'Дебюты',
    description: 'Дебютные схемы, развитие фигур и борьба за центр',
  },
  {
    id: 'endgame',
    label: 'Эндшпиль',
    description: 'Матовые конструкции, пешечные окончания и техника реализации',
  },
];

// All built-in hardcoded lessons removed: courses and lessons are managed in Chessium CRM.
export const LEARN_LESSONS: readonly LearnLesson[] = [];

export function getLearnCategoryLabel(category: string): string {
  return LEARN_CATEGORIES.find((c) => c.id === category)?.label ?? 'Обучение';
}
