import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  FlipVertical2,
  Lock,
  Microscope,
  X,
} from 'lucide-react';
import {
  AnalysisSessionState,
  BoardOrientation,
  MoveRecord,
  RecentPlayedGameRecord,
  formatGameResultReasonLabel,
  getRatingPoolLabel,
  getRemainingReplayDaysLabel,
  importPgnForAnalysis,
  isRecentGameWithinViewWindow,
} from '../../chess';
import {useChessiumSettings, useDialogAccessibility, useUiPreferences} from '../../hooks';
import {ChessBoard} from '../chess';
import {Badge, Button} from '../ui';

export interface ProfileGameViewerModalProps {
  game: RecentPlayedGameRecord | null;
  onClose: () => void;
  onOpenInAnalysis: (session: AnalysisSessionState) => void;
}

interface MovePairRow {
  rowKey: string;
  moveNumber: number;
  white?: MoveRecord;
  black?: MoveRecord;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ProfileGameViewerModal: React.FC<ProfileGameViewerModalProps> = ({
  game,
  onClose,
  onOpenInAnalysis,
}) => {
  const {settings} = useChessiumSettings();
  const {uiPrefs} = useUiPreferences();
  const dialogRef = useRef<HTMLDivElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const moveListContainerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const activeMoveRef = useRef<HTMLButtonElement>(null);

  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<BoardOrientation>('w');

  useDialogAccessibility({
    open: Boolean(game),
    onClose,
    dialogRef,
    initialFocusRef: closeButtonRef,
  });

  const parsedAnalysis = useMemo(() => {
    if (!game) return null;
    if (!isRecentGameWithinViewWindow(game.playedAt)) {
      return {ok: false as const, expired: true as const};
    }
    const res = importPgnForAnalysis(game.pgn);
    if (!res.ok) {
      return {ok: false as const, expired: false as const};
    }
    const enriched: AnalysisSessionState = {
      ...res.state,
      metadata: {
        ...res.state.metadata,
        white: game.whiteUsername,
        black: game.blackUsername,
        timeControl: game.timeControl,
        event: 'Онлайн-партия Chessium',
        sourceLabel: 'История партий (Профиль)',
      },
    };
    return {ok: true as const, session: enriched};
  }, [game]);

  const moves = parsedAnalysis?.ok ? parsedAnalysis.session.moves : [];
  const totalPlies = moves.length;

  useEffect(() => {
    if (!game) return;
    setOrientation(game.playerColor);
    setCurrentPly(totalPlies);
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
  }, [game, totalPlies]);

  useEffect(() => {
    if (!game) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentPly((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentPly((prev) => Math.min(totalPlies, prev + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setCurrentPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setCurrentPly(totalPlies);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [game, totalPlies]);

  // Scroll strictly inside the move-list container so stepping through moves never drags the outer modal/board
  useEffect(() => {
    const container = moveListContainerRef.current;
    if (!container) return;
    if (currentPly <= 0) {
      container.scrollTop = 0;
      return;
    }
    const activeEl = activeMoveRef.current;
    if (!activeEl) return;
    const parentRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    if (elRect.top < parentRect.top) {
      container.scrollTop -= parentRect.top - elRect.top + 8;
    } else if (elRect.bottom > parentRect.bottom) {
      container.scrollTop += elRect.bottom - parentRect.bottom + 8;
    }
  }, [currentPly]);

  const movePairs = useMemo<MovePairRow[]>(() => {
    if (moves.length === 0) return [];
    const rows: MovePairRow[] = [];
    let idx = 0;
    if (moves[0].color === 'b') {
      rows.push({
        rowKey: `pair-${moves[0].ply}`,
        moveNumber: moves[0].moveNumber,
        black: moves[0],
      });
      idx = 1;
    }
    while (idx < moves.length) {
      const white = moves[idx];
      const black = moves[idx + 1];
      rows.push({
        rowKey: `pair-${white.ply}`,
        moveNumber: white.moveNumber,
        white,
        black,
      });
      idx += 2;
    }
    return rows;
  }, [moves]);

  if (!game) return null;

  const isWithin5Days = isRecentGameWithinViewWindow(game.playedAt);
  const remainingLabel = getRemainingReplayDaysLabel(game.playedAt);

  const activeMove = currentPly > 0 ? moves[currentPly - 1] ?? null : null;
  const displayedFen =
    activeMove?.fenAfter ??
    (parsedAnalysis?.ok ? parsedAnalysis.session.initialFen : game.initialFen);
  const lastMove = activeMove ? {from: activeMove.from, to: activeMove.to} : null;

  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation;
  const topName = topColor === 'w' ? game.whiteUsername : game.blackUsername;
  const topRating = topColor === 'w' ? game.whiteRating : game.blackRating;
  const bottomName = bottomColor === 'w' ? game.whiteUsername : game.blackUsername;
  const bottomRating = bottomColor === 'w' ? game.whiteRating : game.blackRating;

  const resultBadge =
    game.result === 'win'
      ? {label: 'Победа', variant: 'success' as const}
      : game.result === 'loss'
        ? {label: 'Поражение', variant: 'danger' as const}
        : {label: 'Ничья', variant: 'default' as const};

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-game-viewer-title"
        className="w-full max-w-[920px] max-h-[94dvh] flex flex-col rounded-card bg-card border border-border-default shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border-subtle bg-sidebar">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="profile-game-viewer-title"
                className="text-[15px] sm:text-[16px] font-semibold text-text-primary truncate"
              >
                Просмотр партии
              </h2>
              <Badge variant={resultBadge.variant} size="sm">
                {resultBadge.label}
              </Badge>
              <Badge variant="default" size="sm">
                {getRatingPoolLabel(game.pool)} · {game.timeControl.split(' ')[0]}
              </Badge>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-text-muted">
              <span>{formatDateTime(game.playedAt)}</span>
              <span>{formatGameResultReasonLabel(game.resultReason)}</span>
              <span className="inline-flex items-center gap-1 text-accent-text">
                <Clock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                {remainingLabel}
              </span>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Закрыть просмотр партии"
            className="w-8 h-8 rounded-subcard inline-flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-elevated transition-colors shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        {!isWithin5Days || !parsedAnalysis?.ok ? (
          <div className="p-6 sm:p-10 text-center space-y-3">
            <div className="w-11 h-11 mx-auto rounded-card bg-elevated border border-border-subtle flex items-center justify-center text-text-muted">
              <Lock className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="text-[15px] font-semibold text-text-primary">
              {!isWithin5Days
                ? 'Срок просмотра партии истёк'
                : 'Не удалось загрузить запись партии'}
            </h3>
            <p className="text-[13px] text-text-muted max-w-[420px] mx-auto">
              {!isWithin5Days
                ? 'В профиле можно просматривать только партии, сыгранные в течение последних 5 дней.'
                : 'Запись ходов для этой партии повреждена или отсутствует.'}
            </p>
            <div className="pt-2">
              <Button variant="secondary" size="sm" onClick={onClose}>
                Закрыть
              </Button>
            </div>
          </div>
        ) : (
          <div
            ref={modalBodyRef}
            className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-3 sm:gap-4 items-start"
          >
            {/* Left: Board & Players */}
            <div className="flex flex-col items-center gap-2">
              <div className="w-full max-w-[460px] flex items-center justify-between px-3 py-1.5 sm:py-2 rounded-subcard bg-sidebar border border-border-subtle text-[13px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-3 h-3 rounded-full border shrink-0 ${
                      topColor === 'w'
                        ? 'bg-[#f4f1ea] border-white/50'
                        : 'bg-[#1d2329] border-white/25'
                    }`}
                  />
                  <span className="font-medium text-text-primary truncate">{topName}</span>
                </div>
                {topRating !== null && (
                  <span className="font-mono text-[12px] text-text-muted tabular-nums shrink-0">
                    {topRating}
                  </span>
                )}
              </div>

              <div className="w-full max-w-[min(100%,calc(100dvh-290px),460px)] sm:max-w-[460px] min-w-[240px] aspect-square">
                <ChessBoard
                  fen={displayedFen}
                  orientation={orientation}
                  mode="analysis"
                  disabled
                  lastMove={lastMove}
                  boardTheme={settings.boardTheme}
                  showLegalMoves={false}
                  showCoordinates={uiPrefs.showCoordinates}
                  ariaLabel="Доска просмотра сыгранной партии"
                />
              </div>

              <div className="w-full max-w-[460px] flex items-center justify-between px-3 py-2 rounded-subcard bg-sidebar border border-border-subtle text-[13px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-3 h-3 rounded-full border shrink-0 ${
                      bottomColor === 'w'
                        ? 'bg-[#f4f1ea] border-white/50'
                        : 'bg-[#1d2329] border-white/25'
                    }`}
                  />
                  <span className="font-medium text-text-primary truncate">{bottomName}</span>
                </div>
                {bottomRating !== null && (
                  <span className="font-mono text-[12px] text-text-muted tabular-nums shrink-0">
                    {bottomRating}
                  </span>
                )}
              </div>

              {/* Navigation Controls */}
              <div className="w-full max-w-[460px] flex items-center justify-between gap-1.5 pt-1">
                <div className="flex items-center gap-1 flex-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={currentPly <= 0}
                    onClick={() => setCurrentPly(0)}
                    aria-label="В начало партии"
                    className="flex-1"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={currentPly <= 0}
                    onClick={() => setCurrentPly((p) => Math.max(0, p - 1))}
                    aria-label="Предыдущий ход"
                    className="flex-1"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={currentPly >= totalPlies}
                    onClick={() => setCurrentPly((p) => Math.min(totalPlies, p + 1))}
                    aria-label="Следующий ход"
                    className="flex-1"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={currentPly >= totalPlies}
                    onClick={() => setCurrentPly(totalPlies)}
                    aria-label="В конец партии"
                    className="flex-1"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
                  aria-label="Перевернуть доску"
                  title="Перевернуть доску"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Right: Move list & Analysis button */}
            <div className="flex flex-col gap-3 lg:h-[560px]">
              <div className="h-[185px] sm:h-[220px] lg:h-auto lg:flex-1 lg:min-h-[200px] flex flex-col rounded-subcard bg-sidebar border border-border-subtle overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle text-[12px] font-medium text-text-secondary shrink-0">
                  <span>Ходы партии</span>
                  <span className="font-mono text-text-muted tabular-nums">
                    {currentPly} / {totalPlies}
                  </span>
                </div>

                <div
                  ref={moveListContainerRef}
                  className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5 text-[13px] font-mono"
                >
                  {movePairs.map((pair) => (
                    <div
                      key={pair.rowKey}
                      className="grid grid-cols-[36px_1fr_1fr] items-center gap-1"
                    >
                      <span className="text-[11.5px] text-text-muted tabular-nums pl-1">
                        {pair.moveNumber}.
                      </span>
                      {pair.white ? (
                        <button
                          ref={currentPly === pair.white.ply ? activeMoveRef : undefined}
                          type="button"
                          onClick={() => setCurrentPly(pair.white!.ply)}
                          className={`text-left px-2 py-1 rounded transition-colors ${
                            currentPly === pair.white.ply
                              ? 'bg-accent/25 text-accent-text font-semibold'
                              : 'text-text-primary hover:bg-elevated'
                          }`}
                        >
                          {pair.white.san}
                        </button>
                      ) : (
                        <span className="px-2 py-1 text-text-muted">...</span>
                      )}
                      {pair.black ? (
                        <button
                          ref={currentPly === pair.black.ply ? activeMoveRef : undefined}
                          type="button"
                          onClick={() => setCurrentPly(pair.black!.ply)}
                          className={`text-left px-2 py-1 rounded transition-colors ${
                            currentPly === pair.black.ply
                              ? 'bg-accent/25 text-accent-text font-semibold'
                              : 'text-text-primary hover:bg-elevated'
                          }`}
                        >
                          {pair.black.san}
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <Button
                type="button"
                variant="primary"
                size="sm"
                className="w-full"
                onClick={() => onOpenInAnalysis(parsedAnalysis.session)}
                leftIcon={<Microscope className="w-4 h-4" strokeWidth={1.75} />}
              >
                Открыть в анализе Stockfish
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
