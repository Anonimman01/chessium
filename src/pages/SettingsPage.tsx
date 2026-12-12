import React from 'react';
import {ArrowRight, Crown, Settings} from 'lucide-react';
import {Link} from 'react-router-dom';
import {PageHeader} from '../components/layout';
import {Avatar, Card} from '../components/ui';
import {useChessiumSettings, usePlayerProfile} from '../hooks';

export const SettingsPage: React.FC = () => {
  const {settings, updateSetting} = useChessiumSettings();
  const profile = usePlayerProfile();
  const {boardTheme, soundEnabled, confirmMove, showLegalMoves} = settings;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Настройки"
        description="Локальные предпочтения интерфейса и будущей шахматной доски."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Настройки'}]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-4 items-start">
        {/* Board & Interface Preferences */}
        <Card
          as="section"
          padding="lg"
          aria-label="Предпочтения игры"
          className="space-y-5"
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-text-muted" strokeWidth={1.75} />
            <h2 className="text-[15px] font-semibold text-text-primary">Доска и управление</h2>
          </div>

          <div>
            <div className="text-[12.5px] font-medium text-text-secondary mb-2">Оформление доски</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                aria-pressed={boardTheme === 'dark-graphite'}
                onClick={() => updateSetting('boardTheme', 'dark-graphite')}
                className={`p-3 rounded-subcard border text-left transition-colors cursor-pointer focus-ring ${
                  boardTheme === 'dark-graphite'
                    ? 'bg-accent-surface border-border-accent text-text-primary'
                    : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                }`}
              >
                <div className="text-[13px] font-semibold">Тёмная графитовая</div>
                <div className="text-[12px] text-text-muted mt-0.5">
                  Соответствует основной палитре Chessium
                </div>
              </button>

              <button
                type="button"
                aria-pressed={boardTheme === 'emerald-classic'}
                onClick={() => updateSetting('boardTheme', 'emerald-classic')}
                className={`p-3 rounded-subcard border text-left transition-colors cursor-pointer focus-ring ${
                  boardTheme === 'emerald-classic'
                    ? 'bg-accent-surface border-border-accent text-text-primary'
                    : 'bg-elevated border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                }`}
              >
                <div className="text-[13px] font-semibold">Классическая зелёная</div>
                <div className="text-[12px] text-text-muted mt-0.5">
                  Высококонтрастные турнирные клетки
                </div>
              </button>
            </div>
          </div>

          <div className="divide-y divide-border-divider border-t border-border-divider">
            {[
              {
                id: 'sound',
                label: 'Звуки ходов и часов',
                description: 'Звуковое сопровождение во время партии',
                value: soundEnabled,
                onToggle: () => updateSetting('soundEnabled', !soundEnabled),
              },
              {
                id: 'legal',
                label: 'Подсветка возможных ходов',
                description: 'Показывать допустимые поля при выборе фигуры',
                value: showLegalMoves,
                onToggle: () => updateSetting('showLegalMoves', !showLegalMoves),
              },
              {
                id: 'confirm',
                label: 'Подтверждение хода',
                description: 'Дополнительный клик перед отправкой хода',
                value: confirmMove,
                onToggle: () => updateSetting('confirmMove', !confirmMove),
              },
            ].map((item) => (
              <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[13.5px] font-medium text-text-primary">{item.label}</div>
                  <div className="text-[12px] text-text-muted">{item.description}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.value}
                  aria-label={item.label}
                  onClick={item.onToggle}
                  className={`w-10 h-[22px] rounded-full p-0.5 transition-colors cursor-pointer shrink-0 focus-ring touch-target ${
                    item.value ? 'bg-accent' : 'bg-[#2a2e38]'
                  }`}
                >
                  <span
                    className={`block w-[18px] h-[18px] rounded-full transition-transform ${
                      item.value ? 'translate-x-[18px] bg-[#0C0D10]' : 'translate-x-0 bg-white'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </Card>

        {/* Account & Premium Summary */}
        <Card
          as="section"
          padding="lg"
          aria-label="Аккаунт и Премиум"
          className="flex flex-col justify-between space-y-4"
        >
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-gold" strokeWidth={1.75} />
              <h2 className="text-[15px] font-semibold text-gold">Профиль и Премиум</h2>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 p-3 rounded-subcard bg-elevated border border-border-subtle">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={profile.avatarUrl}
                  name={profile.displayName || profile.username}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-text-primary truncate">
                    {profile.displayName}
                  </div>
                  <div className="text-[12px] text-text-muted truncate">
                    @{profile.username} · Локальный профиль
                  </div>
                </div>
              </div>
              <Link
                to="/profile"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline shrink-0 rounded-sm focus-ring"
              >
                <span>Профиль</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </Link>
            </div>

            <p className="mt-4 text-[12.5px] text-text-secondary leading-relaxed">
              Расширенный компьютерный анализ, безлимитные задачи и персональные отчёты станут
              доступны после подключения аккаунтов и серверной части.
            </p>
          </div>

          <div className="rounded-control bg-sidebar border border-border-divider px-3 py-2 text-[12px] text-text-muted">
            Настройки сохраняются локально в этом браузере.
          </div>
        </Card>
      </div>
    </div>
  );
};
