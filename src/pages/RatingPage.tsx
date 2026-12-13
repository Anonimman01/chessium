import React, {useEffect, useMemo, useState} from 'react';
import {Info} from 'lucide-react';
import {
  LeaderboardRow,
  RATING_PERIOD_OPTIONS,
  RATING_POOLS,
  RatingPeriodFilter,
  RatingPool,
  RatingStoreState,
  buildLeaderboardRows,
  buildLocalLeaderboardEntries,
  computePoolStatsSummary,
  createEmptyRatingStore,
  filterHistoryByPoolAndPeriod,
  getRatingPoolLabel,
  getRatingStorageKey,
  loadRatingStore,
} from '../chess';
import {PageHeader} from '../components/layout';
import {
  LeaderboardTable,
  RatingHistoryChart,
  RatingProfileCard,
  RatingStatsCard,
} from '../components/rating';
import {Tabs} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {usePlayerProfile} from '../hooks';
import {supabase} from '../lib/supabase/client';
import {
  CHESSIUM_RATINGS_UPDATED_EVENT,
  fetchCloudRatingState,
  fetchGlobalLeaderboard,
  flushPendingRatedGames,
  loadCloudRatingCache,
} from '../lib/supabase/ratingService';

const PAGE_SIZE = 10;

export const RatingPage: React.FC = () => {
  const {authStatus, user, isConfigured} = useAuth();
  const isAuthenticated = authStatus === 'authenticated' && Boolean(user);
  const ratingScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (isAuthenticated && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, isAuthenticated, user]);
  const currentPlayerId = user?.id ?? 'guest';

  const [store, setStore] = useState<RatingStoreState>(() => {
    if (isAuthenticated && user && isConfigured) {
      return loadCloudRatingCache(user.id) ?? createEmptyRatingStore();
    }
    return ratingScopeKey
      ? loadRatingStore(undefined, ratingScopeKey)
      : createEmptyRatingStore();
  });

  const profile = usePlayerProfile();
  const [selectedPool, setSelectedPool] = useState<RatingPool>('rapid');
  const [selectedPeriod, setSelectedPeriod] = useState<RatingPeriodFilter>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState<number>(1);

  const [cloudLeaderboard, setCloudLeaderboard] = useState<{
    rows: LeaderboardRow[];
    totalCount: number;
    totalPages: number;
    currentPage: number;
  }>({
    rows: [],
    totalCount: 0,
    totalPages: 1,
    currentPage: 1,
  });
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  // Load personal ratings (cloud for authenticated users, localStorage fallback otherwise)
  useEffect(() => {
    const client = supabase;
    if (isAuthenticated && user && isConfigured && client) {
      let cancelled = false;
      const cached = loadCloudRatingCache(user.id);
      if (cached) {
        setStore(cached);
      }

      const loadCloud = async () => {
        await flushPendingRatedGames(client, user.id);
        const res = await fetchCloudRatingState(client, user.id);
        if (!cancelled && res.ok) {
          setStore(res.state);
        }
      };

      void loadCloud();

      const handleUpdated = () => {
        const nextCached = loadCloudRatingCache(user.id);
        if (nextCached) {
          setStore(nextCached);
        }
      };
      window.addEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);
      return () => {
        cancelled = true;
        window.removeEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);
      };
    }

    setStore(
      ratingScopeKey ? loadRatingStore(undefined, ratingScopeKey) : createEmptyRatingStore()
    );
  }, [isAuthenticated, user, isConfigured, ratingScopeKey]);

  useEffect(() => {
    if (!ratingScopeKey || (isAuthenticated && isConfigured)) return;
    const expectedKey = getRatingStorageKey(ratingScopeKey);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === expectedKey || e.key === null) {
        setStore(loadRatingStore(undefined, ratingScopeKey));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [ratingScopeKey, isAuthenticated, isConfigured]);

  // Load global club leaderboard from Supabase
  useEffect(() => {
    const client = supabase;
    if (!isConfigured || !client) {
      return;
    }

    let cancelled = false;
    setLeaderboardLoading(true);

    const loadLeaderboard = async () => {
      const res = await fetchGlobalLeaderboard(
        client,
        selectedPool,
        page,
        PAGE_SIZE,
        isAuthenticated && user ? user.id : null
      );
      if (cancelled) return;
      setLeaderboardLoading(false);
      if (res.ok) {
        setCloudLeaderboard({
          rows: res.rows,
          totalCount: res.totalCount,
          totalPages: res.totalPages,
          currentPage: res.currentPage,
        });
      } else {
        setCloudLeaderboard({
          rows: [],
          totalCount: 0,
          totalPages: 1,
          currentPage: 1,
        });
      }
    };

    void loadLeaderboard();

    const handleUpdated = () => {
      void loadLeaderboard();
    };
    window.addEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, handleUpdated);
    };
  }, [isConfigured, selectedPool, page, isAuthenticated, user]);

  const poolLabel = getRatingPoolLabel(selectedPool);
  const activeProfile = store.profiles[selectedPool];

  const filteredHistory = useMemo(
    () => filterHistoryByPoolAndPeriod(store.history, selectedPool, selectedPeriod),
    [store.history, selectedPool, selectedPeriod]
  );

  const stats = useMemo(
    () => computePoolStatsSummary(activeProfile, filteredHistory),
    [activeProfile, filteredHistory]
  );

  const currentUser = useMemo(
    () => ({
      id: currentPlayerId,
      username: profile.displayName || profile.username,
      avatarUrl: profile.avatarUrl,
    }),
    [currentPlayerId, profile.displayName, profile.username, profile.avatarUrl]
  );

  const localLeaderboardEntries = useMemo(
    () => buildLocalLeaderboardEntries(store, selectedPool, currentUser),
    [store, selectedPool, currentUser]
  );

  const leaderboardPage = useMemo(() => {
    if (isConfigured && supabase) {
      const rows =
        sortOrder === 'asc' && cloudLeaderboard.rows.length > 1
          ? [...cloudLeaderboard.rows].reverse()
          : cloudLeaderboard.rows;
      return {
        ...cloudLeaderboard,
        rows,
      };
    }

    const base = buildLeaderboardRows(
      localLeaderboardEntries,
      currentUser.id,
      page,
      PAGE_SIZE
    );
    if (sortOrder === 'asc' && base.rows.length > 1) {
      return {...base, rows: [...base.rows].reverse()};
    }
    return base;
  }, [isConfigured, cloudLeaderboard, localLeaderboardEntries, currentUser.id, page, sortOrder]);

  const handlePoolChange = (nextPool: RatingPool) => {
    setSelectedPool(nextPool);
    setPage(1);
  };

  const handlePeriodChange = (nextPeriod: RatingPeriodFilter) => {
    setSelectedPeriod(nextPeriod);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Рейтинг"
        description="Онлайн-рейтинг Elo по категориям контроля времени, история изменений и глобальная таблица клуба Chessium."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Рейтинг'}]}
      />

      {!isConfigured && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 text-[12.5px] text-text-muted leading-relaxed"
        >
          <Info className="w-4 h-4 text-info shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <p>
            Облачная база не подключена — отображается локальный профиль этого браузера.
          </p>
        </div>
      )}

      {isConfigured && !isAuthenticated && authStatus !== 'loading' && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 text-[12.5px] text-text-muted leading-relaxed"
        >
          <Info className="w-4 h-4 text-info shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <p>
            Войдите в аккаунт Chessium, чтобы ваш онлайн-рейтинг Elo автоматически
            начислялся после партий и отображался в глобальной таблице лидеров.
          </p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Tabs
          items={RATING_POOLS.map(({id, label}) => ({
            id,
            label,
            count: store.profiles[id]?.gamesPlayed || undefined,
          }))}
          value={selectedPool}
          onChange={handlePoolChange}
          ariaLabel="Категории рейтинга"
        />

        <Tabs
          items={RATING_PERIOD_OPTIONS}
          value={selectedPeriod}
          onChange={handlePeriodChange}
          ariaLabel="Период статистики"
          variant="segmented"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] gap-4 items-stretch">
        <RatingProfileCard
          username={currentUser.username}
          avatarUrl={currentUser.avatarUrl}
          pool={selectedPool}
          period={selectedPeriod}
          hasRating={stats.hasRating}
          currentRating={stats.currentRating}
          peakRating={stats.peakRating}
          periodDelta={stats.periodDelta}
          gamesPlayed={stats.gamesPlayed}
        />

        <RatingStatsCard
          wins={stats.wins}
          losses={stats.losses}
          draws={stats.draws}
          gamesPlayed={stats.gamesPlayed}
          winRate={stats.winRate}
          currentWinStreak={stats.currentWinStreak}
          bestWinStreak={stats.bestWinStreak}
        />
      </div>

      <RatingHistoryChart entries={filteredHistory} poolLabel={poolLabel} />

      <LeaderboardTable
        poolLabel={poolLabel}
        rows={leaderboardPage.rows}
        totalCount={leaderboardPage.totalCount}
        currentPage={leaderboardPage.currentPage}
        totalPages={leaderboardPage.totalPages}
        onPageChange={setPage}
        sortOrder={sortOrder}
        onToggleSort={() => {
          setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
        }}
        isLoading={isConfigured && leaderboardLoading}
        subtitle={
          isConfigured
            ? 'Глобальный рейтинг клуба Chessium'
            : 'Локальные данные текущего устройства'
        }
      />
    </div>
  );
};
