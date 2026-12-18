import type {Express, Request, Response} from 'express';
import {
  broadcastPushNotification,
  getPushServiceStatus,
  normalizePreferences,
  removePushSubscription,
  resolveOptionalSupabaseUserId,
  sanitizeInternalUrl,
  sendPushToEndpoint,
  sendPushToUser,
  updatePushSubscriptionPreferences,
  upsertPushSubscription,
  validateAndNormalizeSubscription,
  validatePushEndpoint,
  verifySupabaseAdminFromToken,
} from './pushService';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROOM_CODE_REGEX = /^[A-Z0-9]{4,12}$/;

const DEFAULT_PUBLIC_FRONTEND_ORIGIN = 'https://chessium-uz.vercel.app';

function parseConfiguredOrigins(): Set<string> {
  const rawList = [
    process.env.GAME_SERVER_CORS_ORIGIN,
    process.env.APP_URL,
    process.env.VITE_APP_URL,
    DEFAULT_PUBLIC_FRONTEND_ORIGIN,
  ]
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .join(',');

  const origins = new Set<string>();
  for (const part of rawList.split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      origins.add(new URL(trimmed).origin);
    } catch {
      // ignore malformed origin entries
    }
  }
  return origins;
}

export function resolveAllowedCorsOrigin(originHeader: unknown): string | null {
  if (typeof originHeader !== 'string' || !originHeader.trim()) return null;
  let requestOrigin: string;
  try {
    requestOrigin = new URL(originHeader.trim()).origin;
  } catch {
    return null;
  }

  const configured = parseConfiguredOrigins();
  if (configured.has(requestOrigin)) {
    return requestOrigin;
  }

  // Allow local dev / preview origins only outside strict production allowlist mismatch
  if (process.env.NODE_ENV !== 'production') {
    try {
      const parsed = new URL(requestOrigin);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return requestOrigin;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function applyScopedPushCors(req: Request, res: Response, next: () => void): void {
  const allowedOrigin = resolveAllowedCorsOrigin(req.headers.origin);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}

export function mountPushRoutes(app: Express): void {
  app.use('/api/push', applyScopedPushCors);

  app.get('/api/push/vapid-public-key', (_req, res) => {
    const status = getPushServiceStatus();
    res.json({
      publicKey: status.publicKey,
      ephemeralKeys: status.ephemeralKeys,
      activeSubscriptions: status.activeSubscriptions,
    });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const subCheck = validateAndNormalizeSubscription(req.body?.subscription);
    if (!subCheck.ok) {
      res.status(400).json({error: subCheck.error});
      return;
    }

    const userId = await resolveOptionalSupabaseUserId(req.headers.authorization);
    const preferences = normalizePreferences(req.body?.preferences);
    const saved = upsertPushSubscription({
      subscription: subCheck.subscription,
      preferences,
      userId,
    });

    res.json({
      ok: true,
      endpoint: saved.endpoint,
      preferences: saved.preferences,
    });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const endpointCheck = validatePushEndpoint(req.body?.endpoint);
    if (!endpointCheck.ok) {
      res.status(400).json({error: endpointCheck.error});
      return;
    }
    const removed = removePushSubscription(endpointCheck.endpoint);
    res.json({ok: true, removed});
  });

  app.post('/api/push/preferences', (req, res) => {
    const endpointCheck = validatePushEndpoint(req.body?.endpoint);
    if (!endpointCheck.ok) {
      res.status(400).json({error: endpointCheck.error});
      return;
    }
    const preferences = normalizePreferences(req.body?.preferences);
    const updated = updatePushSubscriptionPreferences(endpointCheck.endpoint, preferences);
    if (!updated) {
      res.status(404).json({error: 'Подписка не найдена. Переподключите пуш-уведомления.'});
      return;
    }
    res.json({ok: true, preferences});
  });

  app.post('/api/push/test', async (req, res) => {
    const endpointCheck = validatePushEndpoint(req.body?.endpoint);
    if (!endpointCheck.ok) {
      res.status(400).json({error: endpointCheck.error});
      return;
    }
    const summary = await sendPushToEndpoint(endpointCheck.endpoint, {
      title: 'Chessium — уведомления работают',
      body: 'Тестовое push-уведомление доставлено. Вы будете получать новости и важные события.',
      url: '/settings',
      tag: 'chessium-test-push',
      category: 'test',
    });

    if (summary.delivered === 0) {
      res.status(summary.attempted === 0 ? 404 : 502).json({
        ok: false,
        error: summary.lastError ?? 'Не удалось доставить тестовое push-уведомление.',
        summary,
      });
      return;
    }

    res.json({ok: true, summary});
  });

  app.post('/api/push/challenge-notify', async (req, res) => {
    const senderUserId = await resolveOptionalSupabaseUserId(req.headers.authorization);
    if (!senderUserId) {
      res.status(401).json({error: 'Требуется авторизация для отправки вызова.'});
      return;
    }

    const targetUserId =
      typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    if (!UUID_REGEX.test(targetUserId) || targetUserId === senderUserId) {
      res.status(400).json({error: 'Некорректный получатель вызова.'});
      return;
    }

    const roomId =
      typeof req.body?.roomId === 'string' ? req.body.roomId.trim().toUpperCase() : '';
    if (!ROOM_CODE_REGEX.test(roomId)) {
      res.status(400).json({error: 'Некорректный код комнаты.'});
      return;
    }

    const challengerName =
      typeof req.body?.challengerName === 'string' && req.body.challengerName.trim()
        ? req.body.challengerName.trim().slice(0, 40)
        : 'Игрок Chessium';
    const timeLabel =
      typeof req.body?.timeLabel === 'string' && req.body.timeLabel.trim()
        ? req.body.timeLabel.trim().slice(0, 32)
        : 'Онлайн-партия';

    const summary = await sendPushToUser(
      targetUserId,
      {
        title: `Вызов на партию — ${challengerName}`,
        body: `Контроль: ${timeLabel}. Нажмите, чтобы принять вызов и войти в комнату #${roomId}.`,
        url: `/play?room=${roomId}`,
        tag: `chessium-challenge-${roomId}`,
        category: 'games',
      },
      'notifyGames'
    );

    res.json({ok: true, summary});
  });

  app.post('/api/push/broadcast-update', async (req, res) => {
    const authCheck = await verifySupabaseAdminFromToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.statusCode).json({error: authCheck.error});
      return;
    }

    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!rawBody) {
      res.status(400).json({error: 'Текст уведомления не может быть пустым.'});
      return;
    }

    const summary = await broadcastPushNotification(
      {
        title: rawTitle || 'DevTeam — обновление Chessium',
        body: rawBody,
        url: sanitizeInternalUrl(req.body?.url ?? '/messages'),
        tag: 'chessium-devteam-update',
        category: 'updates',
      },
      (sub) => sub.preferences.notifyUpdates
    );

    res.json({ok: true, summary});
  });
}
