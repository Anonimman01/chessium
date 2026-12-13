import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  Check,
  Eraser,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  BoardPiece,
  ChessPieceType,
  POSITION_PRESETS,
  PieceColor,
  STANDARD_INITIAL_FEN,
  validateFenString,
} from '../../chess';
import {StauntonPieceSvg} from '../chess/pieces/StauntonPieces';
import {Button, Input} from '../ui';

export type SetupToolSelection =
  | {kind: 'piece'; color: PieceColor; type: ChessPieceType}
  | {kind: 'erase'};

export interface AnalysisSetupPanelProps {
  pieces: Record<string, BoardPiece>;
  turn: PieceColor;
  castling: {K: boolean; Q: boolean; k: boolean; q: boolean};
  selectedTool: SetupToolSelection;
  onSelectTool: (tool: SetupToolSelection) => void;
  onChangeTurn: (turn: PieceColor) => void;
  onToggleCastling: (flag: 'K' | 'Q' | 'k' | 'q') => void;
  onApplyPresetFen: (fen: string) => void;
  onClearBoard: () => void;
  onAnalyzeSetup: () => {ok: true} | {ok: false; error: string};
  onBack: () => void;
}

const PIECE_ORDER: ChessPieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export function buildSetupFen(
  pieces: Record<string, BoardPiece>,
  turn: PieceColor,
  castling: {K: boolean; Q: boolean; k: boolean; q: boolean}
): string {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

  const rows = ranks.map((rank) => {
    let rowStr = '';
    let emptyCount = 0;
    for (const file of files) {
      const piece = pieces[`${file}${rank}`];
      if (!piece) {
        emptyCount += 1;
      } else {
        if (emptyCount > 0) {
          rowStr += String(emptyCount);
          emptyCount = 0;
        }
        const ch = piece.color === 'w' ? piece.type.toUpperCase() : piece.type.toLowerCase();
        rowStr += ch;
      }
    }
    if (emptyCount > 0) rowStr += String(emptyCount);
    return rowStr;
  });

  const castlingStr =
    `${castling.K ? 'K' : ''}${castling.Q ? 'Q' : ''}${castling.k ? 'k' : ''}${castling.q ? 'q' : ''}` ||
    '-';

  return `${rows.join('/')} ${turn} ${castlingStr} - 0 1`;
}

export function parseBoardPiecesFromFen(fen: string): {
  pieces: Record<string, BoardPiece>;
  turn: PieceColor;
  castling: {K: boolean; Q: boolean; k: boolean; q: boolean};
} {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] || STANDARD_INITIAL_FEN.split(' ')[0];
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const castlingRaw = parts[2] || '';

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  const pieces: Record<string, BoardPiece> = {};

  const rows = placement.split('/');
  for (let r = 0; r < Math.min(8, rows.length); r += 1) {
    let col = 0;
    for (const ch of rows[r]) {
      if (col >= 8) break;
      if (ch >= '1' && ch <= '8') {
        col += Number(ch);
      } else {
        const lower = ch.toLowerCase() as ChessPieceType;
        if (['k', 'q', 'r', 'b', 'n', 'p'].includes(lower)) {
          const color: PieceColor = ch === ch.toUpperCase() ? 'w' : 'b';
          pieces[`${files[col]}${ranks[r]}`] = {type: lower, color};
        }
        col += 1;
      }
    }
  }

  return {
    pieces,
    turn,
    castling: {
      K: castlingRaw.includes('K'),
      Q: castlingRaw.includes('Q'),
      k: castlingRaw.includes('k'),
      q: castlingRaw.includes('q'),
    },
  };
}

export const AnalysisSetupPanel: React.FC<AnalysisSetupPanelProps> = ({
  pieces,
  turn,
  castling,
  selectedTool,
  onSelectTool,
  onChangeTurn,
  onToggleCastling,
  onApplyPresetFen,
  onClearBoard,
  onAnalyzeSetup,
  onBack,
}) => {
  const computedFen = useMemo(
    () => buildSetupFen(pieces, turn, castling),
    [pieces, turn, castling]
  );

  const [fenInput, setFenInput] = useState(computedFen);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    setFenInput(computedFen);
    setError(null);
  }, [computedFen]);

  const validation = useMemo(() => validateFenString(computedFen), [computedFen]);

  const handleLoadInputFen = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateFenString(fenInput);
    if (!check.valid) {
      setError(check.error ?? 'Некорректная строка FEN');
      return;
    }
    setError(null);
    onApplyPresetFen(fenInput.trim());
  };

  const handleConfirmAnalyze = () => {
    const res = onAnalyzeSetup();
    if (!res.ok) {
      setError(res.error);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border-divider flex items-center justify-between gap-2 shrink-0 bg-sidebar/60">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад в меню анализа"
            className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring shrink-0 touch-target"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-text-primary truncate">
              Задать позицию
            </h2>
            <p className="text-[11.5px] text-text-muted truncate">
              Выберите фигуру и нажмите на клетку доски
            </p>
          </div>
        </div>
      </div>

      {/* Setup Tools */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Piece Palette */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-text-secondary">
              Палитра фигур
            </span>
            <button
              type="button"
              aria-pressed={selectedTool.kind === 'erase'}
              onClick={() => onSelectTool({kind: 'erase'})}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control text-[12px] font-medium border cursor-pointer transition-colors focus-ring touch-target ${
                selectedTool.kind === 'erase'
                  ? 'bg-danger/15 border-danger/45 text-[#f08b8b]'
                  : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Убрать</span>
            </button>
          </div>

          <div className="rounded-subcard bg-sidebar border border-border-divider p-2.5 space-y-2">
            {(['w', 'b'] as const).map((color) => (
              <div key={color} className="grid grid-cols-6 gap-1.5">
                {PIECE_ORDER.map((type) => {
                  const active =
                    selectedTool.kind === 'piece' &&
                    selectedTool.color === color &&
                    selectedTool.type === type;
                  return (
                    <button
                      key={`${color}-${type}`}
                      type="button"
                      onClick={() => onSelectTool({kind: 'piece', color, type})}
                      aria-pressed={active}
                      aria-label={`${color === 'w' ? 'Белый' : 'Чёрный'} ${type}`}
                      className={`h-10 rounded-control border flex items-center justify-center cursor-pointer transition-all focus-ring ${
                        active
                          ? 'bg-accent-surface border-accent ring-1 ring-accent/40 scale-[1.03]'
                          : 'bg-elevated/70 border-border-subtle hover:bg-elevated hover:border-border-strong'
                      }`}
                    >
                      <span aria-hidden="true" className="inline-flex">
                        <StauntonPieceSvg color={color} type={type} className="w-7 h-7" />
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Turn & Castling */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="text-[12px] font-medium text-text-secondary block">
              Очередь хода
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-control bg-sidebar border border-border-divider">
              {(['w', 'b'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={turn === c}
                  onClick={() => onChangeTurn(c)}
                  className={`py-1.5 rounded-[6px] text-[12px] font-semibold cursor-pointer transition-colors whitespace-nowrap focus-ring ${
                    turn === c
                      ? 'bg-elevated text-text-primary'
                      : 'text-text-muted hover:text-text-secondary'
                  }`}
                >
                  {c === 'w' ? 'Белые' : 'Чёрные'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[12px] font-medium text-text-secondary block">
              Рокировки
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-control bg-sidebar border border-border-divider">
              {(['K', 'Q', 'k', 'q'] as const).map((flag) => {
                const active = castling[flag];
                return (
                  <button
                    key={flag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggleCastling(flag)}
                    className={`py-1.5 rounded-[6px] text-[11.5px] font-mono font-semibold cursor-pointer transition-colors focus-ring ${
                      active
                        ? 'bg-accent-surface text-accent-text'
                        : 'text-text-muted hover:text-text-secondary'
                    }`}
                  >
                    {flag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Board Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onApplyPresetFen(STANDARD_INITIAL_FEN)}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Начальная
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={onClearBoard}
            leftIcon={<Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Очистить доску
          </Button>
        </div>

        {/* Presets */}
        <div className="space-y-1.5 pt-2 border-t border-border-divider">
          <span className="text-[12px] font-medium text-text-secondary block">
            Готовые позиции
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {POSITION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPresetFen(preset.fen)}
                className="text-left px-2.5 py-2 rounded-control bg-sidebar hover:bg-elevated border border-border-divider hover:border-border-subtle transition-colors cursor-pointer focus-ring"
              >
                <div className="text-[12px] font-semibold text-text-primary truncate">
                  {preset.label}
                </div>
                <div className="text-[11px] text-text-muted truncate">{preset.description}</div>
              </button>
            ))}
          </div>
        </div>

        {/* FEN input */}
        <form onSubmit={handleLoadInputFen} className="space-y-2 pt-2 border-t border-border-divider">
          <Input
            label="FEN позиции"
            value={fenInput}
            onChange={(e) => {
              setFenInput(e.target.value);
              if (error) setError(null);
            }}
            error={error ?? undefined}
            className="font-mono text-[11.5px]"
          />
          <div className="flex items-center justify-between gap-2">
            <Button type="submit" variant="secondary" size="sm" leftIcon={<Check className="w-3.5 h-3.5" />}>
              Применить FEN
            </Button>
            {!validation.valid && !error && (
              <span className="text-[11.5px] text-warning truncate">
                Добавьте обоих королей для анализа
              </span>
            )}
          </div>
        </form>
      </div>

      {/* Primary Analyze CTA */}
      <div className="p-3.5 border-t border-border-divider bg-sidebar/70 shrink-0">
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={handleConfirmAnalyze}
          leftIcon={<Play className="w-4 h-4 fill-current" strokeWidth={1.75} />}
        >
          Анализировать позицию
        </Button>
      </div>
    </div>
  );
};
