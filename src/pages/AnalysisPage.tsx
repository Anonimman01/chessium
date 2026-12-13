import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  BarChart2,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileText,
  Info,
  RotateCcw,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Trophy,
  Upload,
} from 'lucide-react';
import {useSearchParams} from 'react-router-dom';
import {
  AnalysisSessionState,
  BoardOrientation,
  BoardPiece,
  ChessGameState,
  DatabaseGameEntry,
  PieceColor,
  STANDARD_INITIAL_FEN,
  SavedAnalysisEntry,
  applyAnalysisBoardMove,
  buildEngineSlotPlaceholder,
  buildPgnExportFilename,
  createAnalysisFromLocalGame,
  createEmptyAnalysisState,
  deleteSavedAnalysis,
  detectOpeningFromMoves,
  evaluatePosition,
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
  listSavedAnalyses,
  loadFenForAnalysis,
  loadLastAnalysisSession,
  loadSavedLocalGame,
  parseFenPosition,
  removeAnalysisVariation,
  resolveAnalysisKeyboardAction,
  returnToMainLine,
  saveLastAnalysisSession,
  saveNamedAnalysis,
  selectAnalysisVariation,
  stepAnalysisPly,
} from '../chess';
import {
  AnalysisDatabasePanel,
  AnalysisGameInfoTab,
  AnalysisHubMenu,
  AnalysisMovesTab,
  AnalysisPositionTab,
  AnalysisSavedPanel,
  AnalysisSetupPanel,
  EvaluationBar,
  PgnImportModal,
  SetupToolSelection,
  buildSetupFen,
  parseBoardPiecesFromFen,
} from '../components/analysis';
import {ChessBoard, ChessMovePayload} from '../components/chess';
import {Button, Tabs} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {useChessiumSettings} from '../hooks';
import {
  deleteCloudSavedAnalysis,
  enqueueAnalysisOp,
  fetchCloudSavedAnalyses,
  flushPendingAnalysisOps,
  loadAnalysisSyncQueue,
  loadCloudAnalysesCache,
  mergeSavedAnalysesLists,
  saveCloudAnalysesCache,
  upsertCloudSavedAnalysis,
} from '../lib/supabase/analysisService';
import {supabase} from '../lib/supabase/client';
import {RECENT_GAMES} from '../utils/dashboardLogic';

type AnalysisPanelTab = 'moves' | 'info' | 'position';
type AnalysisPanelView = 'menu' | 'workspace' | 'setup' | 'database' | 'saved';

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

const PlayerSilhouetteAvatar: React.FC<{color: PieceColor}> = ({color}) => {
  const isWhite = color === 'w';
  return (
    <div
      aria-hidden="true"
      className={`w-8 h-8 rounded-[6px] flex items-center justify-center shrink-0 border ${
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

interface ResolvedAnalysisEntry {
  savedLocalMatch: ChessGameState | null;
  previousSession: AnalysisSessionState | null;
  savedAnalyses: SavedAnalysisEntry[];
  session: AnalysisSessionState;
  panelView: AnalysisPanelView;
}

function resolveAnalysisFromUrl(searchParams: URLSearchParams): ResolvedAnalysisEntry {
  const savedLocalResult = loadSavedLocalGame();
  const savedLocalMatch =
    savedLocalResult.ok && savedLocalResult.data.game.moves.length > 0
      ? savedLocalResult.data.game
      : null;
  const savedAnalyses = listSavedAnalyses();
  const previousSession = loadLastAnalysisSession();

  const sourceParam = searchParams.get('source');
  const savedParam = searchParams.get('saved');
  const gameParam = searchParams.get('game');
  const hasExplicitParam = Boolean(sourceParam || savedParam || gameParam);

  if (sourceParam === 'local_game' && savedLocalMatch) {
    return {
      savedLocalMatch,
      previousSession,
      savedAnalyses,
      session: createAnalysisFromLocalGame(savedLocalMatch),
      panelView: 'workspace',
    };
  }

  if (savedParam) {
    const savedEntry = savedAnalyses.find((entry) => entry.id === savedParam);
    if (savedEntry) {
      return {
        savedLocalMatch,
        previousSession,
        savedAnalyses,
        session: savedEntry.session,
        panelView: 'workspace',
      };
    }
  }

  if (gameParam) {
    const linkedGame = RECENT_GAMES.find((g) => g.id === gameParam) ?? null;
    if (linkedGame) {
      const imported = importPgnForAnalysis(linkedGame.pgn);
      if (imported.ok) {
        return {
          savedLocalMatch,
          previousSession,
          savedAnalyses,
          session: {
            ...imported.state,
            source: 'linked_record',
            metadata: {
              ...imported.state.metadata,
              sourceLabel: 'Демо-партия',
            },
          },
          panelView: 'workspace',
        };
      }

      return {
        savedLocalMatch,
        previousSession,
        savedAnalyses,
        session: createEmptyAnalysisState({
          source: 'linked_record',
          metadata: {
            white: linkedGame.whiteName,
            black: linkedGame.blackName,
            result: linkedGame.score,
            date: linkedGame.timeAgo,
            timeControl: 'Не указан',
            sourceLabel: 'Демо-партия',
          },
        }),
        panelView: 'workspace',
      };
    }
  }

  if (hasExplicitParam && previousSession) {
    return {
      savedLocalMatch,
      previousSession,
      savedAnalyses,
      session: previousSession,
      panelView: 'workspace',
    };
  }

  return {
    savedLocalMatch,
    previousSession,
    savedAnalyses,
    session: createEmptyAnalysisState(),
    panelView: 'menu',
  };
}

export const AnalysisPage: React.FC = () => {
  const {settings} = useChessiumSettings();
  const {authStatus, user} = useAuth();
  const isAuthenticated =
    authStatus === 'authenticated' && Boolean(user) && Boolean(supabase);

  const [searchParams] = useSearchParams();
  const searchKey = searchParams.toString();

  const [initialResolved] = useState<ResolvedAnalysisEntry>(() =>
    resolveAnalysisFromUrl(searchParams)
  );

  const [savedLocalMatch, setSavedLocalMatch] = useState<ChessGameState | null>(
    initialResolved.savedLocalMatch
  );
  const [previousSession, setPreviousSession] = useState<AnalysisSessionState | null>(
    initialResolved.previousSession
  );
  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysisEntry[]>(() => {
    if (authStatus === 'authenticated' && user) {
      return mergeSavedAnalysesLists(
        loadCloudAnalysesCache(user.id),
        loadAnalysisSyncQueue(user.id)
      );
    }
    return initialResolved.savedAnalyses;
  });
  const [session, setSession] = useState<AnalysisSessionState>(initialResolved.session);
  const [panelView, setPanelView] = useState<AnalysisPanelView>(initialResolved.panelView);
  const [activeTab, setActiveTab] = useState<AnalysisPanelTab>('moves');
  const [activeSavedId, setActiveSavedId] = useState<string | null>(() =>
    searchParams.get('saved')
  );
  const [analysisSyncError, setAnalysisSyncError] = useState<string | null>(null);
  const isInitialMountRef = useRef(true);
  const cloudSyncSeqRef = useRef(0);
  const cloudMutationChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const params = new URLSearchParams(searchKey);
    const next = resolveAnalysisFromUrl(params);
    setSavedLocalMatch(next.savedLocalMatch);
    setPreviousSession(next.previousSession);
    if (!isAuthenticated) {
      setSavedAnalyses(next.savedAnalyses);
    }
    setSession(next.session);
    setPanelView(next.panelView);
    setActiveTab('moves');
    setActiveSavedId(params.get('saved'));
  }, [searchKey, isAuthenticated]);

  // Sync saved analyses with Supabase for authenticated users without overwriting guest localStorage
  useEffect(() => {
    if (!isAuthenticated || !user || !supabase) {
      setSavedAnalyses(listSavedAnalyses());
      setAnalysisSyncError(null);
      return;
    }

    const client = supabase;
    const userId = user.id;

    // Seed from user-scoped cloud cache immediately (never guest localStorage)
    const cachedMerged = mergeSavedAnalysesLists(
      loadCloudAnalysesCache(userId),
      loadAnalysisSyncQueue(userId)
    );
    setSavedAnalyses(cachedMerged);

    const syncCloud = async () => {
      const seq = ++cloudSyncSeqRef.current;
      const flushRes = await flushPendingAnalysisOps(client, userId);
      const fetchRes = await fetchCloudSavedAnalyses(client, userId);
      if (seq !== cloudSyncSeqRef.current) return;

      if (fetchRes.ok) {
        const merged = mergeSavedAnalysesLists(
          fetchRes.entries,
          flushRes.remaining
        );
        setSavedAnalyses(merged);
        saveCloudAnalysesCache(userId, merged);
        setAnalysisSyncError(flushRes.lastError ?? null);

        const requestedSavedId = new URLSearchParams(searchKey).get('saved');
        if (requestedSavedId) {
          const matched = merged.find((e) => e.id === requestedSavedId);
          if (matched) {
            setSession(matched.session);
            setPanelView('workspace');
            setActiveSavedId(matched.id);
          }
        }
      } else {
        const remaining = loadAnalysisSyncQueue(userId);
        const fallbackMerged = mergeSavedAnalysesLists(
          loadCloudAnalysesCache(userId),
          remaining
        );
        setSavedAnalyses(fallbackMerged);
        setAnalysisSyncError(fetchRes.error);
      }
    };

    void syncCloud();

    const handleOnline = () => {
      void syncCloud();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isAuthenticated, user, searchKey]);

  const [orientation, setOrientation] = useState<BoardOrientation>('w');
  const [showEvalBar, setShowEvalBar] = useState(true);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [justExported, setJustExported] = useState(false);
  const savedTimerRef = useRef<number | null>(null);
  const exportedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
      if (exportedTimerRef.current !== null) window.clearTimeout(exportedTimerRef.current);
    };
  }, []);

  // Interactive Setup Board state
  const [setupPieces, setSetupPieces] = useState<Record<string, BoardPiece>>(
    () => parseBoardPiecesFromFen(STANDARD_INITIAL_FEN).pieces
  );
  const [setupTurn, setSetupTurn] = useState<PieceColor>('w');
  const [setupCastling, setSetupCastling] = useState({K: true, Q: true, k: true, q: true});
  const [setupTool, setSetupTool] = useState<SetupToolSelection>({
    kind: 'piece',
    color: 'w',
    type: 'q',
  });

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

  const evaluation = useMemo(() => {
    const targetFen =
      panelView === 'setup'
        ? buildSetupFen(setupPieces, setupTurn, setupCastling)
        : activeFen;
    return evaluatePosition(targetFen);
  }, [panelView, setupPieces, setupTurn, setupCastling, activeFen]);

  const activeOpening = useMemo(() => {
    if (activeVariation) {
      const combined = [
        ...session.moves.slice(0, activeVariation.basePly),
        ...activeVariation.moves.slice(0, activeVariation.currentPly),
      ];
      return detectOpeningFromMoves(combined);
    }
    return detectOpeningFromMoves(session.moves, session.currentPly);
  }, [session.moves, session.currentPly, activeVariation]);

  // Persist last active analysis session automatically
  useEffect(() => {
    if (session.moves.length > 0 || session.variations.length > 0 || session.source !== 'empty') {
      saveLastAnalysisSession(session);
      setPreviousSession(session);
    }
  }, [session]);

  // Keyboard navigation: ArrowLeft / ArrowRight / Home / End
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (importModalOpen || panelView === 'setup') return;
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
  }, [importModalOpen, panelView]);

  const handleBoardMove = useCallback(
    (move: ChessMovePayload) => {
      setSession((prev) => {
        const next = applyAnalysisBoardMove(prev, move);
        return next ?? prev;
      });
      if (panelView === 'menu') {
        setPanelView('workspace');
        setActiveTab('moves');
      }
    },
    [panelView]
  );

  const handleOpenSetup = useCallback(() => {
    const parsed = parseBoardPiecesFromFen(activeFen);
    setSetupPieces(parsed.pieces);
    setSetupTurn(parsed.turn);
    setSetupCastling(parsed.castling);
    setPanelView('setup');
  }, [activeFen]);

  const handleSetupSquareClick = useCallback(
    (square: string) => {
      if (panelView !== 'setup') return;
      setSetupPieces((prev) => {
        const next = {...prev};
        if (setupTool.kind === 'erase') {
          delete next[square];
          return next;
        }
        const existing = next[square];
        if (
          existing &&
          existing.color === setupTool.color &&
          existing.type === setupTool.type
        ) {
          delete next[square];
        } else {
          next[square] = {color: setupTool.color, type: setupTool.type};
        }
        return next;
      });
    },
    [panelView, setupTool]
  );

  const handleApplySetupPresetFen = useCallback((fen: string) => {
    const parsed = parseBoardPiecesFromFen(fen);
    setSetupPieces(parsed.pieces);
    setSetupTurn(parsed.turn);
    setSetupCastling(parsed.castling);
  }, []);

  const handleClearSetupBoard = useCallback(() => {
    setSetupPieces({});
    setSetupCastling({K: false, Q: false, k: false, q: false});
  }, []);

  const handleAnalyzeSetup = useCallback((): {ok: true} | {ok: false; error: string} => {
    const fen = buildSetupFen(setupPieces, setupTurn, setupCastling);
    const res = loadFenForAnalysis(fen);
    if (!res.ok) {
      return {ok: false, error: 'Позиция должна содержать ровно по одному белому и чёрному королю без невозможных шахов.'};
    }
    setSession(res.state);
    setActiveSavedId(null);
    setPanelView('workspace');
    setActiveTab('moves');
    return {ok: true};
  }, [setupPieces, setupTurn, setupCastling]);

  const handleImportPgn = useCallback(
    (rawPgn: string): {ok: true} | {ok: false; error: string} => {
      const res = importPgnForAnalysis(rawPgn);
      if (!res.ok) {
        return {ok: false, error: res.error};
      }
      setSession(res.state);
      setActiveSavedId(null);
      setPanelView('workspace');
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
    setJustExported(true);
    if (exportedTimerRef.current !== null) window.clearTimeout(exportedTimerRef.current);
    exportedTimerRef.current = window.setTimeout(() => setJustExported(false), 1800);
  }, [session, activeVariationIndex]);

  const handleLoadFen = useCallback(
    (fenInput: string): {ok: true} | {ok: false; error: string} => {
      const res = loadFenForAnalysis(fenInput);
      if (!res.ok) {
        return {ok: false, error: res.error};
      }
      setSession(res.state);
      setActiveSavedId(null);
      setPanelView('workspace');
      return {ok: true};
    },
    []
  );

  const handleLoadLocalGame = useCallback(() => {
    if (!savedLocalMatch) return;
    setSession(createAnalysisFromLocalGame(savedLocalMatch));
    setActiveSavedId(null);
    setPanelView('workspace');
    setActiveTab('moves');
  }, [savedLocalMatch]);

  const handleLoadDatabaseEntry = useCallback((entry: DatabaseGameEntry) => {
    const res = importPgnForAnalysis(entry.pgn);
    if (!res.ok) return;
    setSession({
      ...res.state,
      currentPly: entry.category === 'opening' ? res.state.moves.length : 0,
      metadata: {
        ...res.state.metadata,
        sourceLabel: entry.category === 'opening' ? 'База дебютов' : 'Партия мастера',
      },
    });
    setActiveSavedId(null);
    setPanelView('workspace');
    setActiveTab('moves');
  }, []);

  const handleLoadPrevious = useCallback(() => {
    if (previousSession) {
      setSession(previousSession);
      setActiveSavedId(null);
      setPanelView('workspace');
      setActiveTab('moves');
      return;
    }
    if (savedLocalMatch) {
      handleLoadLocalGame();
    }
  }, [previousSession, savedLocalMatch, handleLoadLocalGame]);

  const handleSaveAnalysis = useCallback(() => {
    const title = activeOpening
      ? activeOpening.name
      : session.metadata.white !== 'Не указан' && session.metadata.black !== 'Не указан'
        ? `${session.metadata.white} — ${session.metadata.black}`
        : `Разбор (${session.moves.length} ход.)`;

    if (isAuthenticated && user && supabase) {
      const targetId =
        activeSavedId && savedAnalyses.some((item) => item.id === activeSavedId)
          ? activeSavedId
          : `analysis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const entry: SavedAnalysisEntry = {
        id: targetId,
        title,
        savedAt: nowIso,
        movesCount: session.moves.length,
        openingName: activeOpening?.name,
        result: session.metadata.result,
        session,
      };

      setActiveSavedId(targetId);
      setSavedAnalyses((prev) => {
        const nextList = [entry, ...prev.filter((item) => item.id !== targetId)];
        saveCloudAnalysesCache(user.id, nextList);
        return nextList;
      });
      setJustSaved(true);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = window.setTimeout(() => setJustSaved(false), 1800);

      cloudMutationChainRef.current = cloudMutationChainRef.current.then(async () => {
        const res = await upsertCloudSavedAnalysis(supabase!, user.id, entry);
        if (!res.ok) {
          enqueueAnalysisOp({
            type: 'upsert',
            userId: user.id,
            entryId: entry.id,
            entry,
            queuedAt: nowIso,
          });
          setAnalysisSyncError(res.error);
        } else {
          setAnalysisSyncError(null);
        }
      });
      return;
    }

    const next = saveNamedAnalysis(title, session, activeOpening?.name);
    setSavedAnalyses(next);
    setJustSaved(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setJustSaved(false), 1800);
  }, [session, activeOpening, isAuthenticated, user, activeSavedId, savedAnalyses]);

  const handleResetWorkspace = useCallback(() => {
    setSession(createEmptyAnalysisState());
    setActiveSavedId(null);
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

  const whiteName =
    session.metadata.white !== 'Не указан' ? session.metadata.white : 'белые';
  const blackName =
    session.metadata.black !== 'Не указан' ? session.metadata.black : 'черные';

  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation === 'w' ? 'w' : 'b';
  const topName = topColor === 'w' ? whiteName : blackName;
  const bottomName = bottomColor === 'w' ? whiteName : blackName;

  const boardStatusText =
    panelView === 'setup'
      ? 'Режим расстановки'
      : positionInfo.isCheckmate
        ? 'Мат'
        : positionInfo.isStalemate
          ? 'Пат'
          : positionInfo.isDraw
            ? 'Ничья'
            : positionInfo.inCheck
              ? 'Шах'
              : null;

  return (
    <div className="w-full">
      <h1 className="sr-only">Анализ партий — Chessium</h1>

      {analysisSyncError && (
        <div
          role="status"
          className="max-w-[1160px] mx-auto mb-3 rounded-subcard bg-warning/10 border border-warning/30 px-3.5 py-2 text-[12px] text-warning"
        >
          Облачная синхронизация анализов временно недоступна — изменения сохранены в очереди браузера и будут отправлены автоматически.
        </div>
      )}

      {/* Chess.com-style Viewport-fitted Two-Column Analysis Layout */}
      <div className="max-w-[1160px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-4 xl:gap-5">
        {/* Left Zone: Vertical Eval Bar + Player Bars + Chessboard */}
        <section
          aria-label="Доска анализа"
          className="flex items-stretch justify-center gap-2 sm:gap-2.5 min-w-0 lg:flex-1"
        >
          {/* Vertical Evaluation Bar aligned precisely with the chessboard height */}
          <div className="flex flex-col py-[40px] shrink-0">
            <EvaluationBar
              evaluation={evaluation}
              orientation={orientation}
              visible={showEvalBar}
              className="flex-1"
            />
          </div>

          <div className="w-full max-w-[min(600px,calc(100vh-196px))] min-w-0 flex flex-col gap-2">
            {/* Top Player Bar (Chess.com style) */}
            <div className="h-[32px] flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <PlayerSilhouetteAvatar color={topColor} />
                <span className="text-[13.5px] font-semibold text-text-primary truncate">
                  {topName}
                </span>
                {panelView !== 'setup' && positionInfo.turn === topColor && !positionInfo.isGameOver && (
                  <span className="text-[11.5px] text-text-muted whitespace-nowrap">
                    · Ход
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowEvalBar((prev) => !prev)}
                  title={showEvalBar ? 'Скрыть шкалу оценки' : 'Показать шкалу оценки'}
                  aria-label={showEvalBar ? 'Скрыть шкалу оценки' : 'Показать шкалу оценки'}
                  aria-pressed={showEvalBar}
                  className={`w-8 h-8 rounded-control border flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target ${
                    showEvalBar
                      ? 'bg-elevated border-border-strong text-text-primary'
                      : 'bg-surface border-border-subtle text-text-muted hover:text-text-primary'
                  }`}
                >
                  <BarChart2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
                  title="Перевернуть доску"
                  aria-label="Перевернуть доску"
                  className="w-8 h-8 rounded-control bg-surface hover:bg-elevated border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer focus-ring touch-target"
                >
                  <ArrowUpDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenSetup}
                  title="Настроить позицию"
                  aria-label="Настроить позицию"
                  className={`w-8 h-8 rounded-control border flex items-center justify-center transition-colors cursor-pointer focus-ring touch-target ${
                    panelView === 'setup'
                      ? 'bg-accent-surface border-border-accent text-accent-text'
                      : 'bg-surface hover:bg-elevated border-border-subtle text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Settings className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Chessboard */}
            <div className="relative rounded-[8px] shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
              <ChessBoard
                fen={activeFen}
                piecesOverride={panelView === 'setup' ? setupPieces : undefined}
                orientation={orientation}
                mode="analysis"
                disabled={panelView === 'setup'}
                lastMove={panelView === 'setup' ? null : activeLastMove}
                boardTheme={settings.boardTheme}
                showLegalMoves={settings.showLegalMoves}
                onMove={handleBoardMove}
                onSquareClick={handleSetupSquareClick}
                ariaLabel="Шахматная доска для анализа позиции"
              />
            </div>

            {/* Bottom Player Bar */}
            <div className="h-[32px] flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <PlayerSilhouetteAvatar color={bottomColor} />
                <span className="text-[13.5px] font-semibold text-text-primary truncate">
                  {bottomName}
                </span>
                {panelView !== 'setup' && positionInfo.turn === bottomColor && !positionInfo.isGameOver && (
                  <span className="text-[11.5px] text-text-muted whitespace-nowrap">
                    · Ход
                  </span>
                )}
                {boardStatusText && (
                  <span
                    className={`inline-flex items-center gap-1 text-[12px] font-medium whitespace-nowrap ${
                      panelView !== 'setup' && positionInfo.isCheckmate
                        ? 'text-text-primary'
                        : 'text-warning'
                    }`}
                  >
                    {positionInfo.isCheckmate ? (
                      <Trophy className="w-3.5 h-3.5 text-success-text" strokeWidth={1.75} aria-hidden="true" />
                    ) : positionInfo.inCheck ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-[#f08b8b]" strokeWidth={1.75} aria-hidden="true" />
                    ) : null}
                    {boardStatusText}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 text-[12px] text-text-muted tabular-nums">
                {activeVariation ? (
                  <button
                    type="button"
                    onClick={() => setSession((prev) => returnToMainLine(prev))}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-gold font-medium cursor-pointer transition-colors whitespace-nowrap focus-ring touch-target"
                  >
                    <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>Вариант {activeVariationIndex + 1} · К основной</span>
                  </button>
                ) : hasContent ? (
                  <span data-analysis-progress="true">
                    Ход {session.currentPly} / {session.moves.length}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {/* Right Zone: Chess.com-style Unified Analysis Panel */}
        <aside
          aria-label="Панель анализа"
          className="w-full lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden"
        >
          {panelView === 'menu' && (
            <AnalysisHubMenu
              savedCount={savedAnalyses.length}
              hasLocalGame={Boolean(savedLocalMatch)}
              hasPreviousSession={Boolean(previousSession)}
              hasActiveMoves={hasContent}
              onSelectSetup={handleOpenSetup}
              onSelectNewAnalysis={() => {
                handleResetWorkspace();
                setPanelView('workspace');
                setActiveTab('moves');
              }}
              onOpenImportPgn={() => setImportModalOpen(true)}
              onLoadLocalGame={handleLoadLocalGame}
              onSelectDatabase={() => setPanelView('database')}
              onSelectSavedAnalyses={() => setPanelView('saved')}
              onSelectPositionTools={() => {
                setPanelView('workspace');
                setActiveTab('position');
              }}
              onLoadPrevious={handleLoadPrevious}
              onReturnToActiveMoves={() => {
                setPanelView('workspace');
                setActiveTab('moves');
              }}
            />
          )}

          {panelView === 'setup' && (
            <AnalysisSetupPanel
              pieces={setupPieces}
              turn={setupTurn}
              castling={setupCastling}
              selectedTool={setupTool}
              onSelectTool={setSetupTool}
              onChangeTurn={setSetupTurn}
              onToggleCastling={(flag) =>
                setSetupCastling((prev) => ({...prev, [flag]: !prev[flag]}))
              }
              onApplyPresetFen={handleApplySetupPresetFen}
              onClearBoard={handleClearSetupBoard}
              onAnalyzeSetup={handleAnalyzeSetup}
              onBack={() => setPanelView(hasContent ? 'workspace' : 'menu')}
            />
          )}

          {panelView === 'database' && (
            <AnalysisDatabasePanel
              onSelectEntry={handleLoadDatabaseEntry}
              onBack={() => setPanelView('menu')}
            />
          )}

          {panelView === 'saved' && (
            <AnalysisSavedPanel
              entries={savedAnalyses}
              onLoadEntry={(entry) => {
                setSession(entry.session);
                setActiveSavedId(entry.id);
                setPanelView('workspace');
                setActiveTab('moves');
              }}
              onDeleteEntry={(id) => {
                if (isAuthenticated && user && supabase) {
                  setSavedAnalyses((prev) => {
                    const nextList = prev.filter((item) => item.id !== id);
                    saveCloudAnalysesCache(user.id, nextList);
                    return nextList;
                  });
                  if (activeSavedId === id) {
                    setActiveSavedId(null);
                  }
                  cloudMutationChainRef.current = cloudMutationChainRef.current.then(async () => {
                    const res = await deleteCloudSavedAnalysis(supabase!, user.id, id);
                    if (!res.ok) {
                      enqueueAnalysisOp({
                        type: 'delete',
                        userId: user.id,
                        entryId: id,
                        queuedAt: new Date().toISOString(),
                      });
                      setAnalysisSyncError(res.error);
                    } else {
                      setAnalysisSyncError(null);
                    }
                  });
                  return;
                }
                setSavedAnalyses(deleteSavedAnalysis(id));
              }}
              onBack={() => setPanelView('menu')}
            />
          )}

          {panelView === 'workspace' && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Panel Top Header */}
              <div className="px-3.5 py-2.5 border-b border-border-divider flex items-center justify-between gap-2 shrink-0 bg-sidebar/60">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPanelView('menu')}
                    title="Меню анализа"
                    aria-label="Вернуться в меню анализа"
                    className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring shrink-0 touch-target"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <h2 className="text-[15px] font-semibold text-text-primary truncate">
                    Анализ партии
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveAnalysis}
                    title="Сохранить анализ"
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-[12px] font-medium text-text-secondary hover:text-text-primary cursor-pointer transition-colors whitespace-nowrap focus-ring touch-target"
                  >
                    {justSaved ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-success-text" strokeWidth={2} aria-hidden="true" />
                        <span className="text-success-text">Сохранено</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Сохранить</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    title="Импорт PGN"
                    aria-label="Импорт PGN"
                    className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
                  >
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleExportPgn}
                    title={justExported ? 'PGN экспортирован' : 'Экспорт PGN'}
                    aria-label={justExported ? 'PGN экспортирован' : 'Экспорт PGN'}
                    className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
                  >
                    {justExported ? (
                      <Check className="w-3.5 h-3.5 text-success-text" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Compact Live Evaluation & Opening Strip */}
              {showEvalBar && (
                <div className="px-3.5 py-2.5 border-b border-border-divider bg-sidebar/35 space-y-1.5 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-[5px] text-[12px] font-mono font-bold tabular-nums shrink-0 ${
                          evaluation.scorePawns >= 0
                            ? 'bg-[#f0f2f5] text-[#14161b]'
                            : 'bg-[#2a2926] text-[#f0f2f5] border border-[#3d3b36]'
                        }`}
                      >
                        {evaluation.evalLabel}
                      </span>
                      <span className="text-[12.5px] font-medium text-text-primary truncate">
                        {activeOpening
                          ? `${activeOpening.eco} · ${activeOpening.name}`
                          : session.moves.length === 0
                            ? 'Начальная позиция'
                            : 'Разбор позиции'}
                      </span>
                    </div>
                  </div>

                  {evaluation.topLines.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      <span className="text-[11px] text-text-muted shrink-0">Лучшие:</span>
                      {evaluation.topLines.map((line, idx) => (
                        <button
                          key={`${line.san}-${idx}`}
                          type="button"
                          onClick={() =>
                            handleBoardMove({
                              from: line.from,
                              to: line.to,
                              promotion: line.promotion as ChessMovePayload['promotion'],
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-elevated hover:bg-[#222630] border border-border-subtle text-[11.5px] font-mono text-text-primary cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-ring"
                        >
                          <span className="text-text-muted tabular-nums">{line.evalLabel}</span>
                          <span className="font-semibold">{line.pvSan.join(' ')}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Segmented Panel Tabs */}
              <div className="px-3.5 py-2.5 border-b border-border-divider shrink-0">
                <Tabs
                  items={tabItems}
                  value={activeTab}
                  onChange={setActiveTab}
                  ariaLabel="Разделы панели анализа"
                  variant="segmented"
                />
              </div>

              {/* Tab Body */}
              <div className="flex-1 overflow-y-auto p-3.5 min-h-0">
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
                  <div className="space-y-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={handleOpenSetup}
                      leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />}
                    >
                      Открыть интерактивный редактор доски
                    </Button>
                    <AnalysisPositionTab
                      activeFen={activeFen}
                      engineSlot={engineSlot}
                      onLoadFen={handleLoadFen}
                    />
                  </div>
                )}
              </div>

              {/* Active Variation Banner (if branched) */}
              {activeVariation && (
                <div className="px-3.5 py-1.5 border-t border-border-divider bg-elevated/70 text-[11.5px] font-mono text-text-secondary flex items-center justify-between gap-2 shrink-0">
                  <span className="truncate">
                    Вариант {activeVariationIndex + 1}:{' '}
                    <strong className="text-text-primary">
                      {activeVariation.moves
                        .slice(0, activeVariation.currentPly)
                        .map((m) => formatVariationMoveLabel(m))
                        .join(' ')}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSession((prev) => returnToMainLine(prev))}
                    className="font-sans text-accent-text hover:underline cursor-pointer whitespace-nowrap shrink-0 focus-ring rounded-sm touch-target"
                  >
                    Основная ({session.moves.length})
                  </button>
                </div>
              )}

              {/* Bottom Playback Controls Bar */}
              <div className="px-3.5 py-2.5 border-t border-border-divider bg-sidebar/70 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSession((prev) => goToActiveLineStart(prev))}
                    disabled={!canStepBack}
                    aria-label="В начало партии"
                  >
                    <ChevronsLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSession((prev) => stepAnalysisPly(prev, -1))}
                    disabled={!canStepBack}
                    aria-label="Предыдущий ход"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSession((prev) => stepAnalysisPly(prev, 1))}
                    disabled={!canStepForward}
                    aria-label="Следующий ход"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSession((prev) => goToActiveLineEnd(prev))}
                    disabled={!canStepForward}
                    aria-label="В конец партии"
                  >
                    <ChevronsRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>

                <div className="flex items-center gap-1.5">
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
            </div>
          )}
        </aside>
      </div>

      <PgnImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportPgn}
      />
    </div>
  );
};
