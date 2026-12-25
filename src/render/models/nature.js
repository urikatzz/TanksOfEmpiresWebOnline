import * as THREE from 'three';
import { Noise, Rng } from '../../core/math.js';
import { GeoKit } from '../GeoKit.js';
import { weld } from '../weld.js';

/** A weathered boulder: a ball cut by a few flat planes and roughened. The same `seed` always gives the same rock. */
function boulder(r, seed, detail = 4) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), rng = new Rng(seed), noise = new Noise(new Rng(seed + 9));
  const cuts = Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(rng.range(-1, 1), rng.range(-0.6, 1), rng.range(-1, 1)).normalize(), d: rng.range(0.6, 0.86) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); for (const { n, d } of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.92); }
    v.multiplyScalar(r * (1 + (noise.fbm(v.x * 2.2 + v.y * 1.3 + 20, v.z * 2.2 - v.y * 1.1 + 20, 3) - 0.5) * 0.3)); p.setXYZ(i, v.x, v.y, v.z);
  }
  return mergeSeams(g);
}
/** Averages the normals of vertices in the same place, so a faceted ball is lit as one smooth stone. */
function mergeSeams(g) {
  g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, sums = new Map(), key = (i) => `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i), s = sums.get(k) ?? new THREE.Vector3(); s.x += N.getX(i); s.y += N.getY(i); s.z += N.getZ(i); sums.set(k, s); }
  for (let i = 0; i < P.count; i++) { const s = sums.get(key(i)).clone().normalize(); N.setXYZ(i, s.x, s.y, s.z); }
  return g;
}

export function oreModel(biome) {
  const k = new GeoKit(), rock = { meadow: 0x6d6a66, desert: 0x9a5f42, snow: 0x737c86 }[biome];
  [[0, 0.08, 0, 0.42], [0.26, 0.02, 0.2, 0.28], [-0.27, 0.03, 0.14, 0.27], [0.08, 0.02, -0.28, 0.27]].forEach(([x, y, z, r], i) => k.add(boulder(r * 1.12, 31 + i, 3), rock, x, y, z));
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

export function rockModel() { const k = new GeoKit(); k.add(boulder(0.56, 3), 0xffffff, 0, 0.08, 0).add(boulder(0.3, 8, 3), 0xe6e6e6, 0.42, 0, 0.24); return k.build({ ground: 0.4 }); }

/** A tuft of thin blades, each bending over in two steps. */
export function tuftModel(tip, root) {
  const pos = [], col = [], a = new THREE.Color(root), b = new THREE.Color(tip), mid = a.clone().lerp(b, 0.55), nor = [], rng = new Rng(77);
  const put = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); nor.push(0, 1, 0); };
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4, r = rng.range(0.01, 0.1), x = Math.cos(t) * r, z = Math.sin(t) * r, w = 0.013, h = rng.range(0.13, 0.27), l = rng.range(0.05, 0.13), dx = Math.cos(t) * l, dz = Math.sin(t) * l, sx = -Math.sin(t) * w, sz = Math.cos(t) * w;
    const mx = x + dx * 0.35, mz = z + dz * 0.35, my = h * 0.62;
    put(x + sx, 0, z + sz, a); put(x - sx, 0, z - sz, a); put(mx + sx * 0.8, my, mz + sz * 0.8, mid);
    put(x - sx, 0, z - sz, a); put(mx - sx * 0.8, my, mz - sz * 0.8, mid); put(mx + sx * 0.8, my, mz + sz * 0.8, mid);
    put(mx + sx * 0.8, my, mz + sz * 0.8, mid); put(mx - sx * 0.8, my, mz - sz * 0.8, mid); put(x + dx, h, z + dz, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return weld(g);
}
