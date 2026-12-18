import {createRequire} from 'node:module';
import net from 'node:net';
import type {PushSubscription as WebPushSubscription} from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

export interface PushNotificationPreferences {
  notifyGames: boolean;
  notifyPuzzles: boolean;
  notifyTournaments: boolean;
  notifyUpdates: boolean;
}

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  userId: string | null;
  preferences: PushNotificationPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  category?: 'games' | 'puzzles' | 'tournaments' | 'updates' | 'test';
  icon?: string;
  badge?: string;
}

export interface PushSendSummary {
  attempted: number;
  delivered: number;
  removedExpired: number;
  failed: number;
  lastError?: string;
}

const MAX_SUBSCRIPTIONS = 2000;
const subscriptions = new Map<string, StoredPushSubscription>();

interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
  ephemeral: boolean;
}

let cachedVapidConfig: VapidConfig | null = null;

function resolveVapidSubject(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed.startsWith('mailto:') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return 'mailto:support@chessium.app';
}

export function getVapidConfig(): VapidConfig {
  if (cachedVapidConfig) return cachedVapidConfig;

  const envPub = (process.env.VAPID_PUBLIC_KEY ?? '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
  const subject = resolveVapidSubject(process.env.VAPID_SUBJECT);

  if (envPub && envPriv) {
    webpush.setVapidDetails(subject, envPub, envPriv);
    cachedVapidConfig = {
      publicKey: envPub,
      privateKey: envPriv,
      subject,
      ephemeral: false,
    };
    return cachedVapidConfig;
  }

  const generated = webpush.generateVAPIDKeys();
  webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
  cachedVapidConfig = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
    ephemeral: true,
  };
  return cachedVapidConfig;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower === '0.0.0.0' ||
    lower === '::' ||
    lower === '::1'
  ) {
    return true;
  }

  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipType === 6) {
    if (
      lower === '::1' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd')
    ) {
      return true;
    }
  }

  return false;
}

export function validatePushEndpoint(rawEndpoint: unknown): {ok: true; endpoint: string} | {ok: false; error: string} {
  if (typeof rawEndpoint !== 'string') {
    return {ok: false, error: 'Некорректный endpoint подписки.'};
  }
  const trimmed = rawEndpoint.trim();
  if (!trimmed || trimmed.length > 2048) {
    return {ok: false, error: 'Некорректная длина endpoint подписки.'};
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {ok: false, error: 'Некорректный URL endpoint подписки.'};
  }

  if (parsed.protocol !== 'https:') {
    return {ok: false, error: 'Push endpoint должен использовать HTTPS.'};
  }
  if (parsed.username || parsed.password) {
    return {ok: false, error: 'Push endpoint не должен содержать учётные данные.'};
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    return {ok: false, error: 'Недопустимый адрес push-сервиса.'};
  }

  return {ok: true, endpoint: parsed.toString()};
}

function isValidBase64Key(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length >= 12 &&
    val.length <= 256 &&
    /^[A-Za-z0-9\-_+=]+$/.test(val)
  );
}

export function normalizePreferences(raw: unknown): PushNotificationPreferences {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    notifyGames: typeof obj.notifyGames === 'boolean' ? obj.notifyGames : true,
    notifyPuzzles: typeof obj.notifyPuzzles === 'boolean' ? obj.notifyPuzzles : true,
    notifyTournaments: typeof obj.notifyTournaments === 'boolean' ? obj.notifyTournaments : true,
    notifyUpdates: typeof obj.notifyUpdates === 'boolean' ? obj.notifyUpdates : true,
  };
}

export function sanitizeInternalUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed.slice(0, 256);
}

export function validateAndNormalizeSubscription(
  rawSub: unknown
):
  | {
      ok: true;
      subscription: {
        endpoint: string;
        expirationTime: number | null;
        keys: {p256dh: string; auth: string};
      };
    }
  | {ok: false; error: string} {
  if (typeof rawSub !== 'object' || rawSub === null) {
    return {ok: false, error: 'Отсутствуют данные push-подписки.'};
  }
  const obj = rawSub as Record<string, unknown>;
  const endpointCheck = validatePushEndpoint(obj.endpoint);
  if (!endpointCheck.ok) {
    return endpointCheck;
  }

  const keys = typeof obj.keys === 'object' && obj.keys !== null ? (obj.keys as Record<string, unknown>) : null;
  if (!keys || !isValidBase64Key(keys.p256dh) || !isValidBase64Key(keys.auth)) {
    return {ok: false, error: 'Отсутствуют криптографические ключи push-подписки.'};
  }

  const expirationTime =
    typeof obj.expirationTime === 'number' && Number.isFinite(obj.expirationTime)
      ? obj.expirationTime
      : null;

  return {
    ok: true,
    subscription: {
      endpoint: endpointCheck.endpoint,
      expirationTime,
      keys: {
        p256dh: keys.p256dh,
        auth: keys.auth,
      },
    },
  };
}

export function upsertPushSubscription(params: {
  subscription: {
    endpoint: string;
    expirationTime: number | null;
    keys: {p256dh: string; auth: string};
  };
  preferences: PushNotificationPreferences;
  userId?: string | null;
}): StoredPushSubscription {
  const now = new Date().toISOString();
  const existing = subscriptions.get(params.subscription.endpoint);

  if (!existing && subscriptions.size >= MAX_SUBSCRIPTIONS) {
    const oldestKey = subscriptions.keys().next().value;
    if (oldestKey) {
      subscriptions.delete(oldestKey);
    }
  }

  const record: StoredPushSubscription = {
    endpoint: params.subscription.endpoint,
    expirationTime: params.subscription.expirationTime,
    keys: params.subscription.keys,
    userId: params.userId ?? existing?.userId ?? null,
    preferences: params.preferences,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  subscriptions.set(record.endpoint, record);
  return record;
}

export function updatePushSubscriptionPreferences(
  endpoint: string,
  preferences: PushNotificationPreferences
): boolean {
  const existing = subscriptions.get(endpoint);
  if (!existing) return false;
  subscriptions.set(endpoint, {
    ...existing,
    preferences,
    updatedAt: new Date().toISOString(),
  });
  return true;
}

export function removePushSubscription(endpoint: string): boolean {
  return subscriptions.delete(endpoint);
}

export function getPushSubscription(endpoint: string): StoredPushSubscription | null {
  return subscriptions.get(endpoint) ?? null;
}

export function getPushServiceStatus(): {
  publicKey: string;
  ephemeralKeys: boolean;
  activeSubscriptions: number;
} {
  const vapid = getVapidConfig();
  return {
    publicKey: vapid.publicKey,
    ephemeralKeys: vapid.ephemeral,
    activeSubscriptions: subscriptions.size,
  };
}

async function sendToRecord(
  record: StoredPushSubscription,
  payload: PushPayload
): Promise<{ok: true} | {ok: false; expired: boolean; error: string}> {
  getVapidConfig();
  const wpSub: WebPushSubscription = {
    endpoint: record.endpoint,
    expirationTime: record.expirationTime,
    keys: record.keys,
  };

  const normalizedPayload = JSON.stringify({
    title: payload.title.slice(0, 120),
    body: payload.body.slice(0, 400),
    url: sanitizeInternalUrl(payload.url),
    tag: payload.tag ?? `chessium-${payload.category ?? 'general'}`,
    category: payload.category ?? 'updates',
    icon: payload.icon ?? '/pwa-192x192.png',
    badge: payload.badge ?? '/pwa-192x192.png',
  });

  try {
    await webpush.sendNotification(wpSub, normalizedPayload, {
      TTL: 60 * 60 * 12,
      urgency: payload.category === 'games' ? 'high' : 'normal',
    });
    return {ok: true};
  } catch (err) {
    const statusCode =
      err && typeof err === 'object' && 'statusCode' in err && typeof err.statusCode === 'number'
        ? err.statusCode
        : 0;
    const expired = statusCode === 404 || statusCode === 410;
    if (expired) {
      subscriptions.delete(record.endpoint);
    }
    const message =
      err instanceof Error && err.message.trim()
        ? err.message
        : `Push gateway error (${statusCode || 'unknown'})`;
    return {ok: false, expired, error: message};
  }
}

export async function sendPushToEndpoint(
  endpoint: string,
  payload: PushPayload
): Promise<PushSendSummary> {
  const record = subscriptions.get(endpoint);
  if (!record) {
    return {
      attempted: 0,
      delivered: 0,
      removedExpired: 0,
      failed: 1,
      lastError: 'Подписка не найдена на сервере. Попробуйте включить уведомления заново.',
    };
  }

  const res = await sendToRecord(record, payload);
  if (res.ok) {
    return {attempted: 1, delivered: 1, removedExpired: 0, failed: 0};
  }
  return {
    attempted: 1,
    delivered: 0,
    removedExpired: res.expired ? 1 : 0,
    failed: 1,
    lastError: res.error,
  };
}

export async function broadcastPushNotification(
  payload: PushPayload,
  filter?: (sub: StoredPushSubscription) => boolean
): Promise<PushSendSummary> {
  const targets = Array.from(subscriptions.values()).filter((sub) =>
    filter ? filter(sub) : true
  );
  if (targets.length === 0) {
    return {attempted: 0, delivered: 0, removedExpired: 0, failed: 0};
  }

  const results = await Promise.all(targets.map((sub) => sendToRecord(sub, payload)));
  let delivered = 0;
  let removedExpired = 0;
  let failed = 0;
  let lastError: string | undefined;

  for (const res of results) {
    if (res.ok) {
      delivered += 1;
    } else {
      failed += 1;
      if (res.expired) removedExpired += 1;
      lastError = res.error;
    }
  }

  return {
    attempted: targets.length,
    delivered,
    removedExpired,
    failed,
    lastError,
  };
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
  preferenceKey?: keyof PushNotificationPreferences
): Promise<PushSendSummary> {
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    return {attempted: 0, delivered: 0, removedExpired: 0, failed: 0};
  }
  return broadcastPushNotification(payload, (sub) => {
    if (sub.userId !== cleanUserId) return false;
    if (preferenceKey && !sub.preferences[preferenceKey]) return false;
    return true;
  });
}

export async function verifySupabaseAdminFromToken(
  authHeader: string | undefined
): Promise<{ok: true; userId: string} | {ok: false; statusCode: number; error: string}> {
  const token =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  if (!token) {
    return {ok: false, statusCode: 401, error: 'Требуется авторизация администратора.'};
  }

  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL ??
    process.env.SUPABASE_URL ??
    ''
  )
    .trim()
    .replace(/\/$/, '');
  const supabaseAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    ''
  ).trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Облачная проверка прав администратора не настроена.',
    };
  }

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userRes.ok) {
      return {ok: false, statusCode: 401, error: 'Недействительная сессия пользователя.'};
    }
    const userData = (await userRes.json()) as {id?: string};
    const userId = typeof userData?.id === 'string' ? userData.id : '';
    if (!userId) {
      return {ok: false, statusCode: 401, error: 'Не удалось определить пользователя.'};
    }

    const profileRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=role`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (!profileRes.ok) {
      return {ok: false, statusCode: 403, error: 'Не удалось проверить роль администратора.'};
    }
    const rows = (await profileRes.json()) as Array<{role?: string}>;
    if (!Array.isArray(rows) || rows[0]?.role !== 'admin') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Доступ разрешён только администраторам.',
      };
    }

    return {ok: true, userId};
  } catch {
    return {ok: false, statusCode: 502, error: 'Ошибка связи с сервисом авторизации.'};
  }
}

export async function resolveOptionalSupabaseUserId(
  authHeader: string | undefined
): Promise<string | null> {
  const token =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  if (!token) return null;

  const supabaseUrl = (
    process.env.VITE_SUPABASE_URL ??
    process.env.SUPABASE_URL ??
    ''
  )
    .trim()
    .replace(/\/$/, '');
  const supabaseAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    ''
  ).trim();
  if (!supabaseUrl || !supabaseAnonKey) return null;

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userRes.ok) return null;
    const userData = (await userRes.json()) as {id?: string};
    return typeof userData?.id === 'string' ? userData.id : null;
  } catch {
    return null;
  }
}

export function clearPushSubscriptionsForTesting(): void {
  subscriptions.clear();
}
