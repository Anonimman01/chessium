import React from 'react';
import {ShieldCheck, TrendingDown, TrendingUp, Minus} from 'lucide-react';
import {
  DEFAULT_RATING_CONFIG,
  RatingPeriodFilter,
  RatingPool,
  getRatingPoolLabel,
} from '../../chess';
import {Avatar, Badge, Card} from '../ui';

export interface RatingProfileCardProps {
  username: string;
  avatarUrl?: string | null;
  pool: RatingPool;
  period: RatingPeriodFilter;
  hasRating: boolean;
  currentRating: number | null;
  peakRating: number | null;
  periodDelta: number;
  gamesPlayed: number;
}

const PERIOD_CAPTION: Record<RatingPeriodFilter, string> = {
  all: 'за всё время',
  '30d': 'за 30 дней',
  '7d': 'за 7 дней',
};

export const RatingProfileCard: React.FC<RatingProfileCardProps> = ({
  username,
  avatarUrl,
  pool,
  period,
  hasRating,
  currentRating,
  peakRating,
  periodDelta,
  gamesPlayed,
}) => {
  const poolLabel = getRatingPoolLabel(pool);

  const deltaVariant =
    periodDelta > 0 ? 'success' : periodDelta < 0 ? 'danger' : 'default';
  const deltaText =
    periodDelta > 0 ? `+${periodDelta}` : `${periodDelta}`;
  const DeltaIcon =
    periodDelta > 0 ? TrendingUp : periodDelta < 0 ? TrendingDown : Minus;

  return (
    <Card
      as="section"
      aria-label={`Рейтинговый профиль ${poolLabel}`}
      padding="md"
      className="flex flex-col justify-between gap-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar src={avatarUrl} name={username} size="xl" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[16px] font-semibold text-text-primary truncate">
                {username}
              </h2>
              <Badge variant="default" size="sm">
                {poolLabel}
              </Badge>
            </div>
            <p className="mt-0.5 text-[12px] text-text-muted flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
              <span>Локальный профиль Elo</span>
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-subcard bg-sidebar border border-border-subtle p-4">
        {hasRating && currentRating !== null ? (
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <p className="text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                Текущий рейтинг
              </p>
              <p
                data-testid="current-rating-value"
                className="mt-1.5 text-[34px] leading-none font-bold font-mono tabular-nums text-text-primary"
              >
                {currentRating}
              </p>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1">
              <Badge
                variant={deltaVariant}
                size="md"
                icon={<DeltaIcon className="w-3.5 h-3.5" strokeWidth={2} />}
              >
                {deltaText}
              </Badge>
              <span className="text-[11.5px] text-text-muted">
                Изменение {PERIOD_CAPTION[period]}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
              Текущий рейтинг
            </p>
            <p
              data-testid="unrated-status"
              className="text-[18px] font-semibold text-text-primary leading-snug"
            >
              Рейтинг ещё не сформирован
            </p>
            <p className="text-[12.5px] text-text-muted leading-relaxed">
              Базовый старт по системе Elo —{' '}
              <span className="font-mono text-text-secondary tabular-nums">
                {DEFAULT_RATING_CONFIG.initialRating}
              </span>
              . Расчёт начнётся после первой завершённой рейтинговой партии против
              идентифицированного соперника.
            </p>
          </div>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-2.5 pt-1 border-t border-border-subtle">
        <div className="pt-2">
          <dt className="text-[11.5px] text-text-muted">Пик</dt>
          <dd className="mt-0.5 text-[15px] font-semibold font-mono tabular-nums text-text-primary">
            {peakRating !== null ? peakRating : '—'}
          </dd>
        </div>
        <div className="pt-2">
          <dt className="text-[11.5px] text-text-muted">Партий</dt>
          <dd className="mt-0.5 text-[15px] font-semibold font-mono tabular-nums text-text-primary">
            {gamesPlayed}
          </dd>
        </div>
        <div className="pt-2">
          <dt className="text-[11.5px] text-text-muted">Базовый Elo</dt>
          <dd className="mt-0.5 text-[15px] font-semibold font-mono tabular-nums text-text-secondary">
            {DEFAULT_RATING_CONFIG.initialRating}
          </dd>
        </div>
      </dl>
    </Card>
  );
};
