import React, {useEffect, useMemo, useRef, useState} from 'react';
import {LineChart} from 'lucide-react';
import {RatingGameResult, RatingHistoryEntry} from '../../chess';
import {Badge, Card, EmptyState} from '../ui';

export interface RatingHistoryChartProps {
  entries: readonly RatingHistoryEntry[];
  poolLabel: string;
}

const CHART_WIDTH = 900;
const CHART_HEIGHT = 200;
const PAD_LEFT = 48;
const PAD_RIGHT = 24;
const PAD_TOP = 18;
const PAD_BOTTOM = 28;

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

function formatResultLabel(result: RatingGameResult): {
  text: string;
  variant: 'success' | 'danger' | 'default';
} {
  if (result === 'win') return {text: 'Победа', variant: 'success'};
  if (result === 'loss') return {text: 'Поражение', variant: 'danger'};
  return {text: 'Ничья', variant: 'default'};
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

  if (sortedEntries.length === 0) {
    return (
      <Card
        as="section"
        aria-label={`История рейтинга ${poolLabel}`}
        padding="md"
        className="flex flex-col justify-center min-h-[240px]"
      >
        <EmptyState
          compact
          icon={<LineChart className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
          title="История рейтинга пока пуста"
          description={`В категории ${poolLabel} за выбранный период ещё нет завершённых рейтинговых партий. Каждое изменение Elo будет фиксироваться здесь хронологически.`}
        />
      </Card>
    );
  }

  const values = sortedEntries.map((e) => e.ratingAfter);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = Math.max(20, Math.round((rawMax - rawMin) * 0.25));
  const yMin = Math.floor((rawMin - padding) / 10) * 10;
  const yMax = Math.ceil((rawMax + padding) / 10) * 10;
  const yRange = Math.max(20, yMax - yMin);

  const plotWidth = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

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

  const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];
  const safeSelectedIndex = Math.min(Math.max(0, selectedIndex), sortedEntries.length - 1);
  const activeEntry = sortedEntries[safeSelectedIndex];
  const activeResult = formatResultLabel(activeEntry.result);
  const recentEntries = [...sortedEntries].reverse().slice(0, 6);

  return (
    <Card
      as="section"
      aria-label={`История рейтинга ${poolLabel}`}
      padding="md"
      className="space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <LineChart className="w-4 h-4 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary">
            История рейтинга ({poolLabel})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-text-muted">
            {formatFullDate(activeEntry.playedAt)}
          </span>
          <span className="font-mono font-semibold text-text-primary tabular-nums">
            {activeEntry.ratingAfter}
          </span>
          <Badge
            variant={
              activeEntry.delta > 0
                ? 'success'
                : activeEntry.delta < 0
                  ? 'danger'
                  : 'default'
            }
            size="sm"
          >
            {activeEntry.delta > 0 ? `+${activeEntry.delta}` : activeEntry.delta}
          </Badge>
          <Badge variant={activeResult.variant} size="sm">
            {activeResult.text}
          </Badge>
        </div>
      </div>

      <div className="rounded-subcard bg-sidebar border border-border-subtle p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="w-full h-auto block"
          role="group"
          aria-label={`График изменения рейтинга ${poolLabel}: ${sortedEntries.length} записей, от ${sortedEntries[0].ratingAfter} до ${sortedEntries[sortedEntries.length - 1].ratingAfter}`}
        >
          <defs>
            <linearGradient id="chessiumRatingArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.24" />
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
                  strokeDasharray="4 4"
                />
                <text
                  x={PAD_LEFT - 8}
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
              strokeWidth="2.25"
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
                  r={isSelected ? 6 : 4}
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
      </div>

      <div className="space-y-1.5">
        <p className="text-[12px] font-medium text-text-muted">
          Последние изменения
        </p>
        <div className="divide-y divide-border-subtle rounded-subcard border border-border-subtle bg-sidebar overflow-hidden">
          {recentEntries.map((item) => {
            const res = formatResultLabel(item.result);
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-[12.5px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-text-muted font-mono text-[11.5px] tabular-nums shrink-0">
                    {formatShortDate(item.playedAt)}
                  </span>
                  <span className="text-text-primary truncate">
                    vs {item.opponentUsername}
                  </span>
                  <span className="hidden sm:inline text-text-muted font-mono text-[11.5px] tabular-nums">
                    ({item.opponentRating})
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={res.variant} size="sm">
                    {res.text}
                  </Badge>
                  <span className="hidden sm:inline font-mono text-[12px] text-text-secondary tabular-nums">
                    {item.ratingBefore}→{item.ratingAfter}
                  </span>
                  <span
                    className={`font-mono text-[12px] font-semibold tabular-nums min-w-[36px] text-right ${
                      item.delta > 0
                        ? 'text-success-text'
                        : item.delta < 0
                          ? 'text-[#f08b8b]'
                          : 'text-text-muted'
                    }`}
                  >
                    {item.delta > 0 ? `+${item.delta}` : item.delta}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
};
