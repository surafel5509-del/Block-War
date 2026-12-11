// BLOCK WAR — AI bots (offline mode)
// Bots: pick waypoints, seek player when in LOS/range, strafe, shoot with accuracy/reaction by difficulty.
import * as THREE from 'three';
import { makeCharacter, animateCharacter } from './Characters.js';
import { WEAPONS, DIFFICULTIES, PLAYER_HEALTH } from '../../../shared/constants.js';

const BOT_NAMES = ['Viper', 'Ghost', 'Raptor', 'Havoc', 'Titan', 'Echo', 'Falcon', 'Storm', 'Wolf', 'Blaze'];
const BOT_WEAPONS = ['rifle', 'smg', 'shotgun', 'rifle', 'lmg', 'pistol', 'rifle', 'smg'];

export class Bot {
  constructor(scene, world, name, skin, weaponId, diff) {
    this.name = name;
    this.weaponId = weaponId;
    this.diff = DIFFICULTIES[diff] || DIFFICULTIES.normal;
    this.health = this.diff.botHealth;
    this.maxHealth = this.diff.botHealth;
    this.alive = true;
    this.kills = 0; this.deaths = 0; this.score = 0;
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.grounded = true;
    this.target = null; // waypoint
    this.repathT = 0;
    this.reactT = 0;
    this.shotT = 0;
    this.strafeDir = 1;
    this.strafeT = 0;
    this.ammo = WEAPONS[weaponId].magSize;
    this.reserve = WEAPONS[weaponId].reserve;
    this.reloadT = 0;
    this.respawnT = 0;
    this.mesh = makeCharacter(skin, name);
    scene.add(this.mesh);
    this.world = world;
    this._pickWaypoint();
  }
  _pickWaypoint() {
    const wps = this.world.waypoints;
    this.target = wps[Math.floor(Math.random() * wps.length)].clone();
  }
  spawn(pos) {
    this.pos.copy(pos);
    this.health = this.maxHealth;
    this.alive = true;
    this.ammo = WEAPONS[this.weaponId].magSize;
    this.reserve = WEAPONS[this.weaponId].reserve;
    this.mesh.visible = true;
    this.mesh.position.copy(this.pos);
  }
  damage(amount) {
    if (!this.alive) return false;
    this.health -= amount;
    if (this.health <= 0) {
      this.alive = false;
      this.deaths += 1;
      this.respawnT = 3;
      this.mesh.visible = false;
      return true; // died
    }
    return false;
  }
  // Returns true if bot fired this frame (caller handles tracer/sound)
  update(dt, playerPos, playerAlive, onShoot, onHitPlayer) {
    if (!this.alive) {
      this.respawnT -= dt;
      if (this.respawnT <= 0) {
        const s = this.world.spawns[Math.floor(Math.random() * this.world.spawns.length)];
        this.spawn(s);
      }
      return;
    }
    const w = WEAPONS[this.weaponId];
    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.pos);
    const distToPlayer = toPlayer.length();
    const canSee = playerAlive && distToPlayer < 70 && this.world.hasLOS(
      new THREE.Vector3(this.pos.x, this.pos.y + 1.5, this.pos.z),
      new THREE.Vector3(playerPos.x, playerPos.y + 1.2, playerPos.z)
    );
    // Movement target
    let moveTarget = this.target;
    if (canSee && distToPlayer < 45) {
      // Combat: keep mid-range, strafe
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0.8 + Math.random() * 1.2; }
      const side = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).normalize().multiplyScalar(this.strafeDir * 6);
      moveTarget = new THREE.Vector3().addVectors(this.pos, side);
      if (distToPlayer > 30) moveTarget.add(toPlayer.clone().normalize().multiplyScalar(8));
      if (distToPlayer < 8) moveTarget.sub(toPlayer.clone().normalize().multiplyScalar(8));
      this.yaw = Math.atan2(-toPlayer.x, -toPlayer.z);
    } else {
      const d = new THREE.Vector3().subVectors(this.target, this.pos);
      if (d.length() < 3) this._pickWaypoint();
      else this.yaw = Math.atan2(-d.x, -d.z);
    }
    // Move toward target
    const desired = new THREE.Vector3().subVectors(moveTarget, this.pos);
    desired.y = 0;
    const speed = 4.2 * this.diff.botSpeed;
    if (desired.length() > 0.5) {
      desired.normalize().multiplyScalar(speed);
      this.vel.x += (desired.x - this.vel.x) * Math.min(1, dt * 6);
      this.vel.z += (desired.z - this.vel.z) * Math.min(1, dt * 6);
    } else { this.vel.x *= 0.9; this.vel.z *= 0.9; }
    // Gravity
    this.vy -= 22 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= 1.7) { this.pos.y = 1.7; this.vy = 0; this.grounded = true; }
    // Integrate + collide
    let nx = this.pos.x + this.vel.x * dt;
    let nz = this.pos.z + this.vel.z * dt;
    const c = this.world.collide(nx, nz, 0.45);
    this.pos.x = c.x; this.pos.z = c.z;
    // Jump occasionally when stuck
    if (this.grounded && Math.random() < dt * 0.15 && !canSee) { this.vy = 8; this.grounded = false; }
    // Face movement smoothly
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
    animateCharacter(this.mesh, dt, this.vel.length(), this.grounded);
    // Shooting
    this.shotT -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const need = w.magSize - this.ammo;
        const take = Math.min(need, this.reserve);
        this.ammo += take; this.reserve -= take;
      }
      return;
    }
    if (canSee) {
      this.reactT -= dt;
      if (this.reactT <= 0) {
        if (this.ammo <= 0) {
          if (this.reserve > 0) this.reloadT = w.reloadTime;
          return;
        }
        if (this.shotT <= 0) {
          this.shotT = 1 / w.fireRate;
          this.ammo -= 1;
          // Accuracy roll
          const hit = Math.random() < this.diff.botAccuracy * (distToPlayer > 40 ? 0.6 : 1);
          const dmg = w.damage * this.diff.botDamage * (0.85 + Math.random() * 0.3);
          onShoot(this, hit, dmg, distToPlayer);
          if (hit) onHitPlayer(dmg);
          this.reactT = this.diff.botReaction * 0.3; // small re-aim delay
        }
      }
    } else {
      this.reactT = this.diff.botReaction;
    }
  }
  dispose(scene) { scene.remove(this.mesh); }
}

export function createBots(scene, world, count, difficulty) {
  const bots = [];
  const skins = ['soldier', 'desert', 'arctic', 'night', 'crimson', 'gold'];
  for (let i = 0; i < count; i++) {
    const b = new Bot(scene, world, BOT_NAMES[i % BOT_NAMES.length] + (i >= BOT_NAMES.length ? ' ' + (i + 1) : ''),
      skins[i % skins.length], BOT_WEAPONS[i % BOT_WEAPONS.length], difficulty);
    const s = world.spawns[(i * 3 + 2) % world.spawns.length];
    b.spawn(s);
    bots.push(b);
  }
  return bots;
}
