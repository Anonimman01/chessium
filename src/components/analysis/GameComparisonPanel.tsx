import React from 'react';
import {AlertTriangle, ArrowLeft, ArrowRight, BarChart2} from 'lucide-react';
import {FullGameAnalysisReport, MoveClassification} from '../../chess';
import {EvaluationGraph} from './EvaluationGraph';
import {MOVE_CLASSIFICATION_META} from './moveClassificationMeta';
import {MoveReviewBadgeIcon} from './MoveReviewCard';

export interface GameComparisonPanelProps {
  report: FullGameAnalysisReport;
  currentPly: number;
  whiteName: string;
  blackName: string;
  onSelectPly: (ply: number) => void;
  onViewReport: () => void;
  onReviewMistakes?: (filter?: MoveClassification) => void;
  onBack: () => void;
  onRerun?: () => void;
}

const BREAKDOWN_ORDER: MoveClassification[] = [
  'great',
  'best',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

const KingTileIcon: React.FC<{side: 'w' | 'b'; highlighted: boolean}> = ({
  side,
  highlighted,
}) => {
  const isWhite = side === 'w';
  return (
    <div
      aria-hidden="true"
      className={`w-[42px] h-[42px] sm:w-[54px] sm:h-[54px] rounded-[10px] sm:rounded-[12px] flex items-center justify-center shrink-0 border transition-colors ${
        highlighted
          ? 'border-[#66B85A] bg-[#162618] shadow-[0_0_16px_rgba(102,184,90,0.3)]'
          : isWhite
            ? 'border-border-strong bg-[#232732]'
            : 'border-border-subtle bg-[#15181f]'
      }`}
    >
      <svg viewBox="0 0 40 40" className="w-7 h-7 sm:w-9 sm:h-9" fill="none">
        {/* Cross */}
        <path
          d="M20 5v6M17 8h6"
          stroke={isWhite ? '#e5eaf2' : '#4b5263'}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Crown body */}
        <path
          d="M11 22c0-4.2 3.2-7.5 6.8-7.5 1 0 1.7.3 2.2.8.5-.5 1.2-.8 2.2-.8 3.6 0 6.8 3.3 6.8 7.5 0 2.7-1.1 5-2.6 6.4l.7 3.6H12.9l.7-3.6C12.1 27 11 24.7 11 22Z"
          fill={isWhite ? '#dbe2ec' : '#2f3440'}
          stroke={isWhite ? '#94a3b8' : '#555d70'}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Base band */}
        <rect
          x="11"
          y="31"
          width="18"
          height="3.5"
          rx="1.5"
          fill={isWhite ? '#cbd5e1' : '#3a404f'}
          stroke={isWhite ? '#94a3b8' : '#555d70'}
          strokeWidth="1"
        />
      </svg>
    </div>
  );
};

export const GameComparisonPanel: React.FC<GameComparisonPanelProps> = ({
  report,
  currentPly,
  whiteName,
  blackName,
  onSelectPly,
  onViewReport,
  onReviewMistakes,
  onBack,
  onRerun,
}) => {
  const whiteLeads = report.whiteAccuracy >= report.blackAccuracy;
  const blackLeads = report.blackAccuracy > report.whiteAccuracy;

  const whiteLabel =
    whiteName && whiteName.toLowerCase() !== 'белые' ? whiteName : 'Белые';
  const blackLabel =
    blackName && blackName.toLowerCase() !== 'черные' ? blackName : 'Чёрные';

  const totalIssues =
    report.counts.w.inaccuracy +
    report.counts.b.inaccuracy +
    report.counts.w.mistake +
    report.counts.b.mistake +
    report.counts.w.miss +
    report.counts.b.miss +
    report.counts.w.blunder +
    report.counts.b.blunder;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#14161b]">
      {/* Header matching the comparison mockup */}
      <div className="px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0 border-b border-border-divider/70 bg-sidebar/50">
        <button
          type="button"
          onClick={onBack}
          title="Назад к ходам"
          aria-label="Назад к списку ходов"
          className="w-8 h-8 rounded-[8px] bg-elevated/90 hover:bg-[#242833] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
        </button>

        <h2 className="text-[14.5px] sm:text-[15.5px] font-bold text-text-primary truncate whitespace-nowrap">
          Сравнение игроков
        </h2>

        {onRerun ? (
          <button
            type="button"
            onClick={onRerun}
            title="Повторить разбор партии"
            aria-label="Повторить разбор партии"
            className="w-8 h-8 rounded-[8px] bg-elevated/90 hover:bg-[#242833] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
          >
            <BarChart2 className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
          </button>
        ) : (
          <div className="w-8 h-8 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Scrollable comparison content */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-3.5 py-3 min-h-0 space-y-3">
        {/* Evaluation Graph */}
        <EvaluationGraph
          report={report}
          currentPly={currentPly}
          onSelectPly={onSelectPly}
        />

        {/* Side-by-side Accuracy Cards */}
        <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
          <div className="rounded-[12px] bg-[#191d25] border border-border-subtle p-2 sm:p-2.5 flex items-center gap-2 sm:gap-2.5 min-w-0">
            <KingTileIcon side="w" highlighted={whiteLeads} />
            <div className="min-w-0 flex-1 space-y-1">
              <div
                className="text-[11.5px] sm:text-[12px] font-medium text-text-secondary truncate"
                title={whiteLabel}
              >
                {whiteLabel}
              </div>
              <div className="inline-flex items-center justify-center px-1.5 sm:px-2 py-0.5 rounded-[7px] bg-[#111318] border border-border-divider font-mono text-[13.5px] sm:text-[15px] font-bold text-text-primary tabular-nums">
                {report.whiteAccuracy}%
              </div>
            </div>
          </div>

          <div className="rounded-[12px] bg-[#191d25] border border-border-subtle p-2 sm:p-2.5 flex items-center gap-2 sm:gap-2.5 min-w-0">
            <KingTileIcon side="b" highlighted={blackLeads} />
            <div className="min-w-0 flex-1 space-y-1">
              <div
                className="text-[11.5px] sm:text-[12px] font-medium text-text-secondary truncate"
                title={blackLabel}
              >
                {blackLabel}
              </div>
              <div className="inline-flex items-center justify-center px-1.5 sm:px-2 py-0.5 rounded-[7px] bg-[#111318] border border-border-divider font-mono text-[13.5px] sm:text-[15px] font-bold text-text-primary tabular-nums">
                {report.blackAccuracy}%
              </div>
            </div>
          </div>
        </div>

        {/* Classification Breakdown Table */}
        <div className="rounded-[12px] bg-[#12141a] border border-border-subtle overflow-hidden">
          {BREAKDOWN_ORDER.map((key, idx) => {
            const meta = MOVE_CLASSIFICATION_META[key];
            const whiteCount = report.counts.w[key];
            const blackCount = report.counts.b[key];
            const rowTotal = whiteCount + blackCount;
            const isClickable = Boolean(onReviewMistakes) && rowTotal > 0;

            const rowContent = (
              <>
                <span className="font-medium text-text-primary truncate text-left">
                  {meta.shortLabel}
                </span>
                <span
                  className={`text-center font-mono font-bold tabular-nums ${
                    whiteCount > 0 ? meta.textClass : 'text-text-muted/60'
                  }`}
                >
                  {whiteCount}
                </span>
                <span className="flex items-center justify-center">
                  <MoveReviewBadgeIcon classification={key} size="sm" />
                </span>
                <span
                  className={`text-center font-mono font-bold tabular-nums ${
                    blackCount > 0 ? meta.textClass : 'text-text-muted/60'
                  }`}
                >
                  {blackCount}
                </span>
              </>
            );

            const rowClass = `w-full grid grid-cols-[1fr_40px_34px_40px] sm:grid-cols-[1fr_52px_40px_52px] items-center px-2.5 sm:px-3.5 py-2.5 text-[12.5px] sm:text-[13.5px] ${
              idx % 2 === 1 ? 'bg-[#181c24]/80' : 'bg-transparent'
            } ${idx > 0 ? 'border-t border-border-divider/40' : ''}`;

            return isClickable ? (
              <button
                key={key}
                type="button"
                onClick={() => onReviewMistakes?.(key)}
                title={`Перейти к ходу: ${meta.label}`}
                className={`${rowClass} hover:bg-[#232834] transition-colors cursor-pointer focus-ring`}
              >
                {rowContent}
              </button>
            ) : (
              <div key={key} className={rowClass}>
                {rowContent}
              </div>
            );
          })}
        </div>

        <p className="text-[11px] sm:text-[11.5px] text-text-muted text-center px-2">
          Проанализировано полуходов: {report.completedPlies} ·{' '}
          {report.source === 'server' ? 'Сервер Stockfish' : 'Stockfish WASM'}
        </p>
      </div>

      {/* Bottom CTAs: Разобрать ошибки + Смотреть отчёт */}
      <div className="px-3 sm:px-3.5 py-3 border-t border-border-divider/70 bg-sidebar/55 shrink-0 space-y-2">
        {onReviewMistakes && totalIssues > 0 && (
          <button
            type="button"
            onClick={() => onReviewMistakes()}
            className="w-full h-10 rounded-[10px] bg-[#1e222b] hover:bg-[#282e3b] border border-border-subtle text-text-primary text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors focus-ring"
          >
            <AlertTriangle className="w-4 h-4 text-[#e59454] shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>Разобрать ошибки ({totalIssues})</span>
          </button>
        )}
        <button
          type="button"
          onClick={onViewReport}
          className="w-full h-11 rounded-[10px] bg-accent hover:bg-accent-hover text-[#0C0D10] text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors focus-ring shadow-[0_6px_18px_rgba(102,184,90,0.25)]"
        >
          <span>Смотреть отчёт</span>
          <ArrowRight className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
