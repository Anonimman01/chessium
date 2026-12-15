import {BoardOrientation} from './boardHelpers';
import {MoveRecord, PieceColor, PromotionPieceType} from './types';

export type PuzzleCategory =
  | 'all'
  | 'tactics'
  | 'mate1'
  | 'mate2'
  | 'mate3'
  | 'fork'
  | 'pin'
  | 'discovered_attack'
  | 'defense'
  | 'endgame';

export type PuzzleTopicCategory = Exclude<PuzzleCategory, 'all'>;

export type PuzzleDifficulty =
  | 'beginner'
  | 'easy'
  | 'medium'
  | 'hard'
  | 'expert';

export type PuzzleHintLevel = 0 | 1 | 2 | 3;

export type PuzzleStatus =
  | 'solving'
  | 'waiting_opponent'
  | 'incorrect'
  | 'solved'
  | 'revealed'
  | 'failed';

export type PuzzleOutcome = 'solved' | 'failed' | 'revealed';

export interface PuzzleHints {
  /** Level 1: tactical pattern or goal */
  theme: string;
  /** Level 2: key piece or direction */
  piece: string;
  /** Level 3: optional custom override; otherwise derived from solution step */
  moveNote?: string;
}

export interface PuzzleDefinition {
  id: string;
  title: string;
  description: string;
  fen: string;
  sideToMove: PieceColor;
  /** Exact SAN solution sequence starting with the player's move (indices 0, 2, 4... are player; 1, 3... are opponent replies) */
  solutionMoves: string[];
  /** Optional alternative winning SAN moves indexed by ply (0-based) */
  alternativeMoves?: Record<number, string[]>;
  rating: number;
  category: PuzzleTopicCategory;
  difficulty: PuzzleDifficulty;
  themes: string[];
  hints: PuzzleHints;
}

export interface PuzzleStepMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  from: string;
  to: string;
  promotion?: PromotionPieceType;
  fenBefore: string;
  fenAfter: string;
  isCheck: boolean;
  isCheckmate: boolean;
}

export interface PuzzleValidationResult {
  puzzleId: string;
  valid: boolean;
  error?: string;
  steps?: PuzzleStepMove[];
}

export interface PuzzleFeedback {
  tone: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message: string;
  attemptedSan?: string;
}

export interface PuzzleSessionState {
  puzzle: PuzzleDefinition;
  /** Validated solution step sequence with exact FEN snapshots */
  solutionSteps: PuzzleStepMove[];
  /** Current board orientation (defaults to solving side) */
  orientation: BoardOrientation;
  /** Current displayed FEN */
  fen: string;
  /** Current index inside solutionSteps (number of plies completed in the line) */
  currentPly: number;
  /** When stepping backward in review mode (solved / revealed / failed), current viewed ply */
  reviewPly: number | null;
  status: PuzzleStatus;
  /** Total player move attempts in this puzzle run */
  attempts: number;
  /** Number of wrong player moves made in this puzzle run */
  wrongMoves: number;
  /** Highest hint level unlocked during this run (0..3) */
  hintLevel: PuzzleHintLevel;
  /** Total distinct hints consumed during this puzzle run */
  hintsUsed: number;
  /** Last move highlight on the board */
  lastMove: {from: string; to: string} | null;
  /** Pending opponent move scheduled after a correct player move */
  pendingOpponentMove: PuzzleStepMove | null;
  /** Played moves in the active solution sequence */
  playedMoves: MoveRecord[];
  /** Feedback banner shown to the player */
  feedback: PuzzleFeedback | null;
  /** Whether the solution was revealed via "Show solution" or "Give up" */
  solutionRevealed: boolean;
  /** Simple transparent session points awarded on clean/assisted solve (no fake dynamic Elo) */
  pointsAwarded: number | null;
}

export interface PuzzleHistoryEntry {
  puzzleId: string;
  title: string;
  category: PuzzleTopicCategory;
  rating: number;
  outcome: PuzzleOutcome;
  attempts: number;
  hintsUsed: number;
  completedAt: string;
}

export interface PuzzleStats {
  totalSolved: number;
  correctSolutions: number;
  errors: number;
  currentStreak: number;
  bestStreak: number;
  hintsUsed: number;
  sessionPoints: number;
  solvedIds: string[];
  recentHistory: PuzzleHistoryEntry[];
}

export interface PuzzleAttemptDraft {
  puzzleId: string;
  fen: string;
  orientation: BoardOrientation;
  currentPly: number;
  status: 'solving' | 'incorrect';
  attempts: number;
  wrongMoves: number;
  hintLevel: PuzzleHintLevel;
  hintsUsed: number;
  elapsedSeconds: number;
  lastMove: {from: string; to: string} | null;
  playedMoves: MoveRecord[];
  feedback: PuzzleFeedback | null;
  updatedAt: string;
}

export interface PuzzleCategoryMeta {
  id: PuzzleCategory;
  label: string;
}

export interface PuzzleDifficultyMeta {
  id: PuzzleDifficulty;
  label: string;
}

export const PUZZLE_CATEGORIES: PuzzleCategoryMeta[] = [
  {id: 'all', label: 'Все задачи'},
  {id: 'tactics', label: 'Тактика'},
  {id: 'mate1', label: 'Мат в 1 ход'},
  {id: 'mate2', label: 'Мат в 2 хода'},
  {id: 'mate3', label: 'Мат в 3 хода'},
  {id: 'fork', label: 'Вилка'},
  {id: 'pin', label: 'Связка'},
  {id: 'discovered_attack', label: 'Открытое нападение'},
  {id: 'defense', label: 'Защита'},
  {id: 'endgame', label: 'Эндшпиль'},
];

export const PUZZLE_DIFFICULTIES: PuzzleDifficultyMeta[] = [
  {id: 'beginner', label: 'Начальный'},
  {id: 'easy', label: 'Лёгкий'},
  {id: 'medium', label: 'Средний'},
  {id: 'hard', label: 'Сложный'},
  {id: 'expert', label: 'Экспертный'},
];

export function getPuzzleCategoryLabel(category: PuzzleCategory): string {
  return PUZZLE_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

export function getPuzzleDifficultyLabel(difficulty: PuzzleDifficulty): string {
  return PUZZLE_DIFFICULTIES.find((d) => d.id === difficulty)?.label ?? difficulty;
}
