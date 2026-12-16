import type {IncomingMessage, ServerResponse} from 'node:http';
import {verifySupabaseAdminFromToken} from '../../server/pushService.ts';

interface ServerlessRes extends ServerResponse {
  status?: (code: number) => ServerlessRes | void;
  json?: (payload: unknown) => void;
}

function sendJson(res: ServerlessRes, statusCode: number, payload: unknown): void {
  const safeCode =
    Number.isInteger(statusCode) && statusCode >= 200 && statusCode <= 599 ? statusCode : 500;
  res.setHeader('Cache-Control', 'no-store');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(safeCode);
    if (target && typeof target.json === 'function') {
      target.json(payload);
      return;
    }
  }
  res.statusCode = safeCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function resolveUpstreamGameServerHttpUrl(): string | null {
  const raw = (process.env.GAME_SERVER_URL ?? process.env.VITE_GAME_SERVER_URL ?? '').trim();
  if (!raw) return null;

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
    const parsed = new URL(normalized);
    return parsed.origin;
  } catch {
    return null;
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerlessRes
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, {error: `Метод ${req.method ?? 'UNKNOWN'} не поддерживается.`});
    return;
  }

  const authCheck = await verifySupabaseAdminFromToken(req.headers.authorization);
  if (!authCheck.ok) {
    const errorMessage =
      authCheck.statusCode === 403
        ? 'Доступ к списку онлайн-игроков разрешён только администраторам.'
        : authCheck.error;
    sendJson(res, authCheck.statusCode, {error: errorMessage});
    return;
  }

  const upstreamOrigin = resolveUpstreamGameServerHttpUrl();
  if (upstreamOrigin && req.headers.authorization) {
    try {
      const upstreamRes = await fetch(`${upstreamOrigin}/api/admin/online-users`, {
        method: 'GET',
        headers: {
          Authorization: req.headers.authorization,
          Accept: 'application/json',
        },
      });
      if (upstreamRes.ok) {
        const data = (await upstreamRes.json()) as Record<string, unknown>;
        sendJson(res, 200, data);
        return;
      }
    } catch {
      // Fallback cleanly when standalone game-server does not expose /api/admin/online-users yet
    }
  }

  sendJson(res, 200, {
    onlineUsers: [],
    stats: {
      onlinePlayers: 0,
      activeGames: 0,
      queuedPlayers: 0,
    },
    serverNow: Date.now(),
    source: 'serverless',
  });
}
