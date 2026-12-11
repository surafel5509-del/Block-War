// BLOCK WAR — original, detailed voxel operator models and readable nameplates.
import * as THREE from 'three';
import { SKINS } from '../../../shared/constants.js';

export function makeCharacter(skinId, name) {
  const skin = SKINS.find((s) => s.id === skinId) || SKINS[0];
  const g = new THREE.Group();
  const material = (color, roughness = 0.84, metalness = 0.04) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const cloth = material(skin.torso, 0.94);
  const legs = material(skin.legs, 0.95);
  const arms = material(skin.arms, 0.94);
  const skinMat = material(skin.head, 0.92);
  const armor = material(darken(skin.torso, 0.58), 0.76, 0.12);
  const armorLight = material(skin.torso, 0.82, 0.08);
  const accent = material(skin.accent, 0.58, 0.12);
  const dark = material(0x202629, 0.78, 0.18);
  const black = material(0x111719, 0.34, 0.28);
  const glass = material(0x5baba8, 0.22, 0.42);
  const bootMat = material(0x292a25, 0.96);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x141514 });

  const box = (w, h, d, mat, x, y, z, parent = g) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };
  const part = (w, h, d, mat, x, y, z) => box(w, h, d, mat, x, y, z);

  // Boots, articulated legs, knee guards, and lower-leg armor.
  const legL = part(0.29, 0.72, 0.34, legs, -0.17, 0.44, 0);
  const legR = part(0.29, 0.72, 0.34, legs, 0.17, 0.44, 0);
  part(0.31, 0.18, 0.43, bootMat, -0.17, 0.09, -0.07);
  part(0.31, 0.18, 0.43, bootMat, 0.17, 0.09, -0.07);
  part(0.24, 0.17, 0.12, armor, -0.17, 0.62, -0.2);
  part(0.24, 0.17, 0.12, armor, 0.17, 0.62, -0.2);
  part(0.13, 0.34, 0.36, armor, -0.17, 0.4, -0.035);
  part(0.13, 0.34, 0.36, armor, 0.17, 0.4, -0.035);
  part(0.7, 0.18, 0.42, dark, 0, 0.85, 0);
  part(0.78, 0.11, 0.44, armorLight, 0, 0.92, 0);

  // Reinforced torso and layered plate carrier with original rank/unit patch.
  const torso = part(0.74, 0.73, 0.42, cloth, 0, 1.22, 0);
  part(0.62, 0.58, 0.15, armor, 0, 1.28, -0.27);
  part(0.38, 0.3, 0.06, armorLight, 0, 1.37, -0.36);
  part(0.08, 0.43, 0.045, dark, 0, 1.28, -0.405);
  // Ammunition pouches, radio, belt buckle, shoulder guards, and accent tabs.
  for (const side of [-1, 1]) {
    part(0.18, 0.22, 0.1, dark, side * 0.23, 1.1, -0.37);
    part(0.16, 0.18, 0.11, armorLight, side * 0.24, 1.1, -0.43);
    part(0.22, 0.26, 0.16, armor, side * 0.47, 1.57, 0);
    part(0.18, 0.11, 0.12, accent, side * 0.23, 1.64, -0.3);
  }
  part(0.18, 0.15, 0.11, dark, -0.34, 1.48, 0.24);
  part(0.08, 0.23, 0.06, accent, -0.34, 1.5, 0.31);
  part(0.2, 0.14, 0.13, accent, 0, 1.02, -0.27);
  part(0.12, 0.12, 0.05, dark, 0, 1.02, -0.35);

  // Sleeves, bracers, gloves, and a supported rifle stance.
  const armL = part(0.24, 0.68, 0.29, arms, -0.51, 1.25, 0);
  const armR = part(0.24, 0.68, 0.29, arms, 0.51, 1.25, 0);
  part(0.25, 0.2, 0.31, armor, -0.51, 1.52, -0.015);
  part(0.25, 0.2, 0.31, armor, 0.51, 1.52, -0.015);
  part(0.22, 0.18, 0.26, dark, -0.51, 0.91, -0.03);
  part(0.22, 0.18, 0.26, dark, 0.51, 0.91, -0.03);
  const handL = part(0.19, 0.15, 0.2, bootMat, -0.38, 1.01, -0.36);
  handL.rotation.x = -0.2;
  const handR = part(0.19, 0.15, 0.2, bootMat, 0.38, 1.01, -0.36);
  handR.rotation.x = -0.2;

  // Original compact rifle silhouette; intentionally distinct from real-world game assets.
  part(0.13, 0.14, 0.58, dark, 0.31, 1.18, -0.48);
  part(0.11, 0.11, 0.31, armor, 0.31, 1.18, -0.78);
  part(0.05, 0.05, 0.31, black, 0.31, 1.18, -1.08);
  part(0.15, 0.2, 0.12, black, 0.31, 1.02, -0.43);
  part(0.13, 0.13, 0.2, armor, 0.31, 1.16, -0.08);
  part(0.07, 0.09, 0.09, accent, 0.31, 1.29, -0.6);

  // Helmet, reinforced brow, tinted goggles, headset cups, and original face marks.
  const head = part(0.5, 0.49, 0.49, skinMat, 0, 1.9, 0);
  part(0.56, 0.19, 0.56, armor, 0, 2.22, 0.015);
  part(0.62, 0.08, 0.63, dark, 0, 2.12, 0.025);
  part(0.6, 0.09, 0.38, armorLight, 0, 2.27, -0.02);
  part(0.46, 0.15, 0.075, dark, 0, 1.99, -0.26);
  part(0.17, 0.085, 0.035, glass, -0.11, 2.0, -0.31);
  part(0.17, 0.085, 0.035, glass, 0.11, 2.0, -0.31);
  part(0.035, 0.09, 0.045, accent, 0, 2.0, -0.32);
  part(0.08, 0.12, 0.1, dark, -0.29, 1.91, 0.015);
  part(0.08, 0.12, 0.1, dark, 0.29, 1.91, 0.015);
  part(0.12, 0.04, 0.018, eyeMat, -0.12, 1.82, -0.25);
  part(0.12, 0.04, 0.018, eyeMat, 0.12, 1.82, -0.25);
  part(0.2, 0.08, 0.08, armor, 0, 1.68, -0.22);

  // Floating, always-readable operator tag with a subtle team stripe.
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(8,13,15,.82)';
  ctx.beginPath(); ctx.roundRect(48, 12, 416, 96, 14); ctx.fill();
  ctx.fillStyle = `#${skin.accent.toString(16).padStart(6, '0')}`;
  ctx.fillRect(61, 25, 5, 70);
  ctx.fillStyle = '#d9e0d8'; ctx.font = '700 36px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText((name || 'OPERATOR').slice(0, 14).toUpperCase(), 84, 55);
  ctx.fillStyle = '#b9c0b7'; ctx.font = '700 16px monospace'; ctx.fillText('FRONTLINE / ACTIVE', 86, 82);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
  sprite.scale.set(2.6, 0.64, 1); sprite.position.set(0, 2.72, 0); g.add(sprite);
  g.userData = { legL, legR, armL, armR, head, torso, walkT: Math.random() * 10, skin, materials: [cloth, legs, arms, skinMat, armor, armorLight, accent, dark, black, glass, bootMat] };
  return g;
}

function darken(color, amount) {
  const c = new THREE.Color(color);
  c.multiplyScalar(amount);
  return c.getHex();
}

export function animateCharacter(g, dt, speed, grounded) {
  const u = g.userData;
  if (!u.legL) return;
  u.walkT += dt * (2 + speed * 1.6);
  const amp = Math.min(0.55, speed * 0.1) * (grounded ? 1 : 0.3);
  const phase = Math.sin(u.walkT);
  u.legL.rotation.x = phase * amp;
  u.legR.rotation.x = -phase * amp;
  u.armL.rotation.x = -phase * amp * 0.32;
  u.armR.rotation.x = 0.78 - phase * amp * 0.14;
  u.torso.rotation.z = Math.sin(u.walkT * 0.5) * Math.min(0.04, speed * 0.005);
}
