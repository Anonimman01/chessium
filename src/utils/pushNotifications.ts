import type {ChessiumUiPreferences} from '../chess/uiPreferences';

export type PushSupportStatus =
  | 'loading'
  | 'enabled'
  | 'disabled'
  | 'denied'
  | 'ios-install-required'
  | 'unsupported';

export interface PushCapabilities {
  supported: boolean;
  iosInstallRequired: boolean;
  isEmbeddedIframe: boolean;
  permission: NotificationPermission | 'unsupported';
}

export interface PushPreferencesPayload {
  notifyGames: boolean;
  notifyPuzzles: boolean;
  notifyTournaments: boolean;
  notifyUpdates: boolean;
}

function readConfiguredGameServerUrl(): string {
  try {
    const metaEnv = (import.meta as unknown as {env?: Record<string, unknown>}).env;
    const raw = metaEnv?.VITE_GAME_SERVER_URL;
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function resolvePushApiBaseOrigin(
  configuredUrl = readConfiguredGameServerUrl()
): string {
  const raw = configuredUrl.trim();
  if (!raw) return '';

  let normalized = raw;
  if (normalized.startsWith('wss://')) {
    normalized = `https://${normalized.slice('wss://'.length)}`;
  } else if (normalized.startsWith('ws://')) {
    normalized = `http://${normalized.slice('ws://'.length)}`;
  } else if (!normalized.startsWith('https://') && !normalized.startsWith('http://')) {
    const isLocal =
      normalized.startsWith('localhost') || normalized.startsWith('127.0.0.1');
    normalized = `${isLocal ? 'http://' : 'https://'}${normalized}`;
  }

  try {
    return new URL(normalized).origin;
  } catch {
    return '';
  }
}

export function resolvePushApiUrl(
  path: string,
  configuredUrl?: string
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const origin = resolvePushApiBaseOrigin(configuredUrl);
  return origin ? `${origin}${cleanPath}` : cleanPath;
}

export function extractPushPreferences(
  prefs: Pick<
    ChessiumUiPreferences,
    'notifyGames' | 'notifyPuzzles' | 'notifyTournaments' | 'notifyUpdates'
  >
): PushPreferencesPayload {
  return {
    notifyGames: prefs.notifyGames,
    notifyPuzzles: prefs.notifyPuzzles,
    notifyTournaments: prefs.notifyTournaments,
    notifyUpdates: prefs.notifyUpdates,
  };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function detectPushCapabilities(): PushCapabilities {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      iosInstallRequired: false,
      isEmbeddedIframe: false,
      permission: 'unsupported',
    };
  }

  let isEmbeddedIframe = false;
  try {
    isEmbeddedIframe = window.self !== window.top;
  } catch {
    isEmbeddedIframe = true;
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as {standalone?: boolean}).standalone === true;

  const hasNotification = 'Notification' in window;
  const hasSw = 'serviceWorker' in navigator;
  const hasPush = 'PushManager' in window;

  const iosInstallRequired = isIOS && !isStandalone && (!hasPush || !hasNotification);
  const supported = hasNotification && hasSw && hasPush;

  return {
    supported,
    iosInstallRequired,
    isEmbeddedIframe,
    permission: hasNotification ? Notification.permission : 'unsupported',
  };
}

async function getReadyServiceWorker(timeoutMs = 7000): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) {
    return existing;
  }

  return new Promise<ServiceWorkerRegistration>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(
        new Error(
          'Service Worker не успел активироваться. Обновите страницу и повторите попытку.'
        )
      );
    }, timeoutMs);

    navigator.serviceWorker.ready
      .then((reg) => {
        window.clearTimeout(timer);
        resolve(reg);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

async function fetchVapidPublicKey(): Promise<string> {
  const response = await fetch(resolvePushApiUrl('/api/push/vapid-public-key'));
  const data = (await response.json()) as {publicKey?: string; error?: string};
  if (!response.ok || !data.publicKey) {
    throw new Error(data.error ?? 'Сервер push-уведомлений временно недоступен.');
  }
  return data.publicKey;
}

async function postSubscriptionToServer(
  subscription: PushSubscription,
  preferences: PushPreferencesPayload,
  accessToken?: string | null
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(resolvePushApiUrl('/api/push/subscribe'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      preferences,
    }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {error?: string};
    throw new Error(err.error ?? 'Не удалось сохранить push-подписку на сервере.');
  }
}

export async function getCurrentPushStatus(): Promise<{
  status: PushSupportStatus;
  subscription: PushSubscription | null;
  isEmbeddedIframe: boolean;
}> {
  const caps = detectPushCapabilities();
  if (caps.iosInstallRequired) {
    return {status: 'ios-install-required', subscription: null, isEmbeddedIframe: caps.isEmbeddedIframe};
  }
  if (!caps.supported) {
    return {status: 'unsupported', subscription: null, isEmbeddedIframe: caps.isEmbeddedIframe};
  }
  if (caps.permission === 'denied') {
    return {status: 'denied', subscription: null, isEmbeddedIframe: caps.isEmbeddedIframe};
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return {
      status: sub && caps.permission === 'granted' ? 'enabled' : 'disabled',
      subscription: sub,
      isEmbeddedIframe: caps.isEmbeddedIframe,
    };
  } catch {
    return {status: 'disabled', subscription: null, isEmbeddedIframe: caps.isEmbeddedIframe};
  }
}

export async function enableWebPush(
  preferences: PushPreferencesPayload,
  accessToken?: string | null
): Promise<{ok: true; subscription: PushSubscription} | {ok: false; status: PushSupportStatus; error: string}> {
  const caps = detectPushCapabilities();
  if (caps.iosInstallRequired) {
    return {
      ok: false,
      status: 'ios-install-required',
      error: 'На iPhone и iPad push-уведомления работают после установки Chessium на экран «Домой».',
    };
  }
  if (!caps.supported) {
    return {
      ok: false,
      status: 'unsupported',
      error: 'Этот браузер не поддерживает Web Push-уведомления.',
    };
  }

  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    return {
      ok: false,
      status: 'disabled',
      error: caps.isEmbeddedIframe
        ? 'Во встроенном окне браузер заблокировал запрос уведомлений. Откройте Chessium в отдельной вкладке.'
        : 'Не удалось запросить разрешение на уведомления.',
    };
  }

  if (permission === 'denied') {
    return {
      ok: false,
      status: 'denied',
      error: 'Доступ к уведомлениям запрещён. Разрешите уведомления в настройках сайта в браузере.',
    };
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      status: 'disabled',
      error: 'Разрешение на уведомления не было выдано.',
    };
  }

  try {
    const [reg, publicKey] = await Promise.all([
      getReadyServiceWorker(),
      fetchVapidPublicKey(),
    ]);
    const serverKeyBytes = urlBase64ToUint8Array(publicKey);

    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey) {
      const existingBytes = new Uint8Array(sub.options.applicationServerKey);
      if (!uint8ArraysEqual(existingBytes, serverKeyBytes)) {
        await sub.unsubscribe().catch(() => undefined);
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: serverKeyBytes,
      });
    }

    await postSubscriptionToServer(sub, preferences, accessToken);
    return {ok: true, subscription: sub};
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const friendlyError = rawMsg.includes('Registration failed')
      ? 'Браузер не смог зарегистрировать push-канал. Проверьте подключение к сети или отключите блокировщик push-сервиса.'
      : rawMsg || 'Не удалось подключить push-уведомления.';
    return {
      ok: false,
      status: 'disabled',
      error: friendlyError,
    };
  }
}

export async function disableWebPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      await fetch(resolvePushApiUrl('/api/push/unsubscribe'), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({endpoint: sub.endpoint}),
      }).catch(() => undefined);
      await sub.unsubscribe().catch(() => undefined);
    }
  } catch {
    // ignore errors while unsubscribing
  }
}

export async function syncPushPreferencesWithServer(
  preferences: PushPreferencesPayload,
  accessToken?: string | null
): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (!sub) return;

    const res = await fetch(resolvePushApiUrl('/api/push/preferences'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        endpoint: sub.endpoint,
        preferences,
      }),
    });

    if (res.status === 404) {
      await postSubscriptionToServer(sub, preferences, accessToken);
    }
  } catch {
    // ignore background sync failures
  }
}

export async function sendTestWebPush(
  preferences: PushPreferencesPayload,
  accessToken?: string | null
): Promise<{ok: true; delivery: 'webpush' | 'local-sw'} | {ok: false; error: string}> {
  if (!('serviceWorker' in navigator)) {
    return {ok: false, error: 'Service Worker не поддерживается в этом браузере.'};
  }

  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!reg || !sub) {
    return {
      ok: false,
      error: 'Сначала включите push-уведомления на этом устройстве.',
    };
  }

  const testUrl = resolvePushApiUrl('/api/push/test');
  let res = await fetch(testUrl, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({endpoint: sub.endpoint}),
  });

  // If server restarted (in-memory store cleared), re-sync subscription and retry once
  if (res.status === 404) {
    try {
      await postSubscriptionToServer(sub, preferences, accessToken);
      res = await fetch(testUrl, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({endpoint: sub.endpoint}),
      });
    } catch {
      // fall through
    }
  }

  if (res.ok) {
    return {ok: true, delivery: 'webpush'};
  }

  // Fallback to direct Service Worker notification if push gateway is blocked in sandboxed preview
  if (Notification.permission === 'granted') {
    try {
      await reg.showNotification('Chessium — уведомления работают', {
        body: 'Локальное уведомление Service Worker доставлено. Вне изолированной сети сработает и фоновый Web Push.',
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: 'chessium-test-push',
        data: {url: '/settings'},
      });
      return {ok: true, delivery: 'local-sw'};
    } catch {
      // ignore
    }
  }

  const data = (await res.json().catch(() => ({}))) as {error?: string};
  return {
    ok: false,
    error: data.error ?? 'Не удалось отправить тестовое уведомление.',
  };
}

export async function sendGameChallengePushNotification(params: {
  targetUserId: string;
  roomId: string;
  challengerName: string;
  timeLabel?: string;
  accessToken: string | null | undefined;
}): Promise<void> {
  if (!params.accessToken || !params.targetUserId || !params.roomId) return;
  try {
    await fetch(resolvePushApiUrl('/api/push/challenge-notify'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        targetUserId: params.targetUserId,
        roomId: params.roomId,
        challengerName: params.challengerName,
        timeLabel: params.timeLabel ?? 'Онлайн-партия',
      }),
    });
  } catch {
    // non-blocking push dispatch
  }
}

export async function triggerDevTeamBroadcastPush(params: {
  title?: string;
  body: string;
  url?: string;
  accessToken: string | null | undefined;
}): Promise<void> {
  if (!params.accessToken || !params.body.trim()) return;
  try {
    await fetch(resolvePushApiUrl('/api/push/broadcast-update'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.accessToken}`,
      },
      body: JSON.stringify({
        title: params.title ?? 'DevTeam — обновление Chessium',
        body: params.body.replace(/\*\*([^*\n]+)\*\*/g, '$1').slice(0, 260),
        url: params.url ?? '/messages',
      }),
    });
  } catch {
    // non-blocking push dispatch
  }
}

export async function showBackgroundChessNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(params.title, {
          body: params.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: params.tag ?? 'chessium-event',
          data: {url: params.url ?? '/'},
        });
        return;
      }
    }
    new Notification(params.title, {
      body: params.body,
      icon: '/pwa-192x192.png',
      tag: params.tag ?? 'chessium-event',
    });
  } catch {
    // ignore environments blocking direct Notification constructor
  }
}
