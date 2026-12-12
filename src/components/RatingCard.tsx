import React, {useId} from 'react';
import {ArrowRight, ArrowUpRight, TrendingUp} from 'lucide-react';
import {RATING_CURVE} from '../utils/dashboardLogic';
import {Avatar, Card} from './ui';

interface RatingCardProps {
  onAllRatingsClick?: () => void;
}

export const RatingCard: React.FC<RatingCardProps> = ({onAllRatingsClick}) => {
  const gradientId = useId();
  const width = 360;
  const height = 84;
  const pts = RATING_CURVE.map((p) => ({
    x: (p.x / 100) * width,
    y: (p.y / 100) * height,
  }));

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const markers = pts.slice(1, 6);

  return (
    <Card
      as="section"
      noPadding
      aria-label="Ваш рейтинг"
      className="pt-4 pb-3.5 px-4 sm:px-[18px] flex flex-col justify-between overflow-hidden flex-1"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TrendingUp className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.75} />
          <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em] whitespace-nowrap">
            Ваш рейтинг
          </h2>
        </div>

        {onAllRatingsClick && (
          <button
            type="button"
            onClick={onAllRatingsClick}
            className="text-[12px] font-medium text-text-secondary hover:text-text-primary inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-ring rounded-sm"
          >
            <span>Все рейтинги</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Emblem + Rating Value + Area Curve */}
      <div className="relative mt-2.5 flex-1 flex flex-col justify-end">
        <div className="flex items-center gap-3.5 px-0.5 z-10">
          <Avatar src="knight-emblem" name="Рейтинг игрока" size="xl" />

          <div className="flex items-baseline gap-2">
            <span className="text-[30px] font-semibold leading-none tracking-[-0.03em] text-text-primary tabular-nums">
              1287
            </span>
            <span className="text-[12.5px] font-medium text-accent-text tabular-nums inline-flex items-center gap-0.5">
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
              <span>+32</span>
            </span>
          </div>
        </div>

        {/* Chart Area */}
        <div className="-mx-[18px] -mt-2 h-[56px] relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="w-full h-full block"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4e9f45" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#4e9f45" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#${gradientId})`} />
            <path
              d={linePath}
              fill="none"
              stroke="#4e9f45"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {markers.map((m, idx) => (
              <circle key={idx} cx={m.x} cy={m.y} r="2.8" fill="#6cc462" />
            ))}
          </svg>
        </div>
      </div>

      {/* Bottom 3-Column Metrics */}
      <div className="grid grid-cols-3 pt-2.5 border-t border-border-divider text-center">
        <div>
          <div className="text-[11.5px] text-text-muted">Игры</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-text-primary tabular-nums">243</div>
        </div>
        <div className="border-l border-border-divider">
          <div className="text-[11.5px] text-text-muted">Победы</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-text-primary tabular-nums">59%</div>
        </div>
        <div className="border-l border-border-divider">
          <div className="text-[11.5px] text-text-muted">Поражения</div>
          <div className="mt-0.5 text-[14.5px] font-semibold text-text-primary tabular-nums">41%</div>
        </div>
      </div>
    </Card>
  );
};
