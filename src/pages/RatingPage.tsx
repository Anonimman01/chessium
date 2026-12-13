import React, {useEffect, useMemo, useState} from 'react';
import {Info} from 'lucide-react';
import {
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

const PAGE_SIZE = 10;

export const RatingPage: React.FC = () => {
  const {authStatus, user} = useAuth();
  const isAuthenticated = authStatus === 'authenticated' && Boolean(user);
  const ratingScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (isAuthenticated && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, isAuthenticated, user]);
  const currentPlayerId = user?.id ?? 'guest';

  const [store, setStore] = useState<RatingStoreState>(() =>
    ratingScopeKey ? loadRatingStore(undefined, ratingScopeKey) : createEmptyRatingStore()
  );
  const profile = usePlayerProfile();
  const [selectedPool, setSelectedPool] = useState<RatingPool>('rapid');
  const [selectedPeriod, setSelectedPeriod] = useState<RatingPeriodFilter>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    setStore(
      ratingScopeKey ? loadRatingStore(undefined, ratingScopeKey) : createEmptyRatingStore()
    );
  }, [ratingScopeKey]);

  useEffect(() => {
    if (!ratingScopeKey) return;
    const expectedKey = getRatingStorageKey(ratingScopeKey);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === expectedKey || e.key === null) {
        setStore(loadRatingStore(undefined, ratingScopeKey));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [ratingScopeKey]);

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

  const leaderboardEntries = useMemo(
    () => buildLocalLeaderboardEntries(store, selectedPool, currentUser),
    [store, selectedPool, currentUser]
  );

  const leaderboardPage = useMemo(() => {
    const base = buildLeaderboardRows(
      leaderboardEntries,
      currentUser.id,
      page,
      PAGE_SIZE
    );
    if (sortOrder === 'asc' && base.rows.length > 1) {
      return {...base, rows: [...base.rows].reverse()};
    }
    return base;
  }, [leaderboardEntries, currentUser.id, page, sortOrder]);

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
        description="Профиль Elo по категориям контроля времени, история изменений и таблица результатов."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Рейтинг'}]}
      />

      <div
        role="status"
        className="flex items-start gap-2.5 rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 text-[12.5px] text-text-muted leading-relaxed"
      >
        <Info className="w-4 h-4 text-info shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
        <p>
          Рейтинговая система подготовлена к онлайн-матчмейкингу. Глобальный рейтинг
          и автоматическое начисление Elo появятся после подключения игрового сервера
          для рейтинговых онлайн-партий.
        </p>
      </div>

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
          setPage(1);
        }}
        subtitle={
          isAuthenticated
            ? 'Персональный рейтинг аккаунта на этом устройстве'
            : 'Гостевой рейтинг этого устройства (не глобальный)'
        }
      />
    </div>
  );
};
