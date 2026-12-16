import React, {useState} from 'react';
import {
  Bell,
  BellRing,
  Contrast,
  Grid2x2,
  LogIn,
  LogOut,
  Mail,
  Moon,
  MoonStar,
  Pencil,
  Send,
  Settings,
  Smartphone,
  UserPlus,
  UserRoundX,
} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {BOARD_THEME_OPTIONS, BoardTheme} from '../chess';
import {
  BoardSizeOption,
  InterfaceThemeVariant,
  PIECE_SET_OPTIONS,
  PieceSetId,
} from '../chess/uiPreferences';
import {ChessPieceSetSvg} from '../components/chess/pieces/ChessPieceSetSvg';
import {PageHeader} from '../components/layout';
import {PWAInstallButton} from '../components/pwa';
import {Avatar, Badge, Button, Card, Select} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {
  useChessiumSettings,
  usePlayerProfile,
  usePushNotifications,
  useUiPreferences,
} from '../hooks';

interface ToggleSwitchRowProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleSwitchRow: React.FC<ToggleSwitchRowProps> = ({
  id,
  label,
  description,
  checked,
  onToggle,
}) => (
  <div className="py-3 flex items-center justify-between gap-4">
    <div className="min-w-0">
      <label htmlFor={id} className="block text-[13.5px] font-medium text-text-primary cursor-pointer">
        {label}
      </label>
      {description && <p className="text-[12px] text-text-muted mt-0.5">{description}</p>}
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="inline-flex items-center justify-center min-w-[44px] min-h-[28px] py-[2px] -my-[2px] rounded-full cursor-pointer shrink-0 focus-ring touch-target"
    >
      <span
        aria-hidden="true"
        className={`w-[42px] h-[22px] rounded-full p-0.5 transition-colors duration-150 block ${
          checked ? 'bg-accent' : 'bg-[#2a2e38]'
        }`}
      >
        <span
          className={`block w-[18px] h-[18px] rounded-full transition-transform duration-150 ${
            checked ? 'translate-x-[20px] bg-[#0C0D10]' : 'translate-x-0 bg-[#f1f3f5]'
          }`}
        />
      </span>
    </button>
  </div>
);

const APPEARANCE_MODES: Array<{
  id: InterfaceThemeVariant;
  label: string;
  selectLabel: string;
  Icon: React.FC<{className?: string; strokeWidth?: number}>;
}> = [
  {id: 'dark', label: 'Тёмная', selectLabel: 'Тёмная', Icon: Moon},
  {id: 'midnight', label: 'Глубокая', selectLabel: 'Глубокая угольная', Icon: MoonStar},
  {id: 'contrast', label: 'Контраст', selectLabel: 'Контрастная графитовая', Icon: Contrast},
];

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const {settings, syncError, updateSetting} = useChessiumSettings();
  const profile = usePlayerProfile();
  const {authStatus, user, isConfigured, signOut} = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const {uiPrefs, updateUiPref} = useUiPreferences();
  const push = usePushNotifications();

  const {boardTheme, soundEnabled, confirmMove, showLegalMoves} = settings;
  const isAuthenticated = authStatus === 'authenticated';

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
    <div className="space-y-3.5 sm:space-y-5">
      <PageHeader
        title="Настройки"
        description="Настройте свой аккаунт и предпочтения"
        icon={
          <span className="w-9 h-9 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent">
            <Settings className="w-5 h-5" strokeWidth={1.9} />
          </span>
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Настройки'}]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 items-stretch">
        {/* Card 1: Аккаунт */}
        <Card
          as="section"
          padding="lg"
          aria-label="Аккаунт"
          className="flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <h2 className="text-[16px] font-semibold text-text-primary">Аккаунт</h2>

            {isAuthenticated && profile ? (
              <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar
                      src={profile.avatarUrl}
                      name={profile.displayName || profile.username}
                      size="xl"
                      isOnline={true}
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold text-text-primary truncate">
                        {profile.displayName}
                      </div>
                      <div className="text-[13px] text-text-muted truncate">
                        @{profile.username}
                      </div>
                    </div>
                  </div>

                  <Badge variant="success" size="md">
                    Онлайн
                  </Badge>
                </div>

                <div className="flex items-center gap-2 text-[13px] text-text-secondary pt-1 border-t border-border-divider">
                  <Mail className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">
                    {user?.email ?? 'Аккаунт Chessium'}
                  </span>
                </div>

                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onClick={() => navigate('/profile')}
                  leftIcon={<Pencil className="w-3.5 h-3.5 text-text-secondary" strokeWidth={1.75} />}
                >
                  Редактировать профиль
                </Button>
              </div>
            ) : (
              <div className="rounded-subcard bg-sidebar border border-border-subtle p-4 space-y-2.5">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="w-11 h-11 rounded-full bg-elevated border border-border-subtle flex items-center justify-center text-text-muted shrink-0"
                  >
                    <UserRoundX className="w-5 h-5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-text-primary">
                      Профиль не создан
                    </div>
                    <div className="text-[12.5px] text-text-muted">
                      {authStatus === 'loading'
                        ? 'Проверка статуса аккаунта...'
                        : 'Вы зашли как гость без профиля'}
                    </div>
                  </div>
                </div>
                <p className="text-[12.5px] text-text-muted leading-relaxed pt-1 border-t border-border-divider">
                  Войдите или зарегистрируйтесь, чтобы создать профиль, сохранять рейтинг Elo и синхронизировать настройки.
                </p>
              </div>
            )}

            {signOutError && (
              <p
                role="alert"
                className="rounded-control bg-danger/10 border border-danger/30 px-3 py-2 text-[12px] text-[#f08b8b]"
              >
                {signOutError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-divider">
            {authStatus === 'loading' ? (
              <span className="text-[12.5px] text-text-muted">Загрузка статуса аккаунта...</span>
            ) : isAuthenticated ? (
              <>
                <span className="text-[12px] text-text-muted">
                  Настройки синхронизируются с аккаунтом
                </span>
                <Button
                  variant="danger"
                  size="sm"
                  loading={signingOut}
                  onClick={handleSignOut}
                  leftIcon={<LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />}
                >
                  Выйти
                </Button>
              </>
            ) : isConfigured ? (
              <div className="flex flex-wrap items-center gap-2 w-full">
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
            ) : (
              <span className="text-[12px] text-text-muted">
                Настройки сохраняются локально в этом браузере
              </span>
            )}
          </div>
        </Card>

        {/* Card 2: Внешний вид */}
        <Card
          as="section"
          padding="lg"
          aria-label="Внешний вид"
          className="flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <h2 className="text-[16px] font-semibold text-text-primary">Внешний вид</h2>

            <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Режим темы">
              {APPEARANCE_MODES.map(({id, label, Icon}) => {
                const active = uiPrefs.interfaceTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updateUiPref('interfaceTheme', id)}
                    className={`h-[56px] rounded-subcard border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer focus-ring ${
                      active
                        ? 'bg-accent-surface border-border-accent text-accent-text'
                        : 'bg-sidebar border-border-subtle text-text-muted hover:text-text-primary hover:border-border-strong'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                    <span className="text-[11.5px] font-medium whitespace-nowrap">{label}</span>
                  </button>
                );
              })}
            </div>

            <Select
              label="Тема интерфейса"
              size="lg"
              value={uiPrefs.interfaceTheme}
              onChange={(e) =>
                updateUiPref('interfaceTheme', e.target.value as InterfaceThemeVariant)
              }
              className="bg-sidebar"
            >
              {APPEARANCE_MODES.map((mode) => (
                <option key={mode.id} value={mode.id}>
                  {mode.selectLabel}
                </option>
              ))}
            </Select>
          </div>

          <p className="text-[12px] text-text-muted pt-2 border-t border-border-divider">
            Палитра оптимизирована для длительных партий и анализа позиций без нагрузки на зрение.
          </p>
        </Card>

        {/* Card 3: Доска */}
        <Card
          as="section"
          padding="lg"
          aria-label="Доска"
          className="space-y-4"
        >
          <div className="flex items-center gap-2">
            <Grid2x2 className="w-4 h-4 text-text-secondary" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-[16px] font-semibold text-text-primary">Доска</h2>
          </div>

          <div className="space-y-2">
            <span className="block text-[12.5px] font-medium text-text-secondary">
              Стиль доски
            </span>
            <div
              role="radiogroup"
              aria-label="Стиль доски"
              className="grid grid-cols-2 sm:grid-cols-5 gap-2"
            >
              {BOARD_THEME_OPTIONS.map((themeOption) => {
                const active = boardTheme === themeOption.id;
                const miniLightClass =
                  themeOption.id === 'emerald-classic'
                    ? 'bg-[#f0ecd2]'
                    : themeOption.id === 'classic-brown'
                      ? 'bg-[#f0d9b5]'
                      : themeOption.id === 'walnut-wood'
                        ? 'bg-[#e8cfa6]'
                        : themeOption.id === 'ocean-blue'
                          ? 'bg-[#dee3e6]'
                          : 'bg-[#9ba3b0]';
                const miniDarkClass =
                  themeOption.id === 'emerald-classic'
                    ? 'bg-[#749e52]'
                    : themeOption.id === 'classic-brown'
                      ? 'bg-[#b58863]'
                      : themeOption.id === 'walnut-wood'
                        ? 'bg-[#8d5b34]'
                        : themeOption.id === 'ocean-blue'
                          ? 'bg-[#5a7ea3]'
                          : 'bg-[#4f5665]';

                return (
                  <button
                    key={themeOption.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updateSetting('boardTheme', themeOption.id as BoardTheme)}
                    className={`p-2 rounded-subcard border flex flex-col items-center gap-1.5 transition-colors cursor-pointer focus-ring ${
                      active
                        ? 'bg-accent-surface border-border-accent text-accent-text'
                        : 'bg-sidebar border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-11 h-11 rounded-[5px] overflow-hidden grid grid-cols-4 grid-rows-4 border border-black/30 shadow-xs shrink-0"
                    >
                      {Array.from({length: 16}, (_, idx) => {
                        const row = Math.floor(idx / 4);
                        const col = idx % 4;
                        const isLight = (row + col) % 2 === 0;
                        return (
                          <span
                            key={idx}
                            className={isLight ? miniLightClass : miniDarkClass}
                          />
                        );
                      })}
                    </span>
                    <span className="text-[11.5px] font-medium truncate max-w-full">
                      {themeOption.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[12.5px] font-medium text-text-secondary">
              Набор фигур
            </span>
            <div
              role="radiogroup"
              aria-label="Набор фигур"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              {PIECE_SET_OPTIONS.map((pieceOption) => {
                const active = uiPrefs.pieceSet === pieceOption.id;
                const previewLight =
                  boardTheme === 'emerald-classic'
                    ? 'bg-[#f0ecd2]'
                    : boardTheme === 'classic-brown'
                      ? 'bg-[#f0d9b5]'
                      : boardTheme === 'walnut-wood'
                        ? 'bg-[#e8cfa6]'
                        : boardTheme === 'ocean-blue'
                          ? 'bg-[#dee3e6]'
                          : 'bg-[#9ba3b0]';
                const previewDark =
                  boardTheme === 'emerald-classic'
                    ? 'bg-[#749e52]'
                    : boardTheme === 'classic-brown'
                      ? 'bg-[#b58863]'
                      : boardTheme === 'walnut-wood'
                        ? 'bg-[#8d5b34]'
                        : boardTheme === 'ocean-blue'
                          ? 'bg-[#5a7ea3]'
                          : 'bg-[#4f5665]';

                return (
                  <button
                    key={pieceOption.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updateUiPref('pieceSet', pieceOption.id as PieceSetId)}
                    className={`p-2.5 rounded-subcard border flex sm:flex-col items-center sm:items-center gap-2.5 sm:gap-1.5 text-left sm:text-center transition-colors cursor-pointer focus-ring ${
                      active
                        ? 'bg-accent-surface border-border-accent text-accent-text'
                        : 'bg-sidebar border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-12 h-12 rounded-[6px] overflow-hidden grid grid-cols-2 grid-rows-2 border border-black/30 shadow-xs shrink-0"
                    >
                      <span className={`${previewLight} flex items-center justify-center p-0.5`}>
                        <ChessPieceSetSvg
                          color="w"
                          type="k"
                          pieceSet={pieceOption.id}
                          className="w-full h-full"
                        />
                      </span>
                      <span className={`${previewDark} flex items-center justify-center p-0.5`}>
                        <ChessPieceSetSvg
                          color="b"
                          type="n"
                          pieceSet={pieceOption.id}
                          className="w-full h-full"
                        />
                      </span>
                      <span className={`${previewDark} flex items-center justify-center p-0.5`}>
                        <ChessPieceSetSvg
                          color="b"
                          type="p"
                          pieceSet={pieceOption.id}
                          className="w-full h-full"
                        />
                      </span>
                      <span className={`${previewLight} flex items-center justify-center p-0.5`}>
                        <ChessPieceSetSvg
                          color="w"
                          type="q"
                          pieceSet={pieceOption.id}
                          className="w-full h-full"
                        />
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[12px] font-semibold leading-tight">
                        {pieceOption.label}
                      </span>
                      <span className="block text-[11px] text-text-muted mt-0.5 leading-tight">
                        {pieceOption.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <Select
            label="Размер доски"
            size="md"
            value={uiPrefs.boardSize}
            onChange={(e) => updateUiPref('boardSize', e.target.value as BoardSizeOption)}
            className="bg-sidebar"
          >
            <option value="compact">Компактный</option>
            <option value="standard">Стандартный</option>
            <option value="large">Крупный</option>
          </Select>

          <div className="divide-y divide-border-divider border-t border-border-divider">
            <ToggleSwitchRow
              id="toggle-coordinates"
              label="Показывать координаты"
              checked={uiPrefs.showCoordinates}
              onToggle={() => updateUiPref('showCoordinates', !uiPrefs.showCoordinates)}
            />
            <ToggleSwitchRow
              id="toggle-legal-moves"
              label="Подсветка возможных ходов"
              checked={showLegalMoves}
              onToggle={() => updateSetting('showLegalMoves', !showLegalMoves)}
            />
            <ToggleSwitchRow
              id="toggle-confirm-move"
              label="Подтверждение хода"
              checked={confirmMove}
              onToggle={() => updateSetting('confirmMove', !confirmMove)}
            />
          </div>
        </Card>

        {/* Card 4: Уведомления */}
        <Card
          as="section"
          padding="lg"
          aria-label="Уведомления"
          className="flex flex-col justify-between gap-3.5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-text-secondary" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-[16px] font-semibold text-text-primary">Уведомления</h2>
              </div>
              <span className="text-[12px] text-text-muted whitespace-nowrap">
                {push.status === 'enabled'
                  ? 'Push активны'
                  : push.status === 'denied'
                    ? 'Заблокированы'
                    : push.status === 'ios-install-required'
                      ? 'Нужен PWA на iOS'
                      : push.status === 'unsupported'
                        ? 'Не поддерживаются'
                        : push.status === 'loading'
                          ? 'Проверка…'
                          : 'Не подключены'}
              </span>
            </div>

            {/* Browser / Device Push Control */}
            <div className="rounded-subcard bg-sidebar border border-border-subtle p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-control bg-accent-surface border border-border-accent flex items-center justify-center text-accent-text shrink-0">
                  <BellRing className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-text-primary">
                    Push-уведомления на устройстве
                  </div>
                  <p className="text-[12px] text-text-muted leading-relaxed mt-0.5">
                    {push.status === 'enabled'
                      ? 'Вы получаете уведомления о новостях DevTeam, ходе соперников и событиях даже при свёрнутом приложении.'
                      : push.status === 'denied'
                        ? 'Разрешение заблокировано. Включите показ уведомлений для этого сайта в настройках браузера.'
                        : push.status === 'ios-install-required'
                          ? 'На iPhone и iPad добавьте Chessium на экран «Домой» через меню «Поделиться», чтобы получать push-уведомления.'
                          : push.status === 'unsupported'
                            ? 'Этот браузер не поддерживает Web Push-уведомления.'
                            : 'Подключите push-уведомления, чтобы не пропускать обновления DevTeam и приглашения в партии.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {push.status === 'enabled' ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={push.busy}
                      onClick={() => void push.sendTest()}
                      leftIcon={<Send className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.85} />}
                      className="min-h-[40px]"
                    >
                      Проверить пуш
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={push.busy}
                      onClick={() => void push.disable()}
                      className="min-h-[40px]"
                    >
                      Отключить
                    </Button>
                  </>
                ) : push.status === 'disabled' ? (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={push.busy}
                    onClick={() => void push.enable()}
                    leftIcon={<BellRing className="w-3.5 h-3.5" strokeWidth={2} />}
                    className="min-h-[40px]"
                  >
                    Включить пуш-уведомления
                  </Button>
                ) : null}
              </div>

              {push.feedback && (
                <p
                  role="status"
                  className="text-[12px] text-success-text leading-snug"
                >
                  {push.feedback}
                </p>
              )}

              {push.error && (
                <p
                  role="alert"
                  className="text-[12px] text-[#f08b8b] leading-snug"
                >
                  {push.error}
                </p>
              )}
            </div>

            <div className="divide-y divide-border-divider">
              <ToggleSwitchRow
                id="toggle-notify-updates"
                label="Новости и обновления DevTeam"
                checked={uiPrefs.notifyUpdates}
                onToggle={() => updateUiPref('notifyUpdates', !uiPrefs.notifyUpdates)}
              />
              <ToggleSwitchRow
                id="toggle-notify-games"
                label="Уведомления о партиях"
                checked={uiPrefs.notifyGames}
                onToggle={() => updateUiPref('notifyGames', !uiPrefs.notifyGames)}
              />
              <ToggleSwitchRow
                id="toggle-notify-puzzles"
                label="Уведомления о задачах"
                checked={uiPrefs.notifyPuzzles}
                onToggle={() => updateUiPref('notifyPuzzles', !uiPrefs.notifyPuzzles)}
              />
              <ToggleSwitchRow
                id="toggle-notify-tournaments"
                label="Уведомления о турнирах"
                checked={uiPrefs.notifyTournaments}
                onToggle={() => updateUiPref('notifyTournaments', !uiPrefs.notifyTournaments)}
              />
              <ToggleSwitchRow
                id="toggle-sound-effects"
                label="Звуки ходов и часов"
                checked={soundEnabled}
                onToggle={() => updateSetting('soundEnabled', !soundEnabled)}
              />
            </div>
          </div>

          {syncError && (
            <div
              role="status"
              className="rounded-control bg-warning/10 border border-warning/30 px-3 py-2 text-[12px] text-warning"
            >
              Не удалось синхронизировать настройки с облаком — изменения сохранены локально.
            </div>
          )}
        </Card>

        {/* Card 5: Приложение */}
        <Card
          as="section"
          padding="lg"
          aria-label="Приложение"
          className="lg:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span
              aria-hidden="true"
              className="w-10 h-10 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent-text shrink-0"
            >
              <Smartphone className="w-5 h-5" strokeWidth={1.85} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-text-primary">
                Приложение Chessium
              </h2>
              <p className="text-[12.5px] text-text-muted mt-0.5 leading-relaxed">
                Установите Chessium на главный экран для быстрого запуска, полноэкранного режима и базовой работы без сети.
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <PWAInstallButton variant="card" />
          </div>
        </Card>
      </div>
    </div>
  );
};
