import React, {useEffect, useRef, useState} from 'react';
import {Check, Copy, Cpu, RotateCcw, ShieldAlert, Zap} from 'lucide-react';
import {
  ActiveEngineBackend,
  AnalysisDepthOption,
  AnalysisEngineSlot,
  EngineSourceMode,
  STANDARD_INITIAL_FEN,
  parseFenPosition,
  validateFenString,
} from '../../chess';
import type {ServerQueuePrompt} from '../../hooks';
import {Button, Input} from '../ui';

export interface AnalysisPositionTabProps {
  activeFen: string;
  engineSlot: AnalysisEngineSlot;
  engineSource?: ActiveEngineBackend;
  engineDepth?: number | null;
  engineMode?: EngineSourceMode;
  analysisDepth?: AnalysisDepthOption;
  hasRemoteServer?: boolean;
  isEvaluating?: boolean;
  queuePrompt?: ServerQueuePrompt | null;
  onChangeEngineMode?: (mode: EngineSourceMode) => void;
  onChangeAnalysisDepth?: (depth: AnalysisDepthOption) => void;
  onSwitchToFasterWasm?: () => void;
  onLoadFen: (fen: string) => {ok: true} | {ok: false; error: string};
}

export const AnalysisPositionTab: React.FC<AnalysisPositionTabProps> = ({
  activeFen,
  engineSlot,
  engineSource = 'wasm',
  engineDepth = null,
  engineMode = 'auto',
  analysisDepth = 16,
  hasRemoteServer = false,
  isEvaluating = false,
  queuePrompt = null,
  onChangeEngineMode,
  onChangeAnalysisDepth,
  onSwitchToFasterWasm,
  onLoadFen,
}) => {
  const [fenDraft, setFenDraft] = useState(activeFen);
  const [fenError, setFenError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setFenDraft(activeFen);
    setFenError(null);
  }, [activeFen]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const positionInfo = parseFenPosition(activeFen);
  const validation = validateFenString(activeFen);

  const handleCopyFen = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeFen);
      } else {
        const temp = document.createElement('textarea');
        temp.value = activeFen;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopied(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitFen = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onLoadFen(fenDraft);
    if (!res.ok) {
      setFenError(res.error);
      return;
    }
    setFenError(null);
  };

  const statusText = positionInfo.isCheckmate
    ? 'Мат'
    : positionInfo.isStalemate
      ? 'Пат'
      : positionInfo.isDraw
        ? 'Ничья'
        : positionInfo.inCheck
          ? 'Шах'
          : 'Позиция активна';

  const activeEngineLabel =
    engineSource === 'server'
      ? 'Stockfish Сервер'
      : engineSource === 'wasm'
        ? 'Stockfish 19 WASM'
        : 'Базовый предпросмотр';

  return (
    <div role="region" aria-label="Позиция и FEN" className="space-y-4">
      {/* Current active FEN + Copy */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-medium text-text-secondary">
            Текущий FEN
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleCopyFen}
            leftIcon={
              copied ? (
                <Check className="w-3.5 h-3.5 text-success-text" strokeWidth={2} />
              ) : (
                <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
              )
            }
          >
            {copied ? 'Скопировано' : 'Копировать FEN'}
          </Button>
        </div>

        <div
          data-active-fen="true"
          className="rounded-control bg-sidebar border border-border-divider px-3 py-2.5 text-[12px] font-mono text-text-primary break-all select-all"
        >
          {activeFen}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-text-secondary">
          <span>
            Очередь хода:{' '}
            <strong className="text-text-primary font-medium">
              {positionInfo.turn === 'w' ? 'Белые' : 'Чёрные'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-text-muted">·</span>
          <span>{statusText}</span>
          {validation.valid && typeof validation.legalMovesCount === 'number' && (
            <>
              <span aria-hidden="true" className="text-text-muted">·</span>
              <span className="tabular-nums text-text-muted">
                Допустимых ходов: {validation.legalMovesCount}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Load position from FEN */}
      <form onSubmit={handleSubmitFen} className="pt-3 border-t border-border-divider space-y-2.5">
        <Input
          label="Загрузить позицию по FEN"
          value={fenDraft}
          onChange={(e) => {
            setFenDraft(e.target.value);
            if (fenError) setFenError(null);
          }}
          placeholder="Вставьте строку FEN..."
          error={fenError ?? undefined}
          className="font-mono text-[12px]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" size="sm">
            Загрузить FEN
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setFenDraft(STANDARD_INITIAL_FEN);
              setFenError(null);
              onLoadFen(STANDARD_INITIAL_FEN);
            }}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}
          >
            Начальная позиция
          </Button>
        </div>
      </form>

      {/* Active Stockfish WASM / Server Hybrid Controls */}
      <div className="pt-3 border-t border-border-divider">
        <div className="rounded-subcard bg-sidebar border border-border-subtle p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-text-primary">
              <Cpu className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{activeEngineLabel}</span>
            </div>
            <span className="text-[11.5px] font-mono text-text-muted tabular-nums">
              {isEvaluating
                ? 'Считает...'
                : engineDepth !== null && engineDepth > 0
                  ? `Глубина ${engineDepth}`
                  : `Полуход ${engineSlot.selectedPly}`}
            </span>
          </div>

          {hasRemoteServer && onChangeEngineMode && (
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {id: 'auto', label: 'Авто'},
                  {id: 'server', label: 'Сервер'},
                  {id: 'wasm', label: 'WASM'},
                ] as Array<{id: EngineSourceMode; label: string}>
              ).map((opt) => {
                const selected = engineMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeEngineMode(opt.id)}
                    className={`h-[30px] rounded-control border text-[11.5px] font-medium transition-colors cursor-pointer focus-ring ${
                      selected
                        ? 'bg-accent-surface border-border-accent text-accent-text'
                        : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {onChangeAnalysisDepth && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px] text-text-secondary">
                <span>Глубина анализа</span>
                <span className="font-mono text-text-muted">MultiPV 3</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {depth: 14, label: '14 · Быстро'},
                    {depth: 16, label: '16 · Точно'},
                    {depth: 18, label: '18 · Глубоко'},
                  ] as Array<{depth: AnalysisDepthOption; label: string}>
                ).map((opt) => {
                  const selected = analysisDepth === opt.depth;
                  return (
                    <button
                      key={opt.depth}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChangeAnalysisDepth(opt.depth)}
                      className={`h-[30px] rounded-control border text-[11px] font-medium transition-colors cursor-pointer focus-ring ${
                        selected
                          ? 'bg-accent-surface border-border-accent text-accent-text'
                          : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-[12px] text-text-muted leading-relaxed">
            {hasRemoteServer
              ? 'Разбор и позиция считаются в 3 линии (MultiPV 3). При нагрузке на сервере можно переключиться на WASM в браузере.'
              : 'Движок Stockfish 19 WASM считает в 3 линии (MultiPV 3) локально в браузере без очереди на сервере.'}
          </p>

          {queuePrompt && onSwitchToFasterWasm && (
            <div className="rounded-control bg-elevated border border-gold/35 p-2.5 space-y-2">
              <div className="text-[12px] text-gold font-medium">
                Сервер нагружен (в очереди {queuePrompt.queueLength}, ~{queuePrompt.estimatedWaitSeconds} сек.)
              </div>
              <Button
                variant="primary"
                size="sm"
                fullWidth
                onClick={onSwitchToFasterWasm}
                leftIcon={<Zap className="w-3.5 h-3.5" strokeWidth={2} />}
              >
                Хотите анализ быстрее? Запустить WASM
              </Button>
            </div>
          )}

          {!validation.valid && (
            <div className="flex items-center gap-1.5 text-[12px] text-[#f08b8b]">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Проверьте корректность FEN перед анализом.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
