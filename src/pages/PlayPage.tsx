import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  Crown,
  Flame,
  Hourglass,
  Play,
  RotateCcw,
  Swords,
  Zap,
} from 'lucide-react';
import {useSearchParams} from 'react-router-dom';
import {
  ChessGameState,
  GameMode,
  TIME_CONTROL_PRESETS,
  TimeControlCategory,
  applyChessMove,
  createInitialGameState,
  formatClockSeconds,
  getPresetByCategory,
} from '../chess';

type PreferredColor = 'random' | 'w' | 'b';

const MODE_LABELS: Record<GameMode, string> = {
  rated: 'Рейтинговая',
  casual: 'Товарищеская',
  local: 'Локальная (2 игрока)',
  bot: 'Против компьютера',
  tournament: 'Турнирная',
};

function renderCategoryIcon(category: TimeControlCategory) {
  switch (category) {
    case 'bullet':
      return <Zap className="w-4 h-4 text-[#d8b454]" strokeWidth={1.75} />;
    case 'blitz':
      return <Flame className="w-4 h-4 text-[#d98445]" strokeWidth={1.75} />;
    case 'rapid':
      return <Hourglass className="w-4 h-4 text-[#55ab4b]" strokeWidth={1.75} />;
    case 'classical':
      return <Crown className="w-4 h-4 text-[#d8b454]" strokeWidth={1.75} />;
  }
}

export const PlayPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('mode') as TimeControlCategory | null;

  const initialPreset = useMemo(() => {
    if (
      initialCategory === 'bullet' ||
      initialCategory === 'blitz' ||
      initialCategory === 'rapid' ||
      initialCategory === 'classical'
    ) {
      return getPresetByCategory(initialCategory);
    }
    return TIME_CONTROL_PRESETS[2];
  }, [initialCategory]);

  const [selectedPresetId, setSelectedPresetId] = useState(initialPreset.id);
  const [gameMode, setGameMode] = useState<GameMode>('local');
  const [preferredColor, setPreferredColor] = useState<PreferredColor>('w');
  const [localGame, setLocalGame] = useState<ChessGameState | null>(null);
  const [fromSquare, setFromSquare] = useState('e2');
  const [toSquare, setToSquare] = useState('e4');
  const [moveError, setMoveError] = useState<string | null>(null);

  const selectedPreset =
    TIME_CONTROL_PRESETS.find((preset) => preset.id === selectedPresetId) ??
    TIME_CONTROL_PRESETS[0];

  const handleCreateSession = () => {
    const isWhite = preferredColor !== 'b';
    const game = createInitialGameState({
      id: `local-${Date.now()}`,
      mode: gameMode,
      timeControl: selectedPreset,
      white: isWhite
        ? {id: 'player', username: 'ChessPlayer', rating: 1287}
        : {id: 'guest', username: 'Гость', rating: null},
      black: isWhite
        ? {id: 'guest', username: 'Гость', rating: null}
        : {id: 'player', username: 'ChessPlayer', rating: 1287},
    });
    setLocalGame(game);
    setMoveError(null);
  };

  const handleTestMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!localGame) return;
    const result = applyChessMove(localGame, {
      from: fromSquare.trim().toLowerCase(),
      to: toSquare.trim().toLowerCase(),
    });
    if (!result.ok) {
      setMoveError(result.error);
      return;
    }
    setLocalGame(result.state);
    setMoveError(null);
  };

  const movePairs = useMemo(() => {
    if (!localGame) return [];
    const pairs: Array<{moveNumber: number; white?: string; black?: string}> = [];
    for (let i = 0; i < localGame.moves.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: localGame.moves[i]?.san,
        black: localGame.moves[i + 1]?.san,
      });
    }
    return pairs;
  }, [localGame]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">
          Новая партия
        </h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Настройка контроля времени и локальная проверка игровой модели через chess.js.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)] gap-4 items-start">
        {/* Left: Time Controls & Mode Setup */}
        <section
          aria-label="Параметры партии"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-5 space-y-5"
        >
          <div>
            <h2 className="text-[15px] font-semibold text-[#f3f4f6] mb-3">Контроль времени</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {TIME_CONTROL_PRESETS.map((preset) => {
                const isSelected = preset.id === selectedPresetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedPresetId(preset.id)}
                    className={`rounded-xl border px-3 py-3 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#18221a] border-[#2d4831]'
                        : 'bg-[#181b21] border-[#242832] hover:border-[#323745]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      {renderCategoryIcon(preset.category)}
                      <span className="text-[15.5px] font-semibold text-[#f3f4f6] tabular-nums">
                        {preset.displayTime}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-[#8b929e]">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#1d2027]">
            <div>
              <h3 className="text-[12.5px] font-medium text-[#9ca3af] mb-2">Режим игры</h3>
              <div className="flex flex-wrap gap-2">
                {(['local', 'casual', 'rated'] as GameMode[]).map((mode) => {
                  const active = gameMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setGameMode(mode)}
                      className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#18221a] border-[#2d4831] text-[#f3f4f6]'
                          : 'bg-[#181b21] border-[#242832] text-[#9ca3af] hover:text-[#f3f4f6]'
                      }`}
                    >
                      {MODE_LABELS[mode]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-[12.5px] font-medium text-[#9ca3af] mb-2">Цвет фигур</h3>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {id: 'w', label: 'Белые'},
                    {id: 'b', label: 'Чёрные'},
                    {id: 'random', label: 'Случайно'},
                  ] as Array<{id: PreferredColor; label: string}>
                ).map((item) => {
                  const active = preferredColor === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPreferredColor(item.id)}
                      className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#18221a] border-[#2d4831] text-[#f3f4f6]'
                          : 'bg-[#181b21] border-[#242832] text-[#9ca3af] hover:text-[#f3f4f6]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1d2027] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[12.5px] text-[#878e99]">
              Выбрано:{' '}
              <span className="text-[#f3f4f6] font-medium tabular-nums">
                {selectedPreset.displayTime} ({selectedPreset.label})
              </span>
              {' · '}
              <span>{MODE_LABELS[gameMode]}</span>
            </div>

            <button
              type="button"
              onClick={handleCreateSession}
              className="h-[40px] px-5 rounded-lg bg-[#4e9f45] hover:bg-[#58af4e] text-white text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
              <span>Создать локальную партию</span>
            </button>
          </div>
        </section>

        {/* Right: Active Chess Model State / Empty State */}
        <section
          aria-label="Состояние игровой модели"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-5 flex flex-col justify-between min-h-[340px]"
        >
          {!localGame ? (
            <div className="my-auto py-8 text-center">
              <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center mx-auto text-[#8b929e]">
                <Swords className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
                Онлайн-матчмейкинг ещё не подключён
              </h2>
              <p className="mt-1.5 text-[12.5px] text-[#878e99] max-w-[300px] mx-auto leading-relaxed">
                Создайте локальную сессию слева, чтобы инициализировать модель партии, часы и
                проверить легальность ходов.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1d2027]">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#f3f4f6]">Локальная сессия</h2>
                  <p className="text-[12px] text-[#878e99] tabular-nums">
                    {localGame.timeControl.displayTime} · {MODE_LABELS[localGame.mode]}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-medium text-[#55ab4b]">
                    Ход: {localGame.turn === 'w' ? 'Белые' : 'Чёрные'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCreateSession}
                    aria-label="Сбросить партию"
                    className="w-7 h-7 rounded-md bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#9ca3af] hover:text-[#f3f4f6] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#181b21] border border-[#242832] p-3">
                  <div className="text-[#7d8491] text-[11.5px]">Белые</div>
                  <div className="text-[13.5px] font-semibold text-[#f3f4f6] truncate">
                    {localGame.white.username}
                  </div>
                  <div className="mt-1 font-mono text-[14px] text-[#d1d5db] tabular-nums">
                    {formatClockSeconds(localGame.clock.whiteMs / 1000)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#181b21] border border-[#242832] p-3">
                  <div className="text-[#7d8491] text-[11.5px]">Чёрные</div>
                  <div className="text-[13.5px] font-semibold text-[#f3f4f6] truncate">
                    {localGame.black.username}
                  </div>
                  <div className="mt-1 font-mono text-[14px] text-[#d1d5db] tabular-nums">
                    {formatClockSeconds(localGame.clock.blackMs / 1000)}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11.5px] text-[#7d8491] mb-1">Текущий FEN</div>
                <div className="rounded-lg bg-[#101216] border border-[#20232b] px-3 py-2 text-[11.5px] font-mono text-[#9ca3af] break-all">
                  {localGame.fen}
                </div>
              </div>

              <form onSubmit={handleTestMove} className="space-y-2">
                <div className="text-[12px] font-medium text-[#9ca3af]">
                  Проверка хода (chess.js)
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={fromSquare}
                    onChange={(e) => setFromSquare(e.target.value)}
                    aria-label="Поле откуда"
                    placeholder="e2"
                    className="w-16 h-9 rounded-lg bg-[#181b21] border border-[#242832] px-2.5 text-[13px] text-[#f3f4f6] font-mono focus:outline-none focus:border-[#4e9f45]"
                  />
                  <ArrowRight className="w-4 h-4 text-[#7d8491] shrink-0" strokeWidth={1.75} />
                  <input
                    type="text"
                    value={toSquare}
                    onChange={(e) => setToSquare(e.target.value)}
                    aria-label="Поле куда"
                    placeholder="e4"
                    className="w-16 h-9 rounded-lg bg-[#181b21] border border-[#242832] px-2.5 text-[13px] text-[#f3f4f6] font-mono focus:outline-none focus:border-[#4e9f45]"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-[#18221a] border border-[#2d4831] text-[#8cd184] text-[12.5px] font-medium hover:bg-[#1e2c21] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Сделать ход
                  </button>
                </div>
                {moveError && <p className="text-[12px] text-[#d45757]">{moveError}</p>}
              </form>

              <div className="pt-2 border-t border-[#1d2027]">
                <div className="text-[12px] text-[#7d8491] mb-1.5">История ходов</div>
                {movePairs.length === 0 ? (
                  <p className="text-[12.5px] text-[#6b7280]">Ходов пока нет</p>
                ) : (
                  <div className="rounded-lg bg-[#101216] border border-[#20232b] divide-y divide-[#1a1d24] text-[12.5px] font-mono">
                    {movePairs.map((pair) => (
                      <div
                        key={pair.moveNumber}
                        className="grid grid-cols-[40px_1fr_1fr] px-3 py-1.5 tabular-nums"
                      >
                        <span className="text-[#6b7280]">{pair.moveNumber}.</span>
                        <span className="text-[#e5e7eb]">{pair.white ?? ''}</span>
                        <span className="text-[#9ca3af]">{pair.black ?? ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
