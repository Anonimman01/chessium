import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {DEFAULT_RATING_CONFIG, RatingHistoryEntry} from '../../chess';
import {Card} from '../ui';

export interface RatingHistoryChartProps {
  entries: readonly RatingHistoryEntry[];
  poolLabel: string;
}

const CHART_WIDTH = 720;
const CHART_HEIGHT = 210;
const PAD_LEFT = 46;
const PAD_RIGHT = 24;
const PAD_TOP = 24;
const PAD_BOTTOM = 30;

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ru-RU', {day: '2-digit', month: '2-digit'});
}

function formatFullDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const RatingHistoryChart: React.FC<RatingHistoryChartProps> = ({
  entries,
  poolLabel,
}) => {
  const sortedEntries = useMemo(
    () =>
      [...entries].sort((a, b) => Date.parse(a.playedAt) - Date.parse(b.playedAt)),
    [entries]
  );

  const [selectedIndex, setSelectedIndex] = useState<number>(
    Math.max(0, sortedEntries.length - 1)
  );
  const pointRefs = useRef<Array<SVGCircleElement | null>>([]);

  useEffect(() => {
    setSelectedIndex(Math.max(0, sortedEntries.length - 1));
  }, [sortedEntries.length, poolLabel]);

  const plotWidth = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

  if (sortedEntries.length === 0) {
    const emptyTicks = [800, 1000, 1200, 1400];
    const baselineY =
      PAD_TOP + plotHeight - ((DEFAULT_RATING_CONFIG.initialRating - 800) / 600) * plotHeight;

    return (
      <Card
        as="section"
        aria-label={`График рейтинга ${poolLabel}`}
        padding="md"
        className="flex flex-col justify-between relative overflow-hidden min-h-[210px]"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-[12.5px] font-medium text-text-muted">
            Динамика Elo ({poolLabel})
          </span>
          <span className="px-2.5 py-0.5 rounded-control bg-elevated border border-border-strong font-mono text-[13px] font-bold text-text-primary tabular-nums">
            {DEFAULT_RATING_CONFIG.initialRating}
          </span>
        </div>

        <div className="relative">
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            className="w-full h-[175px] block"
            aria-hidden="true"
          >
            {emptyTicks.map((tick) => {
              const y = PAD_TOP + plotHeight - ((tick - 800) / 600) * plotHeight;
              return (
                <g key={tick}>
                  <line
                    x1={PAD_LEFT}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y1={y}
                    y2={y}
                    stroke="#21242c"
                    strokeWidth="1"
                  />
                  <text
                    x={PAD_LEFT - 10}
                    y={y + 4}
                    textAnchor="end"
                    fill="#7d8592"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}
            <line
              x1={PAD_LEFT}
              x2={CHART_WIDTH - PAD_RIGHT}
              y1={baselineY}
              y2={baselineY}
              stroke="var(--color-accent)"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="6 6"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 sm:px-4">
            <p className="text-[12px] sm:text-[13px] font-medium text-text-secondary bg-surface/90 px-2.5 sm:px-3 py-1 rounded-control border border-border-subtle max-w-[300px]">
              Сыграйте первую рейтинговую партию в категории {poolLabel}
            </p>
            <Link
              to="/play"
              className="mt-2 inline-flex items-center px-3 py-1.5 rounded-control bg-accent-surface border border-border-accent text-[12px] font-semibold text-accent-text hover:bg-accent-surface-hover transition-colors focus-ring"
            >
              Перейти к игре
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  const values = sortedEntries.map((e) => e.ratingAfter);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = Math.max(40, Math.round((rawMax - rawMin) * 0.25));
  const yMin = Math.floor((rawMin - padding) / 50) * 50;
  const yMax = Math.ceil((rawMax + padding) / 50) * 50;
  const yRange = Math.max(100, yMax - yMin);

  const points = sortedEntries.map((entry, idx) => {
    const x =
      sortedEntries.length === 1
        ? PAD_LEFT + plotWidth / 2
        : PAD_LEFT + (idx / (sortedEntries.length - 1)) * plotWidth;
    const y = PAD_TOP + plotHeight - ((entry.ratingAfter - yMin) / yRange) * plotHeight;
    return {x, y, entry, idx};
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(PAD_TOP + plotHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(PAD_TOP + plotHeight).toFixed(1)} Z`
      : '';

  const step = Math.round((yMax - yMin) / 3);
  const yTicks = [yMin, yMin + step, yMin + step * 2, yMax];
  const safeSelectedIndex = Math.min(Math.max(0, selectedIndex), sortedEntries.length - 1);
  const activeEntry = sortedEntries[safeSelectedIndex];

  return (
    <Card
      as="section"
      aria-label={`История рейтинга ${poolLabel}`}
      padding="md"
      className="flex flex-col justify-between gap-2"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-text-muted flex items-center gap-2 min-w-0 truncate">
          <span>{formatFullDate(activeEntry.playedAt)}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">vs {activeEntry.opponentUsername}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`font-mono text-[12px] font-semibold tabular-nums ${
              activeEntry.delta > 0
                ? 'text-accent-text'
                : activeEntry.delta < 0
                  ? 'text-[#f08b8b]'
                  : 'text-text-muted'
            }`}
          >
            {activeEntry.delta > 0 ? `+${activeEntry.delta}` : activeEntry.delta}
          </span>
          <span
            data-testid="chart-active-rating"
            className="px-2.5 py-0.5 rounded-control bg-elevated border border-border-strong font-mono text-[13px] font-bold text-text-primary tabular-nums"
          >
            {activeEntry.ratingAfter}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="w-full h-auto block"
        role="group"
        aria-label={`График изменения рейтинга ${poolLabel}: ${sortedEntries.length} записей, от ${sortedEntries[0].ratingAfter} до ${sortedEntries[sortedEntries.length - 1].ratingAfter}`}
      >
        <defs>
          <linearGradient id="chessiumRatingArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = PAD_TOP + plotHeight - ((tick - yMin) / yRange) * plotHeight;
          return (
            <g key={tick} aria-hidden="true">
              <line
                x1={PAD_LEFT}
                x2={CHART_WIDTH - PAD_RIGHT}
                y1={y}
                y2={y}
                stroke="#21242c"
                strokeWidth="1"
              />
              <text
                x={PAD_LEFT - 10}
                y={y + 4}
                textAnchor="end"
                fill="#7d8592"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#chessiumRatingArea)" aria-hidden="true" />}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            aria-hidden="true"
          />
        )}

        {points.map((pt) => {
          const isSelected = pt.idx === safeSelectedIndex;
          const showDateLabel =
            points.length <= 6 ||
            pt.idx === 0 ||
            pt.idx === points.length - 1 ||
            pt.idx === Math.floor((points.length - 1) / 2);

          return (
            <g key={pt.entry.id}>
              <circle
                ref={(el) => {
                  pointRefs.current[pt.idx] = el;
                }}
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 5.5 : 3.75}
                fill={isSelected ? 'var(--color-accent)' : '#14161b'}
                stroke="var(--color-accent)"
                strokeWidth={isSelected ? 2 : 1.75}
                tabIndex={0}
                role="button"
                aria-pressed={isSelected}
                aria-label={`${formatFullDate(pt.entry.playedAt)}: рейтинг ${pt.entry.ratingAfter} (${pt.entry.delta > 0 ? '+' : ''}${pt.entry.delta}), против ${pt.entry.opponentUsername}`}
                className="cursor-pointer transition-all focus-ring"
                onClick={() => setSelectedIndex(pt.idx)}
                onFocus={() => setSelectedIndex(pt.idx)}
                onMouseEnter={() => setSelectedIndex(pt.idx)}
                onKeyDown={(e) => {
                  let targetIdx: number | null = null;
                  if (e.key === 'ArrowRight') {
                    targetIdx = Math.min(points.length - 1, pt.idx + 1);
                  } else if (e.key === 'ArrowLeft') {
                    targetIdx = Math.max(0, pt.idx - 1);
                  } else if (e.key === 'Home') {
                    targetIdx = 0;
                  } else if (e.key === 'End') {
                    targetIdx = points.length - 1;
                  } else if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedIndex(pt.idx);
                    return;
                  }
                  if (targetIdx !== null) {
                    e.preventDefault();
                    setSelectedIndex(targetIdx);
                    pointRefs.current[targetIdx]?.focus();
                  }
                }}
              >
                <title>
                  {`${formatFullDate(pt.entry.playedAt)}: ${pt.entry.ratingAfter} (${pt.entry.delta > 0 ? '+' : ''}${pt.entry.delta}) vs ${pt.entry.opponentUsername}`}
                </title>
              </circle>

              {showDateLabel && (
                <text
                  x={pt.x}
                  y={CHART_HEIGHT - 8}
                  textAnchor="middle"
                  fill="#7d8592"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                  aria-hidden="true"
                >
                  {formatShortDate(pt.entry.playedAt)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </Card>
  );
};
