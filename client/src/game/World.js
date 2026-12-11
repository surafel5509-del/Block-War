// BLOCK WAR — original, procedural voxel arenas with PBR materials, lighting, and collision.
import * as THREE from 'three';
import { WORLD_HALF, MAPS } from '../../../shared/constants.js';

const PALETTE = {
  city: { ground: '#555a5c', grout: '#383d40', stone: 0x777a78, dark: 0x22282d, glass: 0x324f5d, warmGlass: 0xffb66e, metal: 0x343a3d, accent: 0xc98756 },
  desert: { ground: '#c2a06a', grout: '#a98650', stone: 0x9f8255, dark: 0x514432, glass: 0x4a6060, warmGlass: 0xf2c36d, metal: 0x565247, accent: 0xb68755 },
  forest: { ground: '#526342', grout: '#3b4d34', stone: 0x77776c, dark: 0x352c22, glass: 0x385449, warmGlass: 0xffc66f, metal: 0x40453a, accent: 0x876349 }
};

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function makeGroundTexture(base, grout, kind) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const random = seeded(kind === 'city' ? 19 : kind === 'desert' ? 33 : 51);
  ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
  // Large subtle paving joints, varied chips, grit, and material-specific marks.
  if (kind !== 'desert') {
    ctx.strokeStyle = `${grout}66`; ctx.lineWidth = 3;
    for (let p = 0; p <= 512; p += kind === 'city' ? 64 : 80) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff12'; ctx.lineWidth = 1;
    for (let p = 4; p < 512; p += 64) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    }
  } else {
    // Fine, wind-swept sediment lines.
    ctx.strokeStyle = '#fff3cf20'; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const y = random() * 512;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(120, y - 18, 360, y + 22, 512, y - 6); ctx.stroke();
    }
  }
  for (let i = 0; i < 4200; i++) {
    const x = random() * 512, y = random() * 512, size = 1 + random() * (kind === 'desert' ? 3 : 2);
    const light = random() > 0.47;
    ctx.fillStyle = light ? `rgba(255,235,190,${0.025 + random() * 0.07})` : `rgba(0,0,0,${0.02 + random() * 0.08})`;
    ctx.fillRect(x, y, size, size);
  }
  if (kind === 'city') {
    ctx.fillStyle = '#171c2022';
    for (let i = 0; i < 18; i++) {
      const x = random() * 512, y = random() * 512;
      ctx.fillRect(x, y, 10 + random() * 35, 2 + random() * 5);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 18);
  texture.anisotropy = 8;
  return texture;
}

export class World {
  constructor(scene, mapId, quality = 'medium') {
    this.scene = scene;
    this.mapId = mapId;
    this.quality = quality;
    this.colliders = [];
    this.spawns = [];
    this.waypoints = [];
    this.fires = [];
    this.geometries = new Map();
    this.materials = new Map();
    this.instances = new Map();
    this.group = new THREE.Group();
    this.group.name = `BLOCK WAR / ${mapId.toUpperCase()} ARENA`;
    this._build();
    scene.add(this.group);
  }

  _mat(color, props = {}) {
    const key = `${color}-${props.roughness ?? 0.84}-${props.metalness ?? 0.03}-${props.emissive ?? 0}-${props.emissiveIntensity ?? 0}`;
    if (!this.materials.has(key)) {
      this.materials.set(key, new THREE.MeshStandardMaterial({
        color, roughness: props.roughness ?? 0.84, metalness: props.metalness ?? 0.03,
        emissive: props.emissive ?? 0x000000, emissiveIntensity: props.emissiveIntensity ?? 0,
        flatShading: false
      }));
    }
    return this.materials.get(key);
  }

  _geo(w, h, d) {
    const key = `${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
    if (!this.geometries.has(key)) this.geometries.set(key, new THREE.BoxGeometry(w, h, d));
    return this.geometries.get(key);
  }

  _instanceBox(x, y, z, w, h, d, color, opts = {}) {
    const materialKey = `${color}-${opts.roughness ?? 0.84}-${opts.metalness ?? 0.03}-${opts.emissive ?? 0}-${opts.emissiveIntensity ?? 0}`;
    const key = `${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}:${materialKey}`;
    if (!this.instances.has(key)) this.instances.set(key, { w, h, d, color, opts, positions: [] });
    this.instances.get(key).positions.push([x, y, z]);
    if (opts.collide) this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  _flushInstances() {
    const matrix = new THREE.Matrix4();
    for (const item of this.instances.values()) {
      const mesh = new THREE.InstancedMesh(this._geo(item.w, item.h, item.d), this._mat(item.color, item.opts), item.positions.length);
      item.positions.forEach(([x, y, z], i) => { matrix.makeTranslation(x, y, z); mesh.setMatrixAt(i, matrix); });
      mesh.instanceMatrix.needsUpdate = true;
      const volume = item.w * item.h * item.d;
      mesh.castShadow = item.opts.castShadow === true || (item.opts.castShadow !== false && this.quality !== 'low' && volume >= (this.quality === 'high' ? 1.4 : 8));
      mesh.receiveShadow = this.quality !== 'low';
      this.group.add(mesh);
    }
    this.instances.clear();
  }

  _box(x, y, z, w, h, d, color, collide = true, opts = {}) {
    const mesh = new THREE.Mesh(this._geo(w, h, d), this._mat(color, opts));
    mesh.position.set(x, y, z);
    const volume = w * h * d;
    mesh.castShadow = opts.castShadow === true || (opts.castShadow !== false && this.quality !== 'low' && volume >= (this.quality === 'high' ? 1.4 : 8));
    mesh.receiveShadow = this.quality !== 'low';
    this.group.add(mesh);
    if (collide) this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    return mesh;
  }

  _ground(color, color2) {
    const palette = PALETTE[this.mapId] || PALETTE.city;
    this.groundTexture = makeGroundTexture(palette.ground, palette.grout, this.mapId);
    const geo = this.groundGeometry = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 1, 1);
    const mat = this.groundMaterial = new THREE.MeshStandardMaterial({ map: this.groundTexture, color: 0xffffff, roughness: 0.96, metalness: 0.01 });
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = this.quality !== 'low';
    ground.name = 'textured arena ground';
    this.group.add(ground);
    // Perimeter parapets, with layered trim so the arena has a finished silhouette.
    const H = 8, T = 2, edge = WORLD_HALF;
    for (const [x, z, w, d] of [[0, -edge - T / 2, edge * 2 + T * 2, T], [0, edge + T / 2, edge * 2 + T * 2, T], [-edge - T / 2, 0, T, edge * 2], [edge + T / 2, 0, T, edge * 2]]) {
      this._box(x, H / 2, z, w, H, d, this.mapId === 'city' ? 0x34383a : this.mapId === 'desert' ? 0x705a3b : 0x3b4e37);
      this._box(x, H + 0.12, z, w, 0.24, d, palette.accent, false);
    }
    // Lane paint and crosswalk bands add scale cues and a deliberate combat layout.
    if (this.mapId === 'city') {
      for (let z = -48; z <= 48; z += 8) this._box(0, 0.012, z, 0.22, 0.025, 3.2, 0xd4cba9, false, { roughness: 0.96 });
      for (let i = -2; i <= 2; i++) this._box(i * 1.8, 0.014, -15, 0.95, 0.028, 4.8, 0xd7d0b5, false);
    }
    if (this.mapId === 'desert') {
      for (let i = 0; i < 7; i++) this._box(-51 + i * 2.3, 0.015, 0, 0.42, 0.03, 12, 0xeee0c5, false);
    }
  }

  _spawnGrid() {
    const pts = [[-50, -50], [50, -50], [-50, 50], [50, 50], [0, -55], [0, 55], [-55, 0], [55, 0], [-30, -30], [30, 30], [-30, 30], [30, -30], [0, 0], [-15, 0], [15, 0], [0, -15]];
    this.spawns = pts.map(([x, z]) => new THREE.Vector3(x, 1.7, z));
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
    this._addBattlefieldSetDressing();
    this._flushInstances();
  }

  _city() {
    const palette = [0x777a78, 0x986952, 0x667786, 0x737366, 0x897c69, 0x5c636a, 0x8b8170];
    const blocks = [[-35, -35], [35, -35], [-35, 35], [35, 35], [0, -40], [0, 40], [-40, 0], [40, 0]];
    blocks.forEach(([bx, bz], bi) => {
      const rand = seeded(120 + bi * 17);
      const h = 10 + rand() * 10;
      const wall = palette[bi % palette.length];
      this._box(bx, h / 2, bz, 16, h, 16, wall);
      this._box(bx, h + 0.35, bz, 16.6, 0.7, 16.6, 0x45494b);
      this._box(bx, h + 0.76, bz, 15.7, 0.12, 15.7, 0xb49a74, false);
      // Window bays, lintels, ledges, and vertical corner trims on the street facade.
      const rows = Math.max(2, Math.floor((h - 2) / 2.6));
      for (let row = 0; row < rows; row++) {
        const wy = 1.8 + row * 2.5;
        for (let col = 0; col < 3; col++) {
          const wx = bx - 5 + col * 5;
          const lit = rand() > 0.64;
          this._instanceBox(wx, wy, bz - 8.08, 2.45, 1.65, 0.08, 0x22282b, { roughness: 0.3, metalness: 0.12 });
          this._instanceBox(wx, wy, bz - 8.14, 2.05, 1.23, 0.035, lit ? 0x9b724d : 0x38535e, { roughness: 0.2, metalness: 0.18, emissive: lit ? 0xff963e : 0x12313d, emissiveIntensity: lit ? 1.15 : 0.22 });
          this._instanceBox(wx, wy - 0.9, bz - 8.15, 2.8, 0.16, 0.28, 0xaaa18a);
        }
        this._instanceBox(bx, wy + 1.05, bz - 8.1, 15.8, 0.12, 0.18, 0x4c5355);
      }
      // Street-level doors and store awnings.
      this._box(bx, 1.35, bz - 8.12, 2.15, 2.7, 0.14, 0x332a23, false);
      this._box(bx, 2.65, bz - 8.25, 3.1, 0.45, 0.62, bi % 2 ? 0xa24e35 : 0x526c72, false, { roughness: 0.65 });
      this._box(bx - 7.8, h * 0.52, bz - 7.9, 0.22, h, 0.28, 0xb0a48a, false);
      // Roof machinery: exhaust housings, pipes, and water tanks.
      this._box(bx - 4, h + 1.15, bz + 2, 3.2, 1.5, 2.5, 0x44494a, false);
      this._box(bx - 4, h + 1.95, bz + 2, 1.4, 0.25, 1.4, 0x272d30, false);
      this._box(bx + 4.8, h + 1.3, bz + 4.8, 2.4, 2, 2.4, 0x565b5b, false);
      this._box(bx + 4.8, h + 2.34, bz + 4.8, 2.55, 0.18, 2.55, 0xa59a82, false);
      // Vertical fire escapes.
      if (bi % 2 === 0) {
        for (let level = 0; level < rows; level++) {
          const yy = 2.7 + level * 2.5;
          this._box(bx + 8.25, yy, bz + 2, 0.3, 0.16, 4.6, 0x42484a, false, { metalness: 0.55, roughness: 0.4 });
          this._box(bx + 8.25, yy + 0.43, bz, 0.13, 0.85, 0.13, 0x51585a, false, { metalness: 0.55, roughness: 0.4 });
          this._box(bx + 8.25, yy + 0.43, bz + 4, 0.13, 0.85, 0.13, 0x51585a, false, { metalness: 0.55, roughness: 0.4 });
        }
      }
    });
    // A sunken plaza with the objective pad and radial cover.
    this._box(0, 0.28, 0, 12, 0.56, 12, 0x464b4b);
    this._box(0, 0.58, 0, 9.5, 0.14, 9.5, 0x9c805e, false);
    this._box(0, 0.72, 0, 6.4, 0.18, 6.4, 0x526265, false, { roughness: 0.28, metalness: 0.12 });
    this._box(0, 0.88, 0, 3.8, 0.14, 3.8, 0x393f40, false);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, x = Math.cos(a) * 8.2, z = Math.sin(a) * 8.2;
      this._box(x, 0.68, z, 2.2, 1.35, 1.15, i % 3 ? 0x655b4e : 0x756b5c);
      this._box(x, 1.38, z, 2.28, 0.12, 1.22, 0xb29a71, false);
    }
    // Streetlight pylons + amber emissive heads.
    for (const [x, z] of [[-20, -20], [20, -20], [-20, 20], [20, 20], [0, -24], [0, 24]]) this._lamp(x, z, 7.2);
    // Concrete Jersey barriers and scattered traffic cover.
    for (const [x, z, r] of [[-15, 0, 0], [15, 0, 0], [0, -17, Math.PI / 2], [0, 17, Math.PI / 2], [-24, 18, 0], [24, -18, 0]]) {
      const b = this._box(x, 0.78, z, 6.2, 1.55, 1.35, 0x77756d);
      b.rotation.y = r;
      this._box(x, 1.48, z, 6.25, 0.14, 1.4, 0xb4a78f, false).rotation.y = r;
      this._box(x, 1.1, z - 0.71, 5.5, 0.13, 0.035, 0xc49a49, false).rotation.y = r;
    }
  }

  _desert() {
    const rand = seeded(904);
    // Low broken dune ridges at map edges frame a wide, readable combat lane.
    for (let i = 0; i < 14; i++) {
      const x = (rand() - 0.5) * 100, z = (rand() - 0.5) * 100;
      const size = 9 + rand() * 11;
      this._box(x, 0.28, z, size, 0.56, size * 0.78, i % 2 ? 0xb9975e : 0xc9a66b, false);
    }
    // Sandstone bunkers with armored apertures and stacked roof edges.
    const bunker = (x, z, hue = 0) => {
      const wall = hue ? 0x897250 : 0xa38a60;
      this._box(x, 1.8, z, 12, 3.6, 10, wall);
      this._box(x, 3.68, z, 12.5, 0.28, 10.5, 0x594c37, false);
      for (let i = 0; i < 3; i++) {
        this._box(x - 3.5 + i * 3.5, 2.25, z - 5.1, 1.7, 0.65, 0.12, 0x272d2c, false, { metalness: 0.16, roughness: 0.34 });
        this._box(x - 3.5 + i * 3.5, 2.75, z - 5.16, 2, 0.12, 0.22, 0xb69b6b, false);
      }
      this._box(x, 0.95, z - 5.13, 2.2, 1.9, 0.16, 0x463b2b, false);
      for (let i = -2; i <= 2; i++) this._box(x + i * 2.3, 0.72, z + 6, 2, 1.4, 1.4, 0xb69b6b);
    };
    bunker(-30, -30); bunker(30, 30, 1); bunker(30, -30, 1); bunker(-30, 30);
    // Watch tower, lookout deck, ladder rungs and radio aerial.
    this._box(0, 4.7, -20, 1.6, 9.4, 1.6, 0x5e4b31);
    this._box(0, 9.55, -20, 9, 0.65, 8, 0x6b5738);
    this._box(0, 10.1, -20, 8.2, 0.22, 7.2, 0xc2a16a, false);
    for (let y = 1.2; y < 8; y += 1.2) this._box(-1.2, y, -19, 0.12, 0.12, 1.7, 0x8d744c, false, { metalness: 0.4 });
    this._box(3.2, 11.4, -20, 0.12, 2.2, 0.12, 0x262a27, false, { metalness: 0.6 });
    this._box(3.2, 12.4, -20, 1.8, 0.1, 0.1, 0x262a27, false, { metalness: 0.6 });
    // HESCO-style barriers, sandbags, and supply crates.
    const bags = [[-15, 0, 12, 1.5], [15, 0, 12, 1.5], [0, -15, 1.5, 12], [0, 15, 1.5, 12], [-20, 20, 10, 1.5], [20, -20, 10, 1.5]];
    for (const [x, z, w, d] of bags) {
      for (let row = 0; row < 2; row++) for (let j = -2; j <= 2; j++) {
        const px = w > d ? x + j * 1.8 : x + row * 0.7;
        const pz = w > d ? z + row * 0.7 : z + j * 1.8;
        this._instanceBox(px, 0.42 + row * 0.75, pz, w > d ? 1.9 : 1.5, 0.85, w > d ? 1.5 : 1.9, row ? 0xa88c5a : 0xb69a65, { collide: true });
      }
    }
    // Canvas shade tents in the outer lanes.
    for (const [x, z] of [[-42, -8], [42, 8], [-8, 42], [8, -42]]) {
      for (const dx of [-3, 3]) for (const dz of [-2.5, 2.5]) this._box(x + dx, 1.9, z + dz, 0.16, 3.8, 0.16, 0x544a36, false);
      this._box(x, 3.85, z, 7.2, 0.35, 6.2, 0x88764e, false);
      this._box(x, 3.55, z - 2.8, 7.1, 0.9, 0.22, 0x706347, false);
    }
    for (let i = 0; i < 8; i++) this._crate((rand() - 0.5) * 82, (rand() - 0.5) * 82, i % 2 ? 0x6f5d3d : 0x766443);
    this._fire(-5, 0.4, 4, 0xffa743);
  }

  _forest() {
    const rand = seeded(811);
    // Woodland perimeter and patches create layered depth without blocking lanes.
    for (let i = 0; i < 54; i++) {
      const x = (rand() - 0.5) * 108, z = (rand() - 0.5) * 108;
      if (Math.hypot(x, z) < 10 || (Math.abs(x) < 13 && Math.abs(z) < 13)) continue;
      const h = 4.5 + rand() * 2.4;
      this._instanceBox(x, h / 2, z, 0.75, h, 0.75, i % 3 ? 0x59422b : 0x6a4a2c, { collide: true });
      // Alternating stepped boughs are instanced by material for mobile-friendly silhouettes.
      for (let layer = 0; layer < 3; layer++) {
        const width = 5.2 - layer * 1.15;
        this._instanceBox(x, h * 0.56 + layer * 1.12, z, width, 1.45, width, [0x294833, 0x35553a, 0x3c603e][(i + layer) % 3]);
      }
      this._instanceBox(x, h + 4.3, z, 1.35, 1.4, 1.35, 0x3f6940);
    }
    // Three cabins and a small ruined relay post.
    const cabin = (x, z, paint) => {
      this._box(x, 2, z, 10, 4, 8, 0x715735);
      this._box(x, 4.25, z, 11.1, 0.55, 9.1, 0x4e3e30, false);
      this._box(x, 4.58, z, 8.8, 0.24, 7.3, paint, false);
      this._box(x, 1.1, z - 4.1, 2.1, 2.1, 0.18, 0x372c22, false);
      this._box(x - 3, 2.45, z - 4.15, 1.8, 1.2, 0.1, 0x294148, false, { roughness: 0.25, emissive: 0x183b36, emissiveIntensity: 0.25 });
      this._box(x + 5.4, 2.2, z + 1.5, 0.3, 4.2, 0.3, 0x48443a, false);
      this._box(x + 5.4, 4.3, z + 1.5, 0.7, 0.18, 0.7, 0x55544a, false);
    };
    cabin(-30, -30, 0x70504a); cabin(30, 30, 0x52694c); cabin(0, 40, 0x65574a);
    this._box(0, 2.2, -20, 8, 4.4, 8, 0x66675e);
    this._box(0, 4.5, -20, 8.8, 0.35, 8.8, 0x464b44, false);
    this._box(0, 1.6, -15.8, 3, 3.2, 0.2, 0x332e25, false);
    // Mossy stone ruins and a fortified central capture point.
    for (let i = 0; i < 14; i++) {
      const x = (rand() - 0.5) * 84, z = (rand() - 0.5) * 84;
      if (Math.hypot(x, z) < 12) continue;
      const w = 2.5 + rand() * 3, h = 1 + rand() * 2.5;
      this._box(x, h / 2, z, w, h, w * (0.75 + rand() * 0.5), i % 2 ? 0x6b6a5e : 0x767467);
      this._box(x, h + 0.12, z, w + 0.18, 0.2, w * 0.8, 0x566244, false);
    }
    this._box(0, 0.72, 0, 8, 1.44, 8, 0x4b5347);
    this._box(0, 1.48, 0, 6.8, 0.16, 6.8, 0x9a8b69, false);
    this._box(0, 1.62, 0, 4, 0.16, 4, 0x314840, false, { roughness: 0.25, metalness: 0.1 });
    for (const [x, z] of [[-5.3, -5.3], [5.3, -5.3], [-5.3, 5.3], [5.3, 5.3]]) this._fire(x, 0.5, z, 0xffad4a);
    for (let i = 0; i < 10; i++) this._crate((rand() - 0.5) * 66, (rand() - 0.5) * 66, 0x65533b);
  }

  _addBattlefieldSetDressing() {
    const rand = seeded(this.mapId === 'city' ? 1001 : this.mapId === 'desert' ? 1002 : 1003);
    const coverColor = this.mapId === 'city' ? 0x655b4d : this.mapId === 'desert' ? 0x87714a : 0x62533f;
    for (let i = 0; i < 18; i++) {
      const x = (rand() - 0.5) * 88, z = (rand() - 0.5) * 88;
      if (Math.abs(x) < 9 && Math.abs(z) < 9) continue;
      if (this.mapId === 'city') this._crate(x, z, coverColor);
      else if (this.mapId === 'forest' && i % 3 === 0) this._stump(x, z);
    }
    if (this.mapId === 'city') {
      // Wrecked car shells, bollards, cables, and street debris.
      this._car(-25, 0, 0.18); this._car(25, 12, -0.24);
      for (const [x, z] of [[-11, -10], [11, 10], [-28, 27], [28, -27]]) {
        this._box(x, 0.6, z, 0.42, 1.2, 0.42, 0x383b3a);
        this._box(x, 1.25, z, 0.56, 0.12, 0.56, 0xd1a359, false, { emissive: 0x74441b, emissiveIntensity: 0.4 });
      }
      this._fire(-18, 0.35, 13, 0xff7c34);
    }
  }

  _crate(x, z, color = 0x735b3c) {
    const size = 1.8;
    this._box(x, size / 2, z, size, size, size, color);
    for (const side of [-1, 1]) {
      this._box(x + side * size * 0.25, size / 2, z - size / 2 - 0.035, 0.15, size * 0.86, 0.08, 0x332f27, false);
      this._box(x, size / 2 + side * size * 0.25, z - size / 2 - 0.04, size * 0.86, 0.14, 0.08, 0x332f27, false);
    }
    this._box(x, size + 0.07, z, size * 1.05, 0.14, size * 1.05, 0x95805b, false);
  }

  _stump(x, z) {
    this._box(x, 0.45, z, 1.1, 0.9, 1.1, 0x60442c);
    this._box(x, 0.93, z, 1.25, 0.12, 1.25, 0x9a7950, false);
    this._box(x, 1.04, z, 0.4, 0.1, 0.4, 0x62523a, false);
  }

  _lamp(x, z, h) {
    this._box(x, h / 2, z, 0.28, h, 0.28, 0x303639, false, { metalness: 0.5, roughness: 0.42 });
    this._box(x + 0.75, h - 0.25, z, 1.55, 0.16, 0.18, 0x3d4242, false, { metalness: 0.45 });
    const bulb = this._box(x + 1.45, h - 0.52, z, 0.58, 0.42, 0.58, 0xffc471, false, { emissive: 0xff9b3d, emissiveIntensity: 1.3, roughness: 0.28 });
    if (this.quality === 'high') {
      const light = new THREE.PointLight(0xffa04c, 16, 18, 2);
      light.position.set(x + 1.45, h - 0.7, z); light.castShadow = false;
      this.group.add(light); this.fires.push({ light, bulb, base: 16, phase: x + z });
    }
  }

  _fire(x, y, z, color = 0xff9b42) {
    const base = this._box(x, y + 0.3, z, 0.7, 0.58, 0.7, 0x292622, false);
    this._box(x, y + 0.62, z, 0.48, 0.12, 0.48, 0xb9945f, false);
    const flameMat = this._mat(color, { emissive: color, emissiveIntensity: 1.8, roughness: 0.25 });
    const flame = new THREE.Mesh(this._geo(0.27, 0.78, 0.27), flameMat);
    flame.position.set(x, y + 1.12, z); flame.castShadow = false; this.group.add(flame);
    const core = new THREE.Mesh(this._geo(0.14, 0.48, 0.14), this._mat(0xffecad, { emissive: 0xff9b38, emissiveIntensity: 2.4, roughness: 0.2 }));
    core.position.set(x, y + 1.08, z - 0.04); core.castShadow = false; this.group.add(core);
    if (this.quality === 'high') {
      const light = new THREE.PointLight(color, 20, 16, 2);
      light.position.set(x, y + 1.15, z); this.group.add(light);
      this.fires.push({ light, flame, core, base: 20, phase: x * 0.7 + z });
    }
    return base;
  }

  _car(x, z, yaw) {
    const shell = new THREE.Group();
    const body = new THREE.Mesh(this._geo(6.2, 1.35, 2.7), this._mat(0x353a3a, { metalness: 0.48, roughness: 0.56 }));
    body.position.y = 0.82; body.castShadow = true; body.receiveShadow = true; shell.add(body);
    const cabin = new THREE.Mesh(this._geo(3.1, 1.15, 2.38), this._mat(0x455158, { metalness: 0.25, roughness: 0.33 }));
    cabin.position.set(-0.2, 1.98, 0); cabin.castShadow = true; shell.add(cabin);
    for (const wx of [-2.05, 2.05]) for (const wz of [-1.15, 1.15]) {
      const wheel = new THREE.Mesh(this._geo(0.38, 1.05, 0.72), this._mat(0x171a1b, { roughness: 0.95 }));
      wheel.position.set(wx, 0.48, wz); wheel.castShadow = true; shell.add(wheel);
    }
    const windshield = new THREE.Mesh(this._geo(1.8, 0.72, 0.06), this._mat(0x26383d, { metalness: 0.22, roughness: 0.22 }));
    windshield.position.set(-0.2, 2.02, -1.21); shell.add(windshield);
    shell.position.set(x, 0, z); shell.rotation.y = yaw; this.group.add(shell);
    this.colliders.push({ minX: x - 3.2, maxX: x + 3.2, minY: 0, maxY: 2.7, minZ: z - 1.4, maxZ: z + 1.4 });
  }

  setQuality(quality) {
    this.quality = quality;
    this.group.traverse((object) => {
      if (!object.isMesh || !object.geometry) return;
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      const size = object.geometry.boundingBox.getSize(new THREE.Vector3());
      const volume = size.x * size.y * size.z;
      object.castShadow = quality === 'high' ? volume >= 1.4 : quality === 'medium' ? volume >= 8 : false;
      object.receiveShadow = quality !== 'low';
    });
    for (const item of this.fires) {
      if (item.light) item.light.intensity = quality === 'high' ? item.base : 0;
    }
  }

  update(dt) {
    const time = performance.now() * 0.001;
    for (const item of this.fires) {
      const flicker = 0.88 + Math.sin(time * 8 + item.phase) * 0.1 + Math.sin(time * 17 + item.phase * 2) * 0.04;
      item.light.intensity = this.quality === 'high' ? item.base * flicker : 0;
      if (item.flame) item.flame.scale.y = 0.84 + flicker * 0.22;
      if (item.core) item.core.scale.y = 0.8 + flicker * 0.2;
    }
  }

  // Resolve horizontal collision for a circle at (x,z), return corrected {x,z}.
  collide(x, z, r) {
    let nx = x, nz = z;
    for (const c of this.colliders) {
      if (c.maxY < 0.5) continue;
      const cx = Math.max(c.minX, Math.min(nx, c.maxX));
      const cz = Math.max(c.minZ, Math.min(nz, c.maxZ));
      const dx = nx - cx, dz = nz - cz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-6) { const d = Math.sqrt(d2); nx = cx + dx / d * r; nz = cz + dz / d * r; }
        else {
          const pl = nx - c.minX, pr = c.maxX - nx, pt = nz - c.minZ, pb = c.maxZ - nz;
          const m = Math.min(pl, pr, pt, pb);
          if (m === pl) nx = c.minX - r; else if (m === pr) nx = c.maxX + r; else if (m === pt) nz = c.minZ - r; else nz = c.maxZ + r;
        }
      }
    }
    return { x: Math.max(-WORLD_HALF + r, Math.min(WORLD_HALF - r, nx)), z: Math.max(-WORLD_HALF + r, Math.min(WORLD_HALF - r, nz)) };
  }

  groundHeight() { return 0; }

  raycast(origin, dir, maxDist) {
    let best = maxDist;
    for (const c of this.colliders) {
      if (c.maxY < 0.5) continue;
      let tmin = 0, tmax = best;
      for (const [o, d, mn, mx] of [[origin.x, dir.x, c.minX, c.maxX], [origin.y, dir.y, c.minY, c.maxY], [origin.z, dir.z, c.minZ, c.maxZ]]) {
        if (Math.abs(d) < 1e-8) { if (o < mn || o > mx) { tmin = Infinity; break; } }
        else { let t1 = (mn - o) / d, t2 = (mx - o) / d; if (t1 > t2) [t1, t2] = [t2, t1]; tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) break; }
      }
      if (tmin !== Infinity && tmin < best && tmin >= 0) best = tmin;
    }
    return best;
  }

  hasLOS(a, b) {
    const dir = new THREE.Vector3().subVectors(b, a), dist = dir.length();
    if (dist < 0.01) return true;
    dir.normalize(); return this.raycast(a, dir, dist) >= dist - 0.5;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const geometry of this.geometries.values()) geometry.dispose();
    for (const material of this.materials.values()) material.dispose();
    this.groundGeometry?.dispose();
    this.groundMaterial?.dispose();
    this.groundTexture?.dispose();
    this.colliders.length = 0; this.fires.length = 0;
    this.geometries.clear(); this.materials.clear();
  }
}
