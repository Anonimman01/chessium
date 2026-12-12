import React from 'react';
import {ShieldAlert, Trophy} from 'lucide-react';
import {PuzzleSessionState, parseFenPosition} from '../../chess';
import {ChessBoard, ChessMovePayload} from '../chess';
import {Button} from '../ui';

export interface PuzzleBoardPanelProps {
  session: PuzzleSessionState;
  onMove: (move: ChessMovePayload) => void;
  onRetry: () => void;
}

export const PuzzleBoardPanel: React.FC<PuzzleBoardPanelProps> = ({
  session,
  onMove,
  onRetry,
}) => {
  const positionInfo = parseFenPosition(session.fen);
  const isFinished =
    session.status === 'solved' ||
    session.status === 'revealed' ||
    session.status === 'failed';
  const isBoardLocked = isFinished || session.status === 'waiting_opponent';

  return (
    <section
      aria-label="Доска для решения задачи"
      className="w-full max-w-[min(680px,calc(100vh-116px))] min-w-[260px] mx-auto lg:mx-0 flex flex-col gap-2.5"
    >
      <div className="relative rounded-[12px] shadow-[0_20px_50px_rgba(0,0,0,0.52)] ring-2 ring-[#2f3644]/85 overflow-hidden">
        <ChessBoard
          fen={session.fen}
          orientation={session.orientation}
          mode="puzzle"
          disabled={isBoardLocked}
          allowedColor={session.puzzle.sideToMove}
          lastMove={session.lastMove}
          onMove={onMove}
          ariaLabel="Шахматная доска для решения задачи"
        />

        {/* Subtle non-blocking checkmate/check corner indicator only when relevant */}
        {(positionInfo.isCheckmate || positionInfo.inCheck) && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 rounded-[8px] px-2.5 py-1 text-[11.5px] font-bold flex items-center gap-1 shadow-lg bg-[#161a21]/90 border border-white/15 text-[#f7f4eb]">
            {positionInfo.isCheckmate ? (
              <>
                <Trophy className="w-3.5 h-3.5 text-[#82cf59]" strokeWidth={2.2} />
                <span>Мат</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5 text-[#f59f9f]" strokeWidth={2.2} />
                <span>Шах</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Feedback strip directly beneath the board only when feedback exists */}
      {session.feedback && (
        <div
          role={session.feedback.tone === 'error' ? 'alert' : 'status'}
          data-puzzle-feedback={session.feedback.tone}
          className={`rounded-[12px] border px-3.5 py-2.5 text-[13px] flex flex-wrap items-center justify-between gap-2 ${
            session.feedback.tone === 'success'
              ? 'bg-[#212e20] border-[#4e7a3c] text-[#e7f7df]'
              : session.feedback.tone === 'error'
                ? 'bg-[#361e22] border-[#783842] text-[#ffc4c4]'
                : session.feedback.tone === 'warning'
                  ? 'bg-[#362c1a] border-[#7a612e] text-[#f5d57d]'
                  : 'bg-[#1f2938] border-[#3d557a] text-[#c4dbf8]'
          }`}
        >
          <div className="min-w-0 leading-snug">
            <strong className="font-bold mr-1.5">{session.feedback.title}.</strong>
            <span className="opacity-90">{session.feedback.message}</span>
          </div>

          {session.status === 'incorrect' && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Повторить
            </Button>
          )}
        </div>
      )}
    </section>
  );
};
