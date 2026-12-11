import React, {useMemo, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  Search,
} from 'lucide-react';
import {useSearchParams} from 'react-router-dom';
import {MoveRecord, parsePgnToMoves} from '../chess';
import {RECENT_GAMES} from '../utils/dashboardLogic';

const INITIAL_BOARD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const SAMPLE_PGN = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6';

export const AnalysisPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const gameId = searchParams.get('game');
  const linkedGame = RECENT_GAMES.find((g) => g.id === gameId);

  const [pgnInput, setPgnInput] = useState('');
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [currentPly, setCurrentPly] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleParsePgn = (rawPgn: string) => {
    const res = parsePgnToMoves(rawPgn);
    if (!res.ok) {
      setParseError(res.error);
      setMoves([]);
      setCurrentPly(0);
      return;
    }
    setParseError(null);
    setMoves(res.moves);
    setCurrentPly(res.moves.length);
  };

  const handleLoadPgn = (e: React.FormEvent) => {
    e.preventDefault();
    handleParsePgn(pgnInput);
  };

  const handleLoadSample = () => {
    setPgnInput(SAMPLE_PGN);
    handleParsePgn(SAMPLE_PGN);
  };

  const handleClear = () => {
    setPgnInput('');
    setMoves([]);
    setCurrentPly(0);
    setParseError(null);
  };

  const activeFen =
    currentPly === 0 ? INITIAL_BOARD_FEN : (moves[currentPly - 1]?.fenAfter ?? INITIAL_BOARD_FEN);

  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNumber: number;
      white?: MoveRecord;
      black?: MoveRecord;
    }> = [];
    for (let i = 0; i < moves.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: moves[i],
        black: moves[i + 1],
      });
    }
    return pairs;
  }, [moves]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">
          Анализ партий
        </h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Пошаговый разбор нотации PGN. Движковая оценка (Stockfish) будет подключена позже.
        </p>
      </div>

      {linkedGame && (
        <div className="rounded-xl bg-[#14161b] border border-[#21242c] px-4 py-2.5 text-[12.5px] text-[#d1d5db] flex flex-wrap items-center justify-between gap-2">
          <span>
            Выбранная запись: <strong className="text-[#f3f4f6]">{linkedGame.whiteName}</strong>{' '}
            <span className="tabular-nums mx-1">{linkedGame.score}</span>{' '}
            <strong className="text-[#f3f4f6]">{linkedGame.blackName}</strong> ({linkedGame.timeAgo})
          </span>
          <span className="text-[12px] text-[#7d8491]">
            Архив PGN на сервере ещё не подключён
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Left: PGN Input */}
        <section
          aria-label="Загрузка PGN"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-5 flex flex-col justify-between"
        >
          <form onSubmit={handleLoadPgn} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-[#55ab4b]" strokeWidth={1.75} />
                <h2 className="text-[15px] font-semibold text-[#f3f4f6]">Импорт PGN</h2>
              </div>
              <button
                type="button"
                onClick={handleLoadSample}
                className="px-2.5 py-1 rounded-md bg-[#181b21] border border-[#242832] text-[11.5px] text-[#9ca3af] hover:text-[#f3f4f6] cursor-pointer"
              >
                Пример PGN
              </button>
            </div>

            <textarea
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
              rows={6}
              aria-label="Текст PGN"
              placeholder="Вставьте PGN партии (например: 1. e4 e5 2. Nf3 Nc6)..."
              className="w-full rounded-lg bg-[#101216] border border-[#22252e] p-3 text-[12.5px] font-mono text-[#e5e7eb] placeholder-[#6b7280] focus:outline-none focus:border-[#4e9f45]"
            />

            {parseError && <p className="text-[12px] text-[#d45757]">{parseError}</p>}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#4e9f45] hover:bg-[#58af4e] text-white text-[13px] font-semibold transition-colors cursor-pointer"
              >
                Разобрать PGN
              </button>
              {pgnInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="h-9 px-3.5 rounded-lg bg-[#181b21] border border-[#242832] text-[#9ca3af] hover:text-[#f3f4f6] text-[12.5px] transition-colors cursor-pointer"
                >
                  Очистить
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Right: Parsed Moves & Navigation */}
        <section
          aria-label="Дерево ходов"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-5 flex flex-col justify-between min-h-[260px]"
        >
          {moves.length === 0 ? (
            <div className="my-auto py-8 text-center">
              <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center mx-auto text-[#7d8491]">
                <FileText className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
                Партия не загружена
              </h2>
              <p className="mt-1.5 text-[12.5px] text-[#878e99] max-w-[320px] mx-auto">
                Вставьте PGN слева или нажмите «Пример PGN», чтобы просматривать ходы и позиции FEN.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#f3f4f6]">
                  Ходы ({moves.length})
                </h2>
                <span className="text-[12px] text-[#7d8491] tabular-nums">
                  Позиция: {currentPly} / {moves.length}
                </span>
              </div>

              <div className="max-h-[164px] overflow-y-auto rounded-lg bg-[#101216] border border-[#20232b] divide-y divide-[#1a1d24] text-[12.5px] font-mono">
                {movePairs.map((pair) => (
                  <div
                    key={pair.moveNumber}
                    className="grid grid-cols-[40px_1fr_1fr] items-center px-2 py-1 tabular-nums"
                  >
                    <span className="text-[#6b7280] pl-1">{pair.moveNumber}.</span>
                    {pair.white ? (
                      <button
                        type="button"
                        onClick={() => setCurrentPly(pair.white!.ply)}
                        className={`text-left px-2 py-0.5 rounded cursor-pointer transition-colors ${
                          pair.white.ply === currentPly
                            ? 'bg-[#18221a] text-[#8cd184]'
                            : 'text-[#e5e7eb] hover:bg-[#191c22]'
                        }`}
                      >
                        {pair.white.san}
                      </button>
                    ) : (
                      <span />
                    )}
                    {pair.black ? (
                      <button
                        type="button"
                        onClick={() => setCurrentPly(pair.black!.ply)}
                        className={`text-left px-2 py-0.5 rounded cursor-pointer transition-colors ${
                          pair.black.ply === currentPly
                            ? 'bg-[#18221a] text-[#8cd184]'
                            : 'text-[#9ca3af] hover:bg-[#191c22]'
                        }`}
                      >
                        {pair.black.san}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPly(0)}
                  disabled={currentPly === 0}
                  aria-label="В начало"
                  className="h-8 px-2.5 rounded-lg bg-[#181b21] border border-[#242832] text-[#d1d5db] hover:text-white disabled:opacity-40 cursor-pointer flex items-center justify-center"
                >
                  <ChevronsLeft className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPly((p) => Math.max(0, p - 1))}
                  disabled={currentPly === 0}
                  aria-label="Предыдущий ход"
                  className="h-8 px-2.5 rounded-lg bg-[#181b21] border border-[#242832] text-[#d1d5db] hover:text-white disabled:opacity-40 cursor-pointer flex items-center justify-center"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPly((p) => Math.min(moves.length, p + 1))}
                  disabled={currentPly === moves.length}
                  aria-label="Следующий ход"
                  className="h-8 px-2.5 rounded-lg bg-[#181b21] border border-[#242832] text-[#d1d5db] hover:text-white disabled:opacity-40 cursor-pointer flex items-center justify-center"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPly(moves.length)}
                  disabled={currentPly === moves.length}
                  aria-label="В конец"
                  className="h-8 px-2.5 rounded-lg bg-[#181b21] border border-[#242832] text-[#d1d5db] hover:text-white disabled:opacity-40 cursor-pointer flex items-center justify-center"
                >
                  <ChevronsRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              <div>
                <div className="text-[11.5px] text-[#7d8491] mb-1">FEN текущей позиции</div>
                <div className="rounded-lg bg-[#101216] border border-[#20232b] px-3 py-2 text-[11.5px] font-mono text-[#9ca3af] break-all">
                  {activeFen}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
