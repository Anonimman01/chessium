/// <reference types="vite/client" />
import {CacheableResponsePlugin} from 'workbox-cacheable-response';
import {clientsClaim} from 'workbox-core';
import {ExpirationPlugin} from 'workbox-expiration';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import {NavigationRoute, registerRoute} from 'workbox-routing';
import {CacheFirst} from 'workbox-strategies';

interface SwExtendableEvent extends Event {
  waitUntil(f: Promise<unknown>): void;
}

interface SwPushEvent extends SwExtendableEvent {
  data: {
    json(): unknown;
    text(): string;
  } | null;
}

interface SwNotificationClickEvent extends SwExtendableEvent {
  action: string;
  notification: Notification & {
    close(): void;
    data?: Record<string, unknown>;
  };
}

interface SwWindowClient {
  url: string;
  focused?: boolean;
  focus(): Promise<SwWindowClient>;
  navigate?(url: string): Promise<SwWindowClient | null>;
  postMessage(message: unknown): void;
}

interface SwRegistrationWithNotify extends ServiceWorkerRegistration {
  showNotification(title: string, options?: NotificationOptions): Promise<void>;
}

interface SwScope {
  __WB_MANIFEST?: Array<PrecacheEntry | string>;
  location: Location;
  registration: SwRegistrationWithNotify;
  clients: {
    matchAll(options?: {type?: 'window' | 'worker' | 'sharedworker' | 'all'; includeUncontrolled?: boolean}): Promise<SwWindowClient[]>;
    openWindow(url: string): Promise<SwWindowClient | null>;
  };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'push', listener: (event: SwPushEvent) => void): void;
  addEventListener(type: 'notificationclick', listener: (event: SwNotificationClickEvent) => void): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

const sw = self as unknown as SwScope;

void sw.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

const precacheManifest = (self as unknown as SwScope).__WB_MANIFEST;
if (Array.isArray(precacheManifest) && precacheManifest.length > 0) {
  precacheAndRoute(precacheManifest);
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), {
      denylist: [/^\/api\//, /^\/ws/],
    })
  );
}

registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  /\/engine\/.*\.(js|wasm)$/i,
  new CacheFirst({
    cacheName: 'stockfish-wasm-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 6,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

function sanitizeNotificationUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed.slice(0, 256);
}

sw.addEventListener('push', (event) => {
  let title = 'Chessium';
  let body = 'У вас новое уведомление в Chessium.';
  let url = '/';
  let tag = 'chessium-push';
  let icon = '/pwa-192x192.png';
  let badge = '/pwa-192x192.png';

  if (event.data) {
    try {
      const parsed = event.data.json() as Record<string, unknown>;
      if (typeof parsed.title === 'string' && parsed.title.trim()) {
        title = parsed.title.trim();
      }
      if (typeof parsed.body === 'string' && parsed.body.trim()) {
        body = parsed.body.trim();
      }
      if (typeof parsed.url === 'string') {
        url = sanitizeNotificationUrl(parsed.url);
      }
      if (typeof parsed.tag === 'string' && parsed.tag.trim()) {
        tag = parsed.tag.trim();
      }
      if (typeof parsed.icon === 'string' && parsed.icon.startsWith('/')) {
        icon = parsed.icon;
      }
      if (typeof parsed.badge === 'string' && parsed.badge.startsWith('/')) {
        badge = parsed.badge;
      }
    } catch {
      const fallbackText = event.data.text().trim();
      if (fallbackText) {
        body = fallbackText;
      }
    }
  }

  event.waitUntil(
    sw.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      renotify: true,
      data: {url},
    } as NotificationOptions)
  );
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url;
  const targetPath = sanitizeNotificationUrl(rawUrl);
  const fullTargetUrl = new URL(targetPath, sw.location.origin).toString();

  event.waitUntil(
    sw.clients
      .matchAll({type: 'window', includeUncontrolled: true})
      .then(async (windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(sw.location.origin)) {
            await client.focus();
            client.postMessage({
              type: 'CHESSIUM_NOTIFICATION_CLICK',
              url: targetPath,
            });
            return;
          }
        }
        await sw.clients.openWindow(fullTargetUrl);
      })
  );
});
