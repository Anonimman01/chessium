import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  CloudUpload,
  Crown,
  LogIn,
  LogOut,
  Settings,
  UserPlus,
} from 'lucide-react';
import {Link, useNavigate} from 'react-router-dom';
import {PageHeader} from '../components/layout';
import {LocalMigrationDialog} from '../components/profile';
import {Avatar, Button, Card} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {useChessiumSettings, usePlayerProfile} from '../hooks';
import {shouldPromptLocalMigration} from '../lib/supabase/migrationService';

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const {settings, syncError, updateSetting} = useChessiumSettings();
  const profile = usePlayerProfile();
  const {authStatus, user, profile: cloudProfileRow, isConfigured, signOut} =
    useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [migrationOpen, setMigrationOpen] = useState(false);
  const [migrationTick, setMigrationTick] = useState(0);
  const {boardTheme, soundEnabled, confirmMove, showLegalMoves} = settings;

  const isAuthenticated = authStatus === 'authenticated';

  const migrationCheck = useMemo(() => {
    if (!isAuthenticated || !cloudProfileRow) return null;
    void migrationTick;
    return shouldPromptLocalMigration(cloudProfileRow.id);
  }, [isAuthenticated, cloudProfileRow, migrationTick]);

  const handleSignOut = async () => {
    setSignOutError(null);
    setSigningOut(true);
    const result = await signOut();
    setSigningOut(false);
    if (!result.ok) {
      setSignOutError(result.error ?? 'Не удалось выйти из аккаунта.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Настройки"
        description="Локальные предпочтения интерфейса, шахматной доски и параметры аккаунта."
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
            <Settings className="w-4 h-4 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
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
                  className="inline-flex items-center justify-center min-w-[40px] min-h-[26px] py-[2px] -my-[2px] rounded-full cursor-pointer shrink-0 focus-ring touch-target"
                >
                  <span
                    aria-hidden="true"
                    className={`w-10 h-[22px] rounded-full p-0.5 transition-colors block ${
                      item.value ? 'bg-accent' : 'bg-[#2a2e38]'
                    }`}
                  >
                    <span
                      className={`block w-[18px] h-[18px] rounded-full transition-transform ${
                        item.value ? 'translate-x-[18px] bg-[#0C0D10]' : 'translate-x-0 bg-white'
                      }`}
                    />
                  </span>
                </button>
              </div>
            ))}
          </div>
        </Card>

        {/* Account & Session Summary */}
        <Card
          as="section"
          padding="lg"
          aria-label="Аккаунт и сессия"
          className="flex flex-col justify-between space-y-4"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-gold" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-[15px] font-semibold text-gold">Аккаунт Chessium</h2>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-subcard bg-elevated border border-border-subtle">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={profile.avatarUrl}
                  name={profile.displayName || profile.username}
                  size="md"
                  isOnline={isAuthenticated}
                />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-text-primary truncate">
                    {profile.displayName}
                  </div>
                  <div className="text-[12px] text-text-muted truncate">
                    @{profile.username} ·{' '}
                    {authStatus === 'loading'
                      ? 'Проверка сессии...'
                      : isAuthenticated
                      ? 'Аккаунт подключён'
                      : 'Локальный профиль'}
                  </div>
                  {isAuthenticated && user?.email && (
                    <div className="text-[11.5px] text-text-muted truncate">
                      {user.email}
                    </div>
                  )}
                </div>
              </div>
              <Link
                to="/profile"
                className="touch-target min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline shrink-0 rounded-sm focus-ring"
              >
                <span>Профиль</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            {signOutError && (
              <p
                role="alert"
                className="rounded-control bg-danger/10 border border-danger/30 px-3 py-2 text-[12px] text-[#f08b8b]"
              >
                {signOutError}
              </p>
            )}

            {isAuthenticated && cloudProfileRow && migrationCheck?.shouldPrompt && (
              <div className="rounded-subcard bg-accent-surface/35 border border-border-accent/60 p-3 space-y-2">
                <div className="text-[12.5px] font-medium text-text-primary">
                  Обнаружены локальные данные браузера
                </div>
                <p className="text-[12px] text-text-secondary">
                  Вы можете перенести настройки, анализы и статистику задач в свой аккаунт.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setMigrationOpen(true)}
                  leftIcon={<CloudUpload className="w-3.5 h-3.5" strokeWidth={1.75} />}
                >
                  {migrationCheck.accountStatus === 'failed'
                    ? 'Повторить перенос'
                    : 'Перенести в облако'}
                </Button>
              </div>
            )}

            {authStatus === 'loading' ? (
              <div className="text-[12.5px] text-text-muted">
                Загрузка состояния авторизации...
              </div>
            ) : isAuthenticated ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  loading={signingOut}
                  onClick={handleSignOut}
                  leftIcon={<LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />}
                >
                  Выйти из аккаунта
                </Button>
              </div>
            ) : isConfigured ? (
              <div className="space-y-3">
                <p className="text-[12.5px] text-text-secondary leading-relaxed">
                  Войдите или создайте аккаунт Chessium для сохранения профиля в базе данных. Игра, задачи и анализ доступны и без входа.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate('/login')}
                    leftIcon={<LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  >
                    Войти
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate('/register')}
                    leftIcon={<UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  >
                    Регистрация
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-[12.5px] text-text-secondary leading-relaxed">
                Серверная авторизация не настроена в этом окружении. Приложение работает в локальном режиме.
              </p>
            )}
          </div>

          {syncError && (
            <div
              role="status"
              className="rounded-control bg-warning/10 border border-warning/30 px-3 py-2 text-[12px] text-warning"
            >
              Не удалось синхронизировать настройки с облаком — изменения сохранены локально и отправятся при восстановлении связи.
            </div>
          )}

          <div className="rounded-control bg-sidebar border border-border-divider px-3 py-2 text-[12px] text-text-muted">
            {isAuthenticated
              ? 'Настройки доски синхронизируются с аккаунтом и сохраняются локально.'
              : 'Настройки доски сохраняются локально в этом браузере.'}
          </div>
        </Card>
      </div>

      {isAuthenticated && cloudProfileRow && (
        <LocalMigrationDialog
          open={migrationOpen}
          userId={cloudProfileRow.id}
          cloudProfile={cloudProfileRow}
          onClose={() => setMigrationOpen(false)}
          onCompleted={() => setMigrationTick((t) => t + 1)}
          onDismissed={() => setMigrationTick((t) => t + 1)}
        />
      )}
    </div>
  );
};
