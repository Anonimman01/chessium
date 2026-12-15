import React, {useId, useMemo} from 'react';
import {FullGameAnalysisReport} from '../../chess';
import {MOVE_CLASSIFICATION_META} from './moveClassificationMeta';

export interface EvaluationGraphProps {
  report: FullGameAnalysisReport;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

const SVG_WIDTH = 360;
const SVG_HEIGHT = 76;

export const EvaluationGraph: React.FC<EvaluationGraphProps> = ({
  report,
  currentPly,
  onSelectPly,
}) => {
  const gradientId = useId();

  const points = useMemo(() => {
    const entries: Array<{
      ply: number;
      pct: number;
      x: number;
      y: number;
      dotColor?: string;
    }> = [];

    const total = Math.max(1, report.totalPlies);

    // Start anchor at ply 0 (50% equality)
    entries.push({
      ply: 0,
      pct: 50,
      x: 0,
      y: SVG_HEIGHT / 2,
    });

    for (let ply = 1; ply <= report.totalPlies; ply += 1) {
      const analysis = report.byPly[ply];
      if (!analysis) continue;
      const pct = Math.max(0, Math.min(100, analysis.evaluation.whiteAdvantagePct));
      const x = (ply / total) * SVG_WIDTH;
      const y = SVG_HEIGHT - (pct / 100) * SVG_HEIGHT;
      const isNotable =
        analysis.classification === 'great' ||
        analysis.classification === 'inaccuracy' ||
        analysis.classification === 'mistake' ||
        analysis.classification === 'miss' ||
        analysis.classification === 'blunder';
      entries.push({
        ply,
        pct,
        x,
        y,
        dotColor: isNotable
          ? MOVE_CLASSIFICATION_META[analysis.classification].dotColor
          : undefined,
      });
    }

    return entries;
  }, [report]);

  const {linePath, whiteAreaPath} = useMemo(() => {
    if (points.length === 0) {
      return {linePath: '', whiteAreaPath: ''};
    }
    const line = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const last = points[points.length - 1];
    const first = points[0];
    const area = `${line} L ${last.x.toFixed(1)} ${SVG_HEIGHT} L ${first.x.toFixed(1)} ${SVG_HEIGHT} Z`;
    return {linePath: line, whiteAreaPath: area};
  }, [points]);

  const activePoint = useMemo(() => {
    let best = points[0];
    for (const pt of points) {
      if (pt.ply === currentPly) return pt;
      if (pt.ply <= currentPly) best = pt;
    }
    return best;
  }, [points, currentPly]);

  if (points.length < 2) {
    return null;
  }

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(ratio * report.totalPlies);
    onSelectPly(targetPly);
  };

  return (
    <div className="rounded-[10px] bg-[#161920] border border-border-subtle overflow-hidden flex items-stretch h-[58px] sm:h-[64px]">
      {/* Y-axis scale labels */}
      <div
        aria-hidden="true"
        className="w-[24px] sm:w-[28px] shrink-0 flex flex-col justify-between items-end pr-1 sm:pr-1.5 py-1.5 text-[9px] sm:text-[9.5px] font-mono leading-none text-text-muted/85 select-none tabular-nums bg-[#12141a] border-r border-border-divider/70"
      >
        <span>+10</span>
        <span>0</span>
        <span>-10</span>
      </div>

      <div className="relative flex-1 min-w-0">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="График оценки партии"
          onClick={handleClick}
          className="w-full h-full block cursor-pointer select-none touch-manipulation"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f1f3f6" stopOpacity={0.95} />
              <stop offset="55%" stopColor="#cdd3dc" stopOpacity={0.86} />
              <stop offset="100%" stopColor="#8f98a6" stopOpacity={0.78} />
            </linearGradient>
          </defs>

          {/* Dark territory background */}
          <rect x={0} y={0} width={SVG_WIDTH} height={SVG_HEIGHT} fill="#1d2028" />

          {/* White advantage area with subtle vertical gradient */}
          <path d={whiteAreaPath} fill={`url(#${gradientId})`} />

          {/* Equality midline */}
          <line
            x1={0}
            y1={SVG_HEIGHT / 2}
            x2={SVG_WIDTH}
            y2={SVG_HEIGHT / 2}
            stroke="#59606d"
            strokeWidth={0.9}
            opacity={0.5}
          />

          {/* Smooth evaluation contour */}
          <path
            d={linePath}
            fill="none"
            stroke="#ffffff"
            strokeOpacity={0.55}
            strokeWidth={1.1}
            strokeLinejoin="round"
          />

          {/* Active ply green playhead line */}
          {activePoint && (
            <line
              x1={activePoint.x}
              y1={0}
              x2={activePoint.x}
              y2={SVG_HEIGHT}
              stroke="#66B85A"
              strokeWidth={2}
            />
          )}

          {/* Notable move dots (inaccuracies / mistakes / blunders) */}
          {points.map((pt) =>
            pt.dotColor ? (
              <circle
                key={pt.ply}
                cx={pt.x}
                cy={pt.y}
                r={pt.ply === currentPly ? 4.2 : 2.8}
                fill={pt.dotColor}
                stroke="#0c0d10"
                strokeWidth={1}
              />
            ) : null
          )}

          {/* Active ply dot */}
          {activePoint && (
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r={3.8}
              fill="#66B85A"
              stroke="#0c0d10"
              strokeWidth={1.25}
            />
          )}
        </svg>
      </div>
    </div>
  );
};
