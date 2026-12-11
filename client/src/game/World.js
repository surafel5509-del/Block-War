// BLOCK WAR — voxel world builder (3 maps) + collision
import * as THREE from 'three';
import { WORLD_HALF, MAPS } from '../../../shared/constants.js';

export class World {
  constructor(scene, mapId) {
    this.scene = scene;
    this.mapId = mapId;
    this.colliders = []; // {minX,maxX,minY,maxY,minZ,maxZ}
    this.spawns = [];
    this.waypoints = [];
    this.group = new THREE.Group();
    this._build();
    scene.add(this.group);
  }
  _mat(color) { return new THREE.MeshLambertMaterial({ color }); }
  _box(x, y, z, w, h, d, color, collide = true) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, this._mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = false; mesh.receiveShadow = true;
    this.group.add(mesh);
    if (collide) this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    return mesh;
  }
  _ground(color, color2) {
    // Checkerboard voxel ground (2m tiles) — cheap & looks great
    const tile = 4;
    const n = WORLD_HALF * 2 / tile;
    const geo = new THREE.BoxGeometry(tile, 1, tile);
    const matA = this._mat(color), matB = this._mat(color2);
    const inst = new THREE.InstancedMesh(geo, matA, n * n);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let ix = 0; ix < n; ix++) for (let iz = 0; iz < n; iz++) {
      const x = -WORLD_HALF + tile / 2 + ix * tile;
      const z = -WORLD_HALF + tile / 2 + iz * tile;
      m.makeTranslation(x, -0.5, z);
      inst.setMatrixAt(i++, m);
      if ((ix + iz) % 2 === 0) inst.setColorAt(i - 1, new THREE.Color(color2));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.group.add(inst);
    // Border walls (visual + collider)
    const H = 6, T = 2;
    this._box(0, H / 2, -WORLD_HALF - T / 2, WORLD_HALF * 2 + T * 2, H, T, 0x2a3546);
    this._box(0, H / 2, WORLD_HALF + T / 2, WORLD_HALF * 2 + T * 2, H, T, 0x2a3546);
    this._box(-WORLD_HALF - T / 2, H / 2, 0, T, H, WORLD_HALF * 2, 0x2a3546);
    this._box(WORLD_HALF + T / 2, H / 2, 0, T, H, WORLD_HALF * 2, 0x2a3546);
  }
  _spawnGrid() {
    const pts = [[-50, -50], [50, -50], [-50, 50], [50, 50], [0, -55], [0, 55], [-55, 0], [55, 0], [-30, -30], [30, 30], [-30, 30], [30, -30], [0, 0], [-15, 0], [15, 0], [0, -15]];
    this.spawns = pts.map(([x, z]) => new THREE.Vector3(x, 1.7, z));
    // Bot waypoints: grid across map
    this.waypoints = [];
    for (let x = -48; x <= 48; x += 16) for (let z = -48; z <= 48; z += 16) this.waypoints.push(new THREE.Vector3(x, 1.7, z));
  }
  _build() {
    const meta = MAPS.find(m => m.id === this.mapId) || MAPS[0];
    this._ground(meta.ground, meta.ground2);
    this._spawnGrid();
    if (this.mapId === 'city') this._city();
    else if (this.mapId === 'desert') this._desert();
    else this._forest();
  }
  _city() {
    // Buildings around blocks, streets in middle
    const palette = [0x8a94a6, 0xa65a4a, 0x4a6a8a, 0x6a7a5a, 0x9a8a6a, 0x5a5a7a];
    const blocks = [[-35, -35], [35, -35], [-35, 35], [35, 35], [0, -40], [0, 40], [-40, 0], [40, 0]];
    for (const [bx, bz] of blocks) {
      const h = 8 + Math.random() * 10;
      this._box(bx, h / 2, bz, 16, h, 16, palette[Math.floor(Math.random() * palette.length)]);
      // Rooftop detail + windows glow strip
      this._box(bx, h + 0.5, bz, 10, 1, 10, 0x2a3546);
      this._box(bx, h / 2, bz - 8.2, 12, 0.6, 0.4, 0xffd23c, false);
    }
    // Central plaza + crates for cover
    this._box(0, 1, 0, 8, 2, 8, 0x3a4a5a);
    this._box(0, 3, 0, 4, 2, 4, 0x2a3546);
    for (let i = 0; i < 14; i++) {
      const x = (Math.random() - 0.5) * 90, z = (Math.random() - 0.5) * 90;
      if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
      this._box(x, 1, z, 3, 2, 3, 0x7a5a2a);
    }
    // Street lamps
    for (const [x, z] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) this._box(x, 3, z, 0.6, 6, 0.6, 0x22262e);
  }
  _desert() {
    // Dunes (low wide boxes), bunkers, watchtower, crates
    for (let i = 0; i < 10; i++) {
      const x = (Math.random() - 0.5) * 100, z = (Math.random() - 0.5) * 100;
      this._box(x, 0.5, z, 14, 1, 14, 0xc9a356, false);
    }
    // Bunkers (U shapes)
    const bunker = (x, z, ry) => {
      this._box(x, 1.5, z, 10, 3, 8, 0x8a7a5a);
      this._box(x, 3.5, z, 10, 1, 8, 0x6a5a3a);
    };
    bunker(-30, -30); bunker(30, 30); bunker(30, -30); bunker(-30, 30);
    // Watchtower
    this._box(0, 5, -20, 2, 10, 2, 0x5a4a2a);
    this._box(0, 10.5, -20, 8, 1, 8, 0x5a4a2a);
    this._box(0, 12, -20, 8, 2, 0.5, 0x5a4a2a);
    // Sandbag lines (cover)
    for (const [x, z, w, d] of [[-15, 0, 12, 1.5], [15, 0, 12, 1.5], [0, -15, 1.5, 12], [0, 15, 1.5, 12], [-20, 20, 10, 1.5], [20, -20, 10, 1.5]]) {
      this._box(x, 0.8, z, w, 1.6, d, 0xa68a4a);
    }
    for (let i = 0; i < 10; i++) this._box((Math.random() - 0.5) * 90, 1, (Math.random() - 0.5) * 90, 3, 2, 3, 0x6a5a3a);
  }
  _forest() {
    // Trees: trunk + canopy (instanced-ish, few dozen)
    for (let i = 0; i < 60; i++) {
      const x = (Math.random() - 0.5) * 105, z = (Math.random() - 0.5) * 105;
      if (Math.hypot(x, z) < 8) continue;
      const h = 3 + Math.random() * 2;
      this._box(x, h / 2, z, 1.2, h, 1.2, 0x5a3a1a);
      this._box(x, h + 1.5, z, 4.5, 3, 4.5, 0x2d5a2a, false);
    }
    // Cabins
    const cabin = (x, z) => {
      this._box(x, 2, z, 10, 4, 8, 0x7a5a2a);
      this._box(x, 4.5, z, 11, 1, 9, 0x8a2a2a);
      this._box(x, 1, z + 4.2, 2, 2, 0.4, 0x3a2a1a, false);
    };
    cabin(-30, -30); cabin(30, 30); cabin(0, 40);
    // Ruins / rocks
    for (let i = 0; i < 16; i++) {
      const x = (Math.random() - 0.5) * 95, z = (Math.random() - 0.5) * 95;
      this._box(x, 1, z, 3 + Math.random() * 2, 2, 3 + Math.random() * 2, 0x6a6a6a);
    }
    // Central clearing crates
    this._box(0, 1, 0, 6, 2, 6, 0x5a4a2a);
  }
  // Resolve horizontal collision for a circle at (x,z) radius r, returns corrected {x,z}
  collide(x, z, r) {
    let nx = x, nz = z;
    for (const c of this.colliders) {
      if (c.maxY < 0.5) continue; // ground tiles etc.
      const cx = Math.max(c.minX, Math.min(nx, c.maxX));
      const cz = Math.max(c.minZ, Math.min(nz, c.maxZ));
      const dx = nx - cx, dz = nz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          nx = cx + (dx / d) * r;
          nz = cz + (dz / d) * r;
        } else {
          // Inside box: push out along smallest penetration
          const pl = nx - c.minX, pr = c.maxX - nx, pt = nz - c.minZ, pb = c.maxZ - nz;
          const m = Math.min(pl, pr, pt, pb);
          if (m === pl) nx = c.minX - r; else if (m === pr) nx = c.maxX + r;
          else if (m === pt) nz = c.minZ - r; else nz = c.maxZ + r;
        }
      }
    }
    nx = Math.max(-WORLD_HALF + r, Math.min(WORLD_HALF - r, nx));
    nz = Math.max(-WORLD_HALF + r, Math.min(WORLD_HALF - r, nz));
    return { x: nx, z: nz };
  }
  // Ground height: flat 0 for now (jump physics handles Y). Returns 0.
  groundHeight(x, z) { return 0; }
  // Ray vs colliders (for bullet impact + bot LOS). Returns distance or Infinity.
  raycast(origin, dir, maxDist) {
    let best = maxDist;
    for (const c of this.colliders) {
      if (c.maxY < 0.5) continue;
      // Slab method
      let tmin = 0, tmax = best;
      for (const [o, d, mn, mx] of [[origin.x, dir.x, c.minX, c.maxX], [origin.y, dir.y, c.minY, c.maxY], [origin.z, dir.z, c.minZ, c.maxZ]]) {
        if (Math.abs(d) < 1e-8) { if (o < mn || o > mx) { tmin = Infinity; break; } }
        else {
          let t1 = (mn - o) / d, t2 = (mx - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) break;
        }
      }
      if (tmin !== Infinity && tmin < best && tmin >= 0) best = tmin;
    }
    return best;
  }
  hasLOS(a, b) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const dist = dir.length();
    if (dist < 0.01) return true;
    dir.normalize();
    const hit = this.raycast(a, dir, dist);
    return hit >= dist - 0.5;
  }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.colliders = [];
  }
}
