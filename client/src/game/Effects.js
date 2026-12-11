// BLOCK WAR — particles, tracers, hit sparks (pooled)
import * as THREE from 'three';

const MAX_PARTICLES = 400;
export class Effects {
  constructor(scene) {
    this.scene = scene;
    // Particle pool: single Points with per-particle velocity in JS arrays
    this.pos = new Float32Array(MAX_PARTICLES * 3);
    this.vel = new Float32Array(MAX_PARTICLES * 3);
    this.life = new Float32Array(MAX_PARTICLES);
    this.maxLife = new Float32Array(MAX_PARTICLES);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffd23c, size: 0.14, transparent: true, opacity: 0.95, depthWrite: false });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.cursor = 0;
    // Tracers pool
    this.tracers = [];
    for (let i = 0; i < 24; i++) {
      const geo2 = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo2, new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0 }));
      line.frustumCulled = false;
      scene.add(line);
      this.tracers.push({ line, life: 0 });
    }
    // Blood/hit puff pool (colored points reuse same system via material color swap per burst is complex;
    // instead use small box meshes pooled)
    this.puffs = [];
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0 }));
      m.visible = false;
      scene.add(m);
      this.puffs.push({ m, life: 0, vel: new THREE.Vector3() });
    }
  }
  burst(pos, count = 8, color = 0xffd23c, speed = 4) {
    this.points.material.color.setHex(color);
    for (let n = 0; n < count; n++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      this.pos[i * 3] = pos.x; this.pos[i * 3 + 1] = pos.y; this.pos[i * 3 + 2] = pos.z;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.4 + Math.random() * 0.8);
      this.vel[i * 3] = Math.sin(ph) * Math.cos(th) * s;
      this.vel[i * 3 + 1] = Math.cos(ph) * s + 1.5;
      this.vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * s;
      this.life[i] = this.maxLife[i] = 0.35 + Math.random() * 0.4;
    }
  }
  tracer(from, to) {
    const t = this.tracers.find(t => t.life <= 0) || this.tracers[0];
    const p = t.line.geometry.attributes.position;
    p.setXYZ(0, from.x, from.y, from.z);
    p.setXYZ(1, to.x, to.y, to.z);
    p.needsUpdate = true;
    t.life = 0.07;
    t.line.material.opacity = 0.9;
  }
  puff(pos) {
    const p = this.puffs.find(p => p.life <= 0) || this.puffs[0];
    p.m.visible = true;
    p.m.position.copy(pos);
    p.m.material.opacity = 0.9;
    p.life = 0.4;
    p.vel.set((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3);
  }
  update(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -100; continue; }
      this.life[i] -= dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3 + 1] -= 9 * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    for (const t of this.tracers) {
      if (t.life > 0) { t.life -= dt; t.line.material.opacity = Math.max(0, t.life / 0.07) * 0.9; }
    }
    for (const p of this.puffs) {
      if (p.life > 0) {
        p.life -= dt;
        p.m.position.addScaledVector(p.vel, dt);
        p.m.material.opacity = Math.max(0, p.life / 0.4) * 0.9;
        if (p.life <= 0) p.m.visible = false;
      }
    }
  }
  dispose() {
    this.scene.remove(this.points);
    for (const t of this.tracers) this.scene.remove(t.line);
    for (const p of this.puffs) this.scene.remove(p.m);
  }
}
