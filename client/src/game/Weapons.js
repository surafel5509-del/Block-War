// BLOCK WAR — weapon viewmodels + shooting helpers
import * as THREE from 'three';
import { WEAPONS } from '../../../shared/constants.js';

export class ViewModel {
  constructor(camera) {
    this.camera = camera;
    this.group = new THREE.Group();
    this.group.position.set(0.28, -0.24, -0.55);
    camera.add(this.group);
    this.current = null;
    this.recoil = 0;
    this.bobT = 0;
    this.ads = 0; // 0 hip, 1 ADS
    this._build('rifle');
  }
  _build(id) {
    this.group.scale.set(1, 1, 1);
    for (const child of [...this.group.children]) {
      child.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material && !Array.isArray(o.material)) o.material.dispose();
      });
      this.group.remove(child);
    }
    const w = WEAPONS[id] || WEAPONS.rifle;
    this.current = w;
    const makeMat = (color, metalness = 0.12, roughness = 0.68, emissive = 0x000000) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive, emissiveIntensity: emissive ? 0.55 : 0 });
    const polymer = makeMat(w.color || 0x323c40, 0.2, 0.72);
    const dark = makeMat(0x171c1e, 0.56, 0.44);
    const steel = makeMat(0x626b6b, 0.78, 0.32);
    const gripMat = makeMat(0x252a29, 0.04, 0.95);
    const glove = makeMat(0x514b3b, 0.02, 0.94);
    const armor = makeMat(0x6b624e, 0.08, 0.86);
    const accent = makeMat(w.accent || 0xc59657, 0.35, 0.42);
    const lens = makeMat(0x72c4c0, 0.45, 0.18, 0x103b39);
    const part = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true; mesh.receiveShadow = true; this.group.add(mesh); return mesh;
    };
    const box = (w, h, d, mat, x, y, z) => part(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
    const cylinder = (radiusTop, radiusBottom, length, mat, x, y, z) =>
      part(new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 10), mat, x, y, z, Math.PI / 2);

    // Original compact carbine silhouette: receiver, handguard, floating rail, and barrel.
    box(0.14, 0.16, 0.47, polymer, 0, 0, -0.2);
    box(0.125, 0.125, 0.35, dark, 0, 0.005, -0.53);
    box(0.16, 0.025, 0.62, dark, 0, 0.105, -0.29);
    box(0.045, 0.035, 0.53, steel, 0, 0.126, -0.32);
    cylinder(0.033, 0.033, id === 'sniper' ? 0.62 : 0.38, steel, 0, 0.005, -0.86);
    box(0.08, 0.06, 0.095, dark, 0, 0.005, -1.12);
    box(0.046, 0.046, 0.055, steel, 0, 0.005, -1.19);
    // Heat slots and beveled guard strips.
    for (let i = 0; i < 5; i++) {
      const z = -0.42 - i * 0.052;
      box(0.012, 0.035, 0.025, steel, 0.068, 0.012, z);
      box(0.012, 0.035, 0.025, steel, -0.068, 0.012, z);
    }
    // Ejection port, selector, charging handle and an engraved receiver panel.
    box(0.035, 0.046, 0.15, dark, 0.078, 0.018, -0.24);
    box(0.018, 0.025, 0.1, accent, 0.099, 0.02, -0.24);
    box(0.025, 0.035, 0.06, steel, -0.085, -0.005, -0.2);
    box(0.15, 0.018, 0.12, dark, 0, -0.087, -0.22);
    // Magazine, angled pistol grip, adjustable stock, and recoil pad.
    const mag = box(id === 'lmg' ? 0.14 : 0.095, id === 'sniper' ? 0.22 : 0.19, 0.13, dark, 0, -0.19, -0.13);
    mag.rotation.x = -0.1;
    box(0.085, 0.14, 0.095, gripMat, 0, -0.17, 0.105).rotation.x = -0.28;
    box(0.105, 0.105, 0.25, polymer, 0, -0.015, 0.25);
    box(0.12, 0.13, 0.045, gripMat, 0, -0.02, 0.38);
    // Raised optic and backup iron sights, with tinted front lens.
    if (id === 'sniper') {
      cylinder(0.07, 0.07, 0.43, dark, 0, 0.19, -0.31);
      cylinder(0.055, 0.055, 0.025, lens, 0, 0.19, -0.54);
      cylinder(0.06, 0.06, 0.025, steel, 0, 0.19, -0.085);
      box(0.13, 0.025, 0.34, dark, 0, 0.115, -0.31);
    } else if (id !== 'shotgun' && id !== 'pistol') {
      box(0.085, 0.08, 0.16, dark, 0, 0.18, -0.31);
      box(0.06, 0.055, 0.08, lens, 0, 0.225, -0.34);
      box(0.045, 0.018, 0.13, steel, 0, 0.245, -0.31);
    } else {
      box(0.035, 0.07, 0.035, steel, 0, 0.16, -0.48);
      box(0.035, 0.07, 0.035, steel, 0, 0.16, -0.07);
    }
    // First-person sleeves and gloves anchor the weapon to the operator.
    const armL = box(0.16, 0.18, 0.43, armor, -0.22, -0.23, -0.23);
    armL.rotation.x = -0.12; armL.rotation.y = -0.08;
    box(0.17, 0.13, 0.17, glove, -0.15, -0.14, -0.48);
    const armR = box(0.18, 0.2, 0.38, armor, 0.29, -0.23, 0.03);
    armR.rotation.x = 0.13; armR.rotation.y = 0.13;
    box(0.14, 0.13, 0.18, glove, 0.1, -0.12, -0.03);
    // Weapon-specific proportions and silhouette variation.
    if (id === 'shotgun') { this.group.scale.set(1.1, 1.03, 1.02); }
    if (id === 'pistol') { this.group.scale.set(0.75, 0.83, 0.76); }
    if (id === 'sniper') { this.group.scale.set(1, 1.04, 1.16); }
    if (id === 'lmg') { this.group.scale.set(1.12, 1.08, 1.05); }
    this.flash = new THREE.PointLight(0xffaa52, 0, 6, 2);
    this.flash.position.set(0, 0.02, -1.15);
    this.group.add(this.flash);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.02, -1.2);
    this.group.add(this.muzzle);
  }
  switchTo(id) { if (this.current?.id !== id) this._build(id); }
  kick() { this.recoil = Math.min(1, this.recoil + 0.6); this.flash.intensity = 2.2; }
  update(dt, moving, adsTarget) {
    this.ads += (adsTarget - this.ads) * Math.min(1, dt * 10);
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 30);
    if (moving) this.bobT += dt * 9;
    const bobY = Math.sin(this.bobT) * 0.012 * (1 - this.ads);
    const bobX = Math.cos(this.bobT * 0.5) * 0.01 * (1 - this.ads);
    const hipX = 0.28, hipY = -0.24;
    const adsX = 0, adsY = -0.145;
    this.group.position.x = hipX + (adsX - hipX) * this.ads + bobX;
    this.group.position.y = hipY + (adsY - hipY) * this.ads + bobY;
    this.group.position.z = -0.55 + this.recoil * 0.09;
    this.group.rotation.x = this.recoil * 0.12;
  }
  muzzleWorld() {
    const v = new THREE.Vector3();
    this.muzzle.getWorldPosition(v);
    return v;
  }
}

// Compute spread direction from yaw/pitch + weapon spread
export function spreadDirection(yaw, pitch, spread, out) {
  const sy = (Math.random() - 0.5) * 2 * spread;
  const sp = (Math.random() - 0.5) * 2 * spread;
  const y = yaw + sy, p = pitch + sp;
  out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  return out;
}
