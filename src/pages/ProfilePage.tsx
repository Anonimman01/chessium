import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LogIn,
  RefreshCw,
} from 'lucide-react';
import {Link} from 'react-router-dom';
import {
  PROFILE_STORAGE_KEY,
  PROFILE_UPDATED_EVENT,
  PUZZLE_STATS_STORAGE_KEY,
  PlayerProfile,
  ProfileStatsScope,
  PuzzleStats,
  RatingStoreState,
  applyPuzzleAttemptDraftToStats,
  buildProfileRatingOverview,
  buildProfileStatsSummary,
  createEmptyPuzzleStats,
  createEmptyRatingStore,
  getRatingStorageKey,
  getRecentRatedGames,
  loadGuestPuzzleDraft,
  loadPlayerProfile,
  loadPuzzleStats,
  loadRatingStore,
  savePlayerProfile,
} from '../chess';
import {PageHeader} from '../components/layout';
import {
  EditProfileDialog,
  type EditProfileSaveResult,
  ProfileAchievements,
  ProfileHeader,
  ProfileRatingSection,
  ProfileRecentGames,
  ProfileStatsSection,
} from '../components/profile';
import {Button, Card} from '../components/ui';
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
  fetchCloudRatingState,
  flushPendingRatedGames,
  loadCloudRatingCache,
} from '../lib/supabase/ratingService';

export const ProfilePage: React.FC = () => {
  const {
    authStatus,
    authError,
    profile: cloudProfileRow,
    isConfigured,
    refreshProfile,
    updateProfile,
  } = useAuth();

  const isAuthenticated = authStatus === 'authenticated' && Boolean(cloudProfileRow);
  const puzzleScopeKey = getPuzzleScopeKey(
    authStatus,
    cloudProfileRow?.id ?? null
  );
  const ratingScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (isAuthenticated && cloudProfileRow) return `user:${cloudProfileRow.id}`;
    return 'guest';
  }, [authStatus, isAuthenticated, cloudProfileRow]);

  const [localProfile, setLocalProfile] = useState<PlayerProfile>(() =>
    loadPlayerProfile()
  );
  const [ratingStore, setRatingStore] = useState<RatingStoreState>(() =>
    ratingScopeKey ? loadRatingStore(undefined, ratingScopeKey) : createEmptyRatingStore()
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
    return localProfile;
  }, [isAuthenticated, cloudProfileRow, localProfile]);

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
    if (isAuthenticated && cloudProfileRow && isConfigured && client) {
      let cancelled = false;
      const userId = cloudProfileRow.id;
      const cached = loadCloudRatingCache(userId);
      if (cached) {
        setRatingStore(cached);
      }

      const loadCloudRatings = async () => {
        await flushPendingRatedGames(client, userId);
        const res = await fetchCloudRatingState(client, userId);
        if (!cancelled && res.ok) {
          setRatingStore(res.state);
        }
      };
      void loadCloudRatings();

      const handleUpdated = () => {
        const nextCached = loadCloudRatingCache(userId);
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
  }, [isAuthenticated, cloudProfileRow, isConfigured, ratingScopeKey]);

  useEffect(() => {
    const expectedRatingKey = ratingScopeKey
      ? getRatingStorageKey(ratingScopeKey)
      : null;

    const handleStorage = (e: StorageEvent) => {
      if (e.key === PROFILE_STORAGE_KEY || e.key === null) {
        setLocalProfile(loadPlayerProfile());
      }
      if (
        ratingScopeKey &&
        expectedRatingKey &&
        !(isAuthenticated && isConfigured) &&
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
  }, [puzzleScopeKey, ratingScopeKey]);

  useEffect(() => {
    if (!saveNotice) return;
    const timer = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [saveNotice]);

  const ratingOverview = useMemo(
    () => buildProfileRatingOverview(ratingStore),
    [ratingStore]
  );

  const statsSummary = useMemo(
    () => buildProfileStatsSummary(ratingStore, statsScope),
    [ratingStore, statsScope]
  );

  const recentGames = useMemo(
    () => getRecentRatedGames(ratingStore, 10),
    [ratingStore]
  );

  const handleSaveProfile = async (
    updated: PlayerProfile
  ): Promise<EditProfileSaveResult> => {
    if (isAuthenticated) {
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
    }

    const ok = savePlayerProfile(updated);
    if (!ok) {
      return {ok: false};
    }
    setLocalProfile(updated);
    setSaveNotice('Профиль сохранён локально');
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    return {ok: true};
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Профиль игрока"
        description={
          isAuthenticated
            ? 'Профиль аккаунта Chessium, рейтинги по категориям и статистика задач.'
            : 'Гостевой профиль браузера, рейтинги по категориям и локальная статистика задач.'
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

      {authStatus === 'unauthenticated' && isConfigured && (
        <Card
          as="section"
          padding="sm"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-[12.5px] text-text-secondary">
            Сейчас открыт гостевой профиль браузера. Войдите или зарегистрируйтесь, чтобы использовать облачный профиль аккаунта.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-control bg-accent hover:bg-accent-hover text-[#0C0D10] text-[12.5px] font-semibold transition-colors focus-ring"
            >
              <LogIn className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Войти</span>
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center h-8 px-3 rounded-control bg-elevated hover:bg-[#222630] text-text-primary border border-border-strong text-[12.5px] font-semibold transition-colors focus-ring"
            >
              Регистрация
            </Link>
          </div>
        </Card>
      )}

      {authStatus === 'loading' ? (
        <Card padding="lg" className="text-[13px] text-text-muted">
          Загрузка профиля аккаунта...
        </Card>
      ) : (
        <ProfileHeader
          profile={activeProfile}
          isAuthenticated={isAuthenticated}
          onEditClick={() => setEditOpen(true)}
        />
      )}

      <ProfileRatingSection ratings={ratingOverview} />

      <ProfileStatsSection
        scope={statsScope}
        onScopeChange={setStatsScope}
        stats={statsSummary}
        puzzleStats={puzzleStats}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)] gap-4 items-start">
        <ProfileRecentGames games={recentGames} />
        <ProfileAchievements />
      </div>

      <EditProfileDialog
        open={editOpen}
        profile={activeProfile}
        mode={isAuthenticated ? 'cloud' : 'local'}
        onClose={() => setEditOpen(false)}
        onSave={handleSaveProfile}
      />
    </div>
  );
};
