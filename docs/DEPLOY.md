# BLOCK WAR — Deployment guide

## Local dev
```bash
npm install && npm install --workspace=client && npm install --workspace=server
npm run dev:server   # terminal 1 → ws://localhost:2567
npm run dev:client   # terminal 2 → http://localhost:5173
```

## Production build (client)
```bash
npm run build:client   # → client/dist (static files)
```
Serve `client/dist` with any static host (Vercel, Netlify, Railway, nginx).

## Railway (server)
- Service root: repo root. Start: `npm run start:server`. Port: Railway sets `$PORT`.
- Health check: `GET /health` → `{ ok: true }`.

## Environment variables
| Var | Where | Purpose |
|---|---|---|
| `VITE_SERVER_URL` | client build | Colyseus URL, e.g. `wss://xxx.up.railway.app` |
| `PORT` | server | Listen port (default 2567) |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | client build | Optional cloud profiles |

## Testing multiplayer
1. Start server. 2. Open game in two tabs. 3. Tab A: Online → Create Room. 4. Tab B: Online → enter code → Join. 5. Tab A: Start Match. Both clients sync movement, shots, kills, timer, scoreboard.
