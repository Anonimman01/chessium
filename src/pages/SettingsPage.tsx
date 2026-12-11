import React, {useState} from 'react';
import {Crown, Settings} from 'lucide-react';

type BoardTheme = 'dark-graphite' | 'emerald-classic';

export const SettingsPage: React.FC = () => {
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('dark-graphite');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [confirmMove, setConfirmMove] = useState(false);
  const [showLegalMoves, setShowLegalMoves] = useState(true);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">Настройки</h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Локальные предпочтения интерфейса и будущей шахматной доски.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-4 items-start">
        {/* Board & Interface Preferences */}
        <section
          aria-label="Предпочтения игры"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-5 space-y-5"
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#7d8491]" strokeWidth={1.75} />
            <h2 className="text-[15px] font-semibold text-[#f3f4f6]">Доска и управление</h2>
          </div>

          <div>
            <div className="text-[12.5px] font-medium text-[#9ca3af] mb-2">Оформление доски</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                aria-pressed={boardTheme === 'dark-graphite'}
                onClick={() => setBoardTheme('dark-graphite')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  boardTheme === 'dark-graphite'
                    ? 'bg-[#18221a] border-[#2d4831] text-[#f3f4f6]'
                    : 'bg-[#181b21] border-[#242832] text-[#9ca3af] hover:text-[#f3f4f6]'
                }`}
              >
                <div className="text-[13px] font-semibold">Тёмная графитовая</div>
                <div className="text-[12px] text-[#7d8491] mt-0.5">
                  Соответствует основной палитре Chessium
                </div>
              </button>

              <button
                type="button"
                aria-pressed={boardTheme === 'emerald-classic'}
                onClick={() => setBoardTheme('emerald-classic')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  boardTheme === 'emerald-classic'
                    ? 'bg-[#18221a] border-[#2d4831] text-[#f3f4f6]'
                    : 'bg-[#181b21] border-[#242832] text-[#9ca3af] hover:text-[#f3f4f6]'
                }`}
              >
                <div className="text-[13px] font-semibold">Классическая зелёная</div>
                <div className="text-[12px] text-[#7d8491] mt-0.5">
                  Высококонтрастные турнирные клетки
                </div>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#1d2027] border-t border-[#1d2027]">
            {[
              {
                id: 'sound',
                label: 'Звуки ходов и часов',
                description: 'Звуковое сопровождение во время партии',
                value: soundEnabled,
                onToggle: () => setSoundEnabled((v) => !v),
              },
              {
                id: 'legal',
                label: 'Подсветка возможных ходов',
                description: 'Показывать допустимые поля при выборе фигуры',
                value: showLegalMoves,
                onToggle: () => setShowLegalMoves((v) => !v),
              },
              {
                id: 'confirm',
                label: 'Подтверждение хода',
                description: 'Дополнительный клик перед отправкой хода',
                value: confirmMove,
                onToggle: () => setConfirmMove((v) => !v),
              },
            ].map((item) => (
              <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[13.5px] font-medium text-[#f3f4f6]">{item.label}</div>
                  <div className="text-[12px] text-[#7d8491]">{item.description}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.value}
                  aria-label={item.label}
                  onClick={item.onToggle}
                  className={`w-10 h-[22px] rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                    item.value ? 'bg-[#4e9f45]' : 'bg-[#2a2e38]'
                  }`}
                >
                  <span
                    className={`block w-[18px] h-[18px] rounded-full bg-white transition-transform ${
                      item.value ? 'translate-x-[18px]' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Account & Premium Summary */}
        <section
          aria-label="Аккаунт и Премиум"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-4 sm:p-5 flex flex-col justify-between space-y-4"
        >
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#d8b454]" strokeWidth={1.75} />
              <h2 className="text-[15px] font-semibold text-[#d8b454]">Профиль и Премиум</h2>
            </div>

            <div className="mt-4 flex items-center gap-3 p-3 rounded-xl bg-[#181b21] border border-[#242832]">
              <img
                src="/assets/chessium/avatar-player.png"
                alt="ChessPlayer"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#2c303a]"
              />
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-[#f3f4f6] truncate">
                  ChessPlayer
                </div>
                <div className="text-[12px] text-[#7d8491]">
                  Локальный профиль · Авторизация не подключена
                </div>
              </div>
            </div>

            <p className="mt-4 text-[12.5px] text-[#878e99] leading-relaxed">
              Расширенный компьютерный анализ, безлимитные задачи и персональные отчёты станут
              доступны после подключения аккаунтов и серверной части.
            </p>
          </div>

          <div className="rounded-lg bg-[#101216] border border-[#20232b] px-3 py-2 text-[12px] text-[#7d8491]">
            Настройки сохраняются в текущей сессии браузера.
          </div>
        </section>
      </div>
    </div>
  );
};
