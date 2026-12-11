# BLOCK WAR — 3D Voxel FPS

A complete, playable 3D first-person shooter with **offline AI bots** and **real 8-player online multiplayer**.

- **Engine:** Three.js (WebGL) + Vite
- **Multiplayer:** Colyseus (authoritative server, WebSocket)
- **Modes:** Online (create/join/quick match, room codes) + Offline vs bots (4 difficulties)
- **Maps:** BLOCK CITY · DESERT WAR · FOREST BATTLE
- **Weapons:** Assault Rifle, Sniper, Shotgun, Pistol, SMG, Machine Gun
- **Platforms:** Desktop + Android browsers (touch controls, responsive HUD)

---

## Quick start (local)

```bash
# 1. Install everything
npm install
npm install --workspace=client
npm install --workspace=server

# 2. Start the multiplayer server (terminal 1)
npm run dev:server        # listens on ws://localhost:2567

# 3. Start the game client (terminal 2)
npm run dev:client        # opens http://localhost:5173
```

- **Offline mode** works with no server at all — just run the client.
- **Online mode** needs the server running. Open the game in **two browser windows/tabs** (or two devices on your LAN) to test real multiplayer: Create Room in one, Join with the code in the other.
- Run `npm run test:multiplayer` with the server running to exercise two-client sync, authoritative hits, speed/fire-rate checks, chat, timer, and disconnect handling.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | WASD | Left joystick |
| Aim | Mouse | Drag right side |
| Shoot | Left click | FIRE button |
| Aim down sights | Right click | — |
| Jump | Space | JUMP |
| Reload | R | RLD |
| Sprint | Shift | RUN toggle |
| Crouch | C / Ctrl | CRCH toggle |
| Weapons | 1–6 / wheel | SWAP |
| Pause | ESC | II |
| Chat | T | — |

## Project structure

```
Block-War/
├── client/                  # Vite + Three.js frontend
│   ├── index.html           # All menus + HUD markup
│   └── src/
│       ├── main.js          # App entry, menus, profile, settings
│       ├── style.css        # Military gaming UI
│       ├── audio/Audio.js   # Synthesized SFX + music (WebAudio)
│       └── game/
│           ├── Game.js      # Engine: player, shooting, modes, HUD, minimap
│           ├── World.js     # 3 voxel maps + collision + LOS
│           ├── Weapons.js   # Viewmodels, recoil, spread
│           ├── Bots.js      # AI bots (waypoints, combat, strafing)
│           ├── Characters.js# Voxel player models + name tags
│           ├── Effects.js   # Particles, tracers, hit puffs (pooled)
│           └── Net.js       # Colyseus client wrapper
├── server/                  # Colyseus authoritative server
│   └── src/
│       ├── index.js         # Express + Colyseus bootstrap
│       └── rooms/GameRoom.js# Server-authoritative match logic
├── shared/constants.js      # Weapons, maps, skins, difficulties (client+server)
├── .env.example             # Env template
└── package.json             # Workspaces
```

## Multiplayer architecture & security

The server is **authoritative** — clients never decide damage, kills, or results:

- **Movement validation:** server rejects teleports / speed hacks (max plausible distance per tick + world bounds).
- **Fire-rate validation:** server enforces each weapon's RPM; rejects spam.
- **Hit validation:** server raycasts from the shooter's validated position along their validated aim; applies weapon damage + headshot multiplier + range falloff.
- **Ammo/reload:** server tracks mag + reserve; reload is timed server-side.
- **Capacity:** rooms capped at **8 players** (`maxClients`).
- **Respawn & timer:** server owns the match clock and respawn logic.
- **Disconnects:** leaving removes the player; empty rooms reset to lobby.

## Deploying (Railway)

1. Push this repo to GitHub.
2. On [Railway](https://railway.app): **New Project → Deploy from GitHub repo**.
3. Set the service to run the server: start command `npm run start:server` (or `cd server && npm start`), port `2567` (Railway injects `$PORT` automatically — the server already reads it).
4. Deploy the client separately (Vercel/Netlify/Railway static) with build command `npm run build:client`, output `client/dist`.
5. Set client env `VITE_SERVER_URL=wss://<your-railway-domain>` and rebuild.

> The client works **without** any backend for offline play, so you can deploy the static client first and add the server later.

## Supabase (optional accounts/stats)

The game ships with **local profiles** (localStorage) so it works with zero config. To add cloud accounts:

1. Create a free project at [supabase.com](https://supabase.com).
2. Copy `.env.example` → `.env` and set `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (anon key only — never the service-role key).
3. Create a `profiles` table (`id uuid, name text, kills int, deaths int, matches int, xp int`) with RLS allowing anon read/write for your app, then wire auth in `client/src/main.js` (`Profile` object).

## Graphics settings

Low / Medium / High in Settings — controls pixel ratio. All maps use instanced ground + shared materials for mobile performance.

## Troubleshooting

- **"Server unreachable"** in Online → start `npm run dev:server` first.
- **Two-player test:** open two tabs → Create Room (tab 1) → Join with code (tab 2) → Start Match.
- **Port busy:** change `PORT` in server env or kill the process on 2567.
