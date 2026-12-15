import {BoardOrientation} from './boardHelpers';

export type LearnCategoryId = 'basics' | 'tactics' | 'openings' | 'endgame';

export interface LearnCategoryMeta {
  id: LearnCategoryId;
  label: string;
  description: string;
}

export interface LearnHintArrow {
  from: string;
  to: string;
  color?: string;
}

export interface LearnStep {
  id: string;
  fen: string;
  instruction: string;
  hintText: string;
  hintArrows?: LearnHintArrow[];
  expectedMoves: string[];
  opponentReplySan?: string;
  successNote: string;
}

export interface LearnLesson {
  id: string;
  category: LearnCategoryId;
  title: string;
  summary: string;
  orientation: BoardOrientation;
  steps: LearnStep[];
}

export interface LearnCourseRecord {
  id: string;
  title: string;
  description: string;
  category: LearnCategoryId;
  levelLabel: string;
  isPublished: boolean;
  lessons: LearnLesson[];
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearnStepInput {
  id?: string;
  fen: string;
  instruction: string;
  hintText?: string;
  hintArrows?: LearnHintArrow[];
  expectedMoves: string[];
  opponentReplySan?: string;
  successNote?: string;
}

export interface LearnLessonInput {
  id?: string;
  category: LearnCategoryId;
  title: string;
  summary: string;
  orientation: BoardOrientation;
  steps: LearnStepInput[];
}

export interface LearnCourseInput {
  id?: string;
  title: string;
  description: string;
  category: LearnCategoryId;
  levelLabel?: string;
  isPublished?: boolean;
  createdBy?: string | null;
}

export interface LearnProgressState {
  completedLessonIds: string[];
  lastOpenedLessonId: string | null;
  lastOpenedCourseId?: string | null;
}
