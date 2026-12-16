import React, {useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  ExternalLink,
  Gamepad2,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {Avatar, Badge, Button, Card, EmptyState, Input, Select} from '../ui';
import {
  AdminUserPresenceRecord,
  LiveWsUserPresence,
  PresenceFilterId,
  filterMergedPresenceUsers,
  mergeUsersWithLivePresence,
} from '../../utils/presenceHelpers';

interface UsersPresenceCrmTabProps {
  users: AdminUserPresenceRecord[];
  liveWsUsers: LiveWsUserPresence[];
  totalUsersCount: number;
  isCloudEnabled: boolean;
  isLoading: boolean;
  missingPresenceRpc: boolean;
  presenceError: string | null;
  liveWsError: string | null;
  lastRefreshedAt: number | null;
  currentAdminUserId?: string | null;
  onRefresh: () => Promise<void>;
}

export const UsersPresenceCrmTab: React.FC<UsersPresenceCrmTabProps> = ({
  users,
  liveWsUsers,
  totalUsersCount,
  isCloudEnabled,
  isLoading,
  missingPresenceRpc,
  presenceError,
  liveWsError,
  lastRefreshedAt,
  currentAdminUserId,
  onRefresh,
}) => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<PresenceFilterId>('all');

  const nowMs = lastRefreshedAt ?? Date.now();

  const mergedUsers = useMemo(
    () => mergeUsersWithLivePresence(users, liveWsUsers, nowMs),
    [users, liveWsUsers, nowMs]
  );

  const filteredUsers = useMemo(
    () => filterMergedPresenceUsers(mergedUsers, searchQuery, statusFilter),
    [mergedUsers, searchQuery, statusFilter]
  );

  const onlineNowCount = useMemo(
    () => mergedUsers.filter((u) => u.isOnline).length,
    [mergedUsers]
  );

  const inPlayServerCount = useMemo(
    () => mergedUsers.filter((u) => Boolean(u.liveWs)).length,
    [mergedUsers]
  );

  const active24hCount = useMemo(
    () => mergedUsers.filter((u) => u.isRecentlyActive24h).length,
    [mergedUsers]
  );

  const effectiveTotalCount = Math.max(totalUsersCount, mergedUsers.length);

  const refreshedTimeLabel = useMemo(() => {
    if (!lastRefreshedAt) return null;
    try {
      return new Intl.DateTimeFormat('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(lastRefreshedAt));
    } catch {
      return null;
    }
  }, [lastRefreshedAt]);

  return (
    <div className="space-y-4">
      {!isCloudEnabled && (
        <Card padding="md" className="border-warning/30 bg-warning/5">
          <div className="flex items-start gap-2.5 text-[12.5px] text-text-secondary">
            <AlertTriangle
              className="w-4 h-4 text-warning shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-medium text-text-primary">
                Локальный режим без облачной базы аккаунтов
              </p>
              <p className="text-text-muted">
                Полный список зарегистрированных пользователей и история последних визитов загружаются из Supabase. Сейчас отображаются только активные подключения к игровому серверу (если они есть).
              </p>
            </div>
          </div>
        </Card>
      )}

      {isCloudEnabled && missingPresenceRpc && (
        <Card padding="md" className="border-warning/30 bg-warning/5">
          <div className="flex items-start gap-2.5 text-[12.5px] text-text-secondary">
            <AlertTriangle
              className="w-4 h-4 text-warning shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-medium text-text-primary">
                Требуется применить SQL-миграцию мониторинга онлайна
              </p>
              <p className="text-text-muted">
                Выполните файл{' '}
                <code className="px-1.5 py-0.5 rounded bg-sidebar border border-border-subtle text-text-primary font-mono text-[11.5px]">
                  supabase/migrations/202612160002_admin_users_presence.sql
                </code>{' '}
                в Supabase SQL Editor, чтобы администратор видел список всех игроков и время их последнего визита.
              </p>
            </div>
          </div>
        </Card>
      )}

      {presenceError && !missingPresenceRpc && (
        <Card padding="sm" className="border-danger/30 bg-danger/10">
          <p className="text-[12.5px] text-[#f08b8b]">{presenceError}</p>
        </Card>
      )}

      {liveWsError && isCloudEnabled && (
        <Card padding="sm" className="border-warning/30 bg-warning/5">
          <p className="text-[12px] text-text-muted">
            Статус живых партий (/ws) временно недоступен: {liveWsError}
          </p>
        </Card>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-[12px] text-text-muted">
            <span>Сейчас в сети</span>
            <Activity className="w-4 h-4 text-accent-text" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="text-[22px] font-bold text-text-primary tabular-nums">{onlineNowCount}</p>
          <p className="text-[11px] text-text-muted">Активны в последние 3 мин</p>
        </Card>

        <Card padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-[12px] text-text-muted">
            <span>На игровом сервере</span>
            <Gamepad2 className="w-4 h-4 text-success-text" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="text-[22px] font-bold text-text-primary tabular-nums">{inPlayServerCount}</p>
          <p className="text-[11px] text-text-muted">В лобби, поиске или партии</p>
        </Card>

        <Card padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-[12px] text-text-muted">
            <span>За последние 24 часа</span>
            <Clock className="w-4 h-4 text-text-secondary" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="text-[22px] font-bold text-text-primary tabular-nums">{active24hCount}</p>
          <p className="text-[11px] text-text-muted">Заходили за сутки</p>
        </Card>

        <Card padding="md" className="space-y-1">
          <div className="flex items-center justify-between text-[12px] text-text-muted">
            <span>Всего аккаунтов</span>
            <Users className="w-4 h-4 text-text-secondary" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="text-[22px] font-bold text-text-primary tabular-nums">
            {effectiveTotalCount}
          </p>
          <p className="text-[11px] text-text-muted">Зарегистрировано в клубе</p>
        </Card>
      </div>

      {/* Main Directory & Filters */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-text-primary">
              Онлайн и активность игроков ({filteredUsers.length})
            </h2>
            <p className="text-[12px] text-text-muted">
              Автообновление каждые 20 сек
              {refreshedTimeLabel ? ` · обновлено в ${refreshedTimeLabel}` : ''}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Поиск игроков по имени или нику"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Имя или @username..."
              size="sm"
            />
            <Select
              aria-label="Фильтр по активности"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PresenceFilterId)}
              size="sm"
            >
              <option value="all">Все игроки</option>
              <option value="online">Сейчас в сети</option>
              <option value="recent_24h">За последние 24ч</option>
              <option value="offline">Не в сети</option>
            </Select>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              }
              disabled={isLoading}
              onClick={() => void onRefresh()}
            >
              Обновить
            </Button>
          </div>
        </div>

        {isLoading && mergedUsers.length === 0 ? (
          <p className="text-[13px] text-text-muted">Загрузка списка игроков...</p>
        ) : filteredUsers.length === 0 ? (
          <EmptyState
            compact
            icon={<Users className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title={
              mergedUsers.length === 0
                ? 'Пользователи пока не найдены'
                : 'По выбранному фильтру никого нет'
            }
            description={
              mergedUsers.length === 0
                ? 'Когда игроки авторизуются на сайте или зайдут в раздел «Играть», они сразу появятся в этом списке.'
                : 'Попробуйте сбросить поиск или выбрать фильтр «Все игроки».'
            }
          />
        ) : (
          <div className="overflow-x-auto border border-border-subtle rounded-subcard">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="bg-sidebar border-b border-border-subtle text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                  <th scope="col" className="py-2.5 px-3">Игрок</th>
                  <th scope="col" className="py-2.5 px-3">Статус</th>
                  <th scope="col" className="py-2.5 px-3">Последний раз в сети</th>
                  <th scope="col" className="py-2.5 px-3">Регистрация</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Профиль</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[13px]">
                {filteredUsers.map((item) => {
                  const isSelf = Boolean(currentAdminUserId && item.id === currentAdminUserId);
                  return (
                    <tr key={item.id} className="bg-sidebar/30 hover:bg-sidebar/60">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={item.avatarUrl}
                            name={item.displayName}
                            size="md"
                            isOnline={item.isOnline}
                            decorative
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/player/${encodeURIComponent(item.username)}`)
                                }
                                className="font-medium text-text-primary hover:text-accent-text truncate text-left cursor-pointer"
                              >
                                {item.displayName}
                              </button>
                              {isSelf && <Badge variant="info">Вы</Badge>}
                              {item.role === 'admin' && (
                                <Badge
                                  variant="premium"
                                  icon={<Shield className="w-3 h-3" strokeWidth={1.75} />}
                                >
                                  Админ
                                </Badge>
                              )}
                            </div>
                            <p className="text-[11.5px] text-text-muted truncate">
                              @{item.username}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        {item.isOnline ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Badge variant="success">
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse"
                                />
                                <span>{item.activityLabel}</span>
                              </span>
                            </Badge>
                          </div>
                        ) : (
                          <Badge variant="default">Не в сети</Badge>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <p
                          className={`text-[12.5px] font-medium ${
                            item.isOnline ? 'text-accent-text' : 'text-text-primary'
                          }`}
                        >
                          {item.lastSeenRelative}
                        </p>
                        <p className="text-[11px] text-text-muted tabular-nums">
                          {item.lastSeenExact}
                        </p>
                      </td>

                      <td className="py-2.5 px-3 text-[12px] text-text-secondary tabular-nums">
                        {item.createdAtFormatted}
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          rightIcon={
                            <ExternalLink
                              className="w-3.5 h-3.5"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          }
                          onClick={() =>
                            navigate(`/player/${encodeURIComponent(item.username)}`)
                          }
                        >
                          Открыть
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
