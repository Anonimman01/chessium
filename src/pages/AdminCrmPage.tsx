import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Chess} from 'chess.js';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  FlipVertical2,
  Play,
  Plus,
  Puzzle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Undo2,
} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {
  CUSTOM_PUZZLES_UPDATED_EVENT,
  CustomPuzzleRecord,
  LEARN_COURSES_UPDATED_EVENT,
  LearnCourseRecord,
  PUZZLE_CATEGORIES,
  PUZZLE_DIFFICULTIES,
  ParsedPgnTimeline,
  PuzzleDifficulty,
  PuzzleTopicCategory,
  TOURNAMENTS_UPDATED_EVENT,
  TOURNAMENT_STATUS_META,
  Tournament,
  buildCustomPuzzleDefinition,
  cancelTournament,
  deleteLocalCustomPuzzle,
  getPuzzleCategoryLabel,
  getTournamentFormatMeta,
  getTournamentsStorageKey,
  loadLearnCourses,
  loadLocalCustomPuzzles,
  loadSyncedLearnCourseIds,
  loadTournaments,
  markLearnCoursesSynced,
  parseAlternativeMovesInput,
  parsePgnTimeline,
  sanitizeSourcePgnForStorage,
  saveLearnCourses,
  saveTournaments,
  splitPgnGames,
  startTournament,
  suggestPuzzleCategoryFromMoves,
  unmarkLearnCourseSynced,
  upsertLocalCustomPuzzle,
  validateFenString,
} from '../chess';
import {
  CrmPuzzleAiPanel,
  LearnCoursesCrmTab,
  UsersPresenceCrmTab,
} from '../components/admin';
import {ChessBoard, ChessMovePayload} from '../components/chess';
import {PageHeader} from '../components/layout';
import {CreateTournamentDialog} from '../components/tournaments';
import {Badge, Button, Card, EmptyState, Input, Select, Tabs} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {
  subscribeRealtimeOnlinePresence,
  useAdminAccess,
  useChessiumSettings,
} from '../hooks';
import type {AiPuzzleDraft} from '../lib/crmAiClient';
import {
  createSharedTournament,
  deleteCustomPuzzleFromCloud,
  deleteLearnCourseFromCloud,
  deleteSharedTournament,
  fetchAdminCustomPuzzles,
  fetchAdminLearnCourses,
  fetchAdminLiveWsUsers,
  fetchAdminUsersPresence,
  fetchSharedTournaments,
  saveCustomPuzzleToCloud,
  saveLearnCourseToCloud,
  updateSharedTournament,
} from '../lib/supabase/adminService';
import {supabase} from '../lib/supabase/client';
import {
  type AdminUserPresenceRecord,
  type LiveWsUserPresence,
  mergeLivePresenceSources,
} from '../utils/presenceHelpers';

type CrmTab = 'puzzles' | 'courses' | 'tournaments' | 'users';
type BuilderStage = 'browse' | 'record';

const SAMPLE_PGN = `[Event "Клубный блиц-турнир"]
[White "Игрок А"]
[Black "Игрок Б"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nce7 9. d4 c6 10. Bg5 h6 11. Bxe7 Bxe7 12. O-O-O 1-0`;

const TOPIC_CATEGORIES = PUZZLE_CATEGORIES.filter(
  (c): c is {id: PuzzleTopicCategory; label: string} => c.id !== 'all'
);

export const AdminCrmPage: React.FC = () => {
  const navigate = useNavigate();
  const {user, session, authStatus} = useAuth();
  const {isAdmin, isSupabaseConfigured, isLoading} = useAdminAccess();
  const {settings} = useChessiumSettings();

  const [activeTab, setActiveTab] = useState<CrmTab>('puzzles');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // PGN & Builder state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawPgnInput, setRawPgnInput] = useState(SAMPLE_PGN);
  const [pgnGames, setPgnGames] = useState<string[]>(() => splitPgnGames(SAMPLE_PGN));
  const [selectedGameIndex, setSelectedGameIndex] = useState(0);
  const [timeline, setTimeline] = useState<ParsedPgnTimeline | null>(() => {
    const first = splitPgnGames(SAMPLE_PGN)[0];
    if (!first) return null;
    const res = parsePgnTimeline(first);
    return res.ok ? res.timeline : null;
  });
  const [browsePly, setBrowsePly] = useState(10);
  const [fenInput, setFenInput] = useState('');
  const [boardOrientation, setBoardOrientation] = useState<'w' | 'b'>('w');

  // Solution recording state
  const [stage, setStage] = useState<BuilderStage>('browse');
  const [puzzleFen, setPuzzleFen] = useState<string>(() => {
    const first = splitPgnGames(SAMPLE_PGN)[0];
    const res = first ? parsePgnTimeline(first) : null;
    if (res?.ok && res.timeline.moves[9]) {
      return res.timeline.moves[9].fenAfter;
    }
    return new Chess().fen();
  });
  const [solutionMoves, setSolutionMoves] = useState<string[]>([]);
  const [editingPuzzleId, setEditingPuzzleId] = useState<string | null>(null);

  // Puzzle metadata form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<PuzzleTopicCategory>('tactics');
  const [difficulty, setDifficulty] = useState<PuzzleDifficulty>('medium');
  const [rating, setRating] = useState('1350');
  const [themesText, setThemesText] = useState('Атака на короля, Тактика');
  const [hintTheme, setHintTheme] = useState('');
  const [hintPiece, setHintPiece] = useState('');
  const [altFirstMovesText, setAltFirstMovesText] = useState('');
  const [preservedAltMoves, setPreservedAltMoves] = useState<Record<number, string[]>>({});
  const [isPublished, setIsPublished] = useState(true);
  const [isSavingPuzzle, setIsSavingPuzzle] = useState(false);
  const [togglingPuzzleId, setTogglingPuzzleId] = useState<string | null>(null);

  // Saved custom puzzles list
  const [customPuzzles, setCustomPuzzles] = useState<CustomPuzzleRecord[]>([]);
  const [puzzleSearch, setPuzzleSearch] = useState('');
  const [puzzleStatusFilter, setPuzzleStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [loadingPuzzles, setLoadingPuzzles] = useState(false);

  // Tournaments CRM state
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loadingTournaments, setLoadingTournaments] = useState(false);
  const [createTournamentOpen, setCreateTournamentOpen] = useState(false);
  const [confirmDeleteTournamentId, setConfirmDeleteTournamentId] = useState<string | null>(null);

  // Learn courses CRM state
  const [learnCourses, setLearnCourses] = useState<LearnCourseRecord[]>(() =>
    loadLearnCourses()
  );
  const [isSyncingCourses, setIsSyncingCourses] = useState(false);
  const [coursesCloudMissingTable, setCoursesCloudMissingTable] = useState(false);
  const [coursesCloudError, setCoursesCloudError] = useState<string | null>(null);

  // Users presence CRM state
  const [presenceUsers, setPresenceUsers] = useState<AdminUserPresenceRecord[]>([]);
  const [liveWsUsers, setLiveWsUsers] = useState<LiveWsUserPresence[]>([]);
  const [realtimeOnlineUsers, setRealtimeOnlineUsers] = useState<LiveWsUserPresence[]>([]);
  const [totalUsersCount, setTotalUsersCount] = useState(0);
  const [loadingPresence, setLoadingPresence] = useState(false);
  const [missingPresenceRpc, setMissingPresenceRpc] = useState(false);
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [liveWsError, setLiveWsError] = useState<string | null>(null);
  const [presenceRefreshedAt, setPresenceRefreshedAt] = useState<number | null>(null);

  const localScopeKey = useMemo(() => {
    if (authStatus === 'authenticated' && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, user]);

  const syncCoursesWithCloud = useCallback(
    async (options?: {showSuccessNotice?: boolean; includeAllLocalOnManual?: boolean}) => {
      if (!isSupabaseConfigured || !supabase || !user) return;
      setIsSyncingCourses(true);
      try {
        const cRes = await fetchAdminLearnCourses(supabase);
        const localCourses = loadLearnCourses();

        if (!cRes.ok) {
          setLearnCourses(localCourses);
          if (cRes.missingTable) {
            setCoursesCloudMissingTable(true);
            setCoursesCloudError(null);
          } else {
            setCoursesCloudMissingTable(false);
            setCoursesCloudError(cRes.error);
            setErrorBanner(cRes.error);
          }
          return;
        }

        setCoursesCloudMissingTable(false);
        setCoursesCloudError(null);
        const cloudCourses = cRes.data;
        const cloudIds = new Set(cloudCourses.map((c) => c.id));
        const syncedIds = loadSyncedLearnCourseIds();
        markLearnCoursesSynced(cloudCourses.map((c) => c.id));

        const unsyncedLocal = localCourses.filter((c) =>
          options?.includeAllLocalOnManual
            ? !cloudIds.has(c.id)
            : !cloudIds.has(c.id) && !syncedIds.has(c.id)
        );

        const uploaded: LearnCourseRecord[] = [];
        const failedLocal: LearnCourseRecord[] = [];
        let uploadError: string | null = null;

        for (const lc of unsyncedLocal) {
          const upRes = await saveLearnCourseToCloud(supabase, lc, user.id);
          if (upRes.ok) {
            uploaded.push(upRes.data);
            markLearnCoursesSynced([upRes.data.id]);
          } else {
            failedLocal.push(lc);
            uploadError = upRes.error;
          }
        }

        const mergedById = new Map<string, LearnCourseRecord>();
        for (const c of [...uploaded, ...cloudCourses, ...failedLocal]) {
          if (!mergedById.has(c.id)) {
            mergedById.set(c.id, c);
          }
        }
        const merged = Array.from(mergedById.values());
        saveLearnCourses(merged);
        setLearnCourses(merged);

        if (uploadError) {
          setErrorBanner(uploadError);
        } else if (uploaded.length > 0) {
          setNotice(`Локальные курсы синхронизированы в облако (${uploaded.length}).`);
        } else if (options?.showSuccessNotice) {
          setNotice(`Курсы синхронизированы с облаком (${merged.length}).`);
        }
      } finally {
        setIsSyncingCourses(false);
      }
    },
    [isSupabaseConfigured, user]
  );

  const loadPresenceData = useCallback(async () => {
    if (!isAdmin) return;

    setLoadingPresence(true);
    try {
      const dbPromise =
        isSupabaseConfigured && supabase
          ? fetchAdminUsersPresence(supabase, 250, 0)
          : Promise.resolve(null);

      const wsPromise =
        isSupabaseConfigured && session?.access_token
          ? fetchAdminLiveWsUsers(session.access_token)
          : Promise.resolve(null);

      const [dbRes, wsRes] = await Promise.all([dbPromise, wsPromise]);

      if (dbRes) {
        if (dbRes.ok) {
          setPresenceUsers(dbRes.data);
          setTotalUsersCount(dbRes.totalCount);
          setMissingPresenceRpc(false);
          setPresenceError(null);
        } else {
          setMissingPresenceRpc(Boolean(dbRes.missingRpc));
          setPresenceError(dbRes.error);
        }
      }

      if (wsRes) {
        if (wsRes.ok) {
          setLiveWsUsers(wsRes.onlineUsers);
          setLiveWsError(null);
          setPresenceRefreshedAt(wsRes.serverNow);
        } else {
          setLiveWsError(wsRes.error);
          setPresenceRefreshedAt(Date.now());
        }
      } else {
        setLiveWsError(null);
        setPresenceRefreshedAt(Date.now());
      }
    } finally {
      setLoadingPresence(false);
    }
  }, [isAdmin, isSupabaseConfigured, session?.access_token]);

  // Load custom puzzles, courses & tournaments
  const loadAllData = useCallback(async () => {
    if (!isAdmin) return;

    if (isSupabaseConfigured && supabase) {
      setLoadingPuzzles(true);
      setLoadingTournaments(true);
      const [pRes, tRes] = await Promise.all([
        fetchAdminCustomPuzzles(supabase),
        fetchSharedTournaments(supabase),
        syncCoursesWithCloud(),
      ]);
      setLoadingPuzzles(false);
      setLoadingTournaments(false);

      if (pRes.ok) {
        setCustomPuzzles(pRes.data);
      } else {
        setErrorBanner(pRes.error);
      }
      if (tRes.ok) {
        setTournaments(tRes.data);
      } else {
        setErrorBanner(tRes.error);
      }
      return;
    }

    setCustomPuzzles(loadLocalCustomPuzzles());
    setTournaments(loadTournaments(undefined, localScopeKey));
    setLearnCourses(loadLearnCourses());
  }, [isAdmin, isSupabaseConfigured, localScopeKey, syncCoursesWithCloud]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    if (!isAdmin) return;
    void loadPresenceData();
    if (activeTab !== 'users') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadPresenceData();
      }
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [activeTab, isAdmin, loadPresenceData]);

  useEffect(() => {
    if (!isAdmin || !isSupabaseConfigured || !supabase) {
      setRealtimeOnlineUsers([]);
      return;
    }
    return subscribeRealtimeOnlinePresence(setRealtimeOnlineUsers);
  }, [isAdmin, isSupabaseConfigured]);

  const combinedLivePresence = useMemo(
    () => mergeLivePresenceSources(liveWsUsers, realtimeOnlineUsers),
    [liveWsUsers, realtimeOnlineUsers]
  );

  const handlePersistLearnCourseToCloud = useCallback(
    async (course: LearnCourseRecord): Promise<boolean> => {
      if (!isSupabaseConfigured || !supabase || !user) return true;
      const res = await saveLearnCourseToCloud(supabase, course, user.id);
      if (!res.ok) {
        if (res.missingTable) {
          setCoursesCloudMissingTable(true);
        } else {
          setCoursesCloudError(res.error);
        }
        setErrorBanner(res.error);
        return false;
      }
      setCoursesCloudMissingTable(false);
      setCoursesCloudError(null);
      markLearnCoursesSynced([res.data.id]);
      setLearnCourses((prev) => {
        const exists = prev.some((item) => item.id === res.data.id);
        const next = exists
          ? prev.map((item) => (item.id === res.data.id ? res.data : item))
          : [res.data, ...prev];
        saveLearnCourses(next);
        return next;
      });
      return true;
    },
    [isSupabaseConfigured, user]
  );

  const handleDeleteLearnCourseFromCloud = useCallback(
    async (courseId: string): Promise<boolean> => {
      unmarkLearnCourseSynced(courseId);
      if (!isSupabaseConfigured || !supabase) return true;
      const res = await deleteLearnCourseFromCloud(supabase, courseId);
      if (!res.ok) {
        if (res.missingTable) {
          setCoursesCloudMissingTable(true);
        }
        setErrorBanner(res.error);
        return false;
      }
      return true;
    },
    [isSupabaseConfigured]
  );

  const handleImportLearnCourses = useCallback(
    async (imported: LearnCourseRecord[]) => {
      const current = loadLearnCourses();
      const map = new Map<string, LearnCourseRecord>(current.map((c) => [c.id, c]));
      for (const item of imported) {
        map.set(item.id, item);
      }
      const mergedLocal = saveLearnCourses(Array.from(map.values()));
      setLearnCourses(mergedLocal);

      if (isSupabaseConfigured && supabase && user) {
        setIsSyncingCourses(true);
        let syncedCount = 0;
        let lastErr: string | null = null;
        for (const item of imported) {
          const res = await saveLearnCourseToCloud(supabase, item, user.id);
          if (res.ok) {
            syncedCount += 1;
            markLearnCoursesSynced([res.data.id]);
          } else {
            lastErr = res.error;
            if (res.missingTable) {
              setCoursesCloudMissingTable(true);
            }
          }
        }
        setIsSyncingCourses(false);
        if (lastErr) {
          setErrorBanner(lastErr);
          return;
        }
        setNotice(`Импортировано и сохранено в облаке курсов: ${syncedCount}.`);
        return;
      }

      setNotice(`Импортировано курсов: ${imported.length}.`);
    },
    [isSupabaseConfigured, user]
  );

  // Recompute active board FEN & lastMove in solution recording mode
  const recordedBoardState = useMemo(() => {
    try {
      const chess = new Chess(puzzleFen);
      let lastMove: {from: string; to: string} | null = null;
      for (const san of solutionMoves) {
        const mv = chess.move(san);
        if (!mv) break;
        lastMove = {from: mv.from, to: mv.to};
      }
      return {
        fen: chess.fen(),
        lastMove,
        isCheckmate: chess.isCheckmate(),
      };
    } catch {
      return {
        fen: puzzleFen,
        lastMove: null,
        isCheckmate: false,
      };
    }
  }, [puzzleFen, solutionMoves]);

  const browsedFen = useMemo(() => {
    if (!timeline) return new Chess().fen();
    if (browsePly <= 0) return timeline.initialFen;
    return timeline.moves[browsePly - 1]?.fenAfter ?? timeline.initialFen;
  }, [timeline, browsePly]);

  const browsedLastMove = useMemo(() => {
    if (!timeline || browsePly <= 0) return null;
    const mv = timeline.moves[browsePly - 1];
    return mv ? {from: mv.from, to: mv.to} : null;
  }, [timeline, browsePly]);

  const activeBoardFen = stage === 'browse' ? browsedFen : recordedBoardState.fen;
  const activeBoardLastMove =
    stage === 'browse' ? browsedLastMove : recordedBoardState.lastMove;

  const handleParsePgnText = (textToParse: string) => {
    setErrorBanner(null);
    setNotice(null);
    const games = splitPgnGames(textToParse);
    if (games.length === 0) {
      setErrorBanner('PGN пуст. Вставьте текст партии или выберите .pgn файл.');
      return;
    }
    const parsed = parsePgnTimeline(games[0]);
    if (!parsed.ok) {
      setErrorBanner(parsed.error);
      return;
    }
    setPgnGames(games);
    setSelectedGameIndex(0);
    setTimeline(parsed.timeline);
    setBrowsePly(Math.min(parsed.timeline.moves.length, 0));
    setStage('browse');
    setNotice(
      games.length > 1
        ? `Загружено партий из PGN: ${games.length}. Выберите нужную партию и момент на доске.`
        : `Партия загружена (${parsed.timeline.moves.length} полуходов). Выберите критический момент.`
    );
  };

  const handleSelectGameIndex = (index: number) => {
    const gameText = pgnGames[index];
    if (!gameText) return;
    const parsed = parsePgnTimeline(gameText);
    if (!parsed.ok) {
      setErrorBanner(parsed.error);
      return;
    }
    setSelectedGameIndex(index);
    setTimeline(parsed.timeline);
    setBrowsePly(0);
    setStage('browse');
    setErrorBanner(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setRawPgnInput(content);
      handleParsePgnText(content);
    } catch {
      setErrorBanner('Не удалось прочитать выбранный файл.');
    }
  };

  const handleLoadFen = () => {
    setErrorBanner(null);
    setNotice(null);
    const check = validateFenString(fenInput);
    if (!check.valid || !check.turn) {
      setErrorBanner(`Некорректный FEN: ${check.error ?? 'ошибка формата'}`);
      return;
    }
    const normalizedFen = new Chess(fenInput.trim()).fen();
    setPuzzleFen(normalizedFen);
    setSolutionMoves([]);
    setBoardOrientation(check.turn);
    setStage('record');
    setNotice('Позиция из FEN загружена. Теперь сделайте ходы решения прямо на доске.');
  };

  const handleLockMomentForPuzzle = () => {
    setErrorBanner(null);
    setNotice(null);
    const turn = browsedFen.split(/\s+/)[1] === 'b' ? 'b' : 'w';
    setPuzzleFen(browsedFen);
    setSolutionMoves([]);
    setBoardOrientation(turn);
    setStage('record');
    if (!title.trim() && timeline?.title) {
      setTitle(`Момент: ${timeline.title}`);
    }
    setNotice(
      `Позиция выбрана (ход ${turn === 'w' ? 'белых' : 'чёрных'}). Сделайте на доске верную последовательность ходов.`
    );
  };

  const handleBoardMove = (move: ChessMovePayload) => {
    if (stage !== 'record') return;
    setErrorBanner(null);
    try {
      const chess = new Chess(recordedBoardState.fen);
      const executed = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion ?? 'q',
      });
      if (!executed) return;
      const nextMoves = [...solutionMoves, executed.san];
      setSolutionMoves(nextMoves);
      if (chess.isCheckmate()) {
        setCategory(suggestPuzzleCategoryFromMoves(puzzleFen, nextMoves));
      }
    } catch {
      // Ignore illegal moves
    }
  };

  const handleUndoSolutionMove = () => {
    setSolutionMoves((prev) => prev.slice(0, -1));
  };

  const handleResetForm = () => {
    setEditingPuzzleId(null);
    setTitle('');
    setDescription('');
    setCategory('tactics');
    setDifficulty('medium');
    setRating('1350');
    setThemesText('Атака на короля, Тактика');
    setHintTheme('');
    setHintPiece('');
    setAltFirstMovesText('');
    setPreservedAltMoves({});
    setIsPublished(true);
    setSolutionMoves([]);
    setStage('browse');
  };

  const handleSavePuzzle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setNotice(null);

    const parsedThemes = themesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedAltFirst = parseAlternativeMovesInput(altFirstMovesText);
    const mergedAlternativeMoves: Record<number, string[]> = {...preservedAltMoves};
    if (parsedAltFirst.length > 0) {
      mergedAlternativeMoves[0] = parsedAltFirst;
    } else {
      delete mergedAlternativeMoves[0];
    }

    const built = buildCustomPuzzleDefinition({
      id: editingPuzzleId ?? undefined,
      title,
      description,
      fen: puzzleFen,
      solutionMoves,
      ...(Object.keys(mergedAlternativeMoves).length > 0
        ? {alternativeMoves: mergedAlternativeMoves}
        : {}),
      category,
      difficulty,
      rating: Number(rating),
      themes: parsedThemes,
      hintTheme,
      hintPiece,
    });

    if (!built.ok) {
      setErrorBanner(built.error);
      return;
    }

    const nowIso = new Date().toISOString();
    const existing = customPuzzles.find((p) => p.id === built.puzzle.id);
    const record: CustomPuzzleRecord = {
      ...built.puzzle,
      isPublished,
      sourcePgn: sanitizeSourcePgnForStorage(pgnGames[selectedGameIndex] ?? rawPgnInput),
      createdBy: existing?.createdBy ?? user?.id ?? null,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    if (isSupabaseConfigured && supabase && user) {
      setIsSavingPuzzle(true);
      const res = await saveCustomPuzzleToCloud(supabase, record, user.id);
      setIsSavingPuzzle(false);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setCustomPuzzles((prev) => {
        const exists = prev.some((item) => item.id === res.data.id);
        return exists
          ? prev.map((item) => (item.id === res.data.id ? res.data : item))
          : [res.data, ...prev];
      });
      window.dispatchEvent(new Event(CUSTOM_PUZZLES_UPDATED_EVENT));
    } else {
      const updated = upsertLocalCustomPuzzle(record);
      setCustomPuzzles(updated);
    }

    setNotice(
      editingPuzzleId
        ? 'Задача обновлена и сохранена.'
        : isPublished
          ? 'Задача сохранена и опубликована в разделе «Задачи».'
          : 'Задача сохранена как черновик.'
    );
    setEditingPuzzleId(null);
  };

  const handleApplyAiPuzzleDraft = useCallback((draft: AiPuzzleDraft) => {
    setErrorBanner(null);
    const turn = draft.fen.split(/\s+/)[1] === 'b' ? 'b' : 'w';
    setEditingPuzzleId(null);
    setPuzzleFen(draft.fen);
    setSolutionMoves(draft.solutionMoves);
    setBoardOrientation(turn);
    setTitle(draft.title);
    setDescription(draft.description);
    setCategory(draft.category);
    setDifficulty(draft.difficulty);
    setRating(String(draft.rating));
    setThemesText(draft.themes.join(', '));
    setHintTheme(draft.hintTheme);
    setHintPiece(draft.hintPiece);
    setAltFirstMovesText('');
    setPreservedAltMoves({});
    setIsPublished(true);
    setStage('record');
  }, []);

  const handleSaveAiPuzzleDraftDirectly = useCallback(
    async (draft: AiPuzzleDraft): Promise<boolean> => {
      setErrorBanner(null);
      const built = buildCustomPuzzleDefinition({
        title: draft.title,
        description: draft.description,
        fen: draft.fen,
        solutionMoves: draft.solutionMoves,
        ...(draft.alternativeMoves ? {alternativeMoves: draft.alternativeMoves} : {}),
        category: draft.category,
        difficulty: draft.difficulty,
        rating: draft.rating,
        themes: draft.themes,
        hintTheme: draft.hintTheme,
        hintPiece: draft.hintPiece,
      });

      if (!built.ok) {
        setErrorBanner(built.error);
        return false;
      }

      const nowIso = new Date().toISOString();
      const record: CustomPuzzleRecord = {
        ...built.puzzle,
        isPublished: true,
        sourcePgn: null,
        createdBy: user?.id ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (isSupabaseConfigured && supabase && user) {
        const res = await saveCustomPuzzleToCloud(supabase, record, user.id);
        if (!res.ok) {
          setErrorBanner(res.error);
          return false;
        }
        setCustomPuzzles((prev) => [res.data, ...prev.filter((item) => item.id !== res.data.id)]);
        window.dispatchEvent(new Event(CUSTOM_PUZZLES_UPDATED_EVENT));
      } else {
        const updated = upsertLocalCustomPuzzle(record);
        setCustomPuzzles(updated);
      }

      setNotice(`Задача «${record.title}» сохранена и опубликована.`);
      return true;
    },
    [isSupabaseConfigured, user]
  );

  const handleEditCustomPuzzle = (record: CustomPuzzleRecord) => {
    setErrorBanner(null);
    setNotice(null);
    setEditingPuzzleId(record.id);
    setPuzzleFen(record.fen);
    setSolutionMoves(record.solutionMoves);
    setBoardOrientation(record.sideToMove);
    setTitle(record.title);
    setDescription(record.description);
    setCategory(record.category);
    setDifficulty(record.difficulty);
    setRating(String(record.rating));
    setThemesText(record.themes.join(', '));
    setHintTheme(record.hints.theme);
    setHintPiece(record.hints.piece);
    setAltFirstMovesText((record.alternativeMoves?.[0] ?? []).join(', '));
    const otherAlts: Record<number, string[]> = {};
    if (record.alternativeMoves) {
      for (const [k, v] of Object.entries(record.alternativeMoves)) {
        const ply = Number(k);
        if (ply !== 0 && Array.isArray(v) && v.length > 0) {
          otherAlts[ply] = v;
        }
      }
    }
    setPreservedAltMoves(otherAlts);
    setIsPublished(record.isPublished);
    setStage('record');
    if (record.sourcePgn) {
      setRawPgnInput(record.sourcePgn);
      const parsed = parsePgnTimeline(record.sourcePgn);
      if (parsed.ok) {
        setPgnGames([record.sourcePgn]);
        setSelectedGameIndex(0);
        setTimeline(parsed.timeline);
      }
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleTogglePublishPuzzle = async (record: CustomPuzzleRecord) => {
    if (togglingPuzzleId === record.id) return;
    setErrorBanner(null);
    const updatedRecord: CustomPuzzleRecord = {
      ...record,
      isPublished: !record.isPublished,
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase && user) {
      setTogglingPuzzleId(record.id);
      const res = await saveCustomPuzzleToCloud(supabase, updatedRecord, user.id);
      setTogglingPuzzleId(null);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setCustomPuzzles((prev) =>
        prev.map((item) => (item.id === res.data.id ? res.data : item))
      );
      window.dispatchEvent(new Event(CUSTOM_PUZZLES_UPDATED_EVENT));
    } else {
      setCustomPuzzles(upsertLocalCustomPuzzle(updatedRecord));
    }
    setNotice(
      updatedRecord.isPublished
        ? 'Задача опубликована для всех игроков.'
        : 'Задача скрыта в черновики.'
    );
  };

  const handleDeleteCustomPuzzle = async (puzzleId: string) => {
    setErrorBanner(null);
    if (isSupabaseConfigured && supabase) {
      const res = await deleteCustomPuzzleFromCloud(supabase, puzzleId);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setCustomPuzzles((prev) => prev.filter((item) => item.id !== puzzleId));
      window.dispatchEvent(new Event(CUSTOM_PUZZLES_UPDATED_EVENT));
    } else {
      setCustomPuzzles(deleteLocalCustomPuzzle(puzzleId));
    }
    if (editingPuzzleId === puzzleId) {
      handleResetForm();
    }
    setNotice('Задача удалена.');
  };

  // Tournament handlers
  const persistLocalTournaments = (next: Tournament[]): boolean => {
    const ok = saveTournaments(next, Date.now(), undefined, localScopeKey);
    if (ok) {
      setTournaments(next);
      window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
    }
    return ok;
  };

  const handleCreateTournament = (created: Tournament): boolean => {
    if (isSupabaseConfigured && supabase && user) {
      const shared: Tournament = {...created, isLocal: false, createdBy: user.id};
      void createSharedTournament(supabase, shared, user.id).then((res) => {
        if (!res.ok) {
          setErrorBanner(res.error);
          return;
        }
        setTournaments((prev) => [res.data, ...prev]);
        setNotice(`Турнир «${res.data.name}» создан и доступен игрокам.`);
        window.dispatchEvent(new Event(TOURNAMENTS_UPDATED_EVENT));
      });
      return true;
    }

    const ok = persistLocalTournaments([created, ...tournaments]);
    if (ok) {
      setNotice(`Турнир «${created.name}» создан.`);
    }
    return ok;
  };

  const handleStartTournament = async (tournament: Tournament) => {
    setErrorBanner(null);
    setNotice(null);
    const res = startTournament(tournament);
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    if (isSupabaseConfigured && supabase) {
      const cloudRes = await updateSharedTournament(supabase, res.tournament);
      if (!cloudRes.ok) {
        setErrorBanner(cloudRes.error);
        return;
      }
      setTournaments((prev) =>
        prev.map((t) => (t.id === cloudRes.data.id ? cloudRes.data : t))
      );
    } else {
      persistLocalTournaments(
        tournaments.map((t) => (t.id === res.tournament.id ? res.tournament : t))
      );
    }
    setNotice(`Турнир «${tournament.name}» запущен.`);
  };

  const handleCancelTournament = async (tournament: Tournament) => {
    setErrorBanner(null);
    setNotice(null);
    const res = cancelTournament(tournament);
    if (!res.ok) {
      setErrorBanner(res.error);
      return;
    }
    if (isSupabaseConfigured && supabase) {
      const cloudRes = await updateSharedTournament(supabase, res.tournament);
      if (!cloudRes.ok) {
        setErrorBanner(cloudRes.error);
        return;
      }
      setTournaments((prev) =>
        prev.map((t) => (t.id === cloudRes.data.id ? cloudRes.data : t))
      );
    } else {
      persistLocalTournaments(
        tournaments.map((t) => (t.id === res.tournament.id ? res.tournament : t))
      );
    }
    setNotice(`Турнир «${tournament.name}» отменён.`);
  };

  const handleDeleteTournament = async (tournamentId: string) => {
    setErrorBanner(null);
    setConfirmDeleteTournamentId(null);
    if (isSupabaseConfigured && supabase) {
      const res = await deleteSharedTournament(supabase, tournamentId);
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setTournaments((prev) => prev.filter((t) => t.id !== tournamentId));
    } else {
      persistLocalTournaments(tournaments.filter((t) => t.id !== tournamentId));
    }
    setNotice('Турнир удалён.');
  };

  const filteredCustomPuzzles = useMemo(() => {
    const q = puzzleSearch.trim().toLowerCase();
    return customPuzzles.filter((p) => {
      if (puzzleStatusFilter === 'published' && !p.isPublished) return false;
      if (puzzleStatusFilter === 'draft' && p.isPublished) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.themes.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [customPuzzles, puzzleSearch, puzzleStatusFilter]);

  useEffect(() => {
    const expectedKey = getTournamentsStorageKey(localScopeKey);
    const syncCourses = () => {
      setLearnCourses(loadLearnCourses());
    };
    const syncLocal = () => {
      if (!isSupabaseConfigured) {
        setCustomPuzzles(loadLocalCustomPuzzles());
        setTournaments(loadTournaments(undefined, localScopeKey));
      }
      syncCourses();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === expectedKey) {
        syncLocal();
      } else {
        syncCourses();
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(TOURNAMENTS_UPDATED_EVENT, syncLocal);
    window.addEventListener(CUSTOM_PUZZLES_UPDATED_EVENT, syncLocal);
    window.addEventListener(LEARN_COURSES_UPDATED_EVENT, syncCourses);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(TOURNAMENTS_UPDATED_EVENT, syncLocal);
      window.removeEventListener(CUSTOM_PUZZLES_UPDATED_EVENT, syncLocal);
      window.removeEventListener(LEARN_COURSES_UPDATED_EVENT, syncCourses);
    };
  }, [isSupabaseConfigured, localScopeKey]);

  if (isLoading) {
    return (
      <Card padding="lg">
        <p className="text-[13.5px] text-text-muted">Проверка прав доступа...</p>
      </Card>
    );
  }

  if (!isAdmin) {
    return (
      <Card padding="lg">
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5 text-warning" strokeWidth={1.75} aria-hidden="true" />}
          title="Доступ только для администраторов"
          description="Раздел Chessium CRM предназначен для кураторов и организаторов: здесь отбираются задачи из PGN и управляются общие турниры."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {authStatus !== 'authenticated' && (
                <Button variant="primary" size="sm" onClick={() => navigate('/login')}>
                  Войти в аккаунт
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => navigate('/')}>
                На главную
              </Button>
            </div>
          }
        />
      </Card>
    );
  }

  const sideToMoveInPuzzle = puzzleFen.split(/\s+/)[1] === 'b' ? 'b' : 'w';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Шахматная CRM"
        description={
          isSupabaseConfigured
            ? 'Панель администратора: ручной отбор тактических моментов из PGN и управление общими турнирами.'
            : 'Локальный режим предпросмотра: сохранённые задачи и турниры видны в этом браузере.'
        }
      />

      {errorBanner && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12.5px] text-[#f08b8b]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{errorBanner}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-subcard bg-success-surface border border-border-success px-3.5 py-2.5 text-[12.5px] text-success-text"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          ariaLabel="Разделы шахматной CRM"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            {id: 'puzzles', label: 'Задачи из PGN', count: customPuzzles.length},
            {id: 'courses', label: 'Курсы обучения', count: learnCourses.length},
            {id: 'tournaments', label: 'Турниры', count: tournaments.length},
            {
              id: 'users',
              label: 'Игроки и онлайн',
              count: Math.max(totalUsersCount, presenceUsers.length, liveWsUsers.length),
            },
          ]}
        />
        {activeTab === 'tournaments' && (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />}
            onClick={() => setCreateTournamentOpen(true)}
          >
            Создать турнир
          </Button>
        )}
      </div>

      {activeTab === 'puzzles' ? (
        <div className="space-y-5">
          <CrmPuzzleAiPanel
            activeBoardFen={activeBoardFen}
            recordedMoves={solutionMoves}
            pgnContext={pgnGames[selectedGameIndex] ?? rawPgnInput}
            onApplyDraftToBuilder={handleApplyAiPuzzleDraft}
            onSaveDraftDirectly={handleSaveAiPuzzleDraftDirectly}
            onNotice={setNotice}
            onError={setErrorBanner}
          />

          {/* PGN / FEN Importer */}
          <Card padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-text-primary">
                  1. Загрузка партии (PGN) или позиции (FEN)
                </h2>
                <p className="text-[12px] text-text-muted">
                  Загрузите файл .pgn (поддерживается несколько партий) или вставьте текст партии, затем выберите момент на доске.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pgn,.txt"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e)}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<FileUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Загрузить .pgn файл
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Sparkles className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                  onClick={() => {
                    setRawPgnInput(SAMPLE_PGN);
                    handleParsePgnText(SAMPLE_PGN);
                  }}
                >
                  Пример PGN
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
              <div className="lg:col-span-8 space-y-2">
                <textarea
                  value={rawPgnInput}
                  onChange={(e) => setRawPgnInput(e.target.value)}
                  rows={4}
                  placeholder="[Event &quot;...&quot;]&#10;1. e4 e5 2. Nf3 Nc6..."
                  aria-label="Текст PGN"
                  className="w-full rounded-control bg-sidebar border border-border-subtle px-3 py-2 text-[12.5px] font-mono text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleParsePgnText(rawPgnInput)}
                  >
                    Разобрать PGN
                  </Button>
                  {pgnGames.length > 1 && (
                    <div className="min-w-[220px]">
                      <Select
                        aria-label="Выбор партии из PGN"
                        value={String(selectedGameIndex)}
                        onChange={(e) => handleSelectGameIndex(Number(e.target.value))}
                        size="sm"
                      >
                        {pgnGames.map((g, idx) => {
                          const parsed = parsePgnTimeline(g);
                          const label = parsed.ok
                            ? `Партия ${idx + 1}: ${parsed.timeline.title}`
                            : `Партия ${idx + 1}`;
                          return (
                            <option key={idx} value={idx}>
                              {label}
                            </option>
                          );
                        })}
                      </Select>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-2 rounded-subcard bg-sidebar border border-border-subtle p-3">
                <Input
                  id="crm-fen-input"
                  label="Или задать позицию по FEN"
                  value={fenInput}
                  onChange={(e) => setFenInput(e.target.value)}
                  placeholder="r1bqkb1r/pppp1ppp/..."
                  size="sm"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={handleLoadFen}
                >
                  Открыть позицию из FEN
                </Button>
              </div>
            </div>
          </Card>

          {/* Interactive Board + Metadata Builder */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left: Board + Timeline / Recorder */}
            <Card padding="md" className="xl:col-span-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Button
                    variant={stage === 'browse' ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setStage('browse')}
                  >
                    1. Выбор момента
                  </Button>
                  <Button
                    variant={stage === 'record' ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setStage('record')}
                  >
                    2. Запись решения ({solutionMoves.length})
                  </Button>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<FlipVertical2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
                  onClick={() => setBoardOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                >
                  Повернуть
                </Button>
              </div>

              <div className="flex justify-center">
                <div className="w-full max-w-[460px]">
                  <ChessBoard
                    fen={activeBoardFen}
                    orientation={boardOrientation}
                    mode={stage === 'record' ? 'analysis' : 'play'}
                    disabled={stage === 'browse'}
                    lastMove={activeBoardLastMove}
                    boardTheme={settings.boardTheme}
                    showLegalMoves={settings.showLegalMoves}
                    onMove={handleBoardMove}
                    ariaLabel="Интерактивная доска конструктора задач"
                  />
                </div>
              </div>

              {stage === 'browse' ? (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="В начало партии"
                        disabled={!timeline || browsePly === 0}
                        onClick={() => setBrowsePly(0)}
                      >
                        <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="Предыдущий полуход"
                        disabled={!timeline || browsePly === 0}
                        onClick={() => setBrowsePly((p) => Math.max(0, p - 1))}
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="Следующий полуход"
                        disabled={!timeline || browsePly >= timeline.moves.length}
                        onClick={() =>
                          setBrowsePly((p) =>
                            timeline ? Math.min(timeline.moves.length, p + 1) : 0
                          )
                        }
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="В конец партии"
                        disabled={!timeline || browsePly >= timeline.moves.length}
                        onClick={() =>
                          setBrowsePly(timeline ? timeline.moves.length : 0)
                        }
                      >
                        <ChevronsRight className="w-4 h-4" aria-hidden="true" />
                      </Button>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleLockMomentForPuzzle}
                    >
                      Выбрать этот момент для задачи
                    </Button>
                  </div>

                  {timeline && timeline.moves.length > 0 && (
                    <div className="max-h-[150px] overflow-y-auto rounded-subcard bg-sidebar border border-border-subtle p-2 flex flex-wrap gap-1 text-[12px] font-mono">
                      {timeline.moves.map((mv) => {
                        const active = mv.ply === browsePly;
                        return (
                          <button
                            key={mv.ply}
                            type="button"
                            onClick={() => setBrowsePly(mv.ply)}
                            className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer tabular-nums ${
                              active
                                ? 'bg-accent text-[#0C0D10] font-semibold'
                                : 'text-text-secondary hover:text-text-primary hover:bg-white/[0.06]'
                            }`}
                          >
                            {mv.color === 'w' ? `${mv.moveNumber}. ` : ''}
                            {mv.san}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 rounded-subcard bg-sidebar border border-border-subtle p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                    <span className="text-text-secondary">
                      Решает:{' '}
                      <strong className="text-text-primary">
                        {sideToMoveInPuzzle === 'w' ? 'Белые' : 'Чёрные'}
                      </strong>
                    </span>
                    <span className="font-mono text-[11.5px] text-text-muted tabular-nums">
                      Полуходов: {solutionMoves.length}{' '}
                      {solutionMoves.length > 0 && solutionMoves.length % 2 === 0
                        ? '(сделайте ответный ход решающего)'
                        : solutionMoves.length > 0
                          ? '(готово)'
                          : ''}
                    </span>
                  </div>

                  <div className="min-h-[36px] rounded-control bg-surface border border-border-subtle px-2.5 py-1.5 font-mono text-[12.5px] text-text-primary flex flex-wrap items-center gap-1.5">
                    {solutionMoves.length === 0 ? (
                      <span className="text-text-muted font-sans text-[12px]">
                        Двигайте фигуры на доске, чтобы записать точную линию решения (ход игрока, затем ответ соперника и т.д.).
                      </span>
                    ) : (
                      solutionMoves.map((san, idx) => (
                        <span
                          key={`${san}-${idx}`}
                          className={`px-1.5 py-0.5 rounded tabular-nums ${
                            idx % 2 === 0
                              ? 'bg-accent-surface text-accent-text'
                              : 'bg-elevated text-text-secondary'
                          }`}
                        >
                          {idx + 1}. {san}
                        </span>
                      ))
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={solutionMoves.length === 0}
                      leftIcon={<Undo2 className="w-3.5 h-3.5" aria-hidden="true" />}
                      onClick={handleUndoSolutionMove}
                    >
                      Отменить ход
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={solutionMoves.length === 0}
                      leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                      onClick={() => setSolutionMoves([])}
                    >
                      Очистить решение
                    </Button>
                  </div>
                </div>
              )}
            </Card>

            {/* Right: Metadata Form */}
            <Card padding="md" className="xl:col-span-6">
              <form onSubmit={handleSavePuzzle} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                  <h2 className="text-[15px] font-semibold text-text-primary">
                    {editingPuzzleId ? 'Редактирование задачи' : 'Параметры задачи'}
                  </h2>
                  {editingPuzzleId && (
                    <Button variant="ghost" size="sm" onClick={handleResetForm}>
                      Новая задача
                    </Button>
                  )}
                </div>

                <Input
                  id="crm-puzzle-title"
                  label="Название задачи"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Например, Жертва на f7 в дебюте"
                  maxLength={96}
                  required
                />

                <div>
                  <label
                    htmlFor="crm-puzzle-desc"
                    className="block text-[12.5px] font-medium text-text-secondary mb-1.5"
                  >
                    Описание / задание игроку
                  </label>
                  <textarea
                    id="crm-puzzle-desc"
                    rows={2}
                    maxLength={500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Найдите форсированный выигрыш..."
                    className="w-full rounded-control bg-sidebar border border-border-subtle px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Select
                    id="crm-puzzle-category"
                    label="Категория"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PuzzleTopicCategory)}
                  >
                    {TOPIC_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </Select>

                  <Select
                    id="crm-puzzle-difficulty"
                    label="Сложность"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as PuzzleDifficulty)}
                  >
                    {PUZZLE_DIFFICULTIES.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </Select>

                  <Input
                    id="crm-puzzle-rating"
                    label="Рейтинг"
                    type="number"
                    min={400}
                    max={3200}
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                  />
                </div>

                <Input
                  id="crm-puzzle-themes"
                  label="Темы (через запятую)"
                  value={themesText}
                  onChange={(e) => setThemesText(e.target.value)}
                  placeholder="Двойной удар, Связка"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    id="crm-puzzle-hint-theme"
                    label="Подсказка 1 (идея)"
                    value={hintTheme}
                    onChange={(e) => setHintTheme(e.target.value)}
                    placeholder="Посмотрите на слабость короля..."
                  />
                  <Input
                    id="crm-puzzle-hint-piece"
                    label="Подсказка 2 (фигура)"
                    value={hintPiece}
                    onChange={(e) => setHintPiece(e.target.value)}
                    placeholder="Обратите внимание на коня и ферзя."
                  />
                </div>

                <div>
                  <Input
                    id="crm-puzzle-alt-moves"
                    label="Альтернативные первые ходы (опционально, через запятую)"
                    value={altFirstMovesText}
                    onChange={(e) => setAltFirstMovesText(e.target.value)}
                    placeholder="Например: Qd8#, Qa7+"
                  />
                  <p className="mt-1 text-[11px] text-text-muted">
                    Любой мат в 1 ход и форсированный мат в 2 хода засчитываются автоматически. Указывайте здесь дополнительные верные ходы (SAN).
                  </p>
                </div>

                <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2 text-[11.5px] font-mono text-text-muted break-all">
                  FEN: {puzzleFen}
                </div>

                <label className="flex items-center gap-2.5 rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="w-4 h-4 accent-accent cursor-pointer"
                  />
                  <span className="text-[13px] text-text-primary">
                    Опубликовать в общем разделе «Задачи»
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={isSavingPuzzle}
                  >
                    {isSavingPuzzle
                      ? 'Сохранение...'
                      : editingPuzzleId
                        ? 'Обновить задачу'
                        : 'Сохранить задачу'}
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          {/* Custom Puzzles Table */}
          <Card padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-text-primary">
                  База авторских задач ({customPuzzles.length})
                </h2>
                <p className="text-[12px] text-text-muted">
                  Опубликованные задачи сразу появляются в разделе «Задачи» для всех игроков.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label="Поиск задач"
                  value={puzzleSearch}
                  onChange={(e) => setPuzzleSearch(e.target.value)}
                  placeholder="Поиск по названию..."
                  size="sm"
                />
                <Select
                  aria-label="Фильтр по статусу публикации"
                  value={puzzleStatusFilter}
                  onChange={(e) =>
                    setPuzzleStatusFilter(e.target.value as 'all' | 'published' | 'draft')
                  }
                  size="sm"
                >
                  <option value="all">Все статусы</option>
                  <option value="published">Опубликованные</option>
                  <option value="draft">Черновики</option>
                </Select>
              </div>
            </div>

            {loadingPuzzles ? (
              <p className="text-[13px] text-text-muted">Загрузка задач...</p>
            ) : filteredCustomPuzzles.length === 0 ? (
              <EmptyState
                compact
                icon={<Puzzle className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                title="Пока нет сохранённых задач"
                description="Загрузите PGN выше, выберите момент на доске, запишите решение и нажмите «Сохранить задачу»."
              />
            ) : (
              <div className="overflow-x-auto border border-border-subtle rounded-subcard">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="bg-sidebar border-b border-border-subtle text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                      <th scope="col" className="py-2.5 px-3">Задача</th>
                      <th scope="col" className="py-2.5 px-3">Категория</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Рейтинг</th>
                      <th scope="col" className="py-2.5 px-3">Решение</th>
                      <th scope="col" className="py-2.5 px-3">Статус</th>
                      <th scope="col" className="py-2.5 px-3 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-[13px]">
                    {filteredCustomPuzzles.map((item) => (
                      <tr key={item.id} className="bg-sidebar/30 hover:bg-sidebar/60">
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-text-primary">{item.title}</p>
                          <p className="text-[11.5px] text-text-muted line-clamp-1">
                            {item.description}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-text-secondary">
                          {getPuzzleCategoryLabel(item.category)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-primary">
                          {item.rating}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[12px] text-text-secondary">
                          {item.solutionMoves.join(' ')}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant={item.isPublished ? 'success' : 'default'}>
                            {item.isPublished ? 'Опубликована' : 'Черновик'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Редактировать"
                              onClick={() => handleEditCustomPuzzle(item)}
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title={item.isPublished ? 'Скрыть в черновики' : 'Опубликовать'}
                              disabled={togglingPuzzleId === item.id}
                              onClick={() => void handleTogglePublishPuzzle(item)}
                            >
                              {item.isPublished ? (
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Удалить"
                              onClick={() => void handleDeleteCustomPuzzle(item.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5 text-danger" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : activeTab === 'courses' ? (
        <LearnCoursesCrmTab
          courses={learnCourses}
          creatorId={user?.id ?? 'admin'}
          isCloudEnabled={isSupabaseConfigured && Boolean(supabase && user)}
          isSyncingCourses={isSyncingCourses}
          coursesCloudMissingTable={coursesCloudMissingTable}
          coursesCloudError={coursesCloudError}
          onCoursesChange={setLearnCourses}
          onPersistCourseToCloud={handlePersistLearnCourseToCloud}
          onDeleteCourseFromCloud={handleDeleteLearnCourseFromCloud}
          onSyncLocalCoursesNow={() =>
            syncCoursesWithCloud({showSuccessNotice: true, includeAllLocalOnManual: true})
          }
          onImportCourses={handleImportLearnCourses}
          onNotice={setNotice}
          onError={setErrorBanner}
        />
      ) : activeTab === 'users' ? (
        <UsersPresenceCrmTab
          users={presenceUsers}
          liveWsUsers={combinedLivePresence}
          totalUsersCount={totalUsersCount}
          isCloudEnabled={isSupabaseConfigured && Boolean(supabase && user)}
          isLoading={loadingPresence}
          missingPresenceRpc={missingPresenceRpc}
          presenceError={presenceError}
          liveWsError={liveWsError}
          lastRefreshedAt={presenceRefreshedAt}
          currentAdminUserId={user?.id ?? null}
          onRefresh={loadPresenceData}
        />
      ) : (
        /* Tab 3: Tournaments Admin Table */
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-text-primary">
                Управление турнирами ({tournaments.length})
              </h2>
              <p className="text-[12px] text-text-muted">
                Обычные пользователи могут просматривать турниры и регистрироваться. Создание, запуск и ввод результатов доступны только администратору.
              </p>
            </div>
          </div>

          {loadingTournaments ? (
            <p className="text-[13px] text-text-muted">Загрузка турниров...</p>
          ) : tournaments.length === 0 ? (
            <EmptyState
              icon={<Trophy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
              title="Турниры ещё не созданы"
              description="Нажмите «Создать турнир», чтобы открыть регистрацию для игроков."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />}
                  onClick={() => setCreateTournamentOpen(true)}
                >
                  Создать турнир
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto border border-border-subtle rounded-subcard">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-sidebar border-b border-border-subtle text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                    <th scope="col" className="py-2.5 px-3">Турнир</th>
                    <th scope="col" className="py-2.5 px-3">Формат</th>
                    <th scope="col" className="py-2.5 px-3">Контроль</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Участники</th>
                    <th scope="col" className="py-2.5 px-3">Статус</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-[13px]">
                  {tournaments.map((t) => {
                    const statusMeta = TOURNAMENT_STATUS_META[t.status];
                    const formatMeta = getTournamentFormatMeta(t.format);
                    const canStart = t.status === 'registration' || t.status === 'upcoming';
                    const canCancel = t.status !== 'completed' && t.status !== 'cancelled';

                    return (
                      <tr key={t.id} className="bg-sidebar/30 hover:bg-sidebar/60">
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => navigate(`/tournaments?id=${encodeURIComponent(t.id)}`)}
                            className="font-medium text-text-primary hover:text-accent-text text-left cursor-pointer"
                          >
                            {t.name}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-text-secondary">{formatMeta.label}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-text-secondary">
                          {t.timeControl.displayTime}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-primary">
                          {t.participants.length} / {t.maxParticipants}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => navigate(`/tournaments?id=${encodeURIComponent(t.id)}`)}
                            >
                              Открыть
                            </Button>
                            {canStart && (
                              <Button
                                variant="subtle"
                                size="sm"
                                leftIcon={<Play className="w-3.5 h-3.5" aria-hidden="true" />}
                                onClick={() => void handleStartTournament(t)}
                              >
                                Старт
                              </Button>
                            )}
                            {canCancel && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleCancelTournament(t)}
                              >
                                Отменить
                              </Button>
                            )}
                            {confirmDeleteTournamentId === t.id ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() => void handleDeleteTournament(t.id)}
                                >
                                  Удалить
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setConfirmDeleteTournamentId(null)}
                                >
                                  Нет
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Удалить турнир"
                                onClick={() => setConfirmDeleteTournamentId(t.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5 text-danger" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <CreateTournamentDialog
        open={createTournamentOpen}
        creatorId={user?.id ?? 'admin'}
        onClose={() => setCreateTournamentOpen(false)}
        onCreate={handleCreateTournament}
      />
    </div>
  );
};
