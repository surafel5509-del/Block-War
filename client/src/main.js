// BLOCK WAR — app entry: menus, profile, settings, game wiring
import './style.css';
import { Game } from './game/Game.js';
import { Net } from './game/Net.js';
import { AudioEngine } from './audio/Audio.js';
import { WEAPONS, WEAPON_ORDER, SKINS, MAPS } from '../../shared/constants.js';

const $ = (id) => document.getElementById(id);
const show = (id) => { document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden')); if (id) $(id)?.classList.remove('hidden'); };
const toast = (t) => { const el = $('toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2500); };

// ---------- profile (local + optional Supabase) ----------
const Profile = {
  data: JSON.parse(localStorage.getItem('blockwar_profile') || '{"name":"Player","skin":"soldier","weapon":"rifle","kills":0,"deaths":0,"matches":0,"xp":0,"level":1}'),
  save() { localStorage.setItem('blockwar_profile', JSON.stringify(this.data)); this.refreshMenu(); },
  addKill() { this.data.kills++; this.data.xp += 25; this._level(); this.save(); },
  addDeath() { this.data.deaths++; this.save(); },
  addMatch(k, d) { this.data.matches++; this.data.xp += 50 + k * 10; this._level(); this.save(); },
  _level() { this.data.level = Math.floor(this.data.xp / 200) + 1; },
  refreshMenu() {
    if ($('menu-name')) $('menu-name').textContent = this.data.name;
    if ($('menu-level')) $('menu-level').textContent = `Level ${this.data.level} · ${this.data.xp} XP`;
    if ($('menu-avatar')) $('menu-avatar').textContent = (this.data.name || 'P')[0].toUpperCase();
  }
};

// ---------- settings ----------
const Settings = {
  data: JSON.parse(localStorage.getItem('blockwar_settings') || '{"graphics":"medium","sensitivity":1,"volume":0.7,"music":true,"showFps":false,"cross":"cross"}'),
  save() { localStorage.setItem('blockwar_settings', JSON.stringify(this.data)); },
  get graphics() { return this.data.graphics; },
  get sensitivity() { return this.data.sensitivity; },
  get showFps() { return this.data.showFps; }
};

// ---------- audio ----------
const audio = new AudioEngine();
audio.volume = Settings.data.volume;
audio.musicOn = Settings.data.music;

// ---------- game + net ----------
const net = new Net();
let game = null;
let currentRoom = null;

function ensureGame() {
  if (!game) {
    game = new Game($('game-container'), audio, Settings, Profile, {
      onPause: () => show('pause-screen'),
      onResume: () => show(null),
      onMatchEnd: (r) => showEnd(r)
    });
  }
  return game;
}

// ---------- menu wiring ----------
function init() {
  $('load-fill').style.width = '60%';
  $('load-text').textContent = 'Loading voxel world…';
  Profile.refreshMenu();

  // Weapon list
  $('weapon-list').innerHTML = WEAPON_ORDER.map(id => {
    const w = WEAPONS[id];
    return `<div class="weapon-card"><h3>${w.name}</h3><p>${w.desc}</p>
      <div class="stat-row"><span>DMG ${w.damage}${w.pellets > 1 ? '×' + w.pellets : ''}</span><span>RPM ${Math.round(w.fireRate * 60)}</span>
      <span>MAG ${w.magSize}</span><span>RANGE ${w.range}m</span><span>RELOAD ${w.reloadTime}s</span></div></div>`;
  }).join('');

  // Skins
  $('skin-list').innerHTML = SKINS.map(s =>
    `<div class="skin-dot ${s.id === Profile.data.skin ? 'sel' : ''}" data-skin="${s.id}" title="${s.name}" style="background:linear-gradient(180deg,#${s.head.toString(16).padStart(6, '0')} 30%,#${s.torso.toString(16).padStart(6, '0')} 30%)"></div>`
  ).join('');
  $('skin-list').addEventListener('click', (e) => {
    const d = e.target.closest('.skin-dot'); if (!d) return;
    Profile.data.skin = d.dataset.skin;
    document.querySelectorAll('.skin-dot').forEach(x => x.classList.toggle('sel', x === d));
    updateSkinPreview();
  });
  $('custom-name').value = Profile.data.name;
  $('custom-weapon').innerHTML = WEAPON_ORDER.map(id => `<option value="${id}" ${id === Profile.data.weapon ? 'selected' : ''}>${WEAPONS[id].name}</option>`).join('');
  updateSkinPreview();

  // Settings form
  $('set-graphics').value = Settings.data.graphics;
  $('set-sens').value = Settings.data.sensitivity;
  $('set-vol').value = Settings.data.volume;
  $('set-music').checked = Settings.data.music;
  $('set-fps').checked = Settings.data.showFps;
  $('set-cross').value = Settings.data.cross;
  applyCrosshair();

  // Weapon slots HUD
  $('weapon-slots').innerHTML = WEAPON_ORDER.map((id, i) => `<div class="wslot" data-w="${id}">${i + 1} ${WEAPONS[id].name.split(' ')[0].toUpperCase()}</div>`).join('');

  // Nav
  $('btn-play').onclick = () => { audio.init(); audio.click(); show('play-screen'); };
  $('btn-online').onclick = () => { audio.init(); audio.click(); show('online-screen'); refreshServerLabel(); };
  $('btn-offline').onclick = () => { audio.init(); audio.click(); show('offline-screen'); };
  $('btn-weapons').onclick = () => { audio.init(); audio.click(); show('weapons-screen'); };
  $('btn-custom').onclick = () => { audio.init(); audio.click(); show('custom-screen'); };
  $('btn-settings').onclick = () => { audio.init(); audio.click(); show('settings-screen'); };
  $('btn-profile').onclick = () => { audio.init(); audio.click(); renderProfile(); show('profile-screen'); };
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { audio.click(); show(b.dataset.back); });

  $('mode-online').onclick = () => { audio.click(); show('online-screen'); refreshServerLabel(); };
  $('mode-offline').onclick = () => { audio.click(); show('offline-screen'); };

  // Offline
  $('btn-start-offline').onclick = () => {
    audio.init(); audio.click();
    const g = ensureGame();
    show(null);
    g.startOffline({
      mapId: $('offline-map').value,
      difficulty: $('offline-diff').value,
      botCount: parseInt($('offline-bots').value),
      duration: parseInt($('offline-time').value),
      name: Profile.data.name, skin: Profile.data.skin, weapon: Profile.data.weapon
    });
    toast('Deploying… click to lock mouse & play');
  };

  // Online
  $('btn-create-room').onclick = () => onlineFlow('create');
  $('btn-quick').onclick = () => onlineFlow('quick');
  $('btn-join-room').onclick = () => onlineFlow('join');
  $('btn-leave-room').onclick = () => { net.leave(); currentRoom = null; $('lobby-box').classList.add('hidden'); $('online-status').textContent = 'Left room'; };
  $('btn-start-match').onclick = () => { net.send('start'); toast('Starting match…'); };
  $('online-name').value = Profile.data.name;

  // Pause / end
  $('btn-resume').onclick = () => { game?.pause(false); show(null); };
  $('btn-pause-settings').onclick = () => show('settings-screen');
  $('btn-quit').onclick = () => { game?.stop(); net.leave(); show('main-menu'); };
  $('btn-play-again').onclick = () => { game?.stop(); show('main-menu'); };
  $('btn-end-menu').onclick = () => { game?.stop(); net.leave(); show('main-menu'); };

  // Settings save
  $('btn-save-settings').onclick = () => {
    Settings.data.graphics = $('set-graphics').value;
    Settings.data.sensitivity = parseFloat($('set-sens').value);
    Settings.data.volume = parseFloat($('set-vol').value);
    Settings.data.music = $('set-music').checked;
    Settings.data.showFps = $('set-fps').checked;
    Settings.data.cross = $('set-cross').value;
    Settings.save();
    game?.applyGraphics();
    audio.setVolume(Settings.data.volume);
    audio.musicOn = Settings.data.music;
    applyCrosshair();
    toast('Settings saved');
    show(game?.running ? 'pause-screen' : 'main-menu');
  };

  // Custom save
  $('btn-save-custom').onclick = () => {
    Profile.data.name = $('custom-name').value.trim() || 'Player';
    Profile.data.weapon = $('custom-weapon').value;
    Profile.save();
    toast('Character saved');
    show('main-menu');
  };

  // Profile
  $('btn-reset-stats').onclick = () => {
    Profile.data.kills = 0; Profile.data.deaths = 0; Profile.data.matches = 0; Profile.data.xp = 0; Profile.data.level = 1;
    Profile.save(); renderProfile(); toast('Stats reset');
  };

  // Chat
  $('chat-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const t = e.target.value.trim();
      if (t) net.send('chat', { text: t });
      e.target.value = '';
      e.target.blur();
      $('chat-box')?.classList.add('hidden');
    }
  });

  // Net events
  net.on('joined', ({ roomId }) => {
    currentRoom = roomId;
    $('lobby-code').textContent = roomId.toUpperCase();
    $('lobby-box').classList.remove('hidden');
    $('online-status').textContent = 'Connected — room ' + roomId.toUpperCase();
    toast('Room ' + roomId.toUpperCase() + ' — share the code!');
  });
  net.on('state', (state) => {
    const box = $('lobby-players');
    if (box && state.players) {
      box.innerHTML = [...state.players.values()].map(p => `<span class="lp">🎖 ${p.name} · ${p.kills}K</span>`).join('');
    }
    if (state.match?.phase === 'playing' && game?.mode === 'online' && !game.running) {
      // Match started while in lobby → enter game
    }
  });
  net.on('matchStart', () => {
    const g = ensureGame();
    show(null);
    g.startOnline(net, { mapId: $('online-map').value, name: Profile.data.name, skin: Profile.data.skin, weapon: Profile.data.weapon });
  });
  net.on('error', (e) => { toast('Connection error: ' + e.message); $('online-status').textContent = 'Error: ' + e.message; });
  net.on('leave', () => { $('online-status').textContent = 'Disconnected'; });

  // Let the title screen live inside the same real-time 3D world as a match.
  const titleGame = ensureGame();
  titleGame.showMenuPreview('city');

  // First user gesture unlocks audio
  addEventListener('pointerdown', () => audio.init(), { once: true });

  setTimeout(() => {
    $('loading-screen').classList.add('hidden');
    show('main-menu');
  }, 600);
}

function updateSkinPreview() {
  const s = SKINS.find(x => x.id === Profile.data.skin) || SKINS[0];
  const el = $('skin-preview');
  if (el) { el.style.background = `linear-gradient(180deg,#${s.head.toString(16).padStart(6, '0')} 40%,#${s.torso.toString(16).padStart(6, '0')} 40%)`; el.textContent = s.name.toUpperCase(); }
}
function applyCrosshair() {
  const c = $('crosshair');
  if (c) c.className = 'cross-' + (Settings.data.cross || 'cross');
}
function renderProfile() {
  const d = Profile.data;
  const kd = d.deaths ? (d.kills / d.deaths).toFixed(2) : d.kills.toFixed(2);
  $('profile-stats').innerHTML = `
    <div class="st"><b>${d.kills}</b>Kills</div><div class="st"><b>${d.deaths}</b>Deaths</div>
    <div class="st"><b>${kd}</b>K/D</div><div class="st"><b>${d.matches}</b>Matches</div>
    <div class="st"><b>${d.level}</b>Level</div><div class="st"><b>${d.xp}</b>XP</div>`;
}
function refreshServerLabel() {
  const url = import.meta.env.VITE_SERVER_URL || 'ws://localhost:2567';
  if ($('server-url-label')) $('server-url-label').textContent = url.replace(/^wss?:\/\//, '');
}
async function onlineFlow(kind) {
  audio.init(); audio.click();
  const name = ($('online-name').value || Profile.data.name || 'Player').slice(0, 16);
  Profile.data.name = name; Profile.save();
  const opts = { name, skin: Profile.data.skin, weapon: Profile.data.weapon, mapId: $('online-map').value };
  $('online-status').textContent = 'Connecting…';
  try {
    if (kind === 'create') await net.createRoom(opts);
    else if (kind === 'quick') await net.quickMatch(opts);
    else {
      const code = ($('room-code').value || '').trim().toLowerCase();
      if (!code) { toast('Enter a room code'); return; }
      await net.joinRoom(code, opts);
    }
    net.send('join', { name, skin: Profile.data.skin, mapId: $('online-map').value });
  } catch (e) {
    $('online-status').textContent = 'Could not connect. Is the server running? (npm run dev:server)';
    toast('Server unreachable — start it with: npm run dev:server');
    console.error(e);
  }
}
function showEnd(r) {
  $('end-title').textContent = 'MATCH OVER';
  $('end-winner').textContent = '🏆 ' + (r.winner || '—') + ' WINS!';
  let rows = `<div class="sb-row"><span>YOU (${Profile.data.name})</span><span>${r.kills}K / ${r.deaths}D</span></div>`;
  if (game?.mode === 'offline' && game.bots) {
    rows += game.bots.map(b => `<div class="sb-row"><span>${b.name}</span><span>${b.kills}K / ${b.deaths}D</span></div>`).join('');
  } else if (net.room?.state?.players) {
    rows += [...net.room.state.players.values()].map(p => `<div class="sb-row"><span>${p.name}</span><span>${p.kills}K / ${p.deaths}D</span></div>`).join('');
  }
  $('end-board').innerHTML = rows;
  show('end-screen');
}

init();
