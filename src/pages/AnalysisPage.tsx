import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileText,
  Info,
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Trophy,
  Upload,
} from 'lucide-react';
import {useSearchParams} from 'react-router-dom';
import {
  AnalysisSessionState,
  BoardOrientation,
  ChessGameState,
  applyAnalysisBoardMove,
  buildEngineSlotPlaceholder,
  buildPgnExportFilename,
  createAnalysisFromLocalGame,
  createEmptyAnalysisState,
  exportAnalysisToPgn,
  formatVariationMoveLabel,
  getActiveAnalysisFen,
  getActiveAnalysisLastMove,
  getActiveAnalysisVariation,
  getActiveAnalysisVariationIndex,
  goToActiveLineEnd,
  goToActiveLineStart,
  goToAnalysisPly,
  goToVariationPly,
  importPgnForAnalysis,
  loadFenForAnalysis,
  loadSavedLocalGame,
  parseFenPosition,
  removeAnalysisVariation,
  resolveAnalysisKeyboardAction,
  returnToMainLine,
  selectAnalysisVariation,
  stepAnalysisPly,
} from '../chess';
import {
  AnalysisGameInfoTab,
  AnalysisMovesTab,
  AnalysisPositionTab,
  PgnImportModal,
} from '../components/analysis';
import {ChessBoard, ChessMovePayload} from '../components/chess';
import {PageHeader} from '../components/layout';
import {Badge, Button, Card, Tabs} from '../components/ui';
import {RECENT_GAMES} from '../utils/dashboardLogic';

type AnalysisPanelTab = 'moves' | 'info' | 'position';

function isTypingElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export const AnalysisPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const gameId = searchParams.get('game');
  const linkedGame = RECENT_GAMES.find((g) => g.id === gameId) ?? null;

  const [savedLocalMatch] = useState<ChessGameState | null>(() => {
    const saved = loadSavedLocalGame();
    if (saved.ok && saved.data.game.moves.length > 0) {
      return saved.data.game;
    }
    return null;
  });

  const [session, setSession] = useState<AnalysisSessionState>(() => {
    if (linkedGame) {
      return createEmptyAnalysisState({
        source: 'linked_record',
        metadata: {
          white: linkedGame.whiteName,
          black: linkedGame.blackName,
          result: linkedGame.score,
          date: linkedGame.timeAgo,
          timeControl: 'Не указан',
          sourceLabel: `Запись #${linkedGame.id}`,
        },
      });
    }
    return createEmptyAnalysisState();
  });

  const [activeTab, setActiveTab] = useState<AnalysisPanelTab>('moves');
  const [orientation, setOrientation] = useState<BoardOrientation>('w');
  const [importModalOpen, setImportModalOpen] = useState(false);

  const activeVariation = useMemo(
    () => getActiveAnalysisVariation(session),
    [session]
  );
  const activeVariationIndex = useMemo(
    () => getActiveAnalysisVariationIndex(session),
    [session]
  );
  const activeFen = useMemo(() => getActiveAnalysisFen(session), [session]);
  const activeLastMove = useMemo(() => getActiveAnalysisLastMove(session), [session]);
  const positionInfo = useMemo(() => parseFenPosition(activeFen), [activeFen]);
  const engineSlot = useMemo(() => buildEngineSlotPlaceholder(session), [session]);

  // Keyboard navigation: ArrowLeft / ArrowRight / Home / End (never steals focus from inputs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (importModalOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const action = resolveAnalysisKeyboardAction(e.key, isTypingElement(e.target));
      if (!action) return;

      e.preventDefault();
      setSession((prev) => {
        switch (action.type) {
          case 'first':
            return goToActiveLineStart(prev);
          case 'prev':
            return stepAnalysisPly(prev, -1);
          case 'next':
            return stepAnalysisPly(prev, 1);
          case 'last':
            return goToActiveLineEnd(prev);
        }
      });
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [importModalOpen]);

  const handleBoardMove = useCallback((move: ChessMovePayload) => {
    setSession((prev) => applyAnalysisBoardMove(prev, move) ?? prev);
  }, []);

  const handleImportPgn = useCallback(
    (rawPgn: string): {ok: true} | {ok: false; error: string} => {
      const res = importPgnForAnalysis(rawPgn);
      if (!res.ok) {
        return {ok: false, error: res.error};
      }
      setSession(res.state);
      setActiveTab('moves');
      return {ok: true};
    },
    []
  );

  const handleExportPgn = useCallback(() => {
    const pgnContent = exportAnalysisToPgn(session);
    const filename = buildPgnExportFilename(
      session.metadata,
      activeVariationIndex >= 0 ? activeVariationIndex : null
    );
    const blob = new Blob([pgnContent], {type: 'application/x-chess-pgn;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [session, activeVariationIndex]);

  const handleLoadFen = useCallback(
    (fenInput: string): {ok: true} | {ok: false; error: string} => {
      const res = loadFenForAnalysis(fenInput);
      if (!res.ok) {
        return {ok: false, error: res.error};
      }
      setSession(res.state);
      return {ok: true};
    },
    []
  );

  const handleLoadLocalGame = useCallback(() => {
    if (!savedLocalMatch) return;
    setSession(createAnalysisFromLocalGame(savedLocalMatch));
    setActiveTab('moves');
  }, [savedLocalMatch]);

  const handleResetWorkspace = useCallback(() => {
    setSession(createEmptyAnalysisState());
    setOrientation('w');
  }, []);

  const canStepBack = Boolean(activeVariation) || session.currentPly > 0;
  const canStepForward = activeVariation
    ? activeVariation.currentPly < activeVariation.moves.length
    : session.currentPly < session.moves.length;

  const tabItems = useMemo(
    () => [
      {
        id: 'moves' as const,
        label: 'Ходы',
        count: session.moves.length,
        icon: <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />,
      },
      {
        id: 'info' as const,
        label: 'О партии',
        icon: <Info className="w-3.5 h-3.5" strokeWidth={1.75} />,
      },
      {
        id: 'position' as const,
        label: 'Позиция',
        icon: <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />,
      },
    ],
    [session.moves.length]
  );

  const hasContent =
    session.source !== 'empty' ||
    session.moves.length > 0 ||
    session.variations.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Анализ партий"
        description="Разбор ходов в SAN, импорт и экспорт PGN, загрузка позиций FEN и проверка вариантов."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Анализ'}]}
        secondaryAction={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setImportModalOpen(true)}
            leftIcon={<Upload className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Импорт PGN
          </Button>
        }
        action={
          <Button
            variant="primary"
            size="sm"
            onClick={handleExportPgn}
            leftIcon={<Download className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Экспорт PGN
          </Button>
        }
      />

      {linkedGame && (
        <Card
          padding="sm"
          className="text-[12.5px] text-text-secondary flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="min-w-0">
            <span>
              Выбранная запись:{' '}
              <strong className="text-text-primary">{linkedGame.whiteName}</strong>{' '}
              <span className="tabular-nums mx-1">{linkedGame.score}</span>{' '}
              <strong className="text-text-primary">{linkedGame.blackName}</strong>{' '}
              <span className="text-text-muted">({linkedGame.timeAgo})</span>
            </span>
            <span className="mx-2 text-text-muted hidden sm:inline">·</span>
            <span className="block sm:inline text-[12px] text-text-muted">
              Серверный архив PGN ещё не подключён
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setImportModalOpen(true)}
            >
              Загрузить PGN
            </Button>
            {savedLocalMatch && (
              <Button
                variant="subtle"
                size="sm"
                onClick={handleLoadLocalGame}
              >
                Открыть локальную партию
              </Button>
            )}
          </div>
        </Card>
      )}

      {!linkedGame && savedLocalMatch && session.source === 'empty' && (
        <Card
          padding="sm"
          className="text-[12.5px] text-text-secondary flex flex-wrap items-center justify-between gap-2.5"
        >
          <span>
            В локальной игре найдена партия ({savedLocalMatch.moves.length} ход., контроль{' '}
            <span className="tabular-nums font-medium text-text-primary">
              {savedLocalMatch.timeControl.displayTime}
            </span>
            ).
          </span>
          <Button
            variant="subtle"
            size="sm"
            onClick={handleLoadLocalGame}
            leftIcon={<Play className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Загрузить в анализ
          </Button>
        </Card>
      )}

      {/* Workspace Grid: Left Chessboard Zone + Right Analysis Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,540px)_minmax(0,1fr)] gap-5 items-start">
        {/* Zone A: Chessboard + Position Context + Navigation */}
        <section
          aria-label="Доска анализа"
          className="w-full max-w-[540px] mx-auto xl:mx-0 space-y-2.5 min-w-0"
        >
          <div className="rounded-subcard bg-surface border border-border-subtle px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={positionInfo.turn === 'w' ? 'default' : 'info'} size="sm">
                Ход: {positionInfo.turn === 'w' ? 'Белые' : 'Чёрные'}
              </Badge>

              {positionInfo.isCheckmate ? (
                <Badge
                  variant="success"
                  size="sm"
                  icon={<Trophy className="w-3 h-3" strokeWidth={1.75} />}
                >
                  Мат
                </Badge>
              ) : positionInfo.isStalemate ? (
                <Badge variant="warning" size="sm">
                  Пат
                </Badge>
              ) : positionInfo.isDraw ? (
                <Badge variant="warning" size="sm">
                  Ничья
                </Badge>
              ) : positionInfo.inCheck ? (
                <Badge
                  variant="danger"
                  size="sm"
                  icon={<ShieldAlert className="w-3 h-3" strokeWidth={1.75} />}
                >
                  Шах
                </Badge>
              ) : null}

              {activeVariation ? (
                <Badge variant="warning" size="sm" data-active-line="variation">
                  Вариант {activeVariationIndex + 1} ({activeVariation.currentPly}/
                  {activeVariation.moves.length})
                </Badge>
              ) : hasContent ? (
                <Badge variant="success" size="sm" data-active-line="mainline">
                  Основная линия
                </Badge>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              {activeVariation && (
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => setSession((prev) => returnToMainLine(prev))}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                >
                  К основной линии
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
                leftIcon={<ArrowUpDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
              >
                Перевернуть
              </Button>
            </div>
          </div>

          <ChessBoard
            fen={activeFen}
            orientation={orientation}
            mode="analysis"
            lastMove={activeLastMove}
            onMove={handleBoardMove}
            ariaLabel="Шахматная доска для анализа позиции"
          />

          {/* Move Navigation Controls */}
          <div className="rounded-subcard bg-surface border border-border-subtle px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSession((prev) => goToActiveLineStart(prev))}
                disabled={!canStepBack}
                aria-label="В начало партии"
              >
                <ChevronsLeft className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSession((prev) => stepAnalysisPly(prev, -1))}
                disabled={!canStepBack}
                aria-label="Предыдущий ход"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSession((prev) => stepAnalysisPly(prev, 1))}
                disabled={!canStepForward}
                aria-label="Следующий ход"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSession((prev) => goToActiveLineEnd(prev))}
                disabled={!canStepForward}
                aria-label="В конец партии"
              >
                <ChevronsRight className="w-4 h-4" strokeWidth={1.75} />
              </Button>
            </div>

            <div className="flex items-center gap-2.5">
              <span
                data-analysis-progress="true"
                className="text-[12px] text-text-muted tabular-nums whitespace-nowrap"
              >
                {activeVariation
                  ? `Вариант ${activeVariation.currentPly} / ${activeVariation.moves.length}`
                  : `Ход ${session.currentPly} / ${session.moves.length}`}
              </span>
              {hasContent && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleResetWorkspace}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
                >
                  Сброс
                </Button>
              )}
            </div>
          </div>

          {activeVariation && (
            <div className="rounded-control bg-elevated border border-border-subtle px-3.5 py-2 text-[12px] font-mono text-text-secondary flex flex-wrap items-center justify-between gap-2">
              <span className="truncate">
                Вариант {activeVariationIndex + 1}:{' '}
                <strong className="text-text-primary">
                  {activeVariation.moves
                    .slice(0, activeVariation.currentPly)
                    .map((m) => formatVariationMoveLabel(m))
                    .join(' ')}
                </strong>
              </span>
              <span className="text-[11.5px] font-sans text-text-muted">
                Основная запись сохранена ({session.moves.length})
              </span>
            </div>
          )}
        </section>

        {/* Zone B: Right Analysis Panel */}
        <Card
          as="section"
          padding="lg"
          aria-label="Панель анализа"
          className="w-full max-w-[560px] mx-auto xl:mx-0 xl:max-w-[480px] space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-divider">
            <Tabs
              items={tabItems}
              value={activeTab}
              onChange={setActiveTab}
              ariaLabel="Разделы панели анализа"
              variant="segmented"
            />
          </div>

          {activeTab === 'moves' && (
            <AnalysisMovesTab
              moves={session.moves}
              currentPly={session.currentPly}
              variations={session.variations}
              activeVariationId={session.activeVariationId}
              isCustomFenSource={session.source === 'fen'}
              hasLocalGameAvailable={Boolean(savedLocalMatch)}
              onSelectPly={(ply) => setSession((prev) => goToAnalysisPly(prev, ply))}
              onReturnToMainLine={() =>
                setSession((prev) => returnToMainLine(prev))
              }
              onSelectVariation={(variationId) =>
                setSession((prev) => selectAnalysisVariation(prev, variationId))
              }
              onSelectVariationPly={(variationId, varPly) =>
                setSession((prev) => goToVariationPly(prev, variationId, varPly))
              }
              onRemoveVariation={(variationId) =>
                setSession((prev) => removeAnalysisVariation(prev, variationId))
              }
              onOpenImport={() => setImportModalOpen(true)}
              onLoadLocalGame={handleLoadLocalGame}
            />
          )}

          {activeTab === 'info' && (
            <AnalysisGameInfoTab
              metadata={session.metadata}
              movesCount={session.moves.length}
              variationsCount={session.variations.length}
            />
          )}

          {activeTab === 'position' && (
            <AnalysisPositionTab
              activeFen={activeFen}
              engineSlot={engineSlot}
              onLoadFen={handleLoadFen}
            />
          )}
        </Card>
      </div>

      <PgnImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportPgn}
      />
    </div>
  );
};
