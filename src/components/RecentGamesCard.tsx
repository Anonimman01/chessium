import React, {useEffect, useMemo, useState} from 'react';
import {ArrowRight, Bookmark, ChevronRight, Clock, Trophy} from 'lucide-react';
import {
  ANALYSIS_SAVED_LIST_KEY,
  ANALYSIS_UPDATED_EVENT,
  RatingPool,
  RatingStoreState,
  SavedAnalysisEntry,
  createEmptyRatingStore,
  getRatingPoolLabel,
  getRatingStorageKey,
  listSavedAnalyses,
  loadRatingStore,
} from '../chess';
import {useAuth} from '../contexts/AuthContext';
import {usePlayerProfile} from '../hooks';
import {
  CLOUD_ANALYSES_CACHE_KEY,
  fetchCloudSavedAnalyses,
  loadCloudAnalysesCache,
  saveCloudAnalysesCache,
} from '../lib/supabase/analysisService';
import {supabase} from '../lib/supabase/client';
import {
  CHESSIUM_RATINGS_UPDATED_EVENT,
  CLOUD_RATINGS_CACHE_KEY,
  fetchCloudRatingState,
  loadCloudRatingCache,
} from '../lib/supabase/ratingService';
import {Card} from './ui';

export type RecentGameNavigationTarget =
  | {kind: 'saved'; savedId: string}
  | {kind: 'rated'; pool: RatingPool}
  | {kind: 'open_analysis'};

interface DisplayGameRow {
  key: string;
  kind: 'saved' | 'rated';
  sortTs: number;
  whiteName: string;
  blackName: string;
  score: string;
  outcome: 'win' | 'loss' | 'draw' | 'neutral';
  metaLabel: string;
  target: RecentGameNavigationTarget;
}

interface RecentGamesCardProps {
  onSelectTarget: (target: RecentGameNavigationTarget) => void;
}

function formatShortDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
  });
}

export const RecentGamesCard: React.FC<RecentGamesCardProps> = ({
  onSelectTarget,
}) => {
  const {authStatus, user, isConfigured} = useAuth();
  const profile = usePlayerProfile();
  const isAuthenticated =
    authStatus === 'authenticated' && Boolean(user) && Boolean(supabase);
  const ratingScopeKey = useMemo(() => {
    if (authStatus === 'loading' || authStatus === 'error') return null;
    if (authStatus === 'authenticated' && user) return `user:${user.id}`;
    return 'guest';
  }, [authStatus, user]);

  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysisEntry[]>(() => {
    if (authStatus === 'authenticated' && user) {
      return loadCloudAnalysesCache(user.id);
    }
    if (authStatus === 'unauthenticated') {
      return listSavedAnalyses();
    }
    return [];
  });

  const [ratingStore, setRatingStore] = useState<RatingStoreState>(() => {
    if (authStatus === 'authenticated' && user && isConfigured) {
      return loadCloudRatingCache(user.id) ?? createEmptyRatingStore();
    }
    return ratingScopeKey
      ? loadRatingStore(undefined, ratingScopeKey)
      : createEmptyRatingStore();
  });

  useEffect(() => {
    if (authStatus === 'loading' || authStatus === 'error') {
      setSavedAnalyses([]);
      setRatingStore(createEmptyRatingStore());
      return;
    }

    if (isAuthenticated && user && supabase) {
      const userId = user.id;
      const client = supabase;
      setSavedAnalyses(loadCloudAnalysesCache(userId));
      const cachedRatings = loadCloudRatingCache(userId);
      if (cachedRatings) {
        setRatingStore(cachedRatings);
      }

      let active = true;
      void fetchCloudSavedAnalyses(client, userId).then((res) => {
        if (!active || !res.ok) return;
        saveCloudAnalysesCache(userId, res.entries);
        setSavedAnalyses(res.entries);
      });
      void fetchCloudRatingState(client, userId).then((res) => {
        if (!active || !res.ok) return;
        setRatingStore(res.state);
      });

      const syncCloudAnalyses = () => {
        setSavedAnalyses(loadCloudAnalysesCache(userId));
      };
      const syncCloudRatings = () => {
        const nextCached = loadCloudRatingCache(userId);
        if (nextCached) {
          setRatingStore(nextCached);
        }
      };
      const handleStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === CLOUD_ANALYSES_CACHE_KEY) {
          syncCloudAnalyses();
        }
        if (event.key === null || event.key === CLOUD_RATINGS_CACHE_KEY) {
          syncCloudRatings();
        }
      };

      window.addEventListener(ANALYSIS_UPDATED_EVENT, syncCloudAnalyses);
      window.addEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, syncCloudRatings);
      window.addEventListener('storage', handleStorage);
      return () => {
        active = false;
        window.removeEventListener(ANALYSIS_UPDATED_EVENT, syncCloudAnalyses);
        window.removeEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, syncCloudRatings);
        window.removeEventListener('storage', handleStorage);
      };
    }

    const syncGuest = () => {
      setSavedAnalyses(listSavedAnalyses());
      setRatingStore(
        ratingScopeKey
          ? loadRatingStore(undefined, ratingScopeKey)
          : createEmptyRatingStore()
      );
    };
    syncGuest();
    const expectedRatingKey = ratingScopeKey ? getRatingStorageKey(ratingScopeKey) : null;
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === ANALYSIS_SAVED_LIST_KEY ||
        (expectedRatingKey && event.key === expectedRatingKey)
      ) {
        syncGuest();
      }
    };
    window.addEventListener(ANALYSIS_UPDATED_EVENT, syncGuest);
    window.addEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, syncGuest);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(ANALYSIS_UPDATED_EVENT, syncGuest);
      window.removeEventListener(CHESSIUM_RATINGS_UPDATED_EVENT, syncGuest);
      window.removeEventListener('storage', handleStorage);
    };
  }, [authStatus, isAuthenticated, user, ratingScopeKey]);

  const rows = useMemo<DisplayGameRow[]>(() => {
    const combined: DisplayGameRow[] = [];
    const selfLabel = profile ? profile.displayName || profile.username || 'Вы' : 'Вы';

    for (const item of ratingStore.history) {
      const deltaLabel = item.delta > 0 ? `+${item.delta}` : `${item.delta}`;
      const score =
        item.result === 'win'
          ? `Победа ${deltaLabel}`
          : item.result === 'loss'
            ? `Поражение ${deltaLabel}`
            : `Ничья ${deltaLabel}`;

      combined.push({
        key: `rated-${item.id}`,
        kind: 'rated',
        sortTs: Date.parse(item.playedAt) || 0,
        whiteName: selfLabel,
        blackName: item.opponentUsername,
        score,
        outcome: item.result,
        metaLabel: `${getRatingPoolLabel(item.pool)} · ${formatShortDate(item.playedAt)}`,
        target: {kind: 'rated', pool: item.pool},
      });
    }

    for (const entry of savedAnalyses) {
      const meta = entry.session.metadata;
      const result = meta.result;
      const outcome: DisplayGameRow['outcome'] =
        result === '1-0'
          ? 'win'
          : result === '0-1'
            ? 'loss'
            : result === '1/2-1/2' || result === '½ - ½'
              ? 'draw'
              : 'neutral';
      combined.push({
        key: `saved-${entry.id}`,
        kind: 'saved',
        sortTs: Date.parse(entry.savedAt) || 0,
        whiteName: meta.white !== 'Не указан' ? meta.white : 'Белые',
        blackName: meta.black !== 'Не указан' ? meta.black : 'Чёрные',
        score:
          result === '1-0'
            ? '1 - 0'
            : result === '0-1'
              ? '0 - 1'
              : result === '1/2-1/2'
                ? '½ - ½'
                : `${entry.session.moves.length} х.`,
        outcome,
        metaLabel: `Разбор · ${formatShortDate(entry.savedAt)}`,
        target: {kind: 'saved', savedId: entry.id},
      });
    }

    return combined.sort((a, b) => b.sortTs - a.sortTs).slice(0, 3);
  }, [ratingStore.history, savedAnalyses, profile]);

  return (
    <Card
      as="section"
      padding="md"
      aria-label="Последние разборы и партии"
      className="flex flex-col justify-between h-full"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em] truncate">
            Последние партии
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onSelectTarget({kind: 'open_analysis'})}
          className="min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 text-[12px] font-medium text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-ring rounded-sm touch-target"
        >
          <span>Анализ</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="flex-1 flex flex-col justify-center py-4 text-center space-y-2">
          <p className="text-[13px] font-medium text-text-primary">
            {authStatus === 'loading'
              ? 'Загрузка последних партий...'
              : 'Завершённых партий пока нет'}
          </p>
          <p className="text-[12px] text-text-muted leading-relaxed">
            Сыграйте рейтинговую партию или сохраните разбор позиции, чтобы видеть их здесь.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border-divider">
          {rows.map((row) => {
            const scoreColor =
              row.outcome === 'win'
                ? 'text-success-text'
                : row.outcome === 'loss'
                  ? 'text-[#f08b8b]'
                  : 'text-text-secondary';
            const MetaIcon = row.kind === 'rated' ? Trophy : Bookmark;

            return (
              <button
                key={row.key}
                type="button"
                onClick={() => onSelectTarget(row.target)}
                className="w-full py-2.5 text-left hover:bg-elevated rounded-control px-1.5 -mx-1.5 transition-colors cursor-pointer focus-ring"
              >
                <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[13px] font-medium text-text-primary truncate">
                      {row.whiteName}
                    </span>
                  </div>

                  <div className={`text-[12.5px] font-semibold tabular-nums px-1.5 whitespace-nowrap ${scoreColor}`}>
                    {row.score}
                  </div>

                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[13px] font-medium text-text-primary truncate">
                      {row.blackName}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11.5px] whitespace-nowrap justify-end pl-1">
                    <span className="inline-flex items-center gap-1 text-text-muted max-w-[132px] truncate">
                      <MetaIcon className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{row.metaLabel}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                </div>

                <div className="sm:hidden flex items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[13px] text-text-primary min-w-0">
                      <span className="font-medium truncate">{row.whiteName}</span>
                      <span className="text-text-muted text-[11.5px] shrink-0">vs</span>
                      <span className="font-medium truncate">{row.blackName}</span>
                    </div>
                    <div className="flex items-center text-[11px] text-text-muted leading-tight">
                      <MetaIcon className="w-3 h-3 mr-1 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{row.metaLabel}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`text-[12px] font-semibold tabular-nums whitespace-nowrap ${scoreColor}`}>
                      {row.score}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
};
