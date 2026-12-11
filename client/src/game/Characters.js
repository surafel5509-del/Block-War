// BLOCK WAR — voxel character models (original designs)
import * as THREE from 'three';
import { SKINS } from '../../../shared/constants.js';

export function makeCharacter(skinId, name) {
  const skin = SKINS.find(s => s.id === skinId) || SKINS[0];
  const g = new THREE.Group();
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  // Legs
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.7, 0.32), mat(skin.legs));
  legL.position.set(-0.16, 0.35, 0);
  const legR = legL.clone(); legR.position.x = 0.16;
  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.7, 0.4), mat(skin.torso));
  torso.position.set(0, 1.05, 0);
  // Vest stripe
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.18, 0.42), mat(skin.accent));
  vest.position.set(0, 1.12, 0);
  // Arms
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 0.26), mat(skin.arms));
  armL.position.set(-0.48, 1.08, 0);
  const armR = armL.clone(); armR.position.x = 0.48;
  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat(skin.head));
  head.position.set(0, 1.65, 0);
  // Eyes (front = -Z facing direction of travel; yaw 0 looks -Z)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), eyeMat);
  eyeL.position.set(-0.12, 1.68, -0.26);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.12;
  // Helmet/cap
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.56), mat(skin.accent));
  cap.position.set(0, 1.92, 0);
  // Gun (held forward)
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.5), mat(0x1a1d24));
  gun.position.set(0.3, 1.15, -0.45);
  g.add(legL, legR, torso, vest, armL, armR, head, eyeL, eyeR, cap, gun);
  // Name tag sprite
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.roundRect(28, 8, 200, 48, 12); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText((name || 'Player').slice(0, 12), 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.set(0, 2.35, 0);
  g.add(sprite);
  g.userData = { legL, legR, armL, armR, head, walkT: Math.random() * 10, skin };
  return g;
}

export function animateCharacter(g, dt, speed, grounded) {
  const u = g.userData;
  if (!u.legL) return;
  u.walkT += dt * (2 + speed * 1.6);
  const amp = Math.min(0.6, speed * 0.12) * (grounded ? 1 : 0.3);
  const s = Math.sin(u.walkT);
  u.legL.rotation.x = s * amp;
  u.legR.rotation.x = -s * amp;
  u.armL.rotation.x = -s * amp * 0.7;
  u.armR.rotation.x = 0.9; // aiming forward
  g.position.y += 0; // feet at ground
}
