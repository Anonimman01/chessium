import React from 'react';
import {ArrowLeft, X, Zap} from 'lucide-react';
import {ServerQueuePrompt} from '../../hooks/useHybridStockfishAnalysis';
import {ChessiumLogoIcon} from '../Icons';
import {Button} from '../ui';

export interface GameAnalysisProgressViewProps {
  completed: number;
  total: number;
  source: 'server' | 'wasm' | null;
  queuePrompt: ServerQueuePrompt | null;
  onCancel: () => void;
  onSwitchToFasterWasm: () => void;
}

export const GameAnalysisProgressView: React.FC<GameAnalysisProgressViewProps> = ({
  completed,
  total,
  source,
  queuePrompt,
  onCancel,
  onSwitchToFasterWasm,
}) => {
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;

  return (
    <div
      role="status"
      aria-label="Анализ партии"
      aria-live="polite"
      className="w-full max-w-[1160px] mx-auto min-h-[min(680px,calc(100dvh-160px))] rounded-card bg-[#181a1e] border border-border-subtle flex flex-col text-text-primary overflow-hidden"
    >
      {/* Top header */}
      <div className="w-full px-3.5 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-3 shrink-0 border-b border-border-divider/60">
        <button
          type="button"
          onClick={onCancel}
          title="Отменить разбор"
          aria-label="Отменить разбор"
          className="w-9 h-9 rounded-[9px] bg-elevated/90 hover:bg-[#242833] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 min-w-0 justify-center">
          <ChessiumLogoIcon className="w-[22px] h-[22px] sm:w-[24px] sm:h-[24px] shrink-0" />
          <h2 className="text-[15px] sm:text-[17px] font-bold text-text-primary truncate whitespace-nowrap">
            Анализ партии
          </h2>
        </div>

        <div className="w-9 h-9 shrink-0" aria-hidden="true" />
      </div>

      {/* Centered Knight Jump GIF + Caption + Progress */}
      <div className="flex-1 flex flex-col items-center justify-center px-5 sm:px-6 py-5 sm:py-8 text-center">
        <div className="relative w-[195px] sm:w-[290px] flex items-center justify-center mb-2">
          <img
            src="/assets/aistudio/knight_jump_f60f73b8.gif"
            alt="Анализ партии..."
            referrerPolicy="no-referrer"
            className="w-full h-auto select-none pointer-events-none block [mask-image:radial-gradient(ellipse_at_center,black_68%,transparent_100%)]"
          />
        </div>

        <p className="text-[17px] sm:text-[21px] font-semibold text-text-primary tracking-tight">
          Подождите ещё немного...
        </p>

        <p className="text-[13.5px] text-text-muted mt-2 tabular-nums">
          {source === 'server'
            ? 'Серверный анализ Stockfish'
            : source === 'wasm'
              ? 'Анализ Stockfish WASM'
              : 'Подготовка движка'}
          {total > 0 ? ` · ${completed} / ${total}` : ''}
        </p>

        {/* Smooth progress bar */}
        <div className="w-full max-w-[320px] mt-6 space-y-2">
          <div className="h-2.5 w-full rounded-full bg-[#252932] overflow-hidden">
            <div
              className="h-full bg-accent rounded-full transition-[width] duration-200 ease-out"
              style={{width: `${Math.max(4, pct)}%`}}
            />
          </div>
          <div className="text-[12px] font-mono text-text-muted tabular-nums">
            {pct}%
          </div>
        </div>

        {queuePrompt && (
          <div className="w-full max-w-[320px] mt-5 rounded-[12px] bg-elevated border border-gold/40 px-3.5 py-3 space-y-2.5 text-left">
            <span className="block text-[12px] text-gold font-medium">
              Сервер нагружен (в очереди {queuePrompt.queueLength}, ~
              {queuePrompt.estimatedWaitSeconds} сек.)
            </span>
            <Button
              variant="primary"
              size="sm"
              fullWidth
              onClick={onSwitchToFasterWasm}
              leftIcon={<Zap className="w-3.5 h-3.5" strokeWidth={2} />}
            >
              Запустить WASM Stockfish
            </Button>
          </div>
        )}
      </div>

      {/* Bottom Cancel Action */}
      <div className="px-4 py-5 flex items-center justify-center shrink-0">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-5 h-10 rounded-[10px] bg-[#1e222b] hover:bg-[#2a303d] border border-border-subtle text-[13px] font-medium text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring whitespace-nowrap"
        >
          <X className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
          <span>Отмена</span>
        </button>
      </div>
    </div>
  );
};
