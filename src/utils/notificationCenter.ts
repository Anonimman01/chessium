import type {Tournament} from '../chess';

export type ChessiumNotificationKind =
  | 'challenge'
  | 'tournament_match'
  | 'tournament_result'
  | 'system';

export interface GameChallengePayload {
  id: string;
  roomId: string;
  challengerId: string;
  challengerName: string;
  challengerAvatarUrl?: string;
  timeLabel: string;
  createdAt: string;
}

export interface ChessiumNotificationItem {
  id: string;
  kind: ChessiumNotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  actionUrl?: string;
  actionLabel?: string;
  challenge?: GameChallengePayload;
}

const NOTIFICATIONS_STORAGE_KEY = 'chessium.notifications.feed.v1';
const SEEN_TOURNAMENT_EVENTS_KEY = 'chessium.seen_tournament_events.v1';
const MAX_STORED_NOTIFICATIONS = 25;
const MAX_SEEN_EVENT_KEYS = 200;
const RECENT_COMPLETION_WINDOW_MS = 24 * 60 * 60 * 1000;

type NotificationFeedListener = (items: ChessiumNotificationItem[]) => void;
type ActiveToastListener = (items: ChessiumNotificationItem[]) => void;

const feedListeners = new Set<NotificationFeedListener>();
const toastListeners = new Set<ActiveToastListener>();
let activeToasts: ChessiumNotificationItem[] = [];

export function sanitizeInternalActionUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return undefined;
  return trimmed.slice(0, 260);
}

export function loadNotificationFeed(): ChessiumNotificationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ChessiumNotificationItem =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          typeof item.body === 'string' &&
          typeof item.createdAt === 'string' &&
          typeof item.read === 'boolean'
      )
      .slice(0, MAX_STORED_NOTIFICATIONS);
  } catch {
    return [];
  }
}

function saveNotificationFeed(items: ChessiumNotificationItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_STORED_NOTIFICATIONS))
    );
  } catch {
    // ignore storage errors
  }
}

function emitFeed(items: ChessiumNotificationItem[]): void {
  for (const listener of feedListeners) {
    listener(items);
  }
}

function emitToasts(items: ChessiumNotificationItem[]): void {
  for (const listener of toastListeners) {
    listener(items);
  }
}

export function subscribeNotificationFeed(
  listener: NotificationFeedListener
): () => void {
  feedListeners.add(listener);
  listener(loadNotificationFeed());
  return () => {
    feedListeners.delete(listener);
  };
}

export function subscribeNotificationToasts(
  listener: ActiveToastListener
): () => void {
  toastListeners.add(listener);
  listener(activeToasts);
  return () => {
    toastListeners.delete(listener);
  };
}

export function dismissNotificationToast(id: string): void {
  const next = activeToasts.filter((item) => item.id !== id);
  if (next.length !== activeToasts.length) {
    activeToasts = next;
    emitToasts(activeToasts);
  }
}

export function pushNotificationItem(
  input: Omit<ChessiumNotificationItem, 'read'> & {read?: boolean},
  options: {showToast?: boolean; autoDismissMs?: number} = {}
): ChessiumNotificationItem {
  const item: ChessiumNotificationItem = {
    ...input,
    actionUrl: sanitizeInternalActionUrl(input.actionUrl),
    read: Boolean(input.read),
  };

  const current = loadNotificationFeed();
  const deduped = [item, ...current.filter((existing) => existing.id !== item.id)].slice(
    0,
    MAX_STORED_NOTIFICATIONS
  );
  saveNotificationFeed(deduped);
  emitFeed(deduped);

  if (options.showToast !== false) {
    activeToasts = [item, ...activeToasts.filter((t) => t.id !== item.id)].slice(0, 2);
    emitToasts(activeToasts);

    if (typeof window !== 'undefined' && options.autoDismissMs && options.autoDismissMs > 0) {
      window.setTimeout(() => {
        dismissNotificationToast(item.id);
      }, options.autoDismissMs);
    }
  }

  return item;
}

export function markAllNotificationsRead(): void {
  const current = loadNotificationFeed();
  if (current.length === 0) return;
  const next = current.map((item) => (item.read ? item : {...item, read: true}));
  saveNotificationFeed(next);
  emitFeed(next);
}

export function markNotificationRead(id: string): void {
  const current = loadNotificationFeed();
  const next = current.map((item) => (item.id === id ? {...item, read: true} : item));
  saveNotificationFeed(next);
  emitFeed(next);
  dismissNotificationToast(id);
}

export function removeNotificationItem(id: string): void {
  const current = loadNotificationFeed();
  const next = current.filter((item) => item.id !== id);
  saveNotificationFeed(next);
  emitFeed(next);
  dismissNotificationToast(id);
}

export function loadSeenTournamentEventKeys(userId: string): Set<string> {
  if (typeof window === 'undefined' || !userId) return new Set();
  try {
    const raw = window.localStorage.getItem(`${SEEN_TOURNAMENT_EVENTS_KEY}:${userId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((k): k is string => typeof k === 'string'));
  } catch {
    return new Set();
  }
}

export function saveSeenTournamentEventKeys(
  userId: string,
  keys: Set<string>
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const list = Array.from(keys).slice(-MAX_SEEN_EVENT_KEYS);
    window.localStorage.setItem(
      `${SEEN_TOURNAMENT_EVENTS_KEY}:${userId}`,
      JSON.stringify(list)
    );
  } catch {
    // ignore storage errors
  }
}

export interface DetectedTournamentNotification {
  eventKey: string;
  notification: Omit<ChessiumNotificationItem, 'read'>;
}

export function detectTournamentNotificationEvents(params: {
  prevById: ReadonlyMap<string, Tournament>;
  nextTournaments: readonly Tournament[];
  currentUserId: string;
  seenKeys: ReadonlySet<string>;
  nowMs?: number;
}): DetectedTournamentNotification[] {
  const {prevById, nextTournaments, currentUserId, seenKeys} = params;
  const nowMs = params.nowMs ?? Date.now();
  if (!currentUserId || currentUserId === 'guest') return [];

  const events: DetectedTournamentNotification[] = [];

  for (const tournament of nextTournaments) {
    const isParticipant = tournament.participants.some(
      (p) => p.id === currentUserId
    );
    if (!isParticipant) continue;

    const prev = prevById.get(tournament.id);

    // 1. Active pairing ready for the user
    if (tournament.status === 'in_progress') {
      for (const round of tournament.rounds) {
        for (const match of round.matches) {
          if (
            match.isBye ||
            match.result !== null ||
            !match.whiteId ||
            !match.blackId
          ) {
            continue;
          }
          if (match.whiteId !== currentUserId && match.blackId !== currentUserId) {
            continue;
          }

          const eventKey = `match_ready:${tournament.id}:${match.id}`;
          if (seenKeys.has(eventKey)) continue;

          const opponentId =
            match.whiteId === currentUserId ? match.blackId : match.whiteId;
          const opponentName =
            tournament.participants.find((p) => p.id === opponentId)?.displayName ??
            'Соперник';

          events.push({
            eventKey,
            notification: {
              id: `trn-match-${tournament.id}-${match.id}`,
              kind: 'tournament_match',
              title: `Турнирный матч готов — ${tournament.name}`,
              body: `${round.name}: ваш соперник — ${opponentName}. Нажмите, чтобы перейти за доску.`,
              createdAt: new Date(nowMs).toISOString(),
              actionUrl: `/play?tournament=${encodeURIComponent(tournament.id)}&match=${encodeURIComponent(match.id)}`,
              actionLabel: 'Играть матч',
            },
          });
        }
      }
    }

    // 2. Tournament completed results (transition or completed within last 24h)
    if (tournament.status === 'completed') {
      const eventKey = `completed:${tournament.id}`;
      if (seenKeys.has(eventKey)) continue;

      const justCompleted = Boolean(prev && prev.status !== 'completed');
      const completedAtMs = tournament.completedAt
        ? Date.parse(tournament.completedAt)
        : NaN;
      const completedRecently =
        Number.isFinite(completedAtMs) &&
        nowMs - completedAtMs <= RECENT_COMPLETION_WINDOW_MS;

      if (!justCompleted && !completedRecently) {
        continue;
      }

      const myStanding = tournament.standings.find(
        (s) => s.participantId === currentUserId
      );
      const winnerName =
        tournament.result?.championName ??
        tournament.standings[0]?.displayName ??
        'Победитель';

      const body = myStanding
        ? `Вы заняли ${myStanding.rank}-е место (${myStanding.points} очк.). Победитель: ${winnerName}.`
        : `Турнир завершён. Победитель: ${winnerName}.`;

      events.push({
        eventKey,
        notification: {
          id: `trn-result-${tournament.id}`,
          kind: 'tournament_result',
          title: `Итоги турнира «${tournament.name}»`,
          body,
          createdAt: tournament.completedAt ?? new Date(nowMs).toISOString(),
          actionUrl: `/tournaments?id=${encodeURIComponent(tournament.id)}`,
          actionLabel: 'Таблица итогов',
        },
      });
    }
  }

  return events;
}
