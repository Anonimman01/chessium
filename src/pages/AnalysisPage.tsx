import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BarChart2,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  FileText,
  Info,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Star,
  Trophy,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {Chess} from 'chess.js';
import {useSearchParams} from 'react-router-dom';
import {
  ANALYSIS_UPDATED_EVENT,
  AnalysisSessionState,
  BoardOrientation,
  BoardPiece,
  DatabaseGameEntry,
  MoveClassification,
  PieceColor,
  PromotionPieceType,
  STANDARD_INITIAL_FEN,
  SavedAnalysisEntry,
  applyAnalysisBoardMove,
  buildEngineSlotPlaceholder,
  buildPgnExportFilename,
  computeMaterialBalance,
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
  EvaluationGraph,
  GameAnalysisProgressView,
  GameComparisonPanel,
  MOVE_CLASSIFICATION_META,
  MoveReviewCard,
  PgnImportModal,
  SetupToolSelection,
  buildSetupFen,
  parseBoardPiecesFromFen,
} from '../components/analysis';
import {
  ChessBoard,
  ChessBoardHintArrow,
  ChessBoardMoveBadge,
  ChessMovePayload,
  MaterialStrip,
} from '../components/chess';
import {ChessiumLogoIcon} from '../components/Icons';
import {Button, Tabs} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {useChessiumSettings, useHybridStockfishAnalysis, useUiPreferences} from '../hooks';
import {getBoardMaxWidthClass} from '../chess/uiPreferences';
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

interface CandidateLineStep {
  index: number;
  san: string;
  movePrefix: string | null;
  label: string;
  from: string;
  to: string;
  promotion?: PromotionPieceType;
  fenAfter: string;
}

function buildCandidateLineSteps(
  baseFen: string,
  pvSan: string[],
  maxPlies = 8
): CandidateLineStep[] {
  if (!pvSan || pvSan.length === 0) return [];
  try {
    const chess = new Chess(baseFen);
    const steps: CandidateLineStep[] = [];
    for (let i = 0; i < Math.min(maxPlies, pvSan.length); i += 1) {
      const sanToken = pvSan[i];
      const moveNumber = chess.moveNumber();
      const turn = chess.turn();
      const executed = chess.move(sanToken);
      if (!executed) break;

      const movePrefix =
        turn === 'w' ? `${moveNumber}.` : i === 0 ? `${moveNumber}...` : null;
      const label = `${moveNumber}${turn === 'w' ? '.' : '...'} ${executed.san}`;
      const promotion =
        executed.promotion === 'q' ||
        executed.promotion === 'r' ||
        executed.promotion === 'b' ||
        executed.promotion === 'n'
          ? executed.promotion
          : undefined;

      steps.push({
        index: i,
        san: executed.san,
        movePrefix,
        label,
        from: executed.from,
        to: executed.to,
        promotion,
        fenAfter: chess.fen(),
      });
    }
    return steps;
  } catch {
    return [];
  }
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
  previousSession: AnalysisSessionState | null;
  savedAnalyses: SavedAnalysisEntry[];
  session: AnalysisSessionState;
  panelView: AnalysisPanelView;
}

function resolveAnalysisFromUrl(
  searchParams: URLSearchParams,
  scopeKey: string | null
): ResolvedAnalysisEntry {
  if (!scopeKey) {
    return {
      previousSession: null,
      savedAnalyses: [],
      session: createEmptyAnalysisState(),
      panelView: 'menu',
    };
  }

  const savedAnalyses =
    scopeKey === 'guest'
      ? listSavedAnalyses()
      : mergeSavedAnalysesLists(
          loadCloudAnalysesCache(scopeKey.slice('user:'.length)),
          loadAnalysisSyncQueue(scopeKey.slice('user:'.length))
        );
  const previousSession = loadLastAnalysisSession(scopeKey);
  const savedParam = searchParams.get('saved');
  const sourceParam = searchParams.get('source');

  if (savedParam) {
    const savedEntry = savedAnalyses.find((entry) => entry.id === savedParam);
    if (savedEntry) {
      return {
        previousSession,
        savedAnalyses,
        session: savedEntry.session,
        panelView: 'workspace',
      };
    }
  }

  if (sourceParam === 'last' && previousSession) {
    return {
      previousSession,
      savedAnalyses,
      session: previousSession,
      panelView: 'workspace',
    };
  }

  return {
    previousSession,
    savedAnalyses,
    session: createEmptyAnalysisState(),
    panelView: 'menu',
  };
}

export const AnalysisPage: React.FC = () => {
  const {settings} = useChessiumSettings();
  const {uiPrefs} = useUiPreferences();
  const {authStatus, user} = useAuth();
  const isAuthenticated =
    authStatus === 'authenticated' && Boolean(user) && Boolean(supabase);

  const analysisScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (authStatus === 'authenticated' && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, user]);

  const [searchParams, setSearchParams] = useSearchParams();
  const searchKey = searchParams.toString();

  const [initialResolved] = useState<ResolvedAnalysisEntry>(() =>
    resolveAnalysisFromUrl(searchParams, analysisScopeKey)
  );

  const [previousSession, setPreviousSession] = useState<AnalysisSessionState | null>(
    initialResolved.previousSession
  );
  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysisEntry[]>(
    initialResolved.savedAnalyses
  );
  const [session, setSession] = useState<AnalysisSessionState>(initialResolved.session);
  const [panelView, setPanelView] = useState<AnalysisPanelView>(initialResolved.panelView);
  const [activeTab, setActiveTab] = useState<AnalysisPanelTab>('moves');
  const [activeSavedId, setActiveSavedId] = useState<string | null>(() =>
    searchParams.get('saved')
  );
  const [analysisSyncError, setAnalysisSyncError] = useState<string | null>(null);
  const isInitialMountRef = useRef(true);
  const prevScopeKeyRef = useRef<string | null>(analysisScopeKey);
  const cloudSyncSeqRef = useRef(0);
  const cloudMutationChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const scopeChanged = prevScopeKeyRef.current !== analysisScopeKey;
    prevScopeKeyRef.current = analysisScopeKey;

    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      if (!scopeChanged) return;
    }

    const params = new URLSearchParams(searchKey);
    const next = resolveAnalysisFromUrl(params, analysisScopeKey);
    setPreviousSession(next.previousSession);
    if (!isAuthenticated) {
      setSavedAnalyses(next.savedAnalyses);
    }
    setSession(next.session);
    setPanelView(next.panelView);
    setActiveTab('moves');
    setActiveSavedId(params.get('saved'));
  }, [searchKey, analysisScopeKey, isAuthenticated]);

  // Sync saved analyses with Supabase for authenticated users without touching guest localStorage
  useEffect(() => {
    if (authStatus === 'loading' || authStatus === 'error') {
      setSavedAnalyses([]);
      setAnalysisSyncError(null);
      return;
    }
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
        window.dispatchEvent(new Event(ANALYSIS_UPDATED_EVENT));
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
  }, [authStatus, isAuthenticated, user, searchKey]);

  const [orientation, setOrientation] = useState<BoardOrientation>(() =>
    searchParams.get('side') === 'b' ? 'b' : 'w'
  );
  const [showEvalBar, setShowEvalBar] = useState(true);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [justExported, setJustExported] = useState(false);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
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
  const materialBalance = useMemo(
    () => computeMaterialBalance(activeFen),
    [activeFen]
  );
  const engineSlot = useMemo(() => buildEngineSlotPlaceholder(session), [session]);

  const targetEvalFen = useMemo(
    () =>
      panelView === 'setup'
        ? buildSetupFen(setupPieces, setupTurn, setupCastling)
        : activeFen,
    [panelView, setupPieces, setupTurn, setupCastling, activeFen]
  );

  const gameIdentityKey = useMemo(
    () =>
      `${session.source}|${session.initialFen}|${session.moves.length}|${session.moves[0]?.san ?? ''}|${session.moves[session.moves.length - 1]?.san ?? ''}`,
    [session.source, session.initialFen, session.moves]
  );

  const {
    evaluation,
    engineDepth,
    engineSource,
    isEvaluatingPosition,
    engineMode,
    setEngineMode,
    analysisDepth,
    setAnalysisDepth,
    hasRemoteServer,
    queuePrompt,
    engineError,
    gameAnalysisProgress,
    gameReport,
    runFullGameAnalysis,
    cancelGameAnalysis,
    switchToFasterWasm,
  } = useHybridStockfishAnalysis(targetEvalFen, gameIdentityKey);

  const [showComparisonView, setShowComparisonView] = useState(false);
  const [retryChallenge, setRetryChallenge] = useState<{
    ply: number;
    fenBefore: string;
    playedSan: string;
    bestMoveSan: string;
    feedback: {tone: 'success' | 'error' | 'info'; text: string} | null;
  } | null>(null);
  const wasAnalyzingRef = useRef(false);
  const canceledAnalysisRef = useRef(false);
  const autoTriggerHandledRef = useRef<string | null>(null);

  const handleStartGameAnalysis = useCallback(() => {
    if (session.moves.length === 0) return;
    setIsAutoPlaying(false);
    setShowComparisonView(false);
    setRetryChallenge(null);
    canceledAnalysisRef.current = false;
    void runFullGameAnalysis(session.initialFen, session.moves);
  }, [session.initialFen, session.moves, runFullGameAnalysis]);

  const handleCancelGameAnalysis = useCallback(() => {
    canceledAnalysisRef.current = true;
    cancelGameAnalysis();
  }, [cancelGameAnalysis]);

  // 1-click post-game analysis: auto-run full review once when arriving with ?auto=1
  useEffect(() => {
    const params = new URLSearchParams(searchKey);
    const sideParam = params.get('side');
    if (sideParam === 'w' || sideParam === 'b') {
      setOrientation(sideParam);
    }

    if (
      params.get('auto') !== '1' ||
      panelView !== 'workspace' ||
      session.moves.length === 0 ||
      gameAnalysisProgress.running
    ) {
      return;
    }

    const triggerKey = `${gameIdentityKey}|${params.get('source') ?? ''}`;
    if (autoTriggerHandledRef.current === triggerKey) return;
    autoTriggerHandledRef.current = triggerKey;

    setIsAutoPlaying(false);
    setShowComparisonView(false);
    setRetryChallenge(null);
    canceledAnalysisRef.current = false;
    void runFullGameAnalysis(session.initialFen, session.moves);

    params.delete('auto');
    setSearchParams(params, {replace: true});
  }, [
    searchKey,
    panelView,
    session.initialFen,
    session.moves,
    gameIdentityKey,
    gameAnalysisProgress.running,
    runFullGameAnalysis,
    setSearchParams,
  ]);

  useEffect(() => {
    const prevRunning = wasAnalyzingRef.current;
    wasAnalyzingRef.current = gameAnalysisProgress.running;
    if (prevRunning && !gameAnalysisProgress.running) {
      if (!canceledAnalysisRef.current && gameReport) {
        setShowComparisonView(true);
      }
      canceledAnalysisRef.current = false;
    }
  }, [gameAnalysisProgress.running, gameReport]);

  useEffect(() => {
    setShowComparisonView(false);
    setRetryChallenge(null);
  }, [gameIdentityKey]);

  useEffect(() => {
    if (
      retryChallenge &&
      (Boolean(activeVariation) || session.currentPly !== retryChallenge.ply - 1)
    ) {
      setRetryChallenge(null);
    }
  }, [retryChallenge, activeVariation, session.currentPly]);

  const issuePlies = useMemo(() => {
    if (!gameReport) return [] as number[];
    const list: number[] = [];
    for (let ply = 1; ply <= gameReport.totalPlies; ply += 1) {
      const entry = gameReport.byPly[ply];
      if (!entry) continue;
      if (
        entry.classification === 'inaccuracy' ||
        entry.classification === 'mistake' ||
        entry.classification === 'miss' ||
        entry.classification === 'blunder'
      ) {
        list.push(ply);
      }
    }
    return list;
  }, [gameReport]);

  const handleJumpToNextIssue = useCallback(
    (filter?: MoveClassification) => {
      if (!gameReport) return;
      const targetPlies: number[] = [];
      for (let ply = 1; ply <= gameReport.totalPlies; ply += 1) {
        const entry = gameReport.byPly[ply];
        if (!entry) continue;
        if (filter) {
          if (entry.classification === filter) targetPlies.push(ply);
        } else if (
          entry.classification === 'inaccuracy' ||
          entry.classification === 'mistake' ||
          entry.classification === 'miss' ||
          entry.classification === 'blunder'
        ) {
          targetPlies.push(ply);
        }
      }
      if (targetPlies.length === 0) return;
      const nextPly =
        targetPlies.find((p) => p > session.currentPly) ?? targetPlies[0];
      setIsAutoPlaying(false);
      setRetryChallenge(null);
      setShowComparisonView(false);
      setActiveTab('moves');
      setSession((prev) => goToAnalysisPly(prev, nextPly));
    },
    [gameReport, session.currentPly]
  );

  const currentMoveAnalysis =
    !activeVariation && session.currentPly > 0 && gameReport
      ? gameReport.byPly[session.currentPly] ?? null
      : null;

  const [previewBestArrow, setPreviewBestArrow] = useState<{
    fen: string;
    from: string;
    to: string;
  } | null>(null);
  const [hoveredPreview, setHoveredPreview] = useState<{
    fen: string;
    lastMove: {from: string; to: string};
    label: string;
    arrows?: ChessBoardHintArrow[];
  } | null>(null);
  const [userAnnotationCount, setUserAnnotationCount] = useState(0);
  const [annotationsClearTrigger, setAnnotationsClearTrigger] = useState(0);

  useEffect(() => {
    if (previewBestArrow && previewBestArrow.fen !== activeFen) {
      setPreviewBestArrow(null);
    }
  }, [activeFen, previewBestArrow]);

  useEffect(() => {
    setHoveredPreview(null);
  }, [activeFen, panelView]);

  const currentMoveBadge = useMemo<ChessBoardMoveBadge | null>(() => {
    if (panelView !== 'workspace' || hoveredPreview || !currentMoveAnalysis || !activeLastMove?.to) {
      return null;
    }
    const meta = MOVE_CLASSIFICATION_META[currentMoveAnalysis.classification];
    return {
      square: activeLastMove.to,
      classification: currentMoveAnalysis.classification,
      title: `${currentMoveAnalysis.san} — ${meta.label}`,
    };
  }, [panelView, hoveredPreview, currentMoveAnalysis, activeLastMove]);

  const boardHintArrows = useMemo<ChessBoardHintArrow[]>(() => {
    if (panelView !== 'workspace' || !showEvalBar) return [];
    if (hoveredPreview) {
      return hoveredPreview.arrows ?? [];
    }
    if (retryChallenge && retryChallenge.feedback?.tone !== 'success') {
      return [];
    }
    if (previewBestArrow && previewBestArrow.fen === activeFen) {
      return [
        {
          from: previewBestArrow.from,
          to: previewBestArrow.to,
          color: '#d8b454',
          opacity: 0.86,
        },
      ];
    }
    const arrows: ChessBoardHintArrow[] = [];
    const topLine = evaluation.topLines[0];
    if (topLine) {
      arrows.push({
        from: topLine.from,
        to: topLine.to,
        color: '#66B85A',
        opacity: 0.82,
      });
    }
    const secondLine = evaluation.topLines[1];
    if (
      secondLine &&
      (!topLine || secondLine.from !== topLine.from || secondLine.to !== topLine.to)
    ) {
      arrows.push({
        from: secondLine.from,
        to: secondLine.to,
        color: '#4d9ae6',
        opacity: 0.42,
      });
    }
    return arrows;
  }, [
    panelView,
    showEvalBar,
    hoveredPreview,
    retryChallenge,
    previewBestArrow,
    activeFen,
    evaluation.topLines,
  ]);

  const handlePreviewBestMove = useCallback(() => {
    if (!currentMoveAnalysis?.bestMoveSan || session.currentPly <= 0) return;
    const prevPly = session.currentPly - 1;
    const prevFen =
      prevPly === 0
        ? session.initialFen
        : session.moves[prevPly - 1]?.fenAfter ?? session.initialFen;
    try {
      const chess = new Chess(prevFen);
      const parsedMove = chess.move(currentMoveAnalysis.bestMoveSan);
      if (parsedMove) {
        setSession((prev) => goToAnalysisPly(prev, prevPly));
        setPreviewBestArrow({
          fen: prevFen,
          from: parsedMove.from,
          to: parsedMove.to,
        });
      }
    } catch {
      // ignore invalid SAN
    }
  }, [currentMoveAnalysis, session.currentPly, session.initialFen, session.moves]);

  const handleHoverBestMove = useCallback(
    (hovering: boolean) => {
      if (!hovering) {
        setHoveredPreview(null);
        return;
      }
      if (!currentMoveAnalysis?.bestMoveSan || session.currentPly <= 0) return;
      const prevPly = session.currentPly - 1;
      const prevFen =
        prevPly === 0
          ? session.initialFen
          : session.moves[prevPly - 1]?.fenAfter ?? session.initialFen;
      try {
        const chess = new Chess(prevFen);
        const parsedMove = chess.move(currentMoveAnalysis.bestMoveSan);
        if (parsedMove) {
          setHoveredPreview({
            fen: chess.fen(),
            lastMove: {from: parsedMove.from, to: parsedMove.to},
            label: `Лучше: ${parsedMove.san}`,
            arrows: [
              {
                from: parsedMove.from,
                to: parsedMove.to,
                color: '#d8b454',
                opacity: 0.85,
              },
            ],
          });
        }
      } catch {
        // ignore invalid SAN
      }
    },
    [currentMoveAnalysis, session.currentPly, session.initialFen, session.moves]
  );

  const handlePlayCandidateSequence = useCallback(
    (steps: CandidateLineStep[], upToIndex: number) => {
      if (steps.length === 0 || upToIndex < 0) return;
      setIsAutoPlaying(false);
      setHoveredPreview(null);
      setRetryChallenge(null);
      setSession((prev) => {
        let nextState = prev;
        for (let i = 0; i <= Math.min(upToIndex, steps.length - 1); i += 1) {
          const step = steps[i];
          const updated = applyAnalysisBoardMove(nextState, {
            from: step.from,
            to: step.to,
            promotion: step.promotion,
          });
          if (!updated) break;
          nextState = updated;
        }
        return nextState;
      });
      if (panelView === 'menu') {
        setPanelView('workspace');
        setActiveTab('moves');
      }
    },
    [panelView]
  );

  const handleStartRetryMove = useCallback(() => {
    if (!currentMoveAnalysis?.bestMoveSan || session.currentPly <= 0) return;
    const prevPly = session.currentPly - 1;
    const prevFen =
      prevPly === 0
        ? session.initialFen
        : session.moves[prevPly - 1]?.fenAfter ?? session.initialFen;
    setIsAutoPlaying(false);
    setPreviewBestArrow(null);
    setSession((prev) => goToAnalysisPly(prev, prevPly));
    setRetryChallenge({
      ply: session.currentPly,
      fenBefore: prevFen,
      playedSan: currentMoveAnalysis.san,
      bestMoveSan: currentMoveAnalysis.bestMoveSan,
      feedback: null,
    });
  }, [currentMoveAnalysis, session.currentPly, session.initialFen, session.moves]);

  const handleBestAction = useCallback(() => {
    setIsAutoPlaying(false);
    const hasBetter =
      Boolean(currentMoveAnalysis) &&
      currentMoveAnalysis!.classification !== 'best' &&
      currentMoveAnalysis!.classification !== 'great' &&
      Boolean(currentMoveAnalysis!.bestMoveSan) &&
      currentMoveAnalysis!.bestMoveSan !== currentMoveAnalysis!.san;
    if (hasBetter) {
      handlePreviewBestMove();
      return;
    }
    const topLine = evaluation.topLines[0];
    if (topLine) {
      setPreviewBestArrow({
        fen: activeFen,
        from: topLine.from,
        to: topLine.to,
      });
    }
  }, [currentMoveAnalysis, handlePreviewBestMove, evaluation.topLines, activeFen]);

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

  // Persist last active analysis session automatically within active auth scope
  useEffect(() => {
    if (!analysisScopeKey) return;
    if (session.moves.length > 0 || session.variations.length > 0 || session.source !== 'empty') {
      saveLastAnalysisSession(session, analysisScopeKey);
      setPreviousSession(session);
    }
  }, [session, analysisScopeKey]);

  // Keyboard navigation: ArrowLeft / ArrowRight / Home / End
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (importModalOpen || panelView === 'setup') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const action = resolveAnalysisKeyboardAction(e.key, isTypingElement(e.target));
      if (!action) return;

      e.preventDefault();
      setIsAutoPlaying(false);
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
      if (retryChallenge && retryChallenge.feedback?.tone !== 'success') {
        try {
          const probe = new Chess(retryChallenge.fenBefore);
          const executed = probe.move({
            from: move.from,
            to: move.to,
            promotion: move.promotion ?? 'q',
          });
          if (!executed) return;

          const normalize = (san: string) => san.replace(/[+#!?]+$/g, '').trim();
          const tried = normalize(executed.san);
          if (tried === normalize(retryChallenge.bestMoveSan)) {
            setPreviewBestArrow({
              fen: retryChallenge.fenBefore,
              from: executed.from,
              to: executed.to,
            });
            setRetryChallenge((prev) =>
              prev
                ? {
                    ...prev,
                    feedback: {
                      tone: 'success',
                      text: `Верно! ${executed.san} — лучший ход движка.`,
                    },
                  }
                : null
            );
            return;
          }
          if (tried === normalize(retryChallenge.playedSan)) {
            setRetryChallenge((prev) =>
              prev
                ? {
                    ...prev,
                    feedback: {
                      tone: 'error',
                      text: `Это снова ход ${executed.san}. Попробуйте найти сильнейшее продолжение.`,
                    },
                  }
                : null
            );
            return;
          }
          setRetryChallenge((prev) =>
            prev
              ? {
                  ...prev,
                  feedback: {
                    tone: 'info',
                    text: `Вы сыграли ${executed.san}. Попробуйте ещё раз или посмотрите лучший ход (${prev.bestMoveSan}).`,
                  },
                }
              : null
          );
          return;
        } catch {
          return;
        }
      }

      if (retryChallenge) {
        setRetryChallenge(null);
      }

      setSession((prev) => {
        const next = applyAnalysisBoardMove(prev, move);
        return next ?? prev;
      });
      if (panelView === 'menu') {
        setPanelView('workspace');
        setActiveTab('moves');
      }
    },
    [panelView, retryChallenge]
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
    }
  }, [previousSession]);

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
      window.dispatchEvent(new Event(ANALYSIS_UPDATED_EVENT));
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
    window.dispatchEvent(new Event(ANALYSIS_UPDATED_EVENT));
    setJustSaved(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setJustSaved(false), 1800);
  }, [session, activeOpening, isAuthenticated, user, activeSavedId, savedAnalyses]);

  const handleResetWorkspace = useCallback(() => {
    setIsAutoPlaying(false);
    setShowComparisonView(false);
    setRetryChallenge(null);
    setSession(createEmptyAnalysisState());
    setActiveSavedId(null);
    setOrientation('w');
  }, []);

  const canStepBack = Boolean(activeVariation) || session.currentPly > 0;
  const canStepForward = activeVariation
    ? activeVariation.currentPly < activeVariation.moves.length
    : session.currentPly < session.moves.length;

  useEffect(() => {
    if (!isAutoPlaying) return;
    if (panelView !== 'workspace' || !canStepForward) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setSession((prev) => stepAnalysisPly(prev, 1));
    }, 1150);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying, panelView, canStepForward]);

  const canShowBestAction =
    (Boolean(currentMoveAnalysis) &&
      currentMoveAnalysis!.classification !== 'best' &&
      Boolean(currentMoveAnalysis!.bestMoveSan) &&
      currentMoveAnalysis!.bestMoveSan !== currentMoveAnalysis!.san) ||
    evaluation.topLines.length > 0;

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

  const hideBoardOnMobile =
    panelView === 'menu' || panelView === 'database' || panelView === 'saved';

  return (
    <div className={`w-full ${hideBoardOnMobile ? 'pb-4 lg:pb-0' : ''}`}>
      <h1 className="sr-only">Анализ партий — Chessium</h1>

      {analysisSyncError && (
        <div
          role="status"
          className="max-w-[1160px] mx-auto mb-3 rounded-subcard bg-warning/10 border border-warning/30 px-3.5 py-2 text-[12px] text-warning"
        >
          Облачная синхронизация анализов временно недоступна — изменения сохранены в очереди браузера и будут отправлены автоматически.
        </div>
      )}

      {panelView === 'workspace' && gameAnalysisProgress.running ? (
        <GameAnalysisProgressView
          completed={gameAnalysisProgress.completed}
          total={gameAnalysisProgress.total}
          source={gameAnalysisProgress.source}
          queuePrompt={queuePrompt}
          onCancel={handleCancelGameAnalysis}
          onSwitchToFasterWasm={switchToFasterWasm}
        />
      ) : (
      /* Chess.com-style Viewport-fitted Two-Column Analysis Layout */
      <div className="max-w-[1160px] mx-auto flex flex-col lg:flex-row lg:items-stretch lg:justify-center gap-3 sm:gap-4 xl:gap-5">
        {/* Left Zone: Vertical Eval Bar + Player Bars + Chessboard */}
        <section
          aria-label="Доска анализа"
          className={`${
            hideBoardOnMobile ? 'hidden lg:flex' : 'flex'
          } items-stretch justify-center gap-1.5 sm:gap-2.5 min-w-0 lg:flex-1`}
        >
          {/* Vertical Evaluation Bar aligned precisely with the chessboard height */}
          <div className="flex flex-col py-[34px] sm:py-[40px] shrink-0">
            <EvaluationBar
              evaluation={evaluation}
              orientation={orientation}
              visible={showEvalBar}
              className="flex-1"
            />
          </div>

          <div className={`w-full ${getBoardMaxWidthClass(uiPrefs.boardSize, 'analysis')} min-w-0 flex flex-col gap-1.5 sm:gap-2`}>
            {/* Top Player Bar (Chess.com style) */}
            <div className="h-[28px] sm:h-[32px] flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <PlayerSilhouetteAvatar color={topColor} />
                <span className="text-[13.5px] font-semibold text-text-primary truncate shrink-0 max-w-[48%] sm:max-w-[60%]">
                  {topName}
                </span>
                {panelView !== 'setup' && positionInfo.turn === topColor && !positionInfo.isGameOver && (
                  <span className="text-[11.5px] text-text-muted whitespace-nowrap shrink-0">
                    · Ход
                  </span>
                )}
                {panelView !== 'setup' && (
                  <MaterialStrip
                    capturedPieces={
                      topColor === 'w'
                        ? materialBalance.capturedByWhite
                        : materialBalance.capturedByBlack
                    }
                    capturedColor={topColor === 'w' ? 'b' : 'w'}
                    advantage={
                      topColor === 'w'
                        ? materialBalance.whiteAdvantage
                        : materialBalance.blackAdvantage
                    }
                    className="ml-0.5"
                  />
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
                fen={
                  panelView !== 'setup' && hoveredPreview
                    ? hoveredPreview.fen
                    : activeFen
                }
                piecesOverride={panelView === 'setup' ? setupPieces : undefined}
                orientation={orientation}
                mode="analysis"
                disabled={panelView === 'setup' || Boolean(hoveredPreview)}
                lastMove={
                  panelView === 'setup'
                    ? null
                    : hoveredPreview
                      ? hoveredPreview.lastMove
                      : activeLastMove
                }
                moveBadge={panelView === 'setup' ? null : currentMoveBadge}
                hintArrows={panelView === 'setup' ? null : boardHintArrows}
                allowAnnotations={panelView === 'workspace' && !hoveredPreview}
                annotationsClearTrigger={annotationsClearTrigger}
                onAnnotationsCountChange={setUserAnnotationCount}
                boardTheme={settings.boardTheme}
                showLegalMoves={settings.showLegalMoves}
                showCoordinates={uiPrefs.showCoordinates}
                onMove={handleBoardMove}
                onSquareClick={handleSetupSquareClick}
                ariaLabel="Шахматная доска для анализа позиции"
              />
              {panelView === 'workspace' && hoveredPreview && (
                <div
                  role="status"
                  className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1 rounded-full bg-canvas/85 backdrop-blur-xs border border-border-accent text-[11.5px] font-mono font-semibold text-accent-text shadow-lg whitespace-nowrap"
                >
                  Предпросмотр · {hoveredPreview.label}
                </div>
              )}
            </div>

            {/* Bottom Player Bar */}
            <div className="h-[28px] sm:h-[32px] flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <PlayerSilhouetteAvatar color={bottomColor} />
                <span className="text-[13.5px] font-semibold text-text-primary truncate shrink-0 max-w-[48%] sm:max-w-[60%]">
                  {bottomName}
                </span>
                {panelView !== 'setup' && positionInfo.turn === bottomColor && !positionInfo.isGameOver && (
                  <span className="text-[11.5px] text-text-muted whitespace-nowrap shrink-0">
                    · Ход
                  </span>
                )}
                {panelView !== 'setup' && (
                  <MaterialStrip
                    capturedPieces={
                      bottomColor === 'w'
                        ? materialBalance.capturedByWhite
                        : materialBalance.capturedByBlack
                    }
                    capturedColor={bottomColor === 'w' ? 'b' : 'w'}
                    advantage={
                      bottomColor === 'w'
                        ? materialBalance.whiteAdvantage
                        : materialBalance.blackAdvantage
                    }
                    className="ml-0.5"
                  />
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
                {panelView === 'workspace' && userAnnotationCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setAnnotationsClearTrigger((c) => c + 1)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle text-text-secondary hover:text-text-primary text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap focus-ring"
                  >
                    <X className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                    <span>Сбросить стрелки</span>
                  </button>
                ) : (
                  panelView === 'workspace' && (
                    <span className="hidden xl:inline text-[11px] text-text-muted">
                      ПКМ: стрелки и клетки
                    </span>
                  )
                )}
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

            {panelView === 'workspace' && hasContent && (
              <div className="lg:hidden grid grid-cols-5 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setSession((prev) => goToActiveLineStart(prev));
                  }}
                  disabled={!canStepBack}
                  aria-label="В начало партии"
                  className="h-10 rounded-[10px] bg-elevated hover:bg-[#242833] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle flex items-center justify-center text-text-primary transition-colors cursor-pointer focus-ring"
                >
                  <SkipBack className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setSession((prev) => stepAnalysisPly(prev, -1));
                  }}
                  disabled={!canStepBack}
                  aria-label="Предыдущий ход"
                  className="h-10 rounded-[10px] bg-elevated hover:bg-[#242833] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle flex items-center justify-center text-text-primary transition-colors cursor-pointer focus-ring"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsAutoPlaying((prev) => !prev)}
                  disabled={!canStepForward && !isAutoPlaying}
                  aria-label={isAutoPlaying ? 'Пауза' : 'Автопроигрывание'}
                  aria-pressed={isAutoPlaying}
                  className={`h-10 rounded-[10px] border flex items-center justify-center transition-colors cursor-pointer focus-ring disabled:opacity-35 disabled:pointer-events-none ${
                    isAutoPlaying
                      ? 'bg-[#22361f] border-[#66B85A]/70 text-[#eef6ed]'
                      : 'bg-elevated hover:bg-[#242833] border-border-subtle text-text-primary'
                  }`}
                >
                  {isAutoPlaying ? (
                    <Pause className="w-4 h-4" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setSession((prev) => stepAnalysisPly(prev, 1));
                  }}
                  disabled={!canStepForward}
                  aria-label="Следующий ход"
                  className="h-10 rounded-[10px] bg-elevated hover:bg-[#242833] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle flex items-center justify-center text-text-primary transition-colors cursor-pointer focus-ring"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setSession((prev) => goToActiveLineEnd(prev));
                  }}
                  disabled={!canStepForward}
                  aria-label="В конец партии"
                  className="h-10 rounded-[10px] bg-elevated hover:bg-[#242833] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle flex items-center justify-center text-text-primary transition-colors cursor-pointer focus-ring"
                >
                  <SkipForward className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Right Zone: Chess.com-style Unified Analysis Panel */}
        <aside
          aria-label="Панель анализа"
          className={`w-full ${
            hideBoardOnMobile ? 'max-w-[540px] mx-auto lg:max-w-none lg:mx-0' : ''
          } lg:w-[390px] xl:w-[420px] lg:h-[min(680px,calc(100vh-100px))] shrink-0 rounded-card bg-surface border border-border-subtle flex flex-col overflow-hidden`}
        >
          {panelView === 'menu' && (
            <AnalysisHubMenu
              savedCount={savedAnalyses.length}
              hasPreviousSession={Boolean(previousSession)}
              hasActiveMoves={hasContent}
              onSelectSetup={handleOpenSetup}
              onSelectNewAnalysis={() => {
                handleResetWorkspace();
                setPanelView('workspace');
                setActiveTab('moves');
              }}
              onOpenImportPgn={() => setImportModalOpen(true)}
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
                  window.dispatchEvent(new Event(ANALYSIS_UPDATED_EVENT));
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
                window.dispatchEvent(new Event(ANALYSIS_UPDATED_EVENT));
              }}
              onBack={() => setPanelView('menu')}
            />
          )}

          {panelView === 'workspace' &&
            !gameAnalysisProgress.running &&
            showComparisonView &&
            gameReport && (
              <GameComparisonPanel
                report={gameReport}
                currentPly={session.currentPly}
                whiteName={whiteName}
                blackName={blackName}
                onSelectPly={(ply) => {
                  setIsAutoPlaying(false);
                  setSession((prev) => goToAnalysisPly(prev, ply));
                }}
                onViewReport={() => {
                  setShowComparisonView(false);
                  setActiveTab('moves');
                  if (
                    session.moves.length > 0 &&
                    (session.currentPly === 0 ||
                      session.currentPly >= session.moves.length)
                  ) {
                    setSession((prev) => goToAnalysisPly(prev, 1));
                  }
                }}
                onReviewMistakes={(filter) => handleJumpToNextIssue(filter)}
                onBack={() => setShowComparisonView(false)}
                onRerun={handleStartGameAnalysis}
              />
            )}

          {panelView === 'workspace' &&
            !gameAnalysisProgress.running &&
            !(showComparisonView && gameReport) && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Clean Centered Header: ← Bookmark | ★ Анализ партии | Import PGN */}
              <div className="px-2.5 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0 bg-sidebar/50 border-b border-border-divider/70">
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setPanelView('menu');
                    }}
                    title="Меню анализа"
                    aria-label="Вернуться в меню анализа"
                    className="w-8 h-8 rounded-[8px] bg-elevated/90 hover:bg-[#242833] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAnalysis}
                    title={justSaved ? 'Сохранено' : 'Сохранить анализ'}
                    aria-label={justSaved ? 'Сохранено' : 'Сохранить анализ'}
                    className="w-8 h-8 rounded-[8px] bg-transparent hover:bg-elevated flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
                  >
                    {justSaved ? (
                      <Check className="w-4 h-4 text-accent-text" strokeWidth={2.25} aria-hidden="true" />
                    ) : (
                      <Bookmark className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 min-w-0 justify-center">
                  <ChessiumLogoIcon className="w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] shrink-0" />
                  <h2 className="text-[14px] sm:text-[15px] font-bold text-text-primary truncate whitespace-nowrap">
                    Анализ партии
                  </h2>
                </div>

                <div className="flex items-center justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    title="Импорт PGN"
                    aria-label="Импорт PGN"
                    className="w-8 h-8 rounded-[8px] bg-elevated/90 hover:bg-[#242833] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
                  >
                    <Upload className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* 3-Button Action Row */}
              <div className="px-2.5 sm:px-3.5 pt-2.5 pb-2 shrink-0 space-y-2">
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={handleBestAction}
                    disabled={!canShowBestAction}
                    className="h-9 px-1.5 sm:px-2 rounded-[9px] bg-[#191d25] hover:bg-[#242936] disabled:opacity-40 disabled:pointer-events-none border border-border-subtle flex items-center justify-center gap-1 sm:gap-1.5 text-[11.5px] sm:text-[12px] font-medium text-text-primary cursor-pointer transition-colors whitespace-nowrap focus-ring"
                  >
                    <Star className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={2} aria-hidden="true" />
                    <span className="truncate">Лучший</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartGameAnalysis}
                    disabled={session.moves.length === 0}
                    className="h-9 px-1.5 sm:px-2 rounded-[9px] bg-[#20361e] hover:bg-[#284425] disabled:opacity-40 disabled:pointer-events-none border border-[#66B85A]/75 flex items-center justify-center gap-1 sm:gap-1.5 text-[11.5px] sm:text-[12px] font-semibold text-[#eef7ed] cursor-pointer transition-colors whitespace-nowrap focus-ring"
                  >
                    <BarChart2 className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={2} aria-hidden="true" />
                    <span className="truncate">{gameReport ? 'Повторить' : 'Разбор'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setRetryChallenge(null);
                      setSession((prev) => stepAnalysisPly(prev, 1));
                    }}
                    disabled={!canStepForward}
                    className="h-9 px-1.5 sm:px-2 rounded-[9px] bg-[#191d25] hover:bg-[#242936] disabled:opacity-40 disabled:pointer-events-none border border-border-subtle flex items-center justify-center gap-1 sm:gap-1.5 text-[11.5px] sm:text-[12px] font-medium text-text-primary cursor-pointer transition-colors whitespace-nowrap focus-ring"
                  >
                    <span className="truncate">Далее</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>

                {queuePrompt && (
                  <div
                    role="status"
                    className="rounded-[8px] bg-elevated border border-gold/40 px-2.5 py-2 flex flex-col gap-1.5"
                  >
                    <span className="text-[11.5px] text-gold font-medium">
                      Сервер нагружен (в очереди {queuePrompt.queueLength}, ~
                      {queuePrompt.estimatedWaitSeconds} сек.)
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      onClick={switchToFasterWasm}
                      leftIcon={<Zap className="w-3.5 h-3.5" strokeWidth={2} />}
                    >
                      Запустить WASM Stockfish
                    </Button>
                  </div>
                )}

                {engineError && (
                  <div className="text-[11.5px] text-[#f08b8b]">{engineError}</div>
                )}
              </div>

              {/* Compact Segmented Panel Tabs */}
              <div className="px-3.5 pb-2 border-b border-border-divider/70 shrink-0">
                <Tabs
                  items={tabItems}
                  value={activeTab}
                  onChange={setActiveTab}
                  ariaLabel="Разделы панели анализа"
                  variant="segmented"
                />
              </div>

              {/* Single Unified Scrollable Body */}
              <div
                data-analysis-scroll-body="true"
                className="flex-1 overflow-y-auto px-2.5 sm:px-3.5 py-2.5 min-h-0 max-h-[320px] lg:max-h-none space-y-2"
              >
                {/* Compact 1-line Eval + Opening strip */}
                {showEvalBar && (
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded-[5px] text-[11.5px] font-mono font-bold tabular-nums shrink-0 leading-tight ${
                        evaluation.scorePawns >= 0
                          ? 'bg-[#f0f2f5] text-[#14161b]'
                          : 'bg-[#2a2926] text-[#f0f2f5] border border-[#3d3b36]'
                      }`}
                    >
                      {evaluation.evalLabel}
                    </span>
                    <span
                      className="text-[12px] font-medium text-text-secondary truncate min-w-0"
                      title={activeOpening ? activeOpening.name : undefined}
                    >
                      {activeOpening
                        ? activeOpening.name
                        : session.moves.length === 0
                          ? 'Начальная позиция'
                          : 'Разбор позиции'}
                    </span>
                  </div>
                )}

                {retryChallenge && (
                  <div
                    role="status"
                    className={`rounded-[8px] border px-2.5 py-2 text-[12px] space-y-1.5 ${
                      retryChallenge.feedback?.tone === 'success'
                        ? 'bg-success-surface border-border-success text-success-text'
                        : retryChallenge.feedback?.tone === 'error'
                          ? 'bg-danger/10 border-danger/35 text-[#f2b3b3]'
                          : 'bg-gold/10 border-gold/35 text-[#f0dca0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="leading-snug">
                        {retryChallenge.feedback
                          ? retryChallenge.feedback.text
                          : `Найдите лучший ход вместо ${retryChallenge.playedSan} прямо на доске.`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRetryChallenge(null)}
                        aria-label="Закрыть режим повтора"
                        className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      {retryChallenge.feedback?.tone !== 'success' && (
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const chess = new Chess(retryChallenge.fenBefore);
                              const mv = chess.move(retryChallenge.bestMoveSan);
                              if (mv) {
                                setPreviewBestArrow({
                                  fen: retryChallenge.fenBefore,
                                  from: mv.from,
                                  to: mv.to,
                                });
                              }
                            } catch {
                              // ignore invalid SAN
                            }
                            setRetryChallenge((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    feedback: {
                                      tone: 'info',
                                      text: `Лучший ход по движку: ${prev.bestMoveSan}.`,
                                    },
                                  }
                                : null
                            );
                          }}
                          className="text-[11px] font-semibold underline cursor-pointer"
                        >
                          Показать ответ
                        </button>
                      )}
                      {issuePlies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleJumpToNextIssue()}
                          className="text-[11px] font-semibold underline cursor-pointer ml-auto"
                        >
                          Следующая ошибка →
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showEvalBar && currentMoveAnalysis && !retryChallenge && (
                  <MoveReviewCard
                    analysis={currentMoveAnalysis}
                    onJumpToBest={handlePreviewBestMove}
                    onHoverBest={handleHoverBestMove}
                    onRetryMove={handleStartRetryMove}
                    onNextIssue={
                      issuePlies.length > 1
                        ? () => handleJumpToNextIssue()
                        : undefined
                    }
                  />
                )}

                {activeTab === 'moves' && (
                  <div className="space-y-2">
                    {showEvalBar && evaluation.topLines.length > 0 && (
                      <div
                        className="flex flex-col gap-1"
                        onMouseLeave={() => setHoveredPreview(null)}
                      >
                        {evaluation.topLines.map((line, idx) => {
                          const steps = buildCandidateLineSteps(activeFen, line.pvSan, 8);
                          const firstStep = steps[0];
                          const secondStep = steps[1];
                          return (
                            <div
                              key={`${line.san}-${idx}`}
                              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-[6px] bg-[#161920] border border-border-divider/80 text-[11px] font-mono text-text-primary"
                            >
                              <button
                                type="button"
                                onMouseEnter={() => {
                                  if (!firstStep) return;
                                  setHoveredPreview({
                                    fen: firstStep.fenAfter,
                                    lastMove: {from: firstStep.from, to: firstStep.to},
                                    label: firstStep.label,
                                    arrows: secondStep
                                      ? [
                                          {
                                            from: secondStep.from,
                                            to: secondStep.to,
                                            color: '#4d9ae6',
                                            opacity: 0.72,
                                          },
                                        ]
                                      : undefined,
                                  });
                                }}
                                onMouseLeave={() => setHoveredPreview(null)}
                                onClick={() => {
                                  setIsAutoPlaying(false);
                                  setHoveredPreview(null);
                                  handleBoardMove({
                                    from: line.from,
                                    to: line.to,
                                    promotion: line.promotion as ChessMovePayload['promotion'],
                                  });
                                }}
                                title="Сыграть первый ход линии"
                                className={`w-[38px] shrink-0 text-left tabular-nums font-semibold rounded px-1 py-0.5 cursor-pointer transition-colors hover:bg-[#222733] focus-ring ${
                                  idx === 0 ? 'text-accent-text' : 'text-text-muted'
                                }`}
                              >
                                {line.evalLabel}
                              </button>
                              <div className="min-w-0 flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
                                {steps.length > 0 ? (
                                  steps.map((step, sIdx) => {
                                    const nextStep = steps[sIdx + 1];
                                    return (
                                      <button
                                        key={`${step.from}-${step.to}-${sIdx}`}
                                        type="button"
                                        onMouseEnter={() =>
                                          setHoveredPreview({
                                            fen: step.fenAfter,
                                            lastMove: {from: step.from, to: step.to},
                                            label: step.label,
                                            arrows: nextStep
                                              ? [
                                                  {
                                                    from: nextStep.from,
                                                    to: nextStep.to,
                                                    color: '#4d9ae6',
                                                    opacity: 0.72,
                                                  },
                                                ]
                                              : undefined,
                                          })
                                        }
                                        onMouseLeave={() => setHoveredPreview(null)}
                                        onFocus={() =>
                                          setHoveredPreview({
                                            fen: step.fenAfter,
                                            lastMove: {from: step.from, to: step.to},
                                            label: step.label,
                                          })
                                        }
                                        onBlur={() => setHoveredPreview(null)}
                                        onClick={() =>
                                          handlePlayCandidateSequence(steps, sIdx)
                                        }
                                        className="px-1 py-0.5 rounded-[4px] hover:bg-[#242a37] hover:text-accent-text text-text-primary whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-ring"
                                      >
                                        {step.movePrefix && (
                                          <span className="text-text-muted mr-0.5">
                                            {step.movePrefix}
                                          </span>
                                        )}
                                        <span>{step.san}</span>
                                      </button>
                                    );
                                  })
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsAutoPlaying(false);
                                      handleBoardMove({
                                        from: line.from,
                                        to: line.to,
                                        promotion: line.promotion as ChessMovePayload['promotion'],
                                      });
                                    }}
                                    className="px-1 py-0.5 rounded hover:text-accent-text cursor-pointer truncate"
                                  >
                                    {line.san}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <AnalysisMovesTab
                      moves={session.moves}
                      currentPly={session.currentPly}
                      variations={session.variations}
                      activeVariationId={session.activeVariationId}
                      isCustomFenSource={session.source === 'fen'}
                      moveAnalyses={gameReport?.byPly}
                      disableInternalScroll
                      onSelectPly={(ply) => {
                        setIsAutoPlaying(false);
                        setRetryChallenge(null);
                        setSession((prev) => goToAnalysisPly(prev, ply));
                      }}
                      onReturnToMainLine={() => {
                        setIsAutoPlaying(false);
                        setSession((prev) => returnToMainLine(prev));
                      }}
                      onSelectVariation={(variationId) => {
                        setIsAutoPlaying(false);
                        setSession((prev) => selectAnalysisVariation(prev, variationId));
                      }}
                      onSelectVariationPly={(variationId, varPly) => {
                        setIsAutoPlaying(false);
                        setSession((prev) => goToVariationPly(prev, variationId, varPly));
                      }}
                      onRemoveVariation={(variationId) =>
                        setSession((prev) => removeAnalysisVariation(prev, variationId))
                      }
                      onOpenImport={() => setImportModalOpen(true)}
                    />
                  </div>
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
                      engineSource={engineSource}
                      engineDepth={engineDepth}
                      engineMode={engineMode}
                      analysisDepth={analysisDepth}
                      hasRemoteServer={hasRemoteServer}
                      isEvaluating={isEvaluatingPosition}
                      queuePrompt={queuePrompt}
                      onChangeEngineMode={setEngineMode}
                      onChangeAnalysisDepth={setAnalysisDepth}
                      onSwitchToFasterWasm={switchToFasterWasm}
                      onLoadFen={handleLoadFen}
                    />
                  </div>
                )}
              </div>

              {/* Compact Accuracy Summary & Evaluation Graph Dock */}
              {showEvalBar && gameReport && !gameAnalysisProgress.running && (
                <div className="px-2.5 sm:px-3.5 pt-2 pb-1.5 border-t border-border-divider/70 bg-sidebar/30 space-y-1.5 shrink-0">
                  <div className="w-full flex items-center justify-between gap-2 text-[11px] tabular-nums">
                    <button
                      type="button"
                      onClick={() => setShowComparisonView(true)}
                      title="Открыть сравнение игроков"
                      className="flex items-center gap-1.5 min-w-0 hover:bg-elevated/60 rounded-[6px] px-1 py-0.5 -mx-1 cursor-pointer transition-colors focus-ring"
                    >
                      <span className="text-text-muted hidden sm:inline">Точность:</span>
                      <span className="font-mono font-semibold text-text-primary">
                        Б {gameReport.whiteAccuracy}%
                      </span>
                      <span className="text-text-muted">·</span>
                      <span className="font-mono font-semibold text-text-primary">
                        Ч {gameReport.blackAccuracy}%
                      </span>
                    </button>
                    <div className="flex items-center gap-1.5 sm:gap-2 font-mono text-[10.5px] shrink-0">
                      {gameReport.counts.w.great + gameReport.counts.b.great > 0 && (
                        <button
                          type="button"
                          onClick={() => handleJumpToNextIssue('great')}
                          title="Перейти к отличному ходу"
                          className="text-[#70b8ff] hover:underline cursor-pointer px-0.5 rounded-sm focus-ring"
                        >
                          ! {gameReport.counts.w.great + gameReport.counts.b.great}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowComparisonView(true)}
                        title="Лучшие ходы"
                        className="text-accent-text hover:underline cursor-pointer px-0.5 rounded-sm focus-ring"
                      >
                        ★ {gameReport.counts.w.best + gameReport.counts.b.best}
                      </button>
                      <button
                        type="button"
                        disabled={
                          gameReport.counts.w.inaccuracy +
                            gameReport.counts.b.inaccuracy ===
                          0
                        }
                        onClick={() => handleJumpToNextIssue('inaccuracy')}
                        title="Перейти к следующей неточности"
                        className="text-gold hover:underline disabled:opacity-45 disabled:pointer-events-none cursor-pointer px-0.5 rounded-sm focus-ring"
                      >
                        ?! {gameReport.counts.w.inaccuracy + gameReport.counts.b.inaccuracy}
                      </button>
                      <button
                        type="button"
                        disabled={
                          gameReport.counts.w.mistake + gameReport.counts.b.mistake === 0
                        }
                        onClick={() => handleJumpToNextIssue('mistake')}
                        title="Перейти к следующей ошибке"
                        className="text-[#e59454] hover:underline disabled:opacity-45 disabled:pointer-events-none cursor-pointer px-0.5 rounded-sm focus-ring"
                      >
                        ? {gameReport.counts.w.mistake + gameReport.counts.b.mistake}
                      </button>
                      {gameReport.counts.w.miss + gameReport.counts.b.miss > 0 && (
                        <button
                          type="button"
                          onClick={() => handleJumpToNextIssue('miss')}
                          title="Перейти к упущенному шансу"
                          className="text-[#ef8e96] hover:underline cursor-pointer px-0.5 rounded-sm focus-ring"
                        >
                          × {gameReport.counts.w.miss + gameReport.counts.b.miss}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={
                          gameReport.counts.w.blunder + gameReport.counts.b.blunder === 0
                        }
                        onClick={() => handleJumpToNextIssue('blunder')}
                        title="Перейти к следующему зевку"
                        className="text-[#f08b8b] hover:underline disabled:opacity-45 disabled:pointer-events-none cursor-pointer px-0.5 rounded-sm focus-ring"
                      >
                        ?? {gameReport.counts.w.blunder + gameReport.counts.b.blunder}
                      </button>
                    </div>
                  </div>
                  <EvaluationGraph
                    report={gameReport}
                    currentPly={session.currentPly}
                    onSelectPly={(ply) => {
                      setIsAutoPlaying(false);
                      setRetryChallenge(null);
                      setSession((prev) => goToAnalysisPly(prev, ply));
                    }}
                  />
                </div>
              )}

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
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setSession((prev) => returnToMainLine(prev));
                    }}
                    className="font-sans text-accent-text hover:underline cursor-pointer whitespace-nowrap shrink-0 focus-ring rounded-sm touch-target"
                  >
                    Основная ({session.moves.length})
                  </button>
                </div>
              )}

              {/* 5 Wide Rounded Bottom Playback Controls */}
              <div className="px-3.5 pt-2 pb-1.5 bg-sidebar/55 shrink-0">
                <div className="grid grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setSession((prev) => goToActiveLineStart(prev));
                    }}
                    disabled={!canStepBack}
                    aria-label="В начало партии"
                    className="h-10 rounded-[10px] bg-[#1e222b] hover:bg-[#2a303d] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle/80 flex items-center justify-center text-text-primary cursor-pointer transition-colors focus-ring"
                  >
                    <SkipBack className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setSession((prev) => stepAnalysisPly(prev, -1));
                    }}
                    disabled={!canStepBack}
                    aria-label="Предыдущий ход"
                    className="h-10 rounded-[10px] bg-[#1e222b] hover:bg-[#2a303d] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle/80 flex items-center justify-center text-text-primary cursor-pointer transition-colors focus-ring"
                  >
                    <ChevronLeft className="w-5 h-5" strokeWidth={2.25} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAutoPlaying((prev) => !prev)}
                    disabled={!canStepForward && !isAutoPlaying}
                    aria-label={isAutoPlaying ? 'Пауза' : 'Автопроигрывание'}
                    aria-pressed={isAutoPlaying}
                    className={`h-10 rounded-[10px] border flex items-center justify-center cursor-pointer transition-colors focus-ring disabled:opacity-35 disabled:pointer-events-none ${
                      isAutoPlaying
                        ? 'bg-[#20361e] border-[#66B85A]/75 text-[#eef7ed]'
                        : 'bg-[#1e222b] hover:bg-[#2a303d] border-border-subtle/80 text-text-primary'
                    }`}
                  >
                    {isAutoPlaying ? (
                      <Pause className="w-4 h-4" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setSession((prev) => stepAnalysisPly(prev, 1));
                    }}
                    disabled={!canStepForward}
                    aria-label="Следующий ход"
                    className="h-10 rounded-[10px] bg-[#1e222b] hover:bg-[#2a303d] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle/80 flex items-center justify-center text-text-primary cursor-pointer transition-colors focus-ring"
                  >
                    <ChevronRight className="w-5 h-5" strokeWidth={2.25} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setSession((prev) => goToActiveLineEnd(prev));
                    }}
                    disabled={!canStepForward}
                    aria-label="В конец партии"
                    className="h-10 rounded-[10px] bg-[#1e222b] hover:bg-[#2a303d] disabled:opacity-35 disabled:pointer-events-none border border-border-subtle/80 flex items-center justify-center text-text-primary cursor-pointer transition-colors focus-ring"
                  >
                    <SkipForward className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Subtle Bottom Footer Strip */}
              <div className="px-2.5 sm:px-3.5 py-2 bg-sidebar/55 flex flex-wrap items-center justify-center gap-x-3.5 sm:gap-x-5 gap-y-1.5 text-[11.5px] text-text-muted shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('position')}
                  title="Настройки движка"
                  className="inline-flex items-center gap-1.5 hover:text-text-primary cursor-pointer transition-colors focus-ring rounded-sm whitespace-nowrap font-mono tabular-nums"
                >
                  <Cpu className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.9} aria-hidden="true" />
                  <span>
                    {engineSource === 'server'
                      ? 'Сервер'
                      : engineSource === 'wasm'
                        ? 'SF 19'
                        : 'Движок'}
                    {engineDepth !== null && engineDepth > 0 ? ` d${engineDepth}` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleExportPgn}
                  className="inline-flex items-center gap-1.5 hover:text-text-primary cursor-pointer transition-colors focus-ring rounded-sm whitespace-nowrap"
                >
                  {justExported ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-accent-text" strokeWidth={2.25} aria-hidden="true" />
                      <span className="text-accent-text">Готово</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                      <span>Экспорт PGN</span>
                    </>
                  )}
                </button>

                {hasContent && (
                  <button
                    type="button"
                    onClick={handleResetWorkspace}
                    className="inline-flex items-center gap-1.5 hover:text-text-primary cursor-pointer transition-colors focus-ring rounded-sm whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                    <span>Сброс</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
      )}

      <PgnImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportPgn}
      />
    </div>
  );
};
