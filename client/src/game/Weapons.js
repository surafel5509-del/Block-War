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
    // Clear old
    while (this.group.children.length) {
      const c = this.group.children.pop();
      c.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      this.group.remove(c);
    }
    const w = WEAPONS[id] || WEAPONS.rifle;
    this.current = w;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.55), new THREE.MeshLambertMaterial({ color: w.color }));
    body.position.set(0, 0, -0.1);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.3), new THREE.MeshLambertMaterial({ color: 0x111318 }));
    barrel.position.set(0, 0.02, -0.5);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.1), new THREE.MeshLambertMaterial({ color: 0x1a1d24 }));
    mag.position.set(0, -0.12, -0.08); mag.rotation.x = 0.2;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.08), new THREE.MeshLambertMaterial({ color: w.accent }));
    sight.position.set(0, 0.09, -0.15);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.09), new THREE.MeshLambertMaterial({ color: 0x1a1d24 }));
    grip.position.set(0, -0.1, 0.12); grip.rotation.x = -0.3;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.22), new THREE.MeshLambertMaterial({ color: 0x1a1d24 }));
    stock.position.set(0, -0.01, 0.22);
    this.group.add(body, barrel, mag, sight, grip, stock);
    if (id === 'sniper') { sight.scale.set(1.6, 1.6, 2.2); barrel.scale.set(1.2, 1.2, 1.6); }
    if (id === 'shotgun') { barrel.scale.set(1.8, 1.8, 1.2); }
    if (id === 'pistol') { body.scale.set(0.8, 0.8, 0.6); barrel.scale.set(0.9, 0.9, 0.5); mag.position.y = -0.16; }
    if (id === 'smg') { mag.scale.set(1, 1.4, 1); }
    if (id === 'lmg') { mag.scale.set(1.8, 1.2, 1.8); mag.position.y = -0.08; }
    // Muzzle flash light
    this.flash = new THREE.PointLight(0xffc040, 0, 6);
    this.flash.position.set(0, 0.02, -0.65);
    this.group.add(this.flash);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.02, -0.68);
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
