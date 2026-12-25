import * as THREE from 'three';
import { GeoKit } from '../GeoKit.js';
import { tankStyle } from '../palette.js';
import { SURFACE } from '../TextureLibrary.js';
import { BONE, HAZARD } from './bikes.js';

/**
 * What flies in when it is called: planes facing +z, and what they drop. A plane has a `body` and a
 * `prop` that spins at each of the `props` positions; `exhausts` is where its engines smoke.
 */
const SILVER = 0xb9bdb8, BLACK = 0x23221f;

/** A long round body along +z from [radius, z] pairs. */
const hull = (k, pts, y, color, o = {}) => k.lathe(pts, 0, y, 0, color, { rx: Math.PI / 2, seg: 20, ...o });
/** Both wings: `root` and `tip` are chords, `sweep` how far the tip lies back. */
function wings(k, { x0, span, y, z, root, tip, thick, sweep = 0, color, lift = 0 }) {
  for (const d of [-1, 1]) k.box(thick, span, root, d * (x0 + span / 2), y + lift / 2 - span / 2, z, color, { rz: -d * (Math.PI / 2 - lift / span), tx: 0.5, tz: tip / root, sz: -sweep, b: 0.03 });
}
/** Three blades and a spinner, turning about z. */
function propeller(s, r) {
  const k = new GeoKit(); k.sphere(r * 0.2, 0, 0, 0.02, s.team, { seg: 10, seg2: 7, scale: [1, 1, 1.5] });
  for (let i = 0; i < 3; i++) { const a = i * 2.094; k.box(r * 0.15, r * 0.9, 0.02, Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5 - r * 0.45, 0, BLACK, { rz: -a, b: 0.004 }).box(r * 0.15, r * 0.1, 0.022, Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9 - r * 0.05, 0, 0xe0ac25, { rz: -a, b: 0.004 }); }
  return k.build({ ground: 0.001 });
}
function engine(k, s, x, y, z, r) {
  k.lathe([[0, -0.85], [r * 0.45, -0.7], [r * 0.95, -0.1], [r, 0.25], [r * 0.82, 0.38], [r * 0.5, 0.4], [0, 0.36]], x, y, z, s.paint, { rx: Math.PI / 2, seg: 16 }).torus(r * 0.93, 0.025, x, y, z + 0.27, s.team, { upright: true, seg: 18 });
  k.fine((f) => { for (const d of [-1, 1]) f.rod([x + d * r * 0.8, y - r * 0.5, z - 0.1], [x + d * r * 0.8, y - r * 0.6, z - 0.42], 0.03, s.gun, { metal: 0.5 }); });
}

const PLANES = {
  /** The Legion's heavy bomber: four engines, twin tail fins, turrets and an open bomb bay. */
  airstrike(s) {
    const k = new GeoKit(); hull(k, [[0, -2.75], [0.12, -2.7], [0.2, -2.1], [0.34, -0.9], [0.38, 0.4], [0.37, 1.4], [0.3, 1.95], [0.2, 2.2]], 0, s.paint);
    k.sphere(0.27, 0, -0.01, 2.1, s.glass, { metal: 0.8, seg: 14, seg2: 9, scale: [0.95, 0.95, 1.1] }); k.fine((f) => { for (let i = 0; i < 3; i++) f.torus(0.262, 0.012, 0, -0.01, 2.1, s.dark, { upright: true, ry: i * 1.047, seg: 18, seg2: 4 }); });
    k.box(0.4, 0.2, 0.75, 0, 0.27, 1.15, s.glass, { metal: 0.8, tx: 0.7, tz: 0.7 }).box(0.42, 0.04, 0.5, 0, 0.44, 1.1, s.paint, { b: 0.01 });
    // Bomb bay with its doors hanging open.
    k.box(0.34, 0.05, 1.5, 0, -0.41, 0.25, BLACK, { b: 0.01 }); for (const d of [-1, 1]) k.box(0.03, 0.24, 1.5, d * 0.24, -0.55, 0.25, s.light, { rz: d * 0.35, b: 0.008 });
    wings(k, { x0: 0.25, span: 2.75, y: 0.06, z: 0.45, root: 1.15, tip: 0.5, thick: 0.17, sweep: 0.12, color: s.paint, lift: 0.2 });
    for (const d of [-1, 1]) {
      k.box(0.36, 0.02, 0.62, d * 2.35, 0.23, 0.36, s.team, { b: 0.004 }).cyl(0.24, 0.24, 0.014, d * 1.72, 0.27, 0.36, BONE, { seg: 20 }).cyl(0.16, 0.16, 0.02, d * 1.72, 0.27, 0.36, s.team, { seg: 20 }); // the side's mark, seen from above
      engine(k, s, d * 0.98, 0.02, 1.05, 0.2); engine(k, s, d * 1.85, 0.08, 0.88, 0.18);
      k.box(0.06, 0.66, 0.5, d * 0.92, -0.12, -2.42, s.team, { tz: 0.7, b: 0.02 }).sphere(0.05, d * 2.98, 0.27, 0.32, d > 0 ? 0x5dff7a : 0xff4a3a, { glow: 2.4, seg: 7, seg2: 5 });
    }
    wings(k, { x0: 0, span: 0.94, y: 0.1, z: -2.35, root: 0.5, tip: 0.4, thick: 0.09, color: s.paint });
    k.dome(0.2, 0, 0.33, -0.35, s.glass, { metal: 0.7, seg: 14 }).sphere(0.15, 0, 0, -2.74, s.glass, { metal: 0.7, seg: 10, seg2: 8 }); k.fine((f) => { for (const d of [-1, 1]) f.rod([d * 0.05, 0.42, -0.4], [d * 0.05, 0.52, -0.85], 0.015, s.gun).rod([d * 0.05, 0, -2.8], [d * 0.05, 0, -3.15], 0.015, s.gun); });
    if (s.age >= 4) for (const d of [-1, 1]) k.box(2.4, 0.02, 0.03, d * 1.6, 0.24, 0.86, s.glow, { glow: 1.3, b: 0.004 });
    return { body: k.build({ ground: 0.001 }), prop: propeller(s, 0.42), props: [[-0.98, 0.02, 1.5], [0.98, 0.02, 1.5], [-1.85, 0.08, 1.32], [1.85, 0.08, 1.32]], exhausts: [[-0.98, 0, 0.3], [0.98, 0, 0.3], [-1.85, 0.05, 0.2], [1.85, 0.05, 0.2]] };
  },

  /** The Reapers' transport: an old airliner patched up with whatever was at hand, with a shark's grin. */
  paradrop(s) {
    const k = new GeoKit(), rust = 0x7d5338; hull(k, [[0, -2.5], [0.14, -2.45], [0.28, -1.7], [0.47, -0.6], [0.5, 0.6], [0.46, 1.3], [0.32, 1.8], [0.12, 2.02], [0, 2.05]], 0, SILVER, { metal: 0.45 });
    k.box(0.52, 0.2, 0.42, 0, 0.27, 1.36, s.glass, { metal: 0.8, tx: 0.75, tz: 0.6 }).torus(0.485, 0.05, 0, 0, -0.75, s.team, { upright: true, seg: 26 }).torus(0.505, 0.05, 0, 0, 0.2, s.team, { upright: true, seg: 26 });
    for (const [x, y, z, w, c] of [[0.42, 0.22, 0.75, 0.45, rust], [-0.4, 0.28, -0.2, 0.55, s.paint], [0.36, 0.26, -1.0, 0.4, rust], [-0.3, 0.33, 1.0, 0.3, s.metal]]) k.box(0.05, 0.3, w, x, y - 0.15, z, c, { rz: Math.sign(x) * 0.55, metal: 0.4, b: 0.01 });
    // The open jump door, lit from inside.
    k.box(0.06, 0.5, 0.42, -0.47, -0.28, -0.72, BLACK, { b: 0.01 }).box(0.05, 0.42, 0.34, -0.49, -0.24, -0.72, 0xffb060, { glow: 0.9, b: 0.01 });
    // Teeth along the jaw, an eye on either side, horns on top.
    for (const d of [-1, 1]) { for (let i = 0; i < 6; i++) k.cyl(0.05, 0.002, 0.15, d * (0.41 - i * 0.045), -0.24, 1.2 + i * 0.12, BONE, { rz: d * 0.3, seg: 4 }); k.sphere(0.09, d * 0.36, 0.08, 1.5, BONE, { seg: 10, seg2: 7 }).sphere(0.05, d * 0.42, 0.09, 1.56, HAZARD, { glow: 1.6, seg: 8, seg2: 6 }).cyl(0.002, 0.06, 0.5, d * 0.3, 0.38, 1.0, BONE, { rz: -d * 0.8, rx: -0.5, seg: 7 }); }
    wings(k, { x0: 0.35, span: 2.6, y: -0.16, z: 0.35, root: 1.1, tip: 0.45, thick: 0.17, sweep: 0.22, color: SILVER, lift: 0.3 });
    for (const d of [-1, 1]) { engine(k, s, d * 1.2, -0.04, 0.95, 0.27); for (const [x, c] of [[1.95, s.team], [2.2, BONE], [2.45, s.team]]) k.box(0.2, 0.02, 0.66 - x * 0.06, d * x, 0.02 + (x - 1.9) * 0.11, 0.2, c, { b: 0.004 }); k.sphere(0.05, d * 2.93, 0.14, 0.12, d > 0 ? 0x5dff7a : 0xff4a3a, { glow: 2.4, seg: 7, seg2: 5 }); }
    wings(k, { x0: 0.05, span: 0.95, y: 0.08, z: -2.15, root: 0.55, tip: 0.3, thick: 0.08, color: rust }); k.box(0.07, 0.85, 0.7, 0, 0.12, -2.15, s.team, { tz: 0.55, sz: -0.12, b: 0.02 });
    return { body: k.build({ ground: 0.001 }), prop: propeller(s, 0.5), props: [[-1.2, -0.04, 1.42], [1.2, -0.04, 1.42]], exhausts: [[-1.2, 0, 0.1], [1.2, 0, 0.1]] };
  },
};

/** Facing +z like everything else; turns nose down as it falls. */
function bomb() {
  const k = new GeoKit(); k.lathe([[0, 0.36], [0.07, 0.31], [0.12, 0.18], [0.125, -0.02], [0.08, -0.24], [0.04, -0.32], [0, -0.32]], 0, 0, 0, 0x4b5140, { rx: Math.PI / 2, seg: 12 }).torus(0.122, 0.012, 0, 0, 0.14, 0xe0ac25, { upright: true, seg: 14 });
  for (const r of [0, Math.PI / 2]) k.box(0.32, 0.014, 0.16, 0, -0.007, -0.32, 0x35392d, { rz: r, b: 0.003 }); return k.build({ ground: 0.001 });
}
/** Canopy with the side's colour in every other panel, and lines down to both ends of the bike that hangs in it. */
function chute(s) {
  const k = new GeoKit(), n = 10, r = 1, y = 2.3, curve = [[1, 0], [1.03, 0.12], [0.92, 0.4], [0.64, 0.62], [0.3, 0.74], [0.02, 0.77]].map(([a, b]) => new THREE.Vector2(a * r, b * r)), turn = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) k.add(new THREE.LatheGeometry(curve, 2, i * turn, turn), i % 2 ? s.team : BONE, 0, y, 0, { surface: SURFACE.rough });
  k.fine((f) => { for (let i = 0; i < n; i++) f.rod([0, 0.5, Math.cos(i * turn) > 0 ? 0.36 : -0.6], [Math.sin(i * turn) * r, y, Math.cos(i * turn) * r], 0.007, 0xd8d0b8, { seg: 4 }); });
  return k.build({ ground: 0.001 });
}

const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
export const planeModel = (type, color, age) => once(`${type}/${color}/${age}`, () => PLANES[type](tankStyle(color, age)));
export const bombModel = () => once('bomb', bomb);
export const chuteModel = (color) => once(`chute/${color}`, () => chute(tankStyle(color, 2)));
