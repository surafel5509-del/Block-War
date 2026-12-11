// BLOCK WAR — authoritative Colyseus GameRoom
// Server owns: positions, health, damage, kills, timer, ammo.
// Clients only send intents (move, shoot, reload). Server validates everything.
import { Room } from 'colyseus';
import { Schema, MapSchema, defineTypes } from '@colyseus/schema';
import { MAX_PLAYERS, MATCH_DURATION, PLAYER_HEALTH, WEAPONS, WORLD_HALF, PLAYER_SPEED_RUN } from '../../../shared/constants.js';

class PlayerState extends Schema {
  constructor() {
    super();
    this.name = 'Player';
    this.skin = 'soldier';
    this.health = PLAYER_HEALTH;
    this.alive = true;
    this.kills = 0;
    this.deaths = 0;
    this.score = 0;
    this.x = 0; this.y = 1.7; this.z = 0;
    this.yaw = 0; this.pitch = 0;
    this.weapon = 'rifle';
    this.ammo = 30;
    this.reserve = 120;
    this.crouching = false;
    this.sprinting = false;
    this.respawnAt = 0;
  }
}
defineTypes(PlayerState, {
  name: 'string', skin: 'string', health: 'number', alive: 'boolean',
  kills: 'number', deaths: 'number', score: 'number',
  x: 'number', y: 'number', z: 'number', yaw: 'number', pitch: 'number',
  weapon: 'string', ammo: 'number', reserve: 'number',
  crouching: 'boolean', sprinting: 'boolean', respawnAt: 'number'
});

class MatchState extends Schema {
  constructor() {
    super();
    this.timeLeft = MATCH_DURATION;
    this.mapId = 'city';
    this.phase = 'lobby'; // lobby | playing | ended
    this.winner = '';
  }
}
defineTypes(MatchState, {
  timeLeft: 'number', mapId: 'string', phase: 'string', winner: 'string'
});

class GameState extends Schema {
  constructor() {
    super();
    this.players = new MapSchema();
    this.match = new MatchState();
  }
}
defineTypes(GameState, { players: { map: PlayerState }, match: MatchState });

// Simple deterministic spawn points (same layout as client maps)
function spawnPoints(mapId) {
  const base = [
    [-50, -50], [50, -50], [-50, 50], [50, 50],
    [0, -55], [0, 55], [-55, 0], [55, 0],
    [-30, -30], [30, 30], [-30, 30], [30, -30],
    [0, 0], [-15, 0], [15, 0], [0, -15]
  ];
  return base.map(([x, z]) => ({ x, y: 1.7, z }));
}

export class GameRoom extends Room {
  constructor() {
    super();
    this.maxClients = MAX_PLAYERS;
    this.setState(new GameState());
    this._lastMove = new Map();   // sessionId -> {x,z,t}
    this._lastShot = new Map();   // sessionId -> timestamp
    this._reloadUntil = new Map();
    this._timer = null;
    this._spawnIdx = 0;
  }

  onCreate(options = {}) {
    this.state.match.mapId = options.mapId || 'city';
    this.state.match.phase = 'lobby';
    this.state.match.timeLeft = MATCH_DURATION;

    this.onMessage('join', (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      if (typeof msg.name === 'string') p.name = msg.name.slice(0, 16) || 'Player';
      if (typeof msg.skin === 'string') p.skin = msg.skin;
      if (typeof msg.mapId === 'string' && this.state.match.phase === 'lobby') {
        this.state.match.mapId = msg.mapId;
      }
      this.broadcast('lobby', { count: this.clients.length, max: MAX_PLAYERS });
    });

    this.onMessage('start', (client) => {
      if (this.state.match.phase !== 'lobby') return;
      if (this.clients.length < 1) return;
      this._startMatch();
    });

    this.onMessage('move', (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.alive || this.state.match.phase !== 'playing') return;
      // Validate numbers
      const x = Number(msg.x), y = Number(msg.y), z = Number(msg.z);
      const yaw = Number(msg.yaw), pitch = Number(msg.pitch);
      if (![x, y, z, yaw, pitch].every(Number.isFinite)) return;
      // Bounds check
      if (Math.abs(x) > WORLD_HALF + 5 || Math.abs(z) > WORLD_HALF + 5 || y < 0.5 || y > 40) return;
      // Speed check: max plausible distance per update (allow jump/fall)
      const now = Date.now();
      const last = this._lastMove.get(client.sessionId);
      if (last) {
        const dt = Math.max(0.016, (now - last.t) / 1000);
        const dx = x - last.x, dz = z - last.z;
        const dist = Math.hypot(dx, dz);
        const maxDist = PLAYER_SPEED_RUN * dt * 2.5 + 1.5; // generous but blocks teleport/speed hacks
        if (dist > maxDist) return; // reject cheating move
      }
      this._lastMove.set(client.sessionId, { x, z, t: now });
      p.x = x; p.y = y; p.z = z;
      p.yaw = yaw; p.pitch = Math.max(-1.5, Math.min(1.5, pitch));
      p.crouching = !!msg.crouching;
      p.sprinting = !!msg.sprinting;
      if (typeof msg.weapon === 'string' && WEAPONS[msg.weapon]) p.weapon = msg.weapon;
    });

    this.onMessage('shoot', (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.alive || this.state.match.phase !== 'playing') return;
      const w = WEAPONS[p.weapon] || WEAPONS.rifle;
      const now = Date.now();
      const lastShot = this._lastShot.get(client.sessionId) || 0;
      const minInterval = 1000 / w.fireRate;
      if (now - lastShot < minInterval * 0.85) return; // fire-rate cheat
      if (p.ammo <= 0) return;
      if (this._reloadUntil.get(client.sessionId) > now) return;
      this._lastShot.set(client.sessionId, now);
      p.ammo -= 1;

      // Authoritative hit validation: ray from player eye along yaw/pitch
      const ox = p.x, oy = p.y, oz = p.z;
      const dir = {
        x: -Math.sin(p.yaw) * Math.cos(p.pitch),
        y: Math.sin(p.pitch),
        z: -Math.cos(p.yaw) * Math.cos(p.pitch)
      };
      let best = null, bestDist = w.range;
      for (const [sid, other] of this.state.players) {
        if (sid === client.sessionId || !other.alive) continue;
        // Vector to target center (approx chest height)
        const tx = other.x - ox, ty = (other.y - 0.7) - oy, tz = other.z - oz;
        const t = tx * dir.x + ty * dir.y + tz * dir.z;
        if (t < 0 || t > w.range) continue;
        const px = ox + dir.x * t, py = oy + dir.y * t, pz = oz + dir.z * t;
        const d = Math.hypot(other.x - px, (other.y - 0.7) - py, other.z - pz);
        if (d < 1.1 && t < bestDist) { best = { sid, other, dist: t }; bestDist = t; }
      }
      // Broadcast shot for effects (muzzle, tracer, sound)
      this.broadcast('shot', { id: client.sessionId, weapon: p.weapon, x: ox, y: oy, z: oz, yaw: p.yaw, pitch: p.pitch });
      if (best) {
        // Headshot approx: if ray passes near head height
        const headY = best.other.y + 0.35;
        const hitHead = Math.abs((oy + dir.y * best.dist) - headY) < 0.35;
        const dmg = Math.round(w.damage * (hitHead ? w.headshotMult : 1) * (best.dist > 40 ? 0.7 : 1));
        best.other.health = Math.max(0, best.other.health - dmg);
        this.broadcast('hit', { victim: best.sid, attacker: client.sessionId, damage: dmg, headshot: hitHead, health: Math.max(0, best.other.health) });
        if (best.other.health <= 0) {
          best.other.alive = false;
          best.other.deaths += 1;
          best.other.respawnAt = Date.now() + 3000;
          p.kills += 1;
          p.score += 100 + (hitHead ? 50 : 0);
          this.broadcast('kill', { killer: client.sessionId, killerName: p.name, victim: best.sid, victimName: best.other.name, headshot: hitHead });
        }
      }
      if (p.ammo === 0) this._autoReload(client.sessionId);
    });

    this.onMessage('reload', (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.alive) return;
      this._autoReload(client.sessionId);
    });

    this.onMessage('switch', (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      if (typeof msg.weapon === 'string' && WEAPONS[msg.weapon]) {
        p.weapon = msg.weapon;
        const w = WEAPONS[msg.weapon];
        p.ammo = Math.min(p.ammo, w.magSize);
        this.broadcast('switch', { id: client.sessionId, weapon: msg.weapon });
      }
    });

    this.onMessage('chat', (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || typeof msg.text !== 'string') return;
      const text = msg.text.slice(0, 80).trim();
      if (!text) return;
      this.broadcast('chat', { id: client.sessionId, name: p.name, text });
    });

    this.onMessage('ping', (client) => client.send('pong', { t: Date.now() }));
  }

  _autoReload(sessionId) {
    const p = this.state.players.get(sessionId);
    if (!p) return;
    const w = WEAPONS[p.weapon] || WEAPONS.rifle;
    if (p.ammo >= w.magSize || p.reserve <= 0) return;
    this._reloadUntil.set(sessionId, Date.now() + w.reloadTime * 1000);
    this.broadcast('reload', { id: sessionId, weapon: p.weapon });
    setTimeout(() => {
      const pp = this.state.players.get(sessionId);
      if (!pp || !pp.alive) return;
      const need = w.magSize - pp.ammo;
      const take = Math.min(need, pp.reserve);
      pp.ammo += take;
      pp.reserve -= take;
      this.broadcast('reloaded', { id: sessionId, ammo: pp.ammo, reserve: pp.reserve });
    }, w.reloadTime * 1000);
  }

  _startMatch() {
    this.state.match.phase = 'playing';
    this.state.match.timeLeft = MATCH_DURATION;
    const spawns = spawnPoints(this.state.match.mapId);
    let i = 0;
    for (const [, p] of this.state.players) {
      const s = spawns[i++ % spawns.length];
      p.x = s.x; p.y = s.y; p.z = s.z;
      p.health = PLAYER_HEALTH; p.alive = true;
      p.kills = 0; p.deaths = 0; p.score = 0;
      const w = WEAPONS[p.weapon] || WEAPONS.rifle;
      p.ammo = w.magSize; p.reserve = w.reserve;
    }
    this.broadcast('matchStart', { mapId: this.state.match.mapId, duration: MATCH_DURATION });
    if (this._timer) clearInterval(this._timer);
    this._timer = setInterval(() => {
      if (this.state.match.phase !== 'playing') return;
      this.state.match.timeLeft -= 1;
      // Respawn dead players
      const now = Date.now();
      for (const [, p] of this.state.players) {
        if (!p.alive && p.respawnAt && now >= p.respawnAt) {
          const s = spawns[Math.floor(Math.random() * spawns.length)];
          p.x = s.x; p.y = s.y; p.z = s.z;
          p.health = PLAYER_HEALTH; p.alive = true; p.respawnAt = 0;
          const w = WEAPONS[p.weapon] || WEAPONS.rifle;
          p.ammo = w.magSize; p.reserve = w.reserve;
          this.broadcast('respawn', { id: p.name });
        }
      }
      if (this.state.match.timeLeft <= 0) {
        this.state.match.phase = 'ended';
        let winner = '', best = -1;
        for (const [, p] of this.state.players) {
          if (p.kills > best) { best = p.kills; winner = p.name; }
        }
        this.state.match.winner = winner;
        this.broadcast('matchEnd', { winner });
        clearInterval(this._timer);
      }
    }, 1000);
  }

  onJoin(client, options) {
    const p = new PlayerState();
    p.name = (options.name || 'Player').slice(0, 16);
    p.skin = options.skin || 'soldier';
    p.weapon = options.weapon || 'rifle';
    const w = WEAPONS[p.weapon] || WEAPONS.rifle;
    p.ammo = w.magSize; p.reserve = w.reserve;
    const spawns = spawnPoints(this.state.match.mapId);
    const s = spawns[this._spawnIdx++ % spawns.length];
    p.x = s.x; p.y = s.y; p.z = s.z;
    this.state.players.set(client.sessionId, p);
    this.broadcast('lobby', { count: this.clients.length, max: MAX_PLAYERS });
  }

  onLeave(client) {
    this.state.players.delete(client.sessionId);
    this._lastMove.delete(client.sessionId);
    this._lastShot.delete(client.sessionId);
    this.broadcast('lobby', { count: this.clients.length, max: MAX_PLAYERS });
    if (this.clients.length === 0 && this._timer) {
      clearInterval(this._timer);
      this.state.match.phase = 'lobby';
      this.state.match.timeLeft = MATCH_DURATION;
    }
  }

  onDispose() {
    if (this._timer) clearInterval(this._timer);
  }
}
