// BLOCK WAR — shared game constants (used by client + server)
// Keep this file dependency-free so both sides can import it.

export const MAX_PLAYERS = 8;
export const MATCH_DURATION = 300; // seconds (5 min)
export const PLAYER_HEALTH = 100;
export const PLAYER_SPEED_WALK = 5.2;
export const PLAYER_SPEED_RUN = 7.8;
export const PLAYER_SPEED_CROUCH = 2.8;
export const PLAYER_HEIGHT = 1.7;
export const PLAYER_EYE = 1.62;
export const PLAYER_RADIUS = 0.45;
export const GRAVITY = 22;
export const JUMP_VELOCITY = 8.2;
export const WORLD_SIZE = 120; // playable area is WORLD_SIZE x WORLD_SIZE centered at 0
export const WORLD_HALF = WORLD_SIZE / 2;

export const WEAPONS = {
  rifle: {
    id: 'rifle', name: 'Assault Rifle', slot: 1,
    damage: 22, headshotMult: 2.0, fireRate: 9, // shots per second
    reloadTime: 1.6, magSize: 30, reserve: 120,
    range: 120, spread: 0.012, recoil: 0.011, kick: 0.035,
    auto: true, pellets: 1, adsZoom: 1.25,
    color: 0x2b2f36, accent: 0xffb020, sound: 'rifle',
    desc: 'Balanced all-rounder. Reliable in mid-range fights.'
  },
  sniper: {
    id: 'sniper', name: 'Sniper Rifle', slot: 2,
    damage: 95, headshotMult: 2.2, fireRate: 0.9,
    reloadTime: 2.4, magSize: 5, reserve: 25,
    range: 200, spread: 0.0015, recoil: 0.05, kick: 0.09,
    auto: false, pellets: 1, adsZoom: 3.2,
    color: 0x1f2a1f, accent: 0x7dff6a, sound: 'sniper',
    desc: 'One shot, one kill. Slow but devastating at long range.'
  },
  shotgun: {
    id: 'shotgun', name: 'Shotgun', slot: 3,
    damage: 13, headshotMult: 1.5, fireRate: 1.4,
    reloadTime: 2.2, magSize: 6, reserve: 30,
    range: 35, spread: 0.055, recoil: 0.06, kick: 0.11,
    auto: false, pellets: 8, adsZoom: 1.1,
    color: 0x3a2a1a, accent: 0xff5a3c, sound: 'shotgun',
    desc: 'Devastating up close. 8 pellets per blast.'
  },
  pistol: {
    id: 'pistol', name: 'Pistol', slot: 4,
    damage: 18, headshotMult: 1.8, fireRate: 5,
    reloadTime: 1.1, magSize: 12, reserve: 60,
    range: 80, spread: 0.02, recoil: 0.02, kick: 0.05,
    auto: false, pellets: 1, adsZoom: 1.15,
    color: 0x22262e, accent: 0x4cc9ff, sound: 'pistol',
    desc: 'Fast sidearm. Great backup when ammo runs low.'
  },
  smg: {
    id: 'smg', name: 'SMG', slot: 5,
    damage: 14, headshotMult: 1.7, fireRate: 13,
    reloadTime: 1.4, magSize: 32, reserve: 128,
    range: 70, spread: 0.028, recoil: 0.014, kick: 0.04,
    auto: true, pellets: 1, adsZoom: 1.2,
    color: 0x2e2a3a, accent: 0xc77dff, sound: 'smg',
    desc: 'Blazing fire rate. Shreds at close range.'
  },
  lmg: {
    id: 'lmg', name: 'Machine Gun', slot: 6,
    damage: 20, headshotMult: 1.9, fireRate: 10,
    reloadTime: 3.2, magSize: 75, reserve: 150,
    range: 110, spread: 0.03, recoil: 0.018, kick: 0.05,
    auto: true, pellets: 1, adsZoom: 1.1,
    color: 0x333333, accent: 0xffd23c, sound: 'lmg',
    desc: 'Huge magazine. Suppress the whole squad.'
  }
};
export const WEAPON_ORDER = ['rifle', 'sniper', 'shotgun', 'pistol', 'smg', 'lmg'];

export const DIFFICULTIES = {
  easy:   { label: 'Easy',   botDamage: 0.45, botAccuracy: 0.35, botReaction: 0.9,  botSpeed: 0.85, botHealth: 80 },
  normal: { label: 'Normal', botDamage: 0.7,  botAccuracy: 0.55, botReaction: 0.55, botSpeed: 1.0,  botHealth: 100 },
  hard:   { label: 'Hard',   botDamage: 1.0,  botAccuracy: 0.75, botReaction: 0.35, botSpeed: 1.15, botHealth: 120 },
  expert: { label: 'Expert', botDamage: 1.35, botAccuracy: 0.92, botReaction: 0.18, botSpeed: 1.3,  botHealth: 150 }
};

export const SKINS = [
  { id: 'soldier',  name: 'Recon Soldier',  head: 0xd9a066, torso: 0x3a5f3a, legs: 0x2c3e2c, arms: 0x3a5f3a, accent: 0xffb020 },
  { id: 'desert',   name: 'Desert Ops',     head: 0xc98a5a, torso: 0xc2a35c, legs: 0x8a6f3a, arms: 0xc2a35c, accent: 0xff5a3c },
  { id: 'arctic',   name: 'Arctic Strike',  head: 0xe8c39a, torso: 0xdfe8f0, legs: 0x8fa3b8, arms: 0xdfe8f0, accent: 0x4cc9ff },
  { id: 'night',    name: 'Night Phantom',  head: 0x8a6a4a, torso: 0x1a1d24, legs: 0x14161c, arms: 0x1a1d24, accent: 0xc77dff },
  { id: 'crimson',  name: 'Crimson Viper',  head: 0xd9a066, torso: 0x8a1f2d, legs: 0x2b2b2b, arms: 0x8a1f2d, accent: 0xffd23c },
  { id: 'gold',     name: 'Gold Elite',     head: 0xe8c39a, torso: 0xd4a017, legs: 0x6b4e0a, arms: 0xd4a017, accent: 0xffffff }
];

export const MAPS = [
  { id: 'city',   name: 'BLOCK CITY',    desc: 'Voxel city streets, rooftops and alleys.', sky: 0x87b5e0, fog: 0x87b5e0, ground: 0x5a5f66, ground2: 0x4a4f55 },
  { id: 'desert', name: 'DESERT WAR',    desc: 'Sand dunes, bunkers and military outpost.', sky: 0xf2c97d, fog: 0xf2c97d, ground: 0xd9b36a, ground2: 0xc9a356 },
  { id: 'forest', name: 'FOREST BATTLE', desc: 'Dense forest with cabins and ruins.', sky: 0x9fd4a8, fog: 0x9fd4a8, ground: 0x4a7a3a, ground2: 0x3d6a30 }
];

export function getWeapon(id) { return WEAPONS[id] || WEAPONS.rifle; }
