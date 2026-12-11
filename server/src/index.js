// BLOCK WAR — Colyseus multiplayer server (Railway-ready)
import { Server, WebSocketTransport } from 'colyseus';
import cors from 'cors';
import { GameRoom } from './rooms/GameRoom.js';

const PORT = Number(process.env.PORT || 2567);
let server;
server = new Server({
  transport: new WebSocketTransport(),
  // Colyseus owns the HTTP server/Express app so HTTP matchmaking routes and
  // the WebSocket transport share the same listener.
  express: (app) => {
    app.use(cors());
    app.get('/health', (_req, res) => res.json({
      ok: true,
      game: 'BLOCK WAR',
      rooms: server?.rooms?.size ?? 0,
      ts: Date.now(),
    }));
    app.get('/', (_req, res) => res.json({ name: 'BLOCK WAR server', status: 'online' }));
  },
});
server.define('game', GameRoom);

server.listen(PORT, '0.0.0.0').then(() => {
  console.log(`[BLOCK WAR] Server listening on port ${PORT}`);
  console.log('[BLOCK WAR] Room: "game" (max 8 players)');
}).catch((error) => {
  console.error('[BLOCK WAR] Server failed to start:', error);
  process.exitCode = 1;
});
