import React, {useEffect, useRef, useState} from 'react';
import {Check, Copy, Cpu, RotateCcw, ShieldAlert} from 'lucide-react';
import {
  AnalysisEngineSlot,
  STANDARD_INITIAL_FEN,
  parseFenPosition,
  validateFenString,
} from '../../chess';
import {Button, Input} from '../ui';

export interface AnalysisPositionTabProps {
  activeFen: string;
  engineSlot: AnalysisEngineSlot;
  onLoadFen: (fen: string) => {ok: true} | {ok: false; error: string};
}

export const AnalysisPositionTab: React.FC<AnalysisPositionTabProps> = ({
  activeFen,
  engineSlot,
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
            leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Начальная позиция
          </Button>
        </div>

        {fenError && (
          <div className="sr-only" role="alert">
            {fenError}
          </div>
        )}
      </form>

      {/* Future Stockfish Integration Slot (No synthetic evaluations) */}
      <div className="pt-3 border-t border-border-divider">
        <div className="rounded-subcard bg-sidebar border border-border-subtle p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-text-secondary">
              <Cpu className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} />
              <span>Анализ движком Stockfish</span>
            </div>
            <span className="text-[11.5px] text-text-muted">Будущая функция</span>
          </div>
          <p className="text-[12px] text-text-muted leading-relaxed">
            Движок Stockfish ещё не подключён. Текущая позиция (ход{' '}
            {positionInfo.turn === 'w' ? 'белых' : 'чёрных'}, полуход {engineSlot.selectedPly})
            подготовлена для последующей оценки.
          </p>
          {!validation.valid && (
            <div className="flex items-center gap-1.5 text-[12px] text-danger">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Проверьте корректность FEN перед анализом.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
