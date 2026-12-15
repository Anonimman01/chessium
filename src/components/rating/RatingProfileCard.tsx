import React from 'react';
import {Minus, TrendingDown, TrendingUp, Trophy, UserRoundX} from 'lucide-react';
import {
  DEFAULT_RATING_CONFIG,
  RatingPeriodFilter,
  RatingPool,
  getRatingPoolLabel,
} from '../../chess';
import {Avatar, Badge, Card} from '../ui';

export interface RatingProfileCardProps {
  hasProfile?: boolean;
  username?: string | null;
  avatarUrl?: string | null;
  pool: RatingPool;
  period: RatingPeriodFilter;
  hasRating: boolean;
  currentRating: number | null;
  peakRating: number | null;
  periodDelta: number;
  gamesPlayed: number;
  isOnline?: boolean;
  rankLabel?: string;
}

const PERIOD_CAPTION: Record<RatingPeriodFilter, string> = {
  all: 'за всё время',
  '90d': 'за 90 дней',
  '30d': 'за 30 дней',
  '7d': 'за 7 дней',
};

export const RatingProfileCard: React.FC<RatingProfileCardProps> = ({
  hasProfile = false,
  username = null,
  avatarUrl = null,
  pool,
  period,
  hasRating,
  currentRating,
  peakRating,
  periodDelta,
  gamesPlayed,
  isOnline = false,
  rankLabel,
}) => {
  const poolLabel = getRatingPoolLabel(pool);
  const deltaVariant =
    periodDelta > 0 ? 'success' : periodDelta < 0 ? 'danger' : 'default';
  const deltaText = periodDelta > 0 ? `+${periodDelta}` : `${periodDelta}`;
  const DeltaIcon =
    periodDelta > 0 ? TrendingUp : periodDelta < 0 ? TrendingDown : Minus;

  const displayedElo = hasRating && currentRating !== null
    ? currentRating
    : DEFAULT_RATING_CONFIG.initialRating;

  return (
    <Card
      as="section"
      aria-label={`Рейтинговый профиль ${poolLabel}`}
      padding="lg"
      className="flex flex-col justify-between gap-4 sm:gap-5 p-4 sm:p-6"
    >
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        {hasProfile && username ? (
          <Avatar
            src={avatarUrl}
            name={username}
            size="xl"
            isOnline={isOnline}
            className="w-12 h-12 sm:w-16 sm:h-16"
          />
        ) : (
          <span
            aria-hidden="true"
            className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-sidebar border border-border-subtle flex items-center justify-center text-text-muted shrink-0"
          >
            <UserRoundX className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={1.65} />
          </span>
        )}

        <div className="min-w-0 space-y-1">
          {hasProfile && username ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-[17px] font-semibold text-text-primary truncate">
                  {username}
                </h2>
              </div>

              <div className="flex items-baseline gap-1.5">
                <Trophy className="w-4 h-4 text-gold shrink-0 self-center" strokeWidth={1.9} aria-hidden="true" />
                <span
                  data-testid={hasRating ? 'current-rating-value' : 'unrated-status'}
                  className="text-[22px] font-bold font-mono tabular-nums text-text-primary leading-none"
                >
                  {displayedElo}
                </span>
                <span className="text-[13px] font-medium text-text-secondary">
                  Elo
                </span>
                {!hasRating && (
                  <span className="text-[11.5px] text-text-muted ml-1">· старт</span>
                )}
              </div>

              <p className="text-[12.5px] text-text-muted truncate">
                {rankLabel ?? `Категория ${poolLabel} · ${gamesPlayed} партий`}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-[16px] font-semibold text-text-primary truncate">
                Нет профиля
              </h2>
              <p
                data-testid="unrated-status"
                className="text-[12.5px] text-text-muted leading-snug"
              >
                Войдите в аккаунт для учёта рейтинга Elo
              </p>
              <p className="text-[12px] text-text-muted truncate">
                Категория {poolLabel} · {gamesPlayed} партий
              </p>
            </>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 sm:gap-3 pt-3 sm:pt-4 border-t border-border-divider">
        <div>
          <dt className="text-[11.5px] text-text-muted">Изменение</dt>
          <dd className="mt-1">
            <Badge
              variant={deltaVariant}
              size="sm"
              icon={<DeltaIcon className="w-3 h-3" strokeWidth={2} />}
              title={`Изменение ${PERIOD_CAPTION[period]}`}
            >
              {deltaText}
            </Badge>
          </dd>
        </div>
        <div>
          <dt className="text-[11.5px] text-text-muted">Лучший</dt>
          <dd className="mt-1 text-[15px] font-semibold font-mono tabular-nums text-text-primary">
            {peakRating !== null ? peakRating : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[11.5px] text-text-muted">Партий</dt>
          <dd className="mt-1 text-[15px] font-semibold font-mono tabular-nums text-text-primary">
            {gamesPlayed}
          </dd>
        </div>
      </dl>
    </Card>
  );
};
