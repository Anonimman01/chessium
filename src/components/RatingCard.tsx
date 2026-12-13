import React, {useEffect, useId, useMemo, useState} from 'react';
import {ArrowDownRight, ArrowRight, ArrowUpRight, TrendingUp} from 'lucide-react';
import {
  DEFAULT_RATING_CONFIG,
  RatingStoreState,
  buildProfileRatingOverview,
  buildProfileStatsSummary,
  createEmptyRatingStore,
  filterHistoryByPoolAndPeriod,
  getRatingStorageKey,
  loadRatingStore,
} from '../chess';
import {useAuth} from '../contexts/AuthContext';
import {supabase} from '../lib/supabase/client';
import {
  CHESSIUM_RATINGS_UPDATED_EVENT,
  CLOUD_RATINGS_CACHE_KEY,
  fetchCloudRatingState,
  flushPendingRatedGames,
  loadCloudRatingCache,
} from '../lib/supabase/ratingService';
import {Avatar, Card} from './ui';

interface RatingCardProps {
  onAllRatingsClick?: () => void;
}

export const RatingCard: React.FC<RatingCardProps> = ({onAllRatingsClick}) => {
  const gradientId = useId();
  const {authStatus, user, isConfigured} = useAuth();
  const isAuthenticated = authStatus === 'authenticated' && Boolean(user);
  const ratingScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (isAuthenticated && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, isAuthenticated, user]);

  const [store, setStore] = useState<RatingStoreState>(() => {
    if (isAuthenticated && user && isConfigured) {
      return loadCloudRatingCache(user.id) ?? createEmptyRatingStore();
    }
    return ratingScopeKey
      ? loadRatingStore(undefined, ratingScopeKey)
      : createEmptyRatingStore();
  });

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
    if (isAuthenticated && user && isConfigured) {
      const handleCloudStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === CLOUD_RATINGS_CACHE_KEY) {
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
    const sync = () => setStore(loadRatingStore(undefined, ratingScopeKey));
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === expectedKey) {
        sync();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [ratingScopeKey, isAuthenticated, isConfigured, user]);

  const overview = useMemo(() => buildProfileRatingOverview(store), [store]);
  const allStats = useMemo(() => buildProfileStatsSummary(store, 'all'), [store]);

  const ratedPools = useMemo(
    () => overview.filter((pool) => pool.hasRating),
    [overview]
  );

  const featuredPool = useMemo(() => {
    if (ratedPools.length > 0) {
      const latest = [...store.history].sort(
        (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)
      )[0];
      if (latest) {
        const match = ratedPools.find((p) => p.pool === latest.pool);
        if (match) return match;
      }
      return [...ratedPools].sort((a, b) => b.gamesPlayed - a.gamesPlayed)[0];
    }
    return overview.find((pool) => pool.pool === 'blitz') ?? overview[0];
  }, [ratedPools, overview, store.history]);

  const sortedPoolHistory = useMemo(() => {
    if (!featuredPool || !featuredPool.hasRating) return [];
    const entries = filterHistoryByPoolAndPeriod(
      store.history,
      featuredPool.pool,
      'all'
    );
    return [...entries].sort(
      (a, b) => Date.parse(a.playedAt) - Date.parse(b.playedAt)
    );
  }, [store.history, featuredPool]);

  const width = 360;
  const height = 84;

  const chartGeometry = useMemo(() => {
    if (sortedPoolHistory.length === 0) {
      return null;
    }

    const values =
      sortedPoolHistory.length === 1
        ? [sortedPoolHistory[0].ratingBefore, sortedPoolHistory[0].ratingAfter]
        : sortedPoolHistory.map((entry) => entry.ratingAfter);

    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const padding = Math.max(12, Math.round((maxVal - minVal) * 0.25));
    const yMin = minVal - padding;
    const yMax = maxVal + padding;
    const yRange = Math.max(20, yMax - yMin);

    const pts = values.map((val, idx) => {
      const x =
        values.length === 1 ? width / 2 : (idx / (values.length - 1)) * width;
      const normalizedY = (val - yMin) / yRange;
      const y = height - 10 - normalizedY * (height - 22);
      return {x, y};
    });

    const linePath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
    const markers =
      sortedPoolHistory.length === 1 ? [pts[pts.length - 1]] : pts.slice(-6);

    return {linePath, areaPath, markers};
  }, [sortedPoolHistory]);

  const hasRatedGames = allStats.hasGames && Boolean(featuredPool?.hasRating);
  const lossRate =
    allStats.gamesPlayed > 0
      ? Math.round((allStats.losses / allStats.gamesPlayed) * 100)
      : 0;

  const delta = featuredPool?.totalDelta ?? 0;

  return (
    <Card
      as="section"
      noPadding
      aria-label="Ваш рейтинг"
      className="pt-3 sm:pt-4 pb-3 sm:pb-3.5 px-3 sm:px-[18px] flex flex-col justify-between overflow-hidden flex-1"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TrendingUp className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em] whitespace-nowrap">
            Ваш рейтинг
          </h2>
          {hasRatedGames && featuredPool && (
            <span className="text-[11.5px] text-text-muted truncate">
              · {featuredPool.label}
            </span>
          )}
        </div>

        {onAllRatingsClick && (
          <button
            type="button"
            onClick={onAllRatingsClick}
            className="min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 text-[12px] font-medium text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-ring rounded-sm touch-target"
          >
            <span>Все рейтинги</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Emblem + Rating Value + Area Curve (or Honest Empty State) */}
      <div className="relative mt-2.5 flex-1 flex flex-col justify-end">
        <div className="flex items-center gap-3.5 px-0.5 z-10">
          <Avatar src="knight-emblem" name="Рейтинг игрока" size="xl" />

          {hasRatedGames && featuredPool ? (
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-[30px] font-semibold leading-none tracking-[-0.03em] text-text-primary tabular-nums">
                {featuredPool.currentRating}
              </span>
              {delta !== 0 && (
                <span
                  className={`text-[12.5px] font-medium tabular-nums inline-flex items-center gap-0.5 ${
                    delta > 0 ? 'text-success-text' : 'text-[#f08b8b]'
                  }`}
                >
                  {delta > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span>{delta > 0 ? `+${delta}` : delta}</span>
                </span>
              )}
            </div>
          ) : (
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-text-primary leading-snug">
                Нет рейтинговых партий
              </div>
              <div className="text-[12px] text-text-muted mt-0.5">
                Старт Elo: {DEFAULT_RATING_CONFIG.initialRating} ·{' '}
                {isAuthenticated ? 'Аккаунт Chessium' : 'Без аккаунта'}
              </div>
            </div>
          )}
        </div>

        {/* Chart Area */}
        <div className="-mx-3 sm:-mx-[18px] mt-1 h-[42px] sm:h-[52px] relative flex items-end">
          {chartGeometry ? (
            <svg
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="none"
              className="w-full h-full block"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path d={chartGeometry.areaPath} fill={`url(#${gradientId})`} />
              <path
                d={chartGeometry.linePath}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {chartGeometry.markers.map((m, idx) => (
                <circle key={idx} cx={m.x} cy={m.y} r="2.8" fill="var(--color-accent-text)" />
              ))}
            </svg>
          ) : (
            <div className="w-full px-[18px] pb-3">
              <div className="w-full border-b border-dashed border-border-divider" />
            </div>
          )}
        </div>
      </div>

      {/* Bottom 3-Column Metrics */}
      <div className="grid grid-cols-3 pt-2.5 border-t border-border-divider text-center">
        <div>
          <div className="text-[11.5px] text-text-muted">Игры</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-text-primary tabular-nums">
            {allStats.gamesPlayed}
          </div>
        </div>
        <div className="border-l border-border-divider">
          <div className="text-[11.5px] text-text-muted">Победы</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-text-primary tabular-nums">
            {allStats.winRate}%
          </div>
        </div>
        <div className="border-l border-border-divider">
          <div className="text-[11.5px] text-text-muted">Поражения</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-text-primary tabular-nums">
            {lossRate}%
          </div>
        </div>
      </div>
    </Card>
  );
};
