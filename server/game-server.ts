import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import {attachChessGameWebSocketServer} from './gameRoomManager';
import {mountPushRoutes, resolveAllowedCorsOrigin} from './pushRoutes';
import {verifySupabaseAdminFromToken} from './pushService';

const PORT = Number(process.env.GAME_SERVER_PORT ?? process.env.PORT ?? 4000);

const app = express();
app.use(express.json({limit: '1mb'}));

app.use((req, res, next) => {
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
});

const httpServer = http.createServer(app);
const {manager} = attachChessGameWebSocketServer(httpServer, '/ws');

mountPushRoutes(app);

app.get('/api/admin/online-users', async (req, res) => {
  const authCheck = await verifySupabaseAdminFromToken(req.headers.authorization);
  if (!authCheck.ok) {
    const errorMessage =
      authCheck.statusCode === 403
        ? 'Доступ к списку онлайн-игроков разрешён только администраторам.'
        : authCheck.error;
    res.status(authCheck.statusCode).json({error: errorMessage});
    return;
  }

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    onlineUsers: manager.getConnectedUsersSnapshot(),
    stats: manager.getStats(),
    serverNow: Date.now(),
  });
});

const GAME_SERVER_BUILD = '2026-12-18';

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'chessium-game-server',
    build: GAME_SERVER_BUILD,
    capabilities: ['tournament_match', 'spectate_room'],
    ...manager.getStats(),
  });
});

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'chessium-game-server',
    build: GAME_SERVER_BUILD,
    wsPath: '/ws',
    capabilities: ['tournament_match', 'spectate_room'],
    ...manager.getStats(),
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[Chessium Game Server] Listening on 0.0.0.0:${PORT} (ws path: /ws, build: ${GAME_SERVER_BUILD})`
  );
});

const shutdown = () => {
  httpServer.close(() => {
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

