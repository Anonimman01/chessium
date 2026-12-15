import React from 'react';
import {
  ArrowRight,
  Clock,
  Gauge,
  Minus,
  Timer,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {Link} from 'react-router-dom';
import {
  DEFAULT_RATING_CONFIG,
  ProfileRatingPoolOverview,
  RatingPool,
} from '../../chess';
import {Badge, Card} from '../ui';

export interface ProfileRatingSectionProps {
  ratings: readonly ProfileRatingPoolOverview[];
}

const POOL_ICON: Record<RatingPool, React.ReactNode> = {
  rapid: <Timer className="w-4 h-4 text-accent-text" strokeWidth={1.75} aria-hidden="true" />,
  blitz: <Zap className="w-4 h-4 text-gold" strokeWidth={1.75} aria-hidden="true" />,
  bullet: <Gauge className="w-4 h-4 text-[#f08b8b]" strokeWidth={1.75} aria-hidden="true" />,
  classical: <Clock className="w-4 h-4 text-[#86b1e6]" strokeWidth={1.75} aria-hidden="true" />,
};

function pluralGamesRu(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} партий`;
  if (mod10 === 1) return `${count} партия`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} партии`;
  return `${count} партий`;
}

export const ProfileRatingSection: React.FC<ProfileRatingSectionProps> = ({
  ratings,
}) => {
  return (
    <section aria-label="Рейтинги по категориям" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-text-primary">Рейтинги</h2>
        <Link
          to="/rating"
          className="touch-target min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 inline-flex items-center gap-1 text-[12.5px] font-medium text-text-secondary hover:text-text-primary transition-colors rounded-sm focus-ring"
        >
          <span>Подробнее</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {ratings.map((item) => {
          const deltaVariant =
            item.totalDelta > 0
              ? 'success'
              : item.totalDelta < 0
                ? 'danger'
                : 'default';
          const deltaLabel =
            item.totalDelta > 0 ? `+${item.totalDelta}` : `${item.totalDelta}`;
          const DeltaIcon =
            item.totalDelta > 0
              ? TrendingUp
              : item.totalDelta < 0
                ? TrendingDown
                : Minus;

          return (
            <Card
              key={item.pool}
              padding="md"
              className="flex flex-col justify-between gap-2.5 sm:gap-3 p-3 sm:p-4"
              data-testid={`profile-rating-${item.pool}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {POOL_ICON[item.pool]}
                  <span className="text-[14px] font-semibold text-text-primary truncate">
                    {item.label}
                  </span>
                </div>
                {item.hasRating && (
                  <Badge
                    variant={deltaVariant}
                    size="sm"
                    icon={<DeltaIcon className="w-3 h-3" strokeWidth={2} aria-hidden="true" />}
                  >
                    {deltaLabel}
                  </Badge>
                )}
              </div>

              {item.hasRating && item.currentRating !== null ? (
                <div className="space-y-1">
                  <p className="text-[22px] sm:text-[26px] leading-none font-bold font-mono tabular-nums text-text-primary">
                    {item.currentRating}
                  </p>
                  <p className="text-[12px] text-text-muted tabular-nums">
                    {pluralGamesRu(item.gamesPlayed)}
                    {item.peakRating !== null && (
                      <span> · пик {item.peakRating}</span>
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-[13.5px] font-medium text-text-secondary leading-snug">
                    Рейтинг ещё не сформирован
                  </p>
                  <p className="text-[11.5px] text-text-muted font-mono tabular-nums">
                    Старт Elo: {DEFAULT_RATING_CONFIG.initialRating}
                  </p>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
};
