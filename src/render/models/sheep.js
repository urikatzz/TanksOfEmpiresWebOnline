import * as THREE from 'three';
import { Rng } from '../../core/math.js';
import { GeoKit } from '../GeoKit.js';

const WOOL = 0xe9e2d0, FACE = 0x2b2522;
/** Where the head joins the body. */
export const NECK = [0, 0.27, 0.17];

/** Body and head are apart, so that a sheep can put its head down to graze. Faces along z, feet at 0. */
export function sheepModel() {
  const k = new GeoKit(), rng = new Rng(5), lump = (r) => new THREE.IcosahedronGeometry(r, 1);
  k.sphere(1, 0, 0.23, 0, WOOL, { scale: [0.115, 0.105, 0.185], seg: 12, seg2: 8 });
  // Lumps all over the fleece break up the outline.
  for (let i = 0; i < 34; i++) { const y = 0.95 - (i / 33) * 1.45, a = i * 2.4, q = Math.sqrt(Math.max(0, 1 - y * y)); k.add(lump(rng.range(0.038, 0.055)), WOOL, Math.cos(a) * q * 0.105, 0.23 + y * 0.095, Math.sin(a) * q * 0.175); }
  k.add(lump(0.035), WOOL, 0, 0.25, -0.2);
  for (const x of [-0.06, 0.06]) for (const z of [-0.11, 0.11]) k.cyl(0.02, 0.014, 0.15, x, 0, z, FACE, { seg: 6 });
  const body = k.build({ ground: 0.2 }), h = new GeoKit();
  h.sphere(1, 0, 0.03, 0.07, FACE, { scale: [0.042, 0.046, 0.075], seg: 10, seg2: 7 }).add(lump(0.05), WOOL, 0, 0.05, 0.015).add(lump(0.055), WOOL, 0, 0, -0.01);
  for (const s of [-1, 1]) h.sphere(1, s * 0.058, 0.05, 0.035, FACE, { scale: [0.034, 0.011, 0.016], rz: s * -0.35, seg: 6, seg2: 5 });
  return { body, head: h.build({ ground: 0.001 }) };
}
