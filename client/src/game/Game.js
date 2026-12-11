// BLOCK WAR — core game engine (player, shooting, modes, HUD sync)
import * as THREE from 'three';
import { World } from './World.js';
import { Effects } from './Effects.js';
import { ViewModel, spreadDirection } from './Weapons.js';
import { createBots } from './Bots.js';
import { makeCharacter, animateCharacter } from './Characters.js';
import { WEAPONS, WEAPON_ORDER, PLAYER_HEALTH, PLAYER_SPEED_WALK, PLAYER_SPEED_RUN, PLAYER_SPEED_CROUCH, PLAYER_RADIUS, GRAVITY, JUMP_VELOCITY, WORLD_HALF, SKINS } from '../../../shared/constants.js';

const $ = (id) => document.getElementById(id);

export class Game {
  constructor(container, audio, settings, profile, callbacks = {}) {
    this.container = container;
    this.audio = audio;
    this.settings = settings;
    this.profile = profile;
    this.cb = callbacks;
    this.running = false;
    this.mode = 'offline'; // offline | online
    this.net = null;
    this.bots = [];
    this.remotes = new Map(); // sessionId -> {mesh, lastX...}
    this.keys = {};
    this.touch = { moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, firing: false, sprint: false, crouch: false };
    this._initThree();
    this._bindInput();
    this._loop = this._loop.bind(this);
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 400);
    this.camera.position.set(0, 1.7, 0);
    this.scene.add(this.camera);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.settings.graphics === 'low' ? 1 : this.settings.graphics === 'medium' ? 1.35 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);
    this.hemi = new THREE.HemisphereLight(0xa9c9f7, 0x4f3d2a, 1.5);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.26);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffe2b1, 3.1);
    this.sun.position.set(-34, 52, 24);
    this.sun.castShadow = this.settings.graphics !== 'low';
    this.sun.shadow.mapSize.set(this.settings.graphics === 'high' ? 2048 : 1024, this.settings.graphics === 'high' ? 2048 : 1024);
    this.sun.shadow.camera.left = -72; this.sun.shadow.camera.right = 72;
    this.sun.shadow.camera.top = 72; this.sun.shadow.camera.bottom = -72;
    this.sun.shadow.bias = -0.00018;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.sun);
    this.effects = new Effects(this.scene);
    this.viewModel = new ViewModel(this.camera);
    this.world = null;
    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
    });
  }

  // ---------- lifecycle ----------
  showMenuPreview(mapId = 'city') {
    if (this.running || this.menuPreview) return;
    this._cleanup();
    this.menuPreview = true;
    this.viewModel.group.visible = false;
    this._setupWorld(mapId);
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
    this._menuTime = 0;
    const render = () => {
      if (!this.menuPreview || this.running) return;
      requestAnimationFrame(render);
      const t = this._menuTime += 0.0022;
      this.camera.position.set(Math.sin(t) * 42, 20 + Math.sin(t * 0.55) * 1.4, Math.cos(t) * 42);
      this.camera.lookAt(0, 2.6, 0);
      this.world?.update(1 / 60);
      this.renderer.render(this.scene, this.camera);
    };
    render();
  }
  startOffline(opts) {
    this.menuPreview = false;
    this.viewModel.group.visible = true;
    this.camera.fov = 75;
    this.camera.updateProjectionMatrix();
    this._cleanup();
    this.mode = 'offline';
    this.mapId = opts.mapId;
    this._setupWorld(opts.mapId);
    this._resetPlayer(opts);
    this.bots = createBots(this.scene, this.world, opts.botCount, opts.difficulty);
    this.timeLeft = opts.duration;
    this.matchDuration = opts.duration;
    this.playerKills = 0; this.playerDeaths = 0;
    this.running = true;
    this.paused = false;
    this._lastT = performance.now();
    requestAnimationFrame(this._loop);
    this._hudShow(true);
    this._msg('MATCH START — GOOD LUCK, SOLDIER!');
    this.audio.startMusic();
  }
  startOnline(net, opts) {
    this.menuPreview = false;
    this.viewModel.group.visible = true;
    this.camera.fov = 75;
    this.camera.updateProjectionMatrix();
    this._cleanup();
    this.mode = 'online';
    this.net = net;
    this.mapId = opts.mapId;
    this._setupWorld(opts.mapId);
    this._resetPlayer(opts);
    this.running = true;
    this.paused = false;
    this._lastT = performance.now();
    requestAnimationFrame(this._loop);
    this._hudShow(true);
    this._bindNet();
    this.audio.startMusic();
  }
  stop() {
    this.running = false;
    this.menuPreview = false;
    this._cleanup();
    this._hudShow(false);
    this.audio.stopMusic();
    document.exitPointerLock?.();
    this.viewModel.group.visible = false;
    this.showMenuPreview('city');
  }
  _cleanup() {
    if (this.world) { this.world.dispose(); this.world = null; }
    for (const b of this.bots) b.dispose(this.scene);
    this.bots = [];
    for (const [, r] of this.remotes) this.scene.remove(r.mesh);
    this.remotes.clear();
    this._unbindNet();
  }
  _setupWorld(mapId) {
    const skies = {
      city: { sky: 0xa8bbd1, fog: 0x9daec0, ground: 0x726c60, hemi: 0xc7dcff, sun: 0xffd7a1 },
      desert: { sky: 0xe7c990, fog: 0xc9a976, ground: 0x9b7543, hemi: 0xffe6b6, sun: 0xffc36a },
      forest: { sky: 0x91a994, fog: 0x73836f, ground: 0x485d3a, hemi: 0xc8e7cd, sun: 0xffe0ab }
    };
    const tone = skies[mapId] || skies.city;
    this.scene.background = new THREE.Color(tone.sky);
    this.scene.fog = new THREE.FogExp2(tone.fog, mapId === 'forest' ? 0.006 : 0.0045);
    this.hemi.color.setHex(tone.hemi);
    this.sun.color.setHex(tone.sun);
    this.world = new World(this.scene, mapId, this.settings.graphics);
  }
  _resetPlayer(opts) {
    const s = this.world.spawns[0];
    this.pos = s.clone();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = Math.PI; // face center
    this.pitch = 0;
    this.health = PLAYER_HEALTH;
    this.alive = true;
    this.grounded = true;
    this.crouching = false;
    this.sprinting = false;
    this.name = opts.name || 'Player';
    this.skin = opts.skin || 'soldier';
    this.weapons = {};
    for (const id of WEAPON_ORDER) this.weapons[id] = { ammo: WEAPONS[id].magSize, reserve: WEAPONS[id].reserve };
    this.weaponId = opts.weapon || 'rifle';
    this.viewModel.switchTo(this.weaponId);
    this.firing = false;
    this.shotCooldown = 0;
    this.reloadT = 0;
    this.lastDamageT = -99;
    this.deathT = 0;
    this.stepT = 0;
    this._updateWeaponHUD();
  }

  // ---------- input ----------
  _bindInput() {
    addEventListener('keydown', (e) => {
      if (!this.running) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyR') this.reload();
      if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.slice(5));
        if (n >= 1 && n <= 6) this.switchWeapon(WEAPON_ORDER[n - 1]);
      }
      if (e.code === 'KeyT') { $('chat-box')?.classList.remove('hidden'); $('chat-input')?.focus(); }
      if (e.code === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    addEventListener('mousemove', (e) => {
      if (!this.running || this.paused || document.pointerLockElement !== this.renderer.domElement) return;
      const s = 0.0022 * (this.settings.sensitivity || 1);
      this.yaw -= e.movementX * s;
      this.pitch -= e.movementY * s;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    });
    addEventListener('mousedown', (e) => {
      if (!this.running || this.paused) return;
      if (document.pointerLockElement !== this.renderer.domElement && !this._isTouch()) {
        this.renderer.domElement.requestPointerLock?.();
        return;
      }
      if (e.button === 0) this.firing = true;
      if (e.button === 2) this.ads = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
      if (e.button === 2) this.ads = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => {
      if (!this.running) return;
      const i = WEAPON_ORDER.indexOf(this.weaponId);
      const n = (i + (e.deltaY > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
      this.switchWeapon(WEAPON_ORDER[n]);
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.running && document.pointerLockElement !== this.renderer.domElement && !this._isTouch() && !this.paused) {
        this.pause(true);
      }
    });
    this.ads = false;
    this._bindTouch();
  }
  _isTouch() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }
  _bindTouch() {
    const joy = $('joystick'), knob = $('joystick-knob');
    if (!joy) return;
    let joyId = null, lookId = null, lx = 0, ly = 0;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
    joy.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; joyId = t.identifier; }, { passive: true });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          const r = joy.getBoundingClientRect();
          let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
          const m = Math.hypot(dx, dy), max = 45;
          if (m > max) { dx = dx / m * max; dy = dy / m * max; }
          setKnob(dx, dy);
          this.touch.moveX = dx / max; this.touch.moveY = dy / max;
        } else if (t.identifier === lookId) {
          const s = 0.005 * (this.settings.sensitivity || 1);
          this.yaw -= (t.clientX - lx) * s;
          this.pitch -= (t.clientY - ly) * s;
          this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
          lx = t.clientX; ly = t.clientY;
        }
      }
      if (this.running) e.preventDefault();
    }, { passive: false });
    addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) { joyId = null; this.touch.moveX = 0; this.touch.moveY = 0; setKnob(0, 0); }
        if (t.identifier === lookId) lookId = null;
      }
    });
    const look = $('touch-look');
    look?.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; lookId = t.identifier; lx = t.clientX; ly = t.clientY; }, { passive: true });
    const bind = (id, down, up) => {
      const el = $(id); if (!el) return;
      el.addEventListener('touchstart', (e) => { e.preventDefault(); down(); el.classList.add('on'); }, { passive: false });
      el.addEventListener('touchend', (e) => { e.preventDefault(); up?.(); el.classList.remove('on'); }, { passive: false });
    };
    bind('t-shoot', () => { this.firing = true; }, () => { this.firing = false; });
    bind('t-jump', () => this.jump());
    bind('t-reload', () => this.reload());
    bind('t-weapon', () => { const i = WEAPON_ORDER.indexOf(this.weaponId); this.switchWeapon(WEAPON_ORDER[(i + 1) % WEAPON_ORDER.length]); });
    bind('t-sprint', () => { this.touch.sprint = !this.touch.sprint; });
    bind('t-crouch', () => { this.touch.crouch = !this.touch.crouch; });
    bind('t-pause', () => this.pause(true));
  }
  jump() {
    if (this.alive && this.grounded) { this.vy = JUMP_VELOCITY; this.grounded = false; this.audio.jump(); }
  }
  reload() {
    if (!this.alive || this.reloadT > 0) return;
    const w = WEAPONS[this.weaponId], st = this.weapons[this.weaponId];
    if (st.ammo >= w.magSize || st.reserve <= 0) return;
    if (this.mode === 'online') { this.net?.send('reload'); this.audio.reload(); return; }
    this.reloadT = w.reloadTime;
    this.audio.reload();
    this._updateWeaponHUD();
  }
  switchWeapon(id) {
    if (!WEAPONS[id] || id === this.weaponId) return;
    this.weaponId = id;
    this.viewModel.switchTo(id);
    this.reloadT = 0;
    if (this.mode === 'online') this.net?.send('switch', { weapon: id });
    this._updateWeaponHUD();
  }
  pause(on) {
    if (!this.running) return;
    this.paused = on;
    this.firing = false;
    if (on) { document.exitPointerLock?.(); this.cb.onPause?.(); }
    else { this._lastT = performance.now(); this.cb.onResume?.(); }
  }

  // ---------- net ----------
  _bindNet() {
    if (!this.net) return;
    this.net.on('shot', (m) => {
      if (m.id === this.net.room?.sessionId) return; // own shot handled locally
      const from = new THREE.Vector3(m.x, m.y, m.z);
      const dir = new THREE.Vector3(-Math.sin(m.yaw) * Math.cos(m.pitch), Math.sin(m.pitch), -Math.cos(m.yaw) * Math.cos(m.pitch));
      const to = from.clone().addScaledVector(dir, 60);
      this.effects.tracer(from, to);
      this.audio.shoot(m.weapon);
    });
    this.net.on('hit', (m) => {
      if (m.victim === this.net.room?.sessionId) {
        this.health = Math.max(0, m.health);
        this.lastDamageT = this._elapsed;
        this.audio.hurt();
        this._damageFlash();
        if (this.health <= 0) this._onDeath();
      } else if (m.attacker === this.net.room?.sessionId) {
        this.audio.hit();
        this._hitmarker(m.headshot);
      }
    });
    this.net.on('kill', (m) => {
      this._killfeed(m.killerName, m.victimName, m.headshot);
      if (m.killer === this.net.room?.sessionId) { this.audio.kill(); this.playerKills = (this.playerKills || 0) + 1; }
      if (m.victim === this.net.room?.sessionId) this.playerDeaths = (this.playerDeaths || 0) + 1;
    });
    this.net.on('reload', (m) => { if (m.id !== this.net.room?.sessionId) this.audio.reload(); });
    this.net.on('reloaded', (m) => {
      if (m.id === this.net.room?.sessionId) {
        const st = this.weapons[this.weaponId];
        if (st) { st.ammo = m.ammo; st.reserve = m.reserve; }
        this._updateWeaponHUD();
      }
    });
    this.net.on('matchStart', (m) => { this._msg('MATCH START!'); this.audio.respawn(); });
    this.net.on('matchEnd', (m) => this._endMatch(m.winner));
    this.net.on('chat', (m) => this._chatLog(m.name, m.text));
  }
  _unbindNet() { /* handlers replaced on next bind; safe to leave */ }

  // ---------- main loop ----------
  _loop(now) {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this._lastT) / 1000);
    this._lastT = now;
    this._elapsed = (this._elapsed || 0) + dt;
    if (!this.paused) {
      this._updatePlayer(dt);
      this._updateShooting(dt);
      if (this.mode === 'offline') this._updateOffline(dt);
      else this._updateOnline(dt);
      this._updateTimer(dt);
      this._drawMinimap();
      this._updateHUD();
    }
    this.world?.update(dt);
    this.effects.update(dt);
    this.viewModel.update(dt, this._speed2D() > 0.5, this.ads ? 1 : 0);
    this.renderer.render(this.scene, this.camera);
    this._fps(now);
  }
  applyGraphics() {
    const quality = this.settings.graphics || 'medium';
    const pixel = quality === 'low' ? 1 : quality === 'medium' ? 1.35 : 1.75;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, pixel));
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.sun.castShadow = quality !== 'low';
    this.sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.sun.shadow.needsUpdate = true;
    this.world?.setQuality(quality);
  }
  _speed2D() { return Math.hypot(this.vel.x, this.vel.z); }
  _updatePlayer(dt) {
    if (!this.alive) {
      this.deathT -= dt;
      if (this.deathT <= 0 && this.mode === 'offline') this._respawn();
      // Online respawn is server-driven (position sync); just wait
      this.camera.position.set(this.pos.x, 0.5, this.pos.z);
      return;
    }
    // Input direction
    let ix = 0, iz = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) iz -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) iz += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;
    ix += this.touch.moveX; iz += this.touch.moveY;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) { ix /= mag; iz /= mag; }
    this.crouching = !!(this.keys['KeyC'] || this.keys['ControlLeft'] || this.touch.crouch);
    this.sprinting = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touch.sprint) && !this.crouching && iz < 0.1;
    const speed = this.crouching ? PLAYER_SPEED_CROUCH : this.sprinting ? PLAYER_SPEED_RUN : PLAYER_SPEED_WALK;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // Forward is -Z rotated by yaw
    const wx = (ix * cos - iz * sin) * speed;
    const wz = (ix * sin + iz * cos) * speed * -1 * -1; // careful: derive below
    // Recompute cleanly: forward vector = (-sin(yaw), -cos(yaw)); right = (cos(yaw), -sin(yaw))
    const fx = -sin, fz = -cos, rx = cos, rz = -sin;
    const wishX = (fx * -iz + rx * ix) * speed;
    const wishZ = (fz * -iz + rz * ix) * speed;
    const accel = this.grounded ? 10 : 2.5;
    this.vel.x += (wishX - this.vel.x) * Math.min(1, dt * accel);
    this.vel.z += (wishZ - this.vel.z) * Math.min(1, dt * accel);
    // Jump
    if ((this.keys['Space'] || this.touch.jump) && this.grounded) this.jump();
    this.touch.jump = false;
    // Gravity
    this.vy -= GRAVITY * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= 1.7) { this.pos.y = 1.7; this.vy = 0; this.grounded = true; }
    else this.grounded = false;
    // Move + collide
    let nx = this.pos.x + this.vel.x * dt;
    let nz = this.pos.z + this.vel.z * dt;
    const c = this.world.collide(nx, nz, PLAYER_RADIUS);
    this.pos.x = c.x; this.pos.z = c.z;
    // Camera
    const eyeH = this.crouching ? 1.15 : 1.62;
    this.camera.position.set(this.pos.x, this.pos.y - 1.7 + eyeH + Math.sin(this._elapsed * 10) * 0.02 * (this._speed2D() / 5), this.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    // FOV kick when sprinting / ADS
    const targetFov = this.ads ? 75 / (WEAPONS[this.weaponId].adsZoom || 1.2) : this.sprinting ? 82 : 75;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
    this.camera.updateProjectionMatrix();
    // Footsteps
    if (this._speed2D() > 1 && this.grounded) {
      this.stepT -= dt * this._speed2D();
      if (this.stepT <= 0) { this.audio.step(); this.stepT = 2.2; }
    }
    // Sync to server (throttled to ~20Hz)
    if (this.mode === 'online') {
      this._netT = (this._netT || 0) - dt;
      if (this._netT <= 0) {
        this._netT = 0.05;
        this.net?.send('move', { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: this.pitch, crouching: this.crouching, sprinting: this.sprinting, weapon: this.weaponId });
      }
    }
  }
  _updateShooting(dt) {
    this.shotCooldown -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const w = WEAPONS[this.weaponId], st = this.weapons[this.weaponId];
        const need = w.magSize - st.ammo;
        const take = Math.min(need, st.reserve);
        st.ammo += take; st.reserve -= take;
        this._updateWeaponHUD();
      }
      $('reload-hint')?.classList.toggle('hidden', this.reloadT <= 0);
    }
    if (!this.firing || !this.alive || this.reloadT > 0) return;
    const w = WEAPONS[this.weaponId], st = this.weapons[this.weaponId];
    if (this.shotCooldown > 0) return;
    if (st.ammo <= 0) { this.audio.empty(); this.reload(); this.shotCooldown = 0.3; return; }
    this.shotCooldown = 1 / w.fireRate;
    st.ammo -= 1;
    this.viewModel.kick();
    this.audio.shoot(w.sound || this.weaponId);
    // Recoil: pitch kick
    this.pitch += w.recoil * (0.7 + Math.random() * 0.6);
    this.yaw += (Math.random() - 0.5) * w.recoil * 0.4;
    const origin = this.camera.position.clone();
    const muzzle = this.viewModel.muzzleWorld();
    if (this.mode === 'online') {
      this.net?.send('shoot', {});
      // Local tracer for responsiveness (damage is server-authoritative)
      const dir = new THREE.Vector3();
      spreadDirection(this.yaw, this.pitch, w.spread, dir);
      const hitD = this.world.raycast(origin, dir, w.range);
      const end = origin.clone().addScaledVector(dir, hitD);
      this.effects.tracer(muzzle, end);
      if (hitD < w.range) this.effects.burst(end, 5, 0xffd23c, 3);
      this._updateWeaponHUD();
      return;
    }
    // Offline: hitscan per pellet
    for (let p = 0; p < w.pellets; p++) {
      const dir = new THREE.Vector3();
      spreadDirection(this.yaw, this.pitch, w.spread, dir);
      const wallD = this.world.raycast(origin, dir, w.range);
      // Check bots
      let bestBot = null, bestD = wallD;
      for (const b of this.bots) {
        if (!b.alive) continue;
        const center = new THREE.Vector3(b.pos.x, b.pos.y - 0.6, b.pos.z);
        const to = new THREE.Vector3().subVectors(center, origin);
        const t = to.dot(dir);
        if (t < 0 || t > bestD) continue;
        const closest = origin.clone().addScaledVector(dir, t);
        if (closest.distanceTo(center) < 0.9) { bestBot = b; bestD = t; }
      }
      const end = origin.clone().addScaledVector(dir, bestD);
      this.effects.tracer(muzzle, end);
      if (bestBot) {
        const headshot = Math.random() < 0.18;
        const dmg = w.damage * (headshot ? w.headshotMult : 1) * (0.9 + Math.random() * 0.2);
        const died = bestBot.damage(dmg);
        this.effects.puff(new THREE.Vector3(bestBot.pos.x, bestBot.pos.y - 0.5, bestBot.pos.z));
        this.audio.hit();
        this._hitmarker(headshot);
        if (died) {
          this.playerKills += 1;
          this.audio.kill();
          this._killfeed(this.name, bestBot.name, headshot);
          this.profile.addKill();
        }
      } else if (wallD < w.range) {
        this.effects.burst(end, 6, 0xffd23c, 3);
      }
    }
    this._updateWeaponHUD();
  }
  _updateOffline(dt) {
    const playerPos = new THREE.Vector3(this.pos.x, this.pos.y, this.pos.z);
    for (const b of this.bots) {
      b.update(dt, playerPos, this.alive,
        (bot, hit, dmg, dist) => {
          // Tracer from bot gun toward player (with miss offset)
          const from = new THREE.Vector3(bot.pos.x, bot.pos.y - 0.4, bot.pos.z);
          const to = new THREE.Vector3(playerPos.x, playerPos.y - 0.5, playerPos.z);
          if (!hit) { to.x += (Math.random() - 0.5) * 3; to.y += (Math.random() - 0.5) * 2; to.z += (Math.random() - 0.5) * 3; }
          this.effects.tracer(from, to);
          this.audio.shoot(bot.weaponId);
        },
        (dmg) => {
          if (!this.alive) return;
          this.health -= dmg;
          this.lastDamageT = this._elapsed;
          this.audio.hurt();
          this._damageFlash();
          if (this.health <= 0) {
            this.health = 0;
            this._onDeath();
            const killer = this.bots.reduce((a, b) => (b.kills > (a?.kills ?? -1) ? b : a), null);
            if (killer) { killer.kills += 1; killer.score += 100; this._killfeed(killer.name, this.name, false); }
          }
        }
      );
    }
  }
  _updateOnline(dt) {
    const state = this.net?.room?.state;
    if (!state) return;
    const me = this.net.room.sessionId;
    // Sync my health/ammo from server (authoritative)
    const mine = state.players.get(me);
    if (mine) {
      this.health = mine.health;
      // Keep local ammo display in sync if server reloaded
      const st = this.weapons[mine.weapon];
      if (st && (st.ammo !== mine.ammo || st.reserve !== mine.reserve)) {
        // Only overwrite when not mid-local-shot to avoid jitter; server wins
        st.ammo = mine.ammo; st.reserve = mine.reserve;
        this._updateWeaponHUD();
      }
      if (mine.weapon !== this.weaponId) { this.weaponId = mine.weapon; this.viewModel.switchTo(mine.weapon); this._updateWeaponHUD(); }
      if (!mine.alive && this.alive) this._onDeath();
      if (mine.alive && !this.alive) { this.alive = true; this.audio.respawn(); this._msg('RESPAWNED'); }
    }
    this.timeLeft = state.match.timeLeft;
    // Render remotes
    const seen = new Set();
    for (const [sid, p] of state.players) {
      if (sid === me) continue;
      seen.add(sid);
      let r = this.remotes.get(sid);
      if (!r) {
        r = { mesh: makeCharacter(p.skin, p.name), px: p.x, py: p.y, pz: p.z };
        this.scene.add(r.mesh);
        this.remotes.set(sid, r);
      }
      // Lerp toward server pos
      r.px += (p.x - r.px) * Math.min(1, dt * 12);
      r.py += (p.y - r.py) * Math.min(1, dt * 12);
      r.pz += (p.z - r.pz) * Math.min(1, dt * 12);
      r.mesh.position.set(r.px, r.py - 1.7, r.pz);
      r.mesh.rotation.y = p.yaw;
      r.mesh.visible = p.alive;
      animateCharacter(r.mesh, dt, p.sprinting ? 6 : 3, true);
    }
    for (const [sid, r] of this.remotes) {
      if (!seen.has(sid)) { this.scene.remove(r.mesh); this.remotes.delete(sid); }
    }
  }
  _updateTimer(dt) {
    if (this.mode === 'offline') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        const winner = this._offlineWinner();
        this._endMatch(winner);
      }
    }
  }
  _offlineWinner() {
    let best = { name: this.name, kills: this.playerKills || 0 };
    for (const b of this.bots) if (b.kills > best.kills) best = { name: b.name, kills: b.kills };
    return best.name;
  }
  _onDeath() {
    if (!this.alive) return;
    this.alive = false;
    this.deathT = 3;
    this.firing = false;
    this.playerDeaths = (this.playerDeaths || 0) + 1;
    this.profile.addDeath();
    this._msg('ELIMINATED — RESPAWNING…');
    this.audio.explosion();
    if (this.mode === 'online') this.net?.send('move', { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: this.pitch, crouching: false, sprinting: false, weapon: this.weaponId });
  }
  _respawn() {
    const s = this.world.spawns[Math.floor(Math.random() * this.world.spawns.length)];
    this.pos.copy(s);
    this.vel.set(0, 0, 0); this.vy = 0;
    this.health = PLAYER_HEALTH;
    this.alive = true;
    for (const id of WEAPON_ORDER) { this.weapons[id].ammo = WEAPONS[id].magSize; this.weapons[id].reserve = WEAPONS[id].reserve; }
    this.audio.respawn();
    this._msg('RESPAWNED');
    this._updateWeaponHUD();
  }
  _endMatch(winner) {
    if (this._ended) return;
    this._ended = true;
    this.profile.addMatch(this.playerKills || 0, this.playerDeaths || 0);
    this.cb.onMatchEnd?.({ winner, kills: this.playerKills || 0, deaths: this.playerDeaths || 0 });
  }

  // ---------- HUD ----------
  _hudShow(on) {
    $('hud')?.classList.toggle('hidden', !on);
    $('touch-controls')?.classList.toggle('hidden', !(on && this._isTouch()));
  }
  _updateWeaponHUD() {
    const w = WEAPONS[this.weaponId], st = this.weapons[this.weaponId];
    if ($('weapon-name')) $('weapon-name').textContent = w.name.toUpperCase();
    if ($('ammo-mag')) $('ammo-mag').textContent = st.ammo;
    if ($('ammo-reserve')) $('ammo-reserve').textContent = st.reserve;
    document.querySelectorAll('.wslot').forEach(el => el.classList.toggle('active', el.dataset.w === this.weaponId));
  }
  _updateHUD() {
    if ($('health-fill')) {
      $('health-fill').style.width = Math.max(0, this.health) + '%';
      $('health-fill').style.background = this.health > 50 ? 'linear-gradient(90deg,#3ddc5a,#7dff6a)' : this.health > 25 ? 'linear-gradient(90deg,#ffb020,#ffd23c)' : 'linear-gradient(90deg,#ff4d5e,#ff8a95)';
    }
    if ($('health-num')) $('health-num').textContent = Math.ceil(Math.max(0, this.health));
    if ($('hud-timer')) {
      const t = Math.max(0, Math.ceil(this.timeLeft || 0));
      $('hud-timer').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    }
    if ($('hud-score')) $('hud-score').textContent = `${this.playerKills || 0} — ${this.playerDeaths || 0}`;
    if ($('hud-players')) {
      const n = this.mode === 'offline' ? 1 + this.bots.length : (this.net?.room?.state?.players?.size || 1);
      $('hud-players').textContent = n + ' PLAYERS';
    }
  }
  _killfeed(killer, victim, headshot) {
    const feed = $('killfeed'); if (!feed) return;
    const div = document.createElement('div');
    div.className = 'kill-item';
    div.innerHTML = `<b>${killer}</b> ${headshot ? '🎯' : '🔫'} ${victim}`;
    feed.prepend(div);
    setTimeout(() => div.remove(), 4000);
    while (feed.children.length > 5) feed.lastChild.remove();
  }
  _hitmarker(headshot) {
    const h = $('hitmarker'); if (!h) return;
    h.classList.remove('hidden');
    h.style.color = headshot ? '#ffb020' : '#fff';
    setTimeout(() => h.classList.add('hidden'), 120);
  }
  _damageFlash() {
    const v = $('damage-vignette'); if (!v) return;
    v.style.boxShadow = 'inset 0 0 120px rgba(255,30,40,0.55)';
    setTimeout(() => { v.style.boxShadow = 'inset 0 0 120px rgba(255,30,40,0)'; }, 180);
  }
  _msg(t) {
    const m = $('hud-msg'); if (!m) return;
    m.textContent = t;
    setTimeout(() => { if (m.textContent === t) m.textContent = ''; }, 2500);
  }
  _chatLog(name, text) {
    const log = $('chat-log'); if (!log) return;
    const d = document.createElement('div');
    d.innerHTML = `<b style="color:var(--amber)">${name}:</b> ${text.replace(/</g, '&lt;')}`;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  }
  _drawMinimap() {
    const cv = $('minimap'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const S = cv.width, half = WORLD_HALF;
    ctx.fillStyle = 'rgba(10,14,20,0.9)';
    ctx.fillRect(0, 0, S, S);
    const toMap = (x, z) => [(x + half) / (half * 2) * S, (z + half) / (half * 2) * S];
    // Walls
    ctx.fillStyle = '#3a4a5f';
    for (const c of this.world.colliders) {
      if (c.maxY < 0.5 || (c.maxX - c.minX) > 100) continue;
      const [x1, y1] = toMap(c.minX, c.minZ);
      const [x2, y2] = toMap(c.maxX, c.maxZ);
      ctx.fillRect(x1, y1, Math.max(2, x2 - x1), Math.max(2, y2 - y1));
    }
    // Enemies
    ctx.fillStyle = '#ff4d5e';
    const dot = (x, z, r = 3) => { const [mx, my] = toMap(x, z); ctx.beginPath(); ctx.arc(mx, my, r, 0, 7); ctx.fill(); };
    if (this.mode === 'offline') for (const b of this.bots) if (b.alive) dot(b.pos.x, b.pos.z);
    else for (const [, r] of this.remotes) dot(r.px, r.pz);
    // Player (white, with facing)
    const [px, py] = toMap(this.pos.x, this.pos.z);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, py);
    ctx.lineTo(px - Math.sin(this.yaw) * 12, py - Math.cos(this.yaw) * 12); ctx.stroke();
  }
  _fps(now) {
    this._frames = (this._frames || 0) + 1;
    if (now - (this._fpsT || 0) > 500) {
      const fps = Math.round(this._frames * 1000 / (now - (this._fpsT || now)));
      this._frames = 0; this._fpsT = now;
      if ($('fps-counter') && !this.settings.showFps) $('fps-counter').classList.add('hidden');
      if ($('fps-counter') && this.settings.showFps) { $('fps-counter').classList.remove('hidden'); $('fps-counter').textContent = fps + ' FPS'; }
    }
  }
  dispose() { this.stop(); this.renderer.dispose(); }
}
