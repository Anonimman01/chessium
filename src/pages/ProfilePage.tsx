import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LogIn,
  RefreshCw,
  UserPlus,
  UserRoundX,
} from 'lucide-react';
import {Link, useNavigate} from 'react-router-dom';
import {
  AnalysisSessionState,
  PUZZLE_STATS_STORAGE_KEY,
  PlayerProfile,
  ProfileStatsScope,
  PuzzleStats,
  RatingStoreState,
  RecentPlayedGameRecord,
  applyPuzzleAttemptDraftToStats,
  buildProfileRatingOverview,
  buildProfileRecentGameItems,
  buildProfileStatsSummary,
  createEmptyPuzzleStats,
  createEmptyRatingStore,
  getRatingStorageKey,
  loadGuestPuzzleDraft,
  loadPuzzleStats,
  loadRatingStore,
  saveLastAnalysisSession,
} from '../chess';
import {PageHeader} from '../components/layout';
import {
  EditProfileDialog,
  type EditProfileSaveResult,
  ProfileAchievements,
  ProfileGameViewerModal,
  ProfileHeader,
  ProfileRatingSection,
  ProfileRecentGames,
  ProfileStatsSection,
} from '../components/profile';
import {Button, Card, EmptyState, getButtonClasses} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {mapProfileRowToPlayerProfile} from '../lib/supabase/authValidation';
import {supabase} from '../lib/supabase/client';
import {
  clearCloudPuzzleDraft,
  fetchCloudPuzzleState,
  getPuzzleScopeKey,
  loadCloudPuzzleDraft,
  loadCloudPuzzleStatsCache,
  resolveCloudAndLocalDraft,
  saveCloudPuzzleDraft,
  saveCloudPuzzleStatsCache,
} from '../lib/supabase/puzzleService';
import {
  CHESSIUM_RATINGS_UPDATED_EVENT,
  CLOUD_RATINGS_CACHE_KEY,
  fetchCloudRatingState,
  flushPendingRatedGames,
  loadCloudRatingCache,
} from '../lib/supabase/ratingService';
import {
  CHESSIUM_RECENT_GAMES_UPDATED_EVENT,
  CLOUD_RECENT_GAMES_CACHE_KEY,
  fetchCloudRecentPlayedGames,
  flushPendingRecentGames,
  loadCloudRecentGamesCache,
} from '../lib/supabase/recentGamesService';

export const ProfilePage: React.FC = () => {
  const {
    authStatus,
    authError,
    user,
    profile: cloudProfileRow,
    isConfigured,
    refreshProfile,
    updateProfile,
  } = useAuth();

  const cloudUserId = cloudProfileRow?.id ?? user?.id ?? null;
  const isAuthenticated = authStatus === 'authenticated' && Boolean(cloudProfileRow);
  const isCloudUserReady =
    authStatus === 'authenticated' && Boolean(cloudUserId) && isConfigured;
  const puzzleScopeKey = getPuzzleScopeKey(
    authStatus,
    cloudProfileRow?.id ?? null
  );
  const ratingScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (isAuthenticated && cloudUserId) return `user:${cloudUserId}`;
    return 'guest';
  }, [authStatus, isAuthenticated, cloudUserId]);

  const navigate = useNavigate();
  const [ratingStore, setRatingStore] = useState<RatingStoreState>(() => {
    if (isCloudUserReady && cloudUserId) {
      return loadCloudRatingCache(cloudUserId) ?? createEmptyRatingStore();
    }
    return ratingScopeKey
      ? loadRatingStore(undefined, ratingScopeKey)
      : createEmptyRatingStore();
  });
  const [recentReplays, setRecentReplays] = useState<RecentPlayedGameRecord[]>(() =>
    cloudUserId && isAuthenticated ? loadCloudRecentGamesCache(cloudUserId) : []
  );
  const [selectedReplay, setSelectedReplay] = useState<RecentPlayedGameRecord | null>(
    null
  );
  const [puzzleStats, setPuzzleStats] = useState<PuzzleStats>(() => {
    if (authStatus === 'unauthenticated') {
      return applyPuzzleAttemptDraftToStats(
        loadPuzzleStats(),
        loadGuestPuzzleDraft()
      );
    }
    return createEmptyPuzzleStats();
  });
  const [statsScope, setStatsScope] = useState<ProfileStatsScope>('all');
  const [editOpen, setEditOpen] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const activeProfile = useMemo(() => {
    if (isAuthenticated && cloudProfileRow) {
      return mapProfileRowToPlayerProfile(cloudProfileRow);
    }
    return null;
  }, [isAuthenticated, cloudProfileRow]);

  const loadCloudPuzzleStatsIfAuthenticated = useCallback(async () => {
    if (authStatus === 'loading' || authStatus === 'error') {
      setPuzzleStats(createEmptyPuzzleStats());
      return;
    }
    if (!isAuthenticated || !cloudProfileRow || !supabase) {
      if (authStatus === 'unauthenticated') {
        setPuzzleStats(
          applyPuzzleAttemptDraftToStats(
            loadPuzzleStats(),
            loadGuestPuzzleDraft()
          )
        );
      }
      return;
    }
    const targetUserId = cloudProfileRow.id;
    const cached =
      loadCloudPuzzleStatsCache(targetUserId) ?? createEmptyPuzzleStats();
    setPuzzleStats(
      applyPuzzleAttemptDraftToStats(cached, loadCloudPuzzleDraft(targetUserId))
    );
    const res = await fetchCloudPuzzleState(supabase, targetUserId);
    if (res.ok) {
      saveCloudPuzzleStatsCache(targetUserId, res.stats);
      const resolution = resolveCloudAndLocalDraft({
        localDraft: loadCloudPuzzleDraft(targetUserId),
        cloudDraft: res.activeDraft,
        lastResetAt: res.lastResetAt,
        recentAttempts: res.recentAttempts,
        cloudUpdatedAt: res.cloudUpdatedAt,
        hasActiveDraftColumn: res.hasActiveDraftColumn,
      });
      if (resolution.shouldClearLocal) {
        clearCloudPuzzleDraft(targetUserId);
      } else if (resolution.resolvedDraft) {
        saveCloudPuzzleDraft(targetUserId, resolution.resolvedDraft);
      }
      setPuzzleStats(
        applyPuzzleAttemptDraftToStats(res.stats, resolution.resolvedDraft)
      );
    }
  }, [authStatus, isAuthenticated, cloudProfileRow]);

  useEffect(() => {
    void loadCloudPuzzleStatsIfAuthenticated();
  }, [loadCloudPuzzleStatsIfAuthenticated]);

  useEffect(() => {
    const client = supabase;
    if (isCloudUserReady && cloudUserId && client) {
      let cancelled = false;
      const cached = loadCloudRatingCache(cloudUserId);
      if (cached) {
        setRatingStore(cached);
      }

      const loadCloudRatings = async () => {
        await flushPendingRatedGames(client, cloudUserId);
        const res = await fetchCloudRatingState(client, cloudUserId);
        if (!cancelled && res.ok) {
          setRatingStore(res.state);
        }
      };
      void loadCloudRatings();

      const handleUpdated = () => {
        const nextCached = loadCloudRatingCache(cloudUserId);
        if (nextCached) {
          setRatingStore(nextCached);
        }
      };
      window.addEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);
      return () => {
        cancelled = true;
        window.removeEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);
      };
    }

    setRatingStore(
      ratingScopeKey ? loadRatingStore(undefined, ratingScopeKey) : createEmptyRatingStore()
    );
  }, [isCloudUserReady, cloudUserId, ratingScopeKey]);

  useEffect(() => {
    if (!isAuthenticated || !cloudUserId) {
      setRecentReplays([]);
      setSelectedReplay(null);
      return;
    }

    let cancelled = false;
    setRecentReplays(loadCloudRecentGamesCache(cloudUserId));

    const client = isConfigured ? supabase : null;
    if (client) {
      const loadReplays = async () => {
        await flushPendingRecentGames(client, cloudUserId);
        const res = await fetchCloudRecentPlayedGames(client, cloudUserId);
        if (!cancelled && res.ok) {
          setRecentReplays(res.games);
        }
      };
      void loadReplays();
    }

    const handleReplaysUpdated = () => {
      setRecentReplays(loadCloudRecentGamesCache(cloudUserId));
    };
    window.addEventListener(CHESSIUM_RECENT_GAMES_UPDATED_EVENT, handleReplaysUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(
        CHESSIUM_RECENT_GAMES_UPDATED_EVENT,
        handleReplaysUpdated
      );
    };
  }, [isAuthenticated, isConfigured, cloudUserId]);

  useEffect(() => {
    const expectedRatingKey = ratingScopeKey
      ? getRatingStorageKey(ratingScopeKey)
      : null;

    const handleStorage = (e: StorageEvent) => {
      if (isAuthenticated && cloudUserId) {
        if (e.key === CLOUD_RECENT_GAMES_CACHE_KEY || e.key === null) {
          setRecentReplays(loadCloudRecentGamesCache(cloudUserId));
        }
      }
      if (isCloudUserReady && cloudUserId) {
        if (e.key === CLOUD_RATINGS_CACHE_KEY || e.key === null) {
          const nextCached = loadCloudRatingCache(cloudUserId);
          if (nextCached) {
            setRatingStore(nextCached);
          }
        }
      } else if (
        ratingScopeKey &&
        expectedRatingKey &&
        (e.key === expectedRatingKey || e.key === null)
      ) {
        setRatingStore(loadRatingStore(undefined, ratingScopeKey));
      }
      if (
        puzzleScopeKey === 'guest' &&
        (e.key === PUZZLE_STATS_STORAGE_KEY || e.key === null)
      ) {
        setPuzzleStats(
          applyPuzzleAttemptDraftToStats(
            loadPuzzleStats(),
            loadGuestPuzzleDraft()
          )
        );
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [puzzleScopeKey, ratingScopeKey, isAuthenticated, isCloudUserReady, cloudUserId]);

  useEffect(() => {
    if (!saveNotice) return;
    const timer = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [saveNotice]);

  const ratingOverview = useMemo(
    () => buildProfileRatingOverview(ratingStore),
    [ratingStore]
  );

  const primaryRating = useMemo(() => {
    const rated = ratingOverview.filter((item) => item.hasRating);
    if (rated.length === 0) return null;
    const latestHistory = [...ratingStore.history].sort(
      (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)
    )[0];
    if (latestHistory) {
      const match = rated.find((item) => item.pool === latestHistory.pool);
      if (match) return match;
    }
    return [...rated].sort((a, b) => b.gamesPlayed - a.gamesPlayed)[0] ?? null;
  }, [ratingOverview, ratingStore.history]);

  const statsSummary = useMemo(
    () => buildProfileStatsSummary(ratingStore, statsScope),
    [ratingStore, statsScope]
  );

  const recentGames = useMemo(
    () => buildProfileRecentGameItems(ratingStore, recentReplays, 15),
    [ratingStore, recentReplays]
  );

  const handleOpenReplayInAnalysis = useCallback(
    (session: AnalysisSessionState) => {
      const scopeKey = cloudUserId ? `user:${cloudUserId}` : 'guest';
      saveLastAnalysisSession(session, scopeKey);
      setSelectedReplay(null);
      navigate('/analysis?source=last');
    },
    [cloudUserId, navigate]
  );

  const handleSaveProfile = async (
    updated: PlayerProfile
  ): Promise<EditProfileSaveResult> => {
    if (!isAuthenticated) {
      return {ok: false, error: 'Необходимо войти в аккаунт.'};
    }

    const res = await updateProfile({
      displayName: updated.displayName,
      username: updated.username,
      bio: updated.bio,
      avatarUrl: updated.avatarUrl,
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.error,
        fieldErrors: res.fieldErrors,
      };
    }
    setSaveNotice('Профиль аккаунта сохранён');
    return {ok: true};
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <PageHeader
        title="Профиль игрока"
        description={
          isAuthenticated
            ? 'Профиль аккаунта Chessium, рейтинги по категориям и статистика задач.'
            : 'Войдите или зарегистрируйтесь, чтобы создать профиль игрока Chessium.'
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Профиль'}]}
      />

      {saveNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-subcard bg-success-surface border border-border-success px-3.5 py-2.5 text-[12.5px] text-success-text"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{saveNotice}</span>
        </div>
      )}

      {authStatus === 'error' && authError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12.5px] text-[#f08b8b]"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>{authError}</span>
          </span>
          <Button
            variant="secondary"
            size="sm"
            loading={retrying}
            onClick={async () => {
              setRetrying(true);
              await refreshProfile();
              setRetrying(false);
            }}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Повторить
          </Button>
        </div>
      )}

      {authStatus === 'loading' ? (
        <Card padding="lg" className="text-[13px] text-text-muted">
          Загрузка профиля аккаунта...
        </Card>
      ) : activeProfile && isAuthenticated ? (
        <>
          <ProfileHeader
            profile={activeProfile}
            isAuthenticated={isAuthenticated}
            primaryRating={primaryRating}
            onEditClick={() => setEditOpen(true)}
          />

          <ProfileRatingSection ratings={ratingOverview} />

          <ProfileStatsSection
            scope={statsScope}
            onScopeChange={setStatsScope}
            stats={statsSummary}
            puzzleStats={puzzleStats}
          />

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)] gap-3 sm:gap-4 items-start">
            <ProfileRecentGames
              games={recentGames}
              onViewGame={(record) => setSelectedReplay(record)}
            />
            <ProfileAchievements
              ratingStore={ratingStore}
              puzzleStats={puzzleStats}
            />
          </div>

          <ProfileGameViewerModal
            game={selectedReplay}
            onClose={() => setSelectedReplay(null)}
            onOpenInAnalysis={handleOpenReplayInAnalysis}
          />

          <EditProfileDialog
            open={editOpen}
            profile={activeProfile}
            mode="cloud"
            onClose={() => setEditOpen(false)}
            onSave={handleSaveProfile}
          />
        </>
      ) : (
        <Card padding="lg">
          <EmptyState
            icon={<UserRoundX className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title="У вас пока нет профиля"
            description="Посетители без аккаунта играют как гости. Войдите или создайте аккаунт, чтобы открыть собственный профиль, получать рейтинг Elo и сохранять историю партий."
            action={
              isConfigured ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Link
                    to="/login"
                    className={getButtonClasses({variant: 'primary', size: 'sm'})}
                  >
                    <LogIn className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>Войти</span>
                  </Link>
                  <Link
                    to="/register"
                    className={getButtonClasses({variant: 'secondary', size: 'sm'})}
                  >
                    <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Регистрация</span>
                  </Link>
                </div>
              ) : (
                <Link
                  to="/play"
                  className={getButtonClasses({variant: 'secondary', size: 'sm'})}
                >
                  Перейти к игре
                </Link>
              )
            }
          />
        </Card>
      )}
    </div>
  );
};
