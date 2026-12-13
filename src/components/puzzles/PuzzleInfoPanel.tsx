import React from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flag,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  PuzzleSessionState,
  PuzzleStats,
  getActiveHintLines,
  getPuzzleCategoryLabel,
  getPuzzleDifficultyLabel,
} from '../../chess';

export interface PuzzleInfoPanelProps {
  session: PuzzleSessionState;
  stats: PuzzleStats;
  totalCatalogCount: number;
  currentIndex: number;
  totalInPool: number;
  isAlreadySolved: boolean;
  elapsedSeconds: number;
  onHint: () => void;
  onRetry: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onShowSolution: () => void;
  onGiveUp: () => void;
  onOpenStats: () => void;
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PuzzleInfoPanel: React.FC<PuzzleInfoPanelProps> = ({
  session,
  stats,
  totalCatalogCount,
  isAlreadySolved,
  elapsedSeconds,
  onHint,
  onRetry,
  onStepBack,
  onStepForward,
  onShowSolution,
  onGiveUp,
  onOpenStats,
}) => {
  const {puzzle} = session;
  const hints = getActiveHintLines(session);
  const isSolved = session.status === 'solved';
  const isFinished =
    isSolved || session.status === 'revealed' || session.status === 'failed';
  const canUseHint =
    !isFinished && session.status !== 'waiting_opponent' && session.hintLevel < 3;
  const canGiveUpOrReveal = !isFinished && session.status !== 'waiting_opponent';
  const activeReviewPly = session.reviewPly ?? session.solutionSteps.length;
  const canStepBack =
    session.status === 'incorrect' || (isFinished && activeReviewPly > 0);
  const canStepForward =
    isFinished && activeReviewPly < session.solutionSteps.length;

  const totalPlayerMoves = Math.ceil(session.solutionSteps.length / 2);
  const completedPlayerMoves = Math.min(
    Math.ceil(session.currentPly / 2),
    totalPlayerMoves
  );
  const progressPercent =
    session.solutionSteps.length > 0
      ? Math.round((session.currentPly / session.solutionSteps.length) * 100)
      : 0;

  const statusText = (() => {
    switch (session.status) {
      case 'solved':
        return 'Решена';
      case 'waiting_opponent':
        return 'Ход соперника…';
      case 'incorrect':
        return 'Неверный ход';
      case 'revealed':
        return 'Решение открыто';
      case 'failed':
        return 'Не засчитана';
      default:
        return puzzle.sideToMove === 'w' ? 'Ход белых' : 'Ход чёрных';
    }
  })();

  const statusTextClass =
    session.status === 'solved'
      ? 'text-success-text'
      : session.status === 'incorrect' || session.status === 'failed'
        ? 'text-[#f08b8b]'
        : session.status === 'revealed'
          ? 'text-gold'
          : 'text-text-primary';

  return (
    <div className="flex flex-col divide-y divide-border-divider">
      {/* 1. Task Identity & Prompt */}
      <div className="pb-2.5 sm:pb-4 space-y-1.5 sm:space-y-2">
        <div className="flex items-center justify-between gap-3 text-[12px]">
          <div className="flex items-center gap-1.5 text-text-muted min-w-0 truncate">
            <span>{getPuzzleCategoryLabel(puzzle.category)}</span>
            <span aria-hidden="true">·</span>
            <span>{getPuzzleDifficultyLabel(puzzle.difficulty)}</span>
          </div>
          <span className="font-mono text-[13px] font-semibold text-gold tabular-nums shrink-0">
            {puzzle.rating}
          </span>
        </div>

        <h2 className="text-[16px] sm:text-[18px] font-semibold tracking-[-0.015em] text-text-primary leading-snug">
          {puzzle.title}
        </h2>

        <div
          data-puzzle-status={session.status}
          className="flex items-center gap-2 text-[12.5px] whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-[2px] border shrink-0 ${
              puzzle.sideToMove === 'w'
                ? 'bg-[#f0f2f5] border-[#cbd5e1]'
                : 'bg-[#2a2d35] border-[#4b5263]'
            }`}
          />
          <span className={`font-medium ${statusTextClass}`}>{statusText}</span>
          {isAlreadySolved && (
            <>
              <span aria-hidden="true" className="text-text-muted">
                ·
              </span>
              <span className="text-success-text font-medium">Пройдена</span>
            </>
          )}
        </div>

        <p className="text-[13px] text-text-secondary leading-[1.55] pt-0.5">
          {puzzle.description}
        </p>
      </div>

      {/* 2. Progressive Hint Row */}
      <div className="py-2.5 sm:py-3.5 space-y-2">
        <button
          type="button"
          onClick={onHint}
          disabled={!canUseHint}
          aria-label={`Подсказка (${session.hintLevel}/3)`}
          className="w-full h-[36px] sm:h-[40px] px-3 rounded-control border border-border-subtle bg-elevated hover:bg-[#222630] hover:border-border-strong disabled:opacity-55 disabled:hover:bg-elevated disabled:hover:border-border-subtle flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default focus-ring"
        >
          <span className="inline-flex items-center gap-2 text-[13px] font-medium text-text-primary">
            <Lightbulb className="w-4 h-4 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Подсказка</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-mono text-text-muted tabular-nums">
            <span>{session.hintLevel} / 3</span>
            {canUseHint && <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}
          </span>
        </button>

        {hints.length > 0 && (
          <div
            data-puzzle-hints="true"
            className="rounded-control border border-gold/30 bg-gold/10 divide-y divide-gold/15"
          >
            {hints.map((text, index) => (
              <div
                key={`hint-${index + 1}`}
                className="px-3 py-2 text-[12.5px] text-[#f0dca0] leading-snug flex gap-2"
              >
                <span className="font-mono text-gold shrink-0 tabular-nums">
                  {index + 1}.
                </span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Metrics Grid */}
      <div className="py-2.5 sm:py-3.5 space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-text-muted">Статистика</span>
          <button
            type="button"
            onClick={onOpenStats}
            className="min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 inline-flex items-center gap-0.5 text-[12px] font-medium text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring rounded-sm touch-target"
          >
            <span>История</span>
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-left">
          <div>
            <div className="text-[11px] text-text-muted">Время</div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold text-text-primary tabular-nums">
              {formatTimer(elapsedSeconds)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-text-muted">Ходы</div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold text-text-primary tabular-nums">
              {completedPlayerMoves}/{totalPlayerMoves}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-text-muted">Решено</div>
            <div
              data-header-solved="true"
              className="mt-0.5 font-mono text-[14px] font-semibold text-text-primary tabular-nums"
            >
              {stats.totalSolved}/{totalCatalogCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-text-muted">Серия</div>
            <div
              data-header-streak="true"
              className="mt-0.5 font-mono text-[14px] font-semibold text-gold tabular-nums"
            >
              {stats.currentStreak}
            </div>
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Прогресс решения задачи"
          className="h-[3px] w-full rounded-full bg-elevated overflow-hidden"
        >
          <div
            className="h-full bg-accent transition-[width] duration-200"
            style={{width: `${progressPercent}%`}}
          />
        </div>
      </div>

      {/* 4. Outcome Summary (when finished) */}
      {isFinished && (
        <div className="py-2.5 sm:py-3">
          <div
            data-puzzle-result={session.status}
            className={`rounded-control border px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px] ${
              isSolved
                ? 'bg-success-surface border-border-success text-success-text'
                : session.status === 'failed'
                  ? 'bg-danger/10 border-danger/35 text-[#f2b3b3]'
                  : 'bg-warning/10 border-warning/35 text-[#f0d890]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
              {isSolved ? (
                <CheckCircle2 className="w-4 h-4 text-success-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : session.status === 'failed' ? (
                <ShieldAlert className="w-4 h-4 text-[#f08b8b] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="truncate">
                {isSolved
                  ? 'Задача решена'
                  : session.status === 'failed'
                    ? 'Задача не засчитана'
                    : 'Решение открыто'}
              </span>
            </span>
            <span className="font-mono text-[11.5px] tabular-nums shrink-0 opacity-85">
              {isSolved && session.pointsAwarded !== null
                ? `+${session.pointsAwarded}`
                : `Попыток: ${session.attempts}`}
            </span>
          </div>
        </div>
      )}

      {/* 5. Played / Solution Move Notation */}
      {session.playedMoves.length > 0 && (
        <div className="py-2.5 sm:py-3 space-y-1.5">
          <div className="text-[11.5px] text-text-muted">
            {isFinished ? 'Решение' : 'Ходы'}
          </div>
          <div className="flex flex-wrap gap-1 font-mono text-[12.5px]">
            {session.playedMoves.map((move, idx) => {
              const isViewed = isFinished && session.reviewPly === idx + 1;
              return (
                <span
                  key={`${move.ply}-${move.san}`}
                  className={`px-2 py-0.5 rounded-[5px] tabular-nums ${
                    isViewed
                      ? 'bg-accent-surface text-accent-text font-semibold border border-border-accent'
                      : move.color === puzzle.sideToMove
                        ? 'text-text-primary bg-elevated'
                        : 'text-text-muted'
                  }`}
                >
                  {move.color === 'w'
                    ? `${move.moveNumber}. `
                    : idx === 0
                      ? `${move.moveNumber}... `
                      : ''}
                  {move.san}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Secondary Controls */}
      <div className="pt-2.5 sm:pt-3.5 space-y-2">
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onStepBack}
            disabled={!canStepBack}
            title="Назад"
            aria-label="Назад"
            className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary inline-flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring touch-target"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onStepForward}
            disabled={!canStepForward}
            title="Вперёд по решению"
            aria-label="Вперёд по решению"
            className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary inline-flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring touch-target"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRetry}
            title="Повторить"
            aria-label="Повторить"
            className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-primary text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-ring touch-target"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Заново</span>
          </button>
          <button
            type="button"
            onClick={onShowSolution}
            disabled={!canGiveUpOrReveal}
            title="Показать решение"
            aria-label="Показать решение"
            className="h-[34px] rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-primary text-[12px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring touch-target"
          >
            <Eye className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Ответ</span>
          </button>
        </div>

        {canGiveUpOrReveal && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onGiveUp}
              className="min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 text-[12px] text-text-muted hover:text-[#f08b8b] inline-flex items-center gap-1 cursor-pointer transition-colors focus-ring rounded-sm touch-target"
            >
              <Flag className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Сдаться</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
