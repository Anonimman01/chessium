import React, {useState} from 'react';
import {ArrowRight, CheckCircle2, Puzzle, ShieldAlert} from 'lucide-react';
import {Link} from 'react-router-dom';
import {validateFenString} from '../chess';

type PuzzleTheme = 'all' | 'mate1' | 'fork' | 'pin' | 'endgame';

const THEME_TABS: Array<{id: PuzzleTheme; label: string}> = [
  {id: 'all', label: 'Все темы'},
  {id: 'mate1', label: 'Мат в 1 ход'},
  {id: 'fork', label: 'Вилка'},
  {id: 'pin', label: 'Связка'},
  {id: 'endgame', label: 'Эндшпиль'},
];

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE_SAMPLE_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

export const PuzzlesPage: React.FC = () => {
  const [activeTheme, setActiveTheme] = useState<PuzzleTheme>('all');
  const [fenInput, setFenInput] = useState(MATE_SAMPLE_FEN);

  const fenInfo = validateFenString(fenInput);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">
          Тактические задачи
        </h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Тренировка по категориям и локальная валидация позиций в формате FEN.
        </p>
      </div>

      {/* Theme Filters */}
      <div className="flex flex-wrap gap-2">
        {THEME_TABS.map((tab) => {
          const isActive = activeTheme === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTheme(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#18221a] border-[#2d4831] text-[#f3f4f6]'
                  : 'bg-[#14161b] border-[#21242c] text-[#9ca3af] hover:text-[#f3f4f6]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Empty State for Server Puzzle Catalog */}
        <section
          aria-label="Лента задач"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-6 flex flex-col items-center justify-center text-center min-h-[240px]"
        >
          <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#55ab4b]">
            <Puzzle className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
            Серверная база задач ещё не подключена
          </h2>
          <p className="mt-1.5 text-[12.5px] text-[#878e99] max-w-[330px] leading-relaxed">
            Задачи для категории «{THEME_TABS.find((t) => t.id === activeTheme)?.label}» появятся
            после подключения серверного каталога позиций.
          </p>
          <Link
            to="/play"
            className="mt-4 h-9 px-4 rounded-lg bg-[#191c22] border border-[#2a2e38] hover:bg-[#20242c] text-[12.5px] font-medium text-[#f3f4f6] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Перейти к новой партии</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>
        </section>

        {/* Local FEN Validator (chess.js) */}
        <section
          aria-label="Локальная проверка позиции FEN"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-5 flex flex-col justify-between space-y-4"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#f3f4f6]">Проверка позиции (FEN)</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFenInput(START_FEN)}
                  className="px-2.5 py-1 rounded-md bg-[#181b21] border border-[#242832] text-[11.5px] text-[#9ca3af] hover:text-[#f3f4f6] cursor-pointer"
                >
                  Начальная
                </button>
                <button
                  type="button"
                  onClick={() => setFenInput(MATE_SAMPLE_FEN)}
                  className="px-2.5 py-1 rounded-md bg-[#181b21] border border-[#242832] text-[11.5px] text-[#9ca3af] hover:text-[#f3f4f6] cursor-pointer"
                >
                  Мат в 1
                </button>
              </div>
            </div>

            <textarea
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              rows={3}
              aria-label="FEN позиции"
              className="mt-3 w-full rounded-lg bg-[#101216] border border-[#22252e] p-3 text-[12.5px] font-mono text-[#e5e7eb] focus:outline-none focus:border-[#4e9f45]"
            />
          </div>

          <div className="rounded-lg bg-[#181b21] border border-[#242832] px-3.5 py-2.5 flex items-center justify-between gap-3">
            {fenInfo.valid ? (
              <>
                <div className="flex items-center gap-2 text-[12.5px] text-[#d1d5db]">
                  <CheckCircle2 className="w-4 h-4 text-[#55ab4b] shrink-0" strokeWidth={1.75} />
                  <span>
                    Корректно · Ход:{' '}
                    <strong className="text-[#f3f4f6] font-medium">
                      {fenInfo.turn === 'w' ? 'Белые' : 'Чёрные'}
                    </strong>
                  </span>
                </div>
                <div className="text-[12.5px] font-semibold text-[#55ab4b] tabular-nums whitespace-nowrap">
                  {fenInfo.legalMovesCount} ходов
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-[12.5px] text-[#d45757]">
                <ShieldAlert className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Некорректный FEN: {fenInfo.error}</span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
