import React, {useEffect, useMemo, useState} from 'react';
import {Info} from 'lucide-react';
import {
  RATING_PERIOD_OPTIONS,
  RATING_POOLS,
  RATING_STORAGE_KEY,
  RatingPeriodFilter,
  RatingPool,
  RatingStoreState,
  buildLeaderboardRows,
  buildLocalLeaderboardEntries,
  computePoolStatsSummary,
  filterHistoryByPoolAndPeriod,
  getRatingPoolLabel,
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
import {usePlayerProfile} from '../hooks';

const LOCAL_PLAYER_ID = 'local-player';

const PAGE_SIZE = 10;

export const RatingPage: React.FC = () => {
  const [store, setStore] = useState<RatingStoreState>(() => loadRatingStore());
  const profile = usePlayerProfile();
  const [selectedPool, setSelectedPool] = useState<RatingPool>('rapid');
  const [selectedPeriod, setSelectedPeriod] = useState<RatingPeriodFilter>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === RATING_STORAGE_KEY || e.key === null) {
        setStore(loadRatingStore());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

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
      id: LOCAL_PLAYER_ID,
      username: profile.displayName || profile.username,
      avatarUrl: profile.avatarUrl,
    }),
    [profile.displayName, profile.username, profile.avatarUrl]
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
        description="Локальный профиль Elo по категориям контроля времени, история изменений и таблица результатов."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Рейтинг'}]}
      />

      <div
        role="status"
        className="flex items-start gap-2.5 rounded-subcard bg-sidebar border border-border-subtle px-3.5 py-2.5 text-[12.5px] text-text-muted leading-relaxed"
      >
        <Info className="w-4 h-4 text-info shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
        <p>
          Рейтинговая система работает в локальном режиме MVP. Глобальный рейтинг
          и онлайн-аккаунты ещё не подключены — локальные партии из раздела «Играть»
          не начисляют Elo автоматически, так как в них нет подтверждённых аккаунтов
          и рейтингов соперников.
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
        subtitle="Локальный рейтинг этого устройства (не глобальный)"
      />
    </div>
  );
};
