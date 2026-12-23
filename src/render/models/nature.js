import * as THREE from 'three';
import { GeoKit } from '../GeoKit.js';

/** Shaggy sphere: a low icosahedron with jittered vertices, shared so faces stay closed. */
function blob(r, seed, squash = 0.85) {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 9 + seed) * Math.cos(z * 8 - seed) + 0.08 * Math.sin(y * 11 + seed * 2);
    p.setXYZ(i, x * k, y * k * squash, z * k);
  }
  g.computeVertexNormals();
  return g;
}

const TREES = {
  meadow: [
    (k) => { k.cyl(0.05, 0.09, 0.6, 0, 0, 0, 0x5b4026, { seg: 6 }); [[0.62, 0.5, 0.42, 0x2f5b2c], [0.5, 0.52, 0.8, 0x38692f], [0.36, 0.5, 1.2, 0x467a36], [0.2, 0.42, 1.58, 0x568c3f]].forEach(([r, h, y, c], i) => k.add(new THREE.ConeGeometry(r, h, 8), c, 0, y + h / 2, 0, { flat: true, ry: i })); },
    (k) => { k.cyl(0.06, 0.1, 0.8, 0, 0, 0, 0x6b4b2c, { seg: 6 }).add(blob(0.52, 1), 0x4c7f33, 0, 1.12, 0).add(blob(0.36, 2), 0x5f9440, 0.3, 0.92, 0.14).add(blob(0.34, 3), 0x3f6f2d, -0.28, 0.98, -0.12).add(blob(0.28, 4), 0x74a64a, 0.04, 1.5, 0.05); },
    (k) => { k.cyl(0.04, 0.06, 0.9, 0, 0, 0, 0xd8d3c4, { seg: 6 }).add(blob(0.36, 5, 1.35), 0x7f9f3e, 0, 1.25, 0).add(blob(0.24, 6), 0x93b049, 0.18, 0.95, 0.1); },
  ],
  desert: [
    (k) => { k.cyl(0.13, 0.15, 1.15, 0, 0, 0, 0x5c7f45, { seg: 8 }).dome(0.13, 0, 1.15, 0, 0x6d9150, { seg: 8 }); for (const [d, y, h] of [[1, 0.5, 0.42], [-1, 0.36, 0.55]]) k.cyl(0.07, 0.07, 0.24, d * 0.2, y, 0, 0x55773f, { axis: 'x', seg: 7 }).cyl(0.075, 0.08, h, d * 0.31, y - 0.04, 0, 0x638849, { seg: 7 }).dome(0.075, d * 0.31, y - 0.04 + h, 0, 0x6d9150, { seg: 7 }); },
    (k) => { k.cyl(0.05, 0.09, 0.95, 0.02, 0, 0, 0x7a5a3a, { seg: 6, rz: 0.12 }).cyl(0.03, 0.05, 0.6, 0.12, 0.7, 0.05, 0x7a5a3a, { seg: 5, rz: -0.6 }).add(blob(0.55, 7, 0.36), 0x7d8a3c, -0.06, 1.15, 0).add(blob(0.36, 8, 0.36), 0x8f9a48, 0.4, 1.22, 0.08); },
    (k) => { k.cyl(0.04, 0.09, 0.8, 0, 0, 0, 0x8a7358, { seg: 6 }); for (const [a, y, l] of [[0.4, 0.55, 0.6], [2.4, 0.68, 0.5], [4.4, 0.74, 0.55]]) k.cyl(0.015, 0.035, l, Math.cos(a) * 0.17, y, Math.sin(a) * 0.17, 0x8a7358, { seg: 5, rx: Math.sin(a) * 0.8, rz: -Math.cos(a) * 0.8 }); },
  ],
  snow: [
    (k) => { k.cyl(0.05, 0.09, 0.5, 0, 0, 0, 0x4a3828, { seg: 6 }); [[0.62, 0.5, 0.36], [0.5, 0.5, 0.74], [0.37, 0.48, 1.12], [0.22, 0.44, 1.48]].forEach(([r, h, y], i) => k.add(new THREE.ConeGeometry(r, h, 8), [0x27453a, 0x2c4d40, 0x335647, 0x3a604e][i], 0, y + h / 2, 0, { flat: true, ry: i }).add(new THREE.ConeGeometry(r * 0.74, h * 0.72, 8), 0xeef4f7, 0, y + h * 0.68, 0, { flat: true, ry: i + 0.3 })); },
    (k) => { k.cyl(0.04, 0.08, 0.5, 0, 0, 0, 0x4a3828, { seg: 6 }); [[0.46, 0.6, 0.3], [0.32, 0.6, 0.75], [0.18, 0.55, 1.2]].forEach(([r, h, y], i) => k.add(new THREE.ConeGeometry(r, h, 7), 0x2b4a3e, 0, y + h / 2, 0, { flat: true, ry: i }).add(new THREE.ConeGeometry(r * 0.7, h * 0.6, 7), 0xf4f8fa, 0, y + h * 0.7, 0, { flat: true, ry: i })); },
    (k) => { k.cyl(0.03, 0.08, 1.05, 0, 0, 0, 0x5a4a3e, { seg: 6 }); for (let i = 0; i < 5; i++) { const a = i * 2.4; k.cyl(0.012, 0.03, 0.5, Math.cos(a) * 0.15, 0.45 + i * 0.12, Math.sin(a) * 0.15, 0x5a4a3e, { seg: 5, rx: Math.sin(a) * 0.9, rz: -Math.cos(a) * 0.9 }); } k.add(blob(0.16, 3, 0.4), 0xeef4f7, 0.1, 0.92, 0); },
  ],
};

export function treeModels(biome) { return TREES[biome].map((fn) => { const k = new GeoKit(); fn(k); return k.build({ ground: 0.7 }); }); }

export function oreModel(biome) {
  const k = new GeoKit(), rock = { meadow: 0x6d6a66, desert: 0x9a5f42, snow: 0x737c86 }[biome];
  [[0, 0.08, 0, 0.42], [0.26, 0.02, 0.2, 0.28], [-0.27, 0.03, 0.14, 0.27], [0.08, 0.02, -0.28, 0.27]].forEach(([x, y, z, r], i) => k.sphere(r, x, y, z, rock, { seg: 6, seg2: 4, flat: true, ry: i * 1.3, scale: [1, 0.92, 1] }));
  // Metallic seams, bright enough to read as "steel" from the air.
  [[0.05, 0.34, 0.06, 0.17], [0.3, 0.2, 0.24, 0.11], [-0.26, 0.22, 0.2, 0.12], [0.14, 0.2, -0.28, 0.12], [-0.12, 0.3, -0.14, 0.1]].forEach(([x, y, z, r], i) => k.add(new THREE.OctahedronGeometry(r), i % 2 ? 0xc9824a : 0xb9c4d0, x, y, z, { ry: i, rx: i * 0.7, metal: 0.85, flat: true }));
  return k.build({ ground: 0.3 });
}

export function ventModel() {
  const k = new GeoKit();
  k.cyl(0.82, 0.9, 0.07, 0, 0, 0, 0x0b0a0a, { seg: 22, metal: 0.75 }).cyl(0.4, 0.5, 0.05, 0.45, 0, 0.5, 0x0b0a0a, { seg: 14, metal: 0.75 });
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, r = 0.88 + (i % 3) * 0.05; k.sphere(0.1 + (i % 4) * 0.035, Math.cos(a) * r, 0.03, Math.sin(a) * r, i % 2 ? 0x4b4640 : 0x5f5850, { seg: 5, seg2: 4, flat: true, ry: i }); }
  k.sphere(0.14, -0.2, 0.03, -0.1, 0x171313, { metal: 0.8, seg: 10, seg2: 6 }).sphere(0.09, 0.24, 0.04, 0.12, 0x171313, { metal: 0.8, seg: 10, seg2: 6 });
  return k.build({ ground: 0.02 });
}

export function rockModel() { const k = new GeoKit(); k.sphere(0.5, 0, 0.1, 0, 0xffffff, { seg: 6, seg2: 5, flat: true }).sphere(0.3, 0.35, 0, 0.2, 0xe6e6e6, { seg: 5, seg2: 4, flat: true, ry: 1 }); return k.build({ ground: 0.4 }); }

/** Three crossed blades. */
export function tuftModel(tip, root) {
  const pos = [], col = [], a = new THREE.Color(root), b = new THREE.Color(tip), nor = [];
  for (let i = 0; i < 5; i++) {
    const t = i * 1.257 + 0.3, x = Math.cos(t) * 0.07, z = Math.sin(t) * 0.07, w = 0.028, h = 0.2 + (i % 3) * 0.07, lx = Math.cos(t) * 0.1, lz = Math.sin(t) * 0.1;
    pos.push(x - Math.sin(t) * w, 0, z + Math.cos(t) * w, x + Math.sin(t) * w, 0, z - Math.cos(t) * w, x + lx, h, z + lz);
    col.push(a.r, a.g, a.b, a.r, a.g, a.b, b.r, b.g, b.b); for (let j = 0; j < 3; j++) nor.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
