import React from 'react';
import {ArrowUpDown, ShieldAlert, Trophy} from 'lucide-react';
import {BoardTheme, PieceColor, PuzzleSessionState, parseFenPosition} from '../../chess';
import {BoardSizeOption, getBoardMaxWidthClass} from '../../chess/uiPreferences';
import {ChessBoard, ChessMovePayload} from '../chess';
import {Button} from '../ui';

export interface PuzzleBoardPanelProps {
  session: PuzzleSessionState;
  boardTheme?: BoardTheme;
  showLegalMoves?: boolean;
  showCoordinates?: boolean;
  boardSize?: BoardSizeOption;
  onMove: (move: ChessMovePayload) => void;
  onRetry: () => void;
  onFlipOrientation?: () => void;
}

const SideAvatar: React.FC<{color: PieceColor}> = ({color}) => {
  const isWhite = color === 'w';
  return (
    <div
      aria-hidden="true"
      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] flex items-center justify-center shrink-0 border ${
        isWhite
          ? 'bg-[#e5e7eb] border-[#cbd5e1] text-[#64748b]'
          : 'bg-[#2a2d35] border-[#3a3f4b] text-[#6b7280]'
      }`}
    >
      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
        <circle cx="12" cy="8.5" r="4" />
        <path d="M4.5 20.5c0-3.6 3.3-6 7.5-6s7.5 2.4 7.5 6" />
      </svg>
    </div>
  );
};

export const PuzzleBoardPanel: React.FC<PuzzleBoardPanelProps> = ({
  session,
  boardTheme = 'emerald-classic',
  showLegalMoves = true,
  showCoordinates = true,
  boardSize = 'standard',
  onMove,
  onRetry,
  onFlipOrientation,
}) => {
  const positionInfo = parseFenPosition(session.fen);
  const isFinished =
    session.status === 'solved' ||
    session.status === 'revealed' ||
    session.status === 'failed';
  const isBoardLocked = isFinished || session.status === 'waiting_opponent';

  const topColor: PieceColor = session.orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = session.orientation === 'w' ? 'w' : 'b';

  const topLabel = topColor === 'w' ? 'Белые' : 'Чёрные';
  const bottomLabel = bottomColor === 'w' ? 'Белые' : 'Чёрные';

  const activeHintStep =
    session.hintLevel >= 3 && !isBoardLocked
      ? session.solutionSteps[session.currentPly] ?? null
      : null;
  const hintArrow = activeHintStep
    ? {from: activeHintStep.from, to: activeHintStep.to, color: '#d8b454'}
    : null;

  return (
    <section
      aria-label="Доска для решения задачи"
      className={`w-full ${getBoardMaxWidthClass(boardSize, 'puzzle')} min-w-0 mx-auto lg:mx-0 flex flex-col gap-1 sm:gap-2`}
    >
      {/* Top Side Bar matching Analysis & Play */}
      <div className="h-[26px] sm:h-[32px] flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <SideAvatar color={topColor} />
          <span className="text-[13px] sm:text-[13.5px] font-semibold text-text-primary truncate">
            {topLabel}
          </span>
          {session.puzzle.sideToMove === topColor && !isFinished && (
            <span className="text-[11px] sm:text-[11.5px] text-accent-text whitespace-nowrap">
              · Ваш ход
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[12px] font-mono text-gold tabular-nums">
            {session.puzzle.rating}
          </span>
          {onFlipOrientation && (
            <button
              type="button"
              onClick={onFlipOrientation}
              title="Перевернуть доску"
              aria-label="Перевернуть доску"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-control bg-surface hover:bg-elevated border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer focus-ring touch-target"
            >
              <ArrowUpDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Chessboard */}
      <div className="relative rounded-[8px] shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
        <ChessBoard
          fen={session.fen}
          orientation={session.orientation}
          mode="puzzle"
          disabled={isBoardLocked}
          allowedColor={session.puzzle.sideToMove}
          lastMove={session.lastMove}
          hintArrow={hintArrow}
          boardTheme={boardTheme}
          showLegalMoves={showLegalMoves}
          showCoordinates={showCoordinates}
          onMove={onMove}
          ariaLabel="Шахматная доска для решения задачи"
        />

        {(positionInfo.isCheckmate || positionInfo.inCheck) && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 rounded-control px-2.5 py-1 text-[11.5px] font-semibold flex items-center gap-1 shadow-lg bg-surface/90 border border-border-strong text-text-primary">
            {positionInfo.isCheckmate ? (
              <>
                <Trophy className="w-3.5 h-3.5 text-success-text" strokeWidth={2} aria-hidden="true" />
                <span>Мат</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5 text-[#f08b8b]" strokeWidth={2} aria-hidden="true" />
                <span>Шах</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Side Bar */}
      <div className="h-[26px] sm:h-[32px] flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <SideAvatar color={bottomColor} />
          <span className="text-[13px] sm:text-[13.5px] font-semibold text-text-primary truncate">
            {bottomLabel}
          </span>
          {session.puzzle.sideToMove === bottomColor && !isFinished && (
            <span className="text-[11px] sm:text-[11.5px] text-accent-text whitespace-nowrap">
              · Ваш ход
            </span>
          )}
        </div>

        <span className="text-[11.5px] sm:text-[12px] text-text-muted truncate">
          {session.puzzle.title}
        </span>
      </div>

      {/* Feedback strip directly beneath the board when feedback exists */}
      {session.feedback &&
        !(
          session.feedback.tone === 'info' &&
          session.feedback.title.startsWith('Подсказка')
        ) && (
        <div
          role={session.feedback.tone === 'error' ? 'alert' : 'status'}
          data-puzzle-feedback={session.feedback.tone}
          className={`rounded-subcard border px-3 py-2 text-[12px] sm:text-[12.5px] flex items-center justify-between gap-2.5 ${
            session.feedback.tone === 'success'
              ? 'bg-success-surface border-border-success text-success-text'
              : session.feedback.tone === 'error'
                ? 'bg-danger/10 border-danger/35 text-[#f2b3b3]'
                : session.feedback.tone === 'warning'
                  ? 'bg-warning/10 border-warning/35 text-[#f0d890]'
                  : 'bg-info/10 border-info/35 text-[#bdd6f7]'
          }`}
        >
          <div className="min-w-0 flex-1 leading-snug">
            <strong className="font-semibold mr-1.5">{session.feedback.title}.</strong>
            <span className="opacity-90">{session.feedback.message}</span>
          </div>

          {session.status === 'incorrect' && (
            <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
              Повторить
            </Button>
          )}
        </div>
      )}
    </section>
  );
};
