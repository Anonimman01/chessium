import http from 'node:http';
import express from 'express';
import {attachChessGameWebSocketServer} from './gameRoomManager';

const PORT = Number(process.env.GAME_SERVER_PORT ?? 4000);
const ALLOWED_ORIGIN = process.env.GAME_SERVER_CORS_ORIGIN || '*';

const app = express();
app.use(express.json());

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const httpServer = http.createServer(app);
const {manager} = attachChessGameWebSocketServer(httpServer, '/ws');

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'chessium-game-server',
    ...manager.getStats(),
  });
});

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'chessium-game-server',
    wsPath: '/ws',
    ...manager.getStats(),
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[Chessium Game Server] Listening on 0.0.0.0:${PORT} (ws path: /ws)`);
});
