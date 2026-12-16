export type LiveWsActivity = 'in_game' | 'waiting_room' | 'searching' | 'online';

export interface LiveWsUserPresence {
  userId: string;
  username: string;
  avatarUrl?: string;
  activity: LiveWsActivity;
  timeControl?: string;
  roomId?: string;
  connectionsCount: number;
}

export interface AdminUserPresenceRecord {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: 'user' | 'admin';
  lastSeenAt: string | null;
  createdAt: string;
}

export type PresenceFilterId = 'all' | 'online' | 'recent_24h' | 'offline';

export interface MergedAdminUserPresence extends AdminUserPresenceRecord {
  isOnline: boolean;
  isRecentlyActive24h: boolean;
  liveWs: LiveWsUserPresence | null;
  activityLabel: string;
  lastSeenRelative: string;
  lastSeenExact: string;
  createdAtFormatted: string;
  lastSeenMs: number | null;
}

export const ONLINE_PRESENCE_THRESHOLD_MS = 3 * 60 * 1000;
export const RECENT_24H_THRESHOLD_MS = 24 * 60 * 60 * 1000;

export function parseTimestampMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

export function isUserOnlineByLastSeen(
  lastSeenAt: string | null | undefined,
  nowMs: number = Date.now(),
  thresholdMs: number = ONLINE_PRESENCE_THRESHOLD_MS
): boolean {
  const seenMs = parseTimestampMs(lastSeenAt);
  if (seenMs === null) return false;
  return nowMs - seenMs <= thresholdMs;
}

function pluralizeRu(value: number, one: string, few: string, many: string): string {
  const abs = Math.abs(value) % 100;
  const lastDigit = abs % 10;
  if (abs > 10 && abs < 20) return `${value} ${many}`;
  if (lastDigit > 1 && lastDigit < 5) return `${value} ${few}`;
  if (lastDigit === 1) return `${value} ${one}`;
  return `${value} ${many}`;
}

export function formatRelativeLastSeen(
  lastSeenAt: string | null | undefined,
  nowMs: number = Date.now(),
  isOnlineOverride: boolean = false
): string {
  if (isOnlineOverride) {
    return 'Сейчас в сети';
  }
  const seenMs = parseTimestampMs(lastSeenAt);
  if (seenMs === null) {
    return 'Нет данных об активности';
  }

  const diffMs = Math.max(0, nowMs - seenMs);
  if (diffMs <= ONLINE_PRESENCE_THRESHOLD_MS) {
    return 'Сейчас в сети';
  }

  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) {
    return `${pluralizeRu(Math.max(1, diffMinutes), 'минуту', 'минуты', 'минут')} назад`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${pluralizeRu(diffHours, 'час', 'часа', 'часов')} назад`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return `${pluralizeRu(diffDays, 'день', 'дня', 'дней')} назад`;
  }

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) {
    return `${pluralizeRu(diffMonths, 'месяц', 'месяца', 'месяцев')} назад`;
  }

  const diffYears = Math.floor(diffDays / 365);
  return `${pluralizeRu(Math.max(1, diffYears), 'год', 'года', 'лет')} назад`;
}

export function formatExactDateTime(iso: string | null | undefined): string {
  const ms = parseTimestampMs(iso);
  if (ms === null) return '—';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

export function formatLiveWsActivityLabel(live: LiveWsUserPresence): string {
  const suffix = live.timeControl ? ` (${live.timeControl})` : '';
  switch (live.activity) {
    case 'in_game':
      return live.timeControl
        ? `Играет партию${suffix}`
        : 'На странице игры';
    case 'waiting_room':
      return `Ждёт соперника${suffix}`;
    case 'searching':
      return `Ищет партию${suffix}`;
    default:
      return live.roomId === 'realtime-site' ? 'В сети на сайте' : 'На сервере игры';
  }
}

export function mergeLivePresenceSources(
  wsUsers: LiveWsUserPresence[],
  realtimeUsers: LiveWsUserPresence[]
): LiveWsUserPresence[] {
  const priority: Record<LiveWsActivity, number> = {
    in_game: 3,
    waiting_room: 2,
    searching: 1,
    online: 0,
  };
  const byUserId = new Map<string, LiveWsUserPresence>();

  for (const item of realtimeUsers) {
    if (!item.userId) continue;
    byUserId.set(item.userId, item);
  }

  for (const item of wsUsers) {
    if (!item.userId) continue;
    const existing = byUserId.get(item.userId);
    if (!existing) {
      byUserId.set(item.userId, item);
      continue;
    }

    const useWs =
      priority[item.activity] >= priority[existing.activity] ||
      Boolean(item.timeControl);
    if (useWs) {
      byUserId.set(item.userId, {
        ...existing,
        ...item,
        avatarUrl: item.avatarUrl || existing.avatarUrl,
        connectionsCount: Math.max(item.connectionsCount, existing.connectionsCount),
      });
    }
  }

  return Array.from(byUserId.values());
}

export function mergeUsersWithLivePresence(
  users: AdminUserPresenceRecord[],
  liveWsUsers: LiveWsUserPresence[],
  nowMs: number = Date.now()
): MergedAdminUserPresence[] {
  const liveById = new Map<string, LiveWsUserPresence>();
  for (const item of liveWsUsers) {
    if (!item.userId) continue;
    liveById.set(item.userId, item);
  }

  const mergedById = new Map<string, MergedAdminUserPresence>();

  for (const user of users) {
    const liveWs = liveById.get(user.id) ?? null;
    const seenMs = parseTimestampMs(user.lastSeenAt);
    const isOnline = Boolean(liveWs) || isUserOnlineByLastSeen(user.lastSeenAt, nowMs);
    const isRecentlyActive24h =
      isOnline || (seenMs !== null && nowMs - seenMs <= RECENT_24H_THRESHOLD_MS);

    mergedById.set(user.id, {
      ...user,
      isOnline,
      isRecentlyActive24h,
      liveWs,
      activityLabel: liveWs
        ? formatLiveWsActivityLabel(liveWs)
        : isOnline
          ? 'В сети на сайте'
          : 'Не в сети',
      lastSeenRelative: formatRelativeLastSeen(user.lastSeenAt, nowMs, Boolean(liveWs)),
      lastSeenExact: liveWs ? 'Прямо сейчас' : formatExactDateTime(user.lastSeenAt),
      createdAtFormatted: formatExactDateTime(user.createdAt),
      lastSeenMs: liveWs ? nowMs : seenMs,
    });
  }

  // Include any live WS user that may not yet be in the DB page (e.g. beyond limit or local mode)
  for (const live of liveWsUsers) {
    if (!live.userId || mergedById.has(live.userId)) continue;
    mergedById.set(live.userId, {
      id: live.userId,
      username: live.username,
      displayName: live.username,
      avatarUrl: live.avatarUrl ?? null,
      role: 'user',
      lastSeenAt: new Date(nowMs).toISOString(),
      createdAt: new Date(nowMs).toISOString(),
      isOnline: true,
      isRecentlyActive24h: true,
      liveWs: live,
      activityLabel: formatLiveWsActivityLabel(live),
      lastSeenRelative: 'Сейчас в сети',
      lastSeenExact: 'Прямо сейчас',
      createdAtFormatted: '—',
      lastSeenMs: nowMs,
    });
  }

  return Array.from(mergedById.values()).sort((a, b) => {
    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
    const aLivePriority = a.liveWs ? 1 : 0;
    const bLivePriority = b.liveWs ? 1 : 0;
    if (aLivePriority !== bLivePriority) return bLivePriority - aLivePriority;
    const aMs = a.lastSeenMs ?? 0;
    const bMs = b.lastSeenMs ?? 0;
    if (aMs !== bMs) return bMs - aMs;
    return a.displayName.localeCompare(b.displayName, 'ru');
  });
}

export function filterMergedPresenceUsers(
  users: MergedAdminUserPresence[],
  search: string,
  filter: PresenceFilterId
): MergedAdminUserPresence[] {
  const q = search.trim().toLowerCase().replace(/^@/, '');
  return users.filter((u) => {
    if (filter === 'online' && !u.isOnline) return false;
    if (filter === 'recent_24h' && !u.isRecentlyActive24h) return false;
    if (filter === 'offline' && u.isOnline) return false;
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.activityLabel.toLowerCase().includes(q)
    );
  });
}
