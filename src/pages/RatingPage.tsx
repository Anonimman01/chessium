import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, History, Info, Minus, Trophy} from 'lucide-react';
import {useSearchParams} from 'react-router-dom';
import {
  LeaderboardRow,
  RATING_PERIOD_OPTIONS,
  RATING_POOLS,
  RatingHistoryEntry,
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
import {Card, EmptyState, Tabs} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {usePlayerProfile} from '../hooks';
import {supabase} from '../lib/supabase/client';
import {
  CHESSIUM_RATINGS_UPDATED_EVENT,
  CLOUD_RATINGS_CACHE_KEY,
  fetchCloudRatingState,
  fetchGlobalLeaderboard,
  flushPendingRatedGames,
  loadCloudRatingCache,
} from '../lib/supabase/ratingService';

const PAGE_SIZE = 10;

function formatHistoryDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

const RatingHistoryListCard: React.FC<{
  entries: readonly RatingHistoryEntry[];
  poolLabel: string;
}> = ({entries, poolLabel}) => {
  const recent = useMemo(
    () =>
      [...entries]
        .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt))
        .slice(0, 6),
    [entries]
  );

  return (
    <Card
      as="section"
      aria-label={`История изменений рейтинга ${poolLabel}`}
      padding="lg"
      className="flex flex-col justify-between gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15.5px] font-semibold text-text-primary">
          История рейтинга
        </h2>
        <span className="text-[12px] text-text-muted">{poolLabel}</span>
      </div>

      {recent.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <EmptyState
            compact
            icon={<History className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title="История пока пуста"
            description="После завершения рейтинговых партий здесь появятся все изменения Elo."
          />
        </div>
      ) : (
        <div className="divide-y divide-border-divider">
          {recent.map((item) => {
            const isUp = item.delta > 0;
            const isDown = item.delta < 0;
            return (
              <div
                key={item.id}
                className="py-2.5 flex items-center justify-between gap-3 text-[13.5px]"
              >
                <div className="flex items-center gap-1.5 min-w-[72px] font-mono font-semibold tabular-nums">
                  {isUp ? (
                    <ArrowUp className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={2.25} aria-hidden="true" />
                  ) : isDown ? (
                    <ArrowDown className="w-3.5 h-3.5 text-danger shrink-0" strokeWidth={2.25} aria-hidden="true" />
                  ) : (
                    <Minus className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span
                    className={
                      isUp
                        ? 'text-accent-text'
                        : isDown
                          ? 'text-[#f08b8b]'
                          : 'text-text-muted'
                    }
                  >
                    {isUp ? `+${item.delta}` : item.delta}
                  </span>
                </div>

                <span
                  title={`vs ${item.opponentUsername} (${item.opponentRating})`}
                  className="font-mono font-semibold tabular-nums text-text-primary"
                >
                  {item.ratingAfter}
                </span>

                <span className="font-mono text-[12.5px] text-text-muted tabular-nums text-right">
                  {formatHistoryDate(item.playedAt)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};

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

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPoolParam = searchParams.get('pool');
  const isValidPoolParam = (val: string | null): val is RatingPool =>
    val === 'bullet' || val === 'blitz' || val === 'rapid' || val === 'classical';

  const profile = usePlayerProfile();
  const userSelectedPoolRef = useRef(isValidPoolParam(requestedPoolParam));
  const [selectedPool, setSelectedPool] = useState<RatingPool>(() => {
    if (isValidPoolParam(requestedPoolParam)) {
      return requestedPoolParam;
    }
    const latestHistory = [...store.history].sort(
      (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)
    )[0];
    if (latestHistory) {
      return latestHistory.pool;
    }
    const active = RATING_POOLS.find((p) => (store.profiles[p.id]?.gamesPlayed ?? 0) > 0);
    return active?.id ?? 'blitz';
  });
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

  // Automatically select the pool of the most recently played game unless user manually chose a tab
  useEffect(() => {
    if (isValidPoolParam(requestedPoolParam)) {
      setSelectedPool(requestedPoolParam);
      userSelectedPoolRef.current = true;
      return;
    }
    if (userSelectedPoolRef.current) return;
    const latestHistory = [...store.history].sort(
      (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)
    )[0];
    if (latestHistory) {
      setSelectedPool(latestHistory.pool);
      return;
    }
    const firstActive = RATING_POOLS.find(
      (p) => (store.profiles[p.id]?.gamesPlayed ?? 0) > 0
    );
    if (firstActive) {
      setSelectedPool(firstActive.id);
    }
  }, [store.history, store.profiles, requestedPoolParam]);

  useEffect(() => {
    if (isAuthenticated && user && isConfigured) {
      const handleCloudStorage = (e: StorageEvent) => {
        if (e.key === CLOUD_RATINGS_CACHE_KEY || e.key === null) {
          const nextCached = loadCloudRatingCache(user.id);
          if (nextCached) {
            setStore(nextCached);
          }
        }
      };
      window.addEventListener('storage', handleCloudStorage);
      return () => window.removeEventListener('storage', handleCloudStorage);
    }
    if (!ratingScopeKey) return;
    const expectedKey = getRatingStorageKey(ratingScopeKey);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === expectedKey || e.key === null) {
        setStore(loadRatingStore(undefined, ratingScopeKey));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [ratingScopeKey, isAuthenticated, isConfigured, user]);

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
      username: profile ? profile.displayName || profile.username : 'Гость',
      avatarUrl: profile?.avatarUrl ?? null,
    }),
    [currentPlayerId, profile]
  );

  const localLeaderboardEntries = useMemo(
    () =>
      profile
        ? buildLocalLeaderboardEntries(store, selectedPool, currentUser)
        : [],
    [profile, store, selectedPool, currentUser]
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

  const currentUserRank = useMemo(() => {
    const match = leaderboardPage.rows.find((row) => row.isCurrentUser);
    return match ? `#${match.rank} в клубе` : undefined;
  }, [leaderboardPage.rows]);

  const handlePoolChange = (nextPool: RatingPool) => {
    userSelectedPoolRef.current = true;
    setSelectedPool(nextPool);
    setPage(1);
    if (searchParams.has('pool')) {
      setSearchParams({pool: nextPool}, {replace: true});
    }
  };

  const handlePeriodChange = (nextPeriod: RatingPeriodFilter) => {
    setSelectedPeriod(nextPeriod);
    setPage(1);
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <PageHeader
        title="Рейтинг"
        description="Ваша статистика и рейтинг Elo"
        icon={
          <span className="w-9 h-9 rounded-subcard bg-gold/10 border border-gold/30 flex items-center justify-center text-gold">
            <Trophy className="w-5 h-5" strokeWidth={1.9} />
          </span>
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Рейтинг'}]}
        rightContent={
          <Tabs
            items={RATING_PERIOD_OPTIONS}
            value={selectedPeriod}
            onChange={handlePeriodChange}
            ariaLabel="Период статистики"
            variant="segmented"
            scrollableOnMobile
          />
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <Tabs
          items={RATING_POOLS.map(({id, label}) => ({
            id,
            label,
            count: store.profiles[id]?.gamesPlayed || undefined,
          }))}
          value={selectedPool}
          onChange={handlePoolChange}
          ariaLabel="Категории рейтинга"
          scrollableOnMobile
        />

        {!isConfigured && (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-text-muted">
            <Info className="w-3.5 h-3.5 text-info shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Локальный профиль браузера
          </span>
        )}
      </div>

      {/* Top Bento Row: Profile Elo Card + Area Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] gap-3 sm:gap-4 items-stretch">
        <RatingProfileCard
          hasProfile={Boolean(profile)}
          username={profile ? currentUser.username : null}
          avatarUrl={profile ? currentUser.avatarUrl : null}
          pool={selectedPool}
          period={selectedPeriod}
          hasRating={stats.hasRating}
          currentRating={stats.currentRating}
          peakRating={stats.peakRating}
          periodDelta={stats.periodDelta}
          gamesPlayed={stats.gamesPlayed}
          isOnline={isAuthenticated}
          rankLabel={currentUserRank}
        />

        <RatingHistoryChart entries={filteredHistory} poolLabel={poolLabel} />
      </div>

      {/* Bottom Bento Row: 3x2 Stats Grid + Rating History Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-3 sm:gap-4 items-stretch">
        <RatingStatsCard
          wins={stats.wins}
          losses={stats.losses}
          draws={stats.draws}
          gamesPlayed={stats.gamesPlayed}
          winRate={stats.winRate}
          currentWinStreak={stats.currentWinStreak}
          bestWinStreak={stats.bestWinStreak}
          peakRating={stats.peakRating}
        />

        <RatingHistoryListCard entries={filteredHistory} poolLabel={poolLabel} />
      </div>

      <LeaderboardTable
        poolLabel={poolLabel}
        pool={selectedPool}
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
