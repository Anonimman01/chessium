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
      ? 'text-[#89c972]'
      : session.status === 'incorrect' || session.status === 'failed'
        ? 'text-[#e88b8b]'
        : session.status === 'revealed'
          ? 'text-[#d9b86c]'
          : 'text-[#d4dbe6]';

  return (
    <div className="flex flex-col divide-y divide-[#252a34]">
      {/* 1. Task Identity & Prompt */}
      <div className="pb-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3 text-[12px]">
          <div className="flex items-center gap-1.5 text-[#8a93a4] min-w-0 truncate">
            <span>{getPuzzleCategoryLabel(puzzle.category)}</span>
            <span aria-hidden="true">·</span>
            <span>{getPuzzleDifficultyLabel(puzzle.difficulty)}</span>
          </div>
          <span className="font-mono text-[13px] font-semibold text-[#d4bc7b] tabular-nums shrink-0">
            {puzzle.rating}
          </span>
        </div>

        <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#f3f5f8] leading-snug">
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
                ? 'bg-[#f0ecd2] border-[#8b8570]'
                : 'bg-[#2a2d33] border-[#6a7280]'
            }`}
          />
          <span className={`font-medium ${statusTextClass}`}>{statusText}</span>
          {isAlreadySolved && (
            <>
              <span aria-hidden="true" className="text-[#4a5261]">
                ·
              </span>
              <span className="text-[#82bd6d] font-medium">Пройдена</span>
            </>
          )}
        </div>

        <p className="text-[13.5px] text-[#aeb7c6] leading-[1.55] pt-0.5">
          {puzzle.description}
        </p>
      </div>

      {/* 2. Progressive Hint Row */}
      <div className="py-3.5 space-y-2.5">
        <button
          type="button"
          onClick={onHint}
          disabled={!canUseHint}
          aria-label={`Подсказка (${session.hintLevel}/3)`}
          className="w-full h-[40px] px-3 rounded-[8px] border border-[#2b313e] bg-[#1c2028] hover:bg-[#222732] hover:border-[#374050] disabled:opacity-55 disabled:hover:bg-[#1c2028] disabled:hover:border-[#2b313e] flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default focus-ring"
        >
          <span className="inline-flex items-center gap-2 text-[13px] font-medium text-[#e2e7ef]">
            <Lightbulb className="w-4 h-4 text-[#c9aa63] shrink-0" strokeWidth={1.7} />
            <span>Подсказка</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-mono text-[#8e97a8] tabular-nums">
            <span>
              {session.hintLevel} / 3
            </span>
            {canUseHint && <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.8} />}
          </span>
        </button>

        {hints.length > 0 && (
          <div
            data-puzzle-hints="true"
            className="rounded-[8px] border border-[#3d3624] bg-[#201d15] divide-y divide-[#332d1e]"
          >
            {hints.map((text, index) => (
              <div
                key={`hint-${index + 1}`}
                className="px-3 py-2 text-[12.5px] text-[#e6d5ab] leading-snug flex gap-2"
              >
                <span className="font-mono text-[#c9a959] shrink-0 tabular-nums">
                  {index + 1}.
                </span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Architectural Metrics Grid (unboxed hairline layout) */}
      <div className="py-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[#8a93a4]">Статистика</span>
          <button
            type="button"
            onClick={onOpenStats}
            className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#aeb7c6] hover:text-[#f2f4f8] cursor-pointer transition-colors focus-ring"
          >
            <span>История</span>
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.8} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 text-left">
          <div>
            <div className="text-[11px] text-[#7c8596]">Время</div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold text-[#e6ebf2] tabular-nums">
              {formatTimer(elapsedSeconds)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#7c8596]">Ходы</div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold text-[#e6ebf2] tabular-nums">
              {completedPlayerMoves}/{totalPlayerMoves}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#7c8596]">Решено</div>
            <div
              data-header-solved="true"
              className="mt-0.5 font-mono text-[14px] font-semibold text-[#e6ebf2] tabular-nums"
            >
              {stats.totalSolved}/{totalCatalogCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#7c8596]">Серия</div>
            <div
              data-header-streak="true"
              className="mt-0.5 font-mono text-[14px] font-semibold text-[#d4bc7b] tabular-nums"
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
          className="h-[3px] w-full rounded-full bg-[#242934] overflow-hidden"
        >
          <div
            className="h-full bg-[#5a9e43] transition-[width] duration-200"
            style={{width: `${progressPercent}%`}}
          />
        </div>
      </div>

      {/* 4. Outcome Summary (when finished) */}
      {isFinished && (
        <div className="py-3">
          <div
            data-puzzle-result={session.status}
            className={`rounded-[8px] border px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px] ${
              isSolved
                ? 'bg-[#1b241a] border-[#385432] text-[#cae6bf]'
                : session.status === 'failed'
                  ? 'bg-[#261a1c] border-[#5c3238] text-[#efb4b4]'
                  : 'bg-[#242016] border-[#5c4e2c] text-[#e6d19a]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
              {isSolved ? (
                <CheckCircle2 className="w-4 h-4 text-[#78bf60] shrink-0" strokeWidth={1.8} />
              ) : session.status === 'failed' ? (
                <ShieldAlert className="w-4 h-4 text-[#e07e7e] shrink-0" strokeWidth={1.8} />
              ) : (
                <Eye className="w-4 h-4 text-[#d4b668] shrink-0" strokeWidth={1.8} />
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
        <div className="py-3 space-y-1.5">
          <div className="text-[11.5px] text-[#7c8596]">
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
                      ? 'bg-[#2a3b27] text-[#a6e08f] font-semibold border border-[#4c7540]'
                      : move.color === puzzle.sideToMove
                        ? 'text-[#eef1f6] bg-[#212630]'
                        : 'text-[#8791a3]'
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

      {/* 6. Clean Flat Secondary Controls */}
      <div className="pt-3.5 space-y-2">
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onStepBack}
            disabled={!canStepBack}
            title="Назад"
            aria-label="Назад"
            className="h-[34px] rounded-[7px] bg-[#1c2028] hover:bg-[#242a35] border border-[#2a303c] text-[#ced5e1] inline-flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={onStepForward}
            disabled={!canStepForward}
            title="Вперёд по решению"
            aria-label="Вперёд по решению"
            className="h-[34px] rounded-[7px] bg-[#1c2028] hover:bg-[#242a35] border border-[#2a303c] text-[#ced5e1] inline-flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={onRetry}
            title="Повторить"
            aria-label="Повторить"
            className="h-[34px] rounded-[7px] bg-[#1c2028] hover:bg-[#242a35] border border-[#2a303c] text-[#ced5e1] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-ring"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Заново</span>
          </button>
          <button
            type="button"
            onClick={onShowSolution}
            disabled={!canGiveUpOrReveal}
            title="Показать решение"
            aria-label="Показать решение"
            className="h-[34px] rounded-[7px] bg-[#1c2028] hover:bg-[#242a35] border border-[#2a303c] text-[#ced5e1] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors focus-ring"
          >
            <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Ответ</span>
          </button>
        </div>

        {canGiveUpOrReveal && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onGiveUp}
              className="text-[12px] text-[#8a93a4] hover:text-[#e88b8b] inline-flex items-center gap-1 cursor-pointer transition-colors focus-ring"
            >
              <Flag className="w-3 h-3" strokeWidth={1.75} />
              <span>Сдаться</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
