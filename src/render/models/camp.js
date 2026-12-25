import { Matrix4, Euler, Quaternion, Vector3 } from 'three';
import { GeoKit } from '../GeoKit.js';
import { BONE, CHROME, HAZARD, chopper } from './bikes.js';
import { antenna, cooler, drum, jerry, ladder, light, railing } from './fittings.js';
import { crates, part, windows } from './masonry.js';

/**
 * The Road Reapers' camp: shipping containers, tyres, scrap plates and neon. Same contract as the
 * Legion's buildings in buildings.js, and guns sit at the same height, so that shots leave the barrel.
 */
const WORK = 0xd9a022, TYRE = 0x24221f, GUN = 0x3c3b38, BRASS = 0xc79a45, GOLD = 0xe2ab35;

/** Packed dirt with an oily middle and a few skid marks. */
function ground(k, S, s) {
  k.box(S - 0.12, 0.9, S - 0.12, 0, -0.78, 0, s.slab, { b: 0.05, ao: 0 }).cyl(S * 0.4, S * 0.42, 0.03, 0, 0.115, 0, s.trim, { seg: 11 });
  for (const [x, ry] of [[-0.2, 0.5], [-0.12, 0.42], [0.24, -0.7]]) k.box(0.07, 0.012, S * 0.5, x * S, 0.142, S * 0.2, 0x1c1a18, { ry, b: 0.003 });
}
/** A corrugated shipping container lying along x or z, standing on y. */
function container(k, s, { x = 0, y = 0.12, z = 0, len, w = 0.95, h = 0.95, color, along = 'x' }) {
  const lie = (across, tall, long, up, at, c, o) => (along === 'x' ? k.box(long, tall, across, x + at, y + up, z, c, o) : k.box(across, tall, long, x, y + up, z + at, c, o));
  lie(w, h, len, 0, 0, color, { b: 0.03 }); const n = Math.round(len / 0.22);
  for (let i = 1; i < n; i++) lie(w + 0.05, h - 0.14, 0.09, 0.07, (i / n - 0.5) * len, color, { b: 0.02 });
  for (const d of [-1, 1]) lie(w + 0.07, h + 0.03, 0.07, 0, d * (len / 2 - 0.02), s.trim, { b: 0.015 });
}
function tyres(k, x, z, n, y = 0.12, r = 0.17) { for (let i = 0; i < n; i++) k.torus(r, r * 0.42, x + (i % 2) * 0.03, y + r * (0.42 + i * 0.8), z - (i % 3) * 0.02, TYRE, { seg: 14 }); }
/** Bone-white spikes leaning outwards along a line. */
function spikes(k, x0, z0, x1, z1, y, n, { rx = 0, rz = 0, h = 0.3 } = {}) { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); k.cyl(0.002, 0.05, h, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, BONE, { rx, rz, seg: 5, metal: 0.4 }); } }
/** Mismatched plates bolted over a wall that faces +z. */
function plates(k, s, x, y, z, w, h, n) {
  const c = [s.wall2, s.metal, s.tin, s.wall, s.roof];
  for (let i = 0; i < n; i++) k.box(w / n * 1.12, h * (0.62 + ((i * 7) % 5) * 0.09), 0.045, x - w / 2 + (i + 0.5) * w / n, y + ((i * 3) % 4) * 0.04, z + (i % 2) * 0.025, c[(i * 3) % 5], { rz: ((i * 5) % 7 - 3) * 0.016, metal: 0.35, b: 0.01 });
}
/** A burning oil drum. Returns where its flame goes. */
function brazier(k, x, z, y = 0.12) { k.cyl(0.15, 0.14, 0.4, x, y, z, 0x6b3a24, { seg: 11, metal: 0.4 }).torus(0.15, 0.015, x, y + 0.26, z, 0x3b241a).cyl(0.12, 0.12, 0.03, x, y + 0.385, z, 0xff8a2a, { glow: 2.2, seg: 10 }); return [x, y + 0.45, z, 0.75]; }
/** The gang's sign: a horned skull that faces +z. */
function skull(k, x, y, z, r) {
  k.sphere(r, x, y, z, BONE, { scale: [1, 0.95, 0.6], seg: 12, seg2: 8 }).box(r * 1.05, r * 0.62, r * 0.6, x, y - r * 1.25, z + r * 0.1, BONE, { b: r * 0.12 });
  for (const d of [-1, 1]) k.sphere(r * 0.27, x + d * r * 0.4, y - r * 0.12, z + r * 0.5, 0x1b1816, { seg: 8, seg2: 6 }).cyl(0.002, r * 0.24, r * 1.5, x + d * r * 1.35, y - r * 0.2, z, BONE, { rz: -d * 0.95, seg: 6 }); k.box(r * 0.72, r * 0.09, r * 0.1, x, y - r, z + r * 0.4, 0x1b1816, { b: 0.002 });
}
/** A chrome exhaust pipe that serves as a chimney. */
function pipe(k, s, x, z, y, h, r = 0.13) { k.cyl(r, r, h, x, y, z, CHROME, { seg: 11, metal: 0.9 }).cyl(r * 1.3, r * 1.3, h * 0.36, x, y + h * 0.3, z, s.gun, { seg: 11, metal: 0.5 }).torus(r * 1.32, 0.02, x, y + h * 0.48, z, s.team).cyl(r * 1.22, r, 0.14, x, y + h, z, s.gun, { seg: 11, metal: 0.6 }); return [x, y + h + 0.16, z]; }
/** A lattice mast between y0 and y1 that narrows from r0 to r1. */
function lattice(k, s, x, z, y0, y1, r0, r1, color = s.trim) {
  const H = y1 - y0, lean = Math.atan2(r0 - r1, H); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.07, H, 0.07, x + a * (r0 + r1) / 2, y0, z + b * (r0 + r1) / 2, color, { rx: -b * lean, rz: a * lean, b: 0.012, metal: 0.3 });
  for (let i = 1; i < 4; i++) { const t = i / 4, r = r0 + (r1 - r0) * t, y = y0 + H * t; for (const d of [-1, 1]) k.box(r * 2, 0.045, 0.045, x, y, z + d * r, color, { rz: d * (i % 2 ? 0.25 : -0.25), b: 0.008 }).box(0.045, 0.045, r * 2, x + d * r, y, z, color, { rx: d * (i % 2 ? 0.25 : -0.25), b: 0.008 }); }
}
/** Puts something built around the origin elsewhere: a parked bike, or a giant golden one. */
function place(k, build, { x = 0, y = 0, z = 0, rx = 0, ry = 0, scale = 1, tint = null }) {
  const g = new GeoKit(), m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, 0, 'YXZ')), new Vector3(scale, scale, scale)); build(g);
  for (const p of g.parts) { p.geo.applyMatrix4(m); if (tint) { p.color.set(tint); p.metal = 1; p.glow = 0; p.side = 0; p.dist = null; } k.parts.push(p); }
}
const parked = (k, s, x, z, ry, y = 0.12) => place(k, (g) => chopper(g, s), { x, y, z, ry });
const neon = (k, s, w, x, y, z) => k.box(w, 0.045, 0.045, x, y, z, s.age >= 3 ? s.glow : s.window, { glow: s.age >= 3 ? 1.6 : 0.9, b: 0.008 });
/** A half-open roller door with light behind it. */
function garage(k, s, x, z, w, h) {
  k.box(w + 0.2, h + 0.12, 0.1, x, 0.12, z, s.team).box(w, h, 0.12, x, 0.12, z + 0.015, s.dark).box(w - 0.1, h * 0.42, 0.05, x, 0.16, z + 0.055, s.window, { glow: s.lit });
  for (let i = 0; i < 4; i++) k.box(w - 0.04, h * 0.125, 0.04, x, 0.13 + h * (0.5 + i * 0.125), z + 0.08, i % 2 ? s.metal : s.roof, { metal: 0.5, b: 0.01 });
}
/** A big spoked wheel standing upright, for signs. */
function rim(k, s, r, y) { k.torus(r, r * 0.17, 0, y, 0, TYRE, { upright: true, seg: 22 }).torus(r * 0.8, r * 0.05, 0, y, 0, CHROME, { upright: true, metal: 0.9, seg: 22 }).cyl(r * 0.16, r * 0.16, 0.1, 0, y, 0, s.team, { axis: 'z', seg: 10 }); for (let i = 0; i < 3; i++) k.box(r * 1.6, 0.03, 0.03, 0, y - 0.015, 0, CHROME, { rz: i * 1.047, metal: 0.9, b: 0.004 }); }

export const CAMP = {
  /** The clubhouse: containers stacked around a bar, with the gun on the roof. */
  hq(k, s, mv) {
    ground(k, 5, s);
    [[-1.6, s.wall], [-0.62, s.tin], [0.36, s.wall2]].forEach(([z, color]) => container(k, s, { x: 0.3, z, len: 3.3, h: 1.1, color })); for (const [z, color] of [[-0.84, s.wall2], [0.13, s.wall]]) container(k, s, { x: 0, y: 1.22, z, len: 2.5, h: 1.1, color });
    k.box(2.75, 0.09, 2.2, 0, 2.36, -0.35, s.roof, { b: 0.02 }); spikes(k, -1.3, 0.72, 1.3, 0.72, 2.4, 9, { rx: 0.5 }); spikes(k, 1.34, 0.6, 1.34, -1.3, 2.4, 6, { rz: -0.5 });
    windows(k, s, { y: 1.62, z: 0.13, w: 3, d: 0.98, n: 4, faces: 'f', size: 0.3 }); windows(k, s, { x: 0, y: 1.62, z: -0.35, w: 2.55, d: 1.6, n: 2, faces: 'r', size: 0.34 }); windows(k, s, { x: 0.3, y: 0.55, z: -0.62, w: 3.35, d: 2.6, n: 3, faces: 'r', size: 0.3 });
    // Bar front: an awning on two posts, swing doors and the sign over them.
    for (let i = 0; i < 8; i++) k.box(0.38, 0.04, 0.95, -0.98 + i * 0.37, 1.05, 1.25, i % 2 ? BONE : s.team, { rx: 0.24, b: 0.006 }); for (const x of [-1.05, 1.68]) k.box(0.08, 0.92, 0.08, x, 0.12, 1.62, s.trim);
    k.box(0.92, 0.82, 0.06, 0.3, 0.12, 0.85, s.team).box(0.74, 0.74, 0.08, 0.3, 0.12, 0.85, s.window, { glow: s.lit * 0.8 }); for (const d of [-1, 1]) k.box(0.33, 0.5, 0.04, 0.3 + d * 0.18, 0.28, 0.92, s.trim);
    k.box(1.5, 0.62, 0.07, 0, 1.28, 0.7, s.dark, { rx: -0.1 }); skull(k, 0, 1.72, 0.8, 0.2); neon(k, s, 1.44, 0, 1.92, 0.74); neon(k, s, 1.44, 0, 1.25, 0.8);
    // Lookout mast with a turning wheel for a sign.
    lattice(k, s, -1.85, -1.7, 0.12, 3.1, 0.42, 0.26); k.box(0.9, 0.08, 0.9, -1.85, 3.05, -1.7, s.wall2).box(0.92, 0.26, 0.05, -1.85, 3.1, -1.26, s.tin).box(0.05, 0.26, 0.92, -1.41, 3.1, -1.7, s.tin);
    const sign = part(mv, 'spin', [-1.85, 3.12, -1.7], 0.9); sign.cyl(0.04, 0.05, 0.34, 0, 0, 0, s.dark, { seg: 7 }); rim(sign, s, 0.46, 0.82);
    parked(k, s, -1.55, 1.35, 0.5); parked(k, s, -0.85, 2.0, 0.65); parked(k, s, 1.15, 2.02, -0.5); tyres(k, 2.05, 1.25, 4); tyres(k, 2.1, 0.86, 2); tyres(k, -2.1, 0.2, 3); crates(k, -2.05, -0.55, s);
    railing(k, s, 1.22, [[-1.3, 1.0], [-1.3, 0.75]]); ladder(k, s, 1.98, 0.12, 1.2, -1.2, 1, 0); cooler(k, s, 1.6, 1.22, -0.3, 0.36); drum(k, 2.1, 0.12, -0.2, s.team); drum(k, 2.08, 0.12, -0.52, HAZARD); jerry(k, 1.8, 0.12, 0.95, 0.4, HAZARD); antenna(k, s, 1.2, 2.44, 0.4, 0.9); light(k, s, -0.35, 0.98, 0.92); light(k, s, 0.95, 0.98, 0.92);
    const fires = [brazier(k, -2.1, 2.1), brazier(k, 2.1, 2.1)];
    k.flag(1.15, 2.42, -1.2, s.team, { h: 1.5, w: 0.95, t: 0.58 }); k.flag(-1.1, 2.42, -1.2, s.team, { h: 1.05, w: 0.7, t: 0.4 });
    if (s.age >= 3) { pipe(k, s, 1.6, -1.7, 1.2, 1.3, 0.1); pipe(k, s, 1.3, -1.8, 1.2, 1.05, 0.1); }
    if (s.age >= 4) { neon(k, s, 3.2, 0.3, 1.19, 0.86); k.box(0.05, 0.05, 2.1, 1.39, 2.42, -0.35, s.glow, { glow: 1.5 }); }
    const gun = part(mv, 'aim', [0, 2.45, -0.35]);
    gun.cyl(0.4, 0.5, 0.2, 0, 0, 0, s.trim, { seg: 9 }).box(0.3, 0.34, 0.8, 0, 0.2, -0.1, s.dark); for (const d of [-1, 1]) gun.box(0.36, 0.62, 0.05, d * 0.34, 0.14, 0.34, d > 0 ? s.tin : s.wall2, { rx: -0.2, rz: d * 0.06 }).cyl(0.05, 0.06, 1.05, d * 0.13, 0.43, 0.8, GUN, { axis: 'z', seg: 9, metal: 0.6 }).cyl(0.085, 0.06, 0.18, d * 0.13, 0.43, 1.32, GUN, { axis: 'z', seg: 9, metal: 0.6 }).cyl(0.13, 0.13, 0.12, d * 0.26, 0.32, -0.2, BRASS, { axis: 'x', seg: 11, metal: 0.8 });
    return { smoke: [], fires };
  },

  /** Bunks and beer: a container with a tent on top. */
  depot(k, s) {
    ground(k, 2, s); container(k, s, { x: -0.38, z: -0.05, len: 1.55, w: 0.86, h: 0.78, color: s.tin, along: 'z' });
    k.prism([[-0.6, 0], [0.6, 0], [0.6, 0.06], [0, 0.46], [-0.6, 0.06]], 0.8, -0.38, 0.92, -0.08, 0x9a8a62).box(0.84, 0.03, 0.1, -0.38, 1.36, -0.08, s.team, { b: 0.006 }).box(0.62, 0.6, 0.05, -0.38, 0.17, 0.75, s.dark).box(0.05, 0.6, 0.06, -0.38, 0.17, 0.77, s.metal, { metal: 0.7 });
    tyres(k, 0.5, -0.62, 4); tyres(k, 0.82, -0.3, 2, 0.12, 0.14); k.cyl(0.15, 0.15, 0.4, 0.42, 0.12, -0.12, s.team, { seg: 11, metal: 0.3 }).cyl(0.15, 0.15, 0.4, 0.74, 0.12, 0.08, HAZARD, { seg: 11, metal: 0.3 }).cyl(0.15, 0.15, 0.42, 0.55, 0.27, 0.5, s.metal, { axis: 'x', seg: 11, metal: 0.4 });
    k.flag(-0.82, 0.12, 0.84, s.team, { h: 1.5, w: 0.5, t: 0.3 }); if (s.age >= 3) neon(k, s, 0.84, -0.38, 0.9, 0.76); if (s.age >= 4) k.box(0.05, 0.05, 1.5, 0.08, 0.9, -0.05, s.glow, { glow: 1.4 });
  },

  /** Crushed cars in stacks and a crane that never rests. */
  yard(k, s, mv) {
    ground(k, 3, s); container(k, s, { x: -0.6, z: -1.0, len: 1.6, w: 0.8, h: 0.85, color: s.wall }); k.box(1.75, 0.05, 0.98, -0.6, 0.98, -0.98, s.roof, { rx: 0.08 }); windows(k, s, { x: -0.6, y: 0.5, z: -1, w: 1.5, d: 0.88, n: 2, faces: 'f', size: 0.32 });
    // Cars, one press later.
    const paint = [s.team, 0x8a4a2c, 0x5f6b70, 0xb08a3a, 0x7a3b2a, s.wall2]; for (let i = 0; i < 7; i++) { const x = i < 4 ? 0.95 : 0.98, y = 0.12 + (i % 4) * 0.27; const z = i < 4 ? -0.95 : -0.28; k.box(0.74, 0.25, 0.54, x, y, z, paint[i % 6], { ry: ((i * 5) % 7 - 3) * 0.06, metal: 0.4, b: 0.05 }).box(0.5, 0.06, 0.56, x, y + 0.1, z, s.dark, { ry: ((i * 5) % 7 - 3) * 0.06, b: 0.01 }); }
    const junk = [0x7a4526, 0x6f7680, 0x8a5a34, 0x5a5f66, s.team, 0x99703f]; for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 0.08 + (i % 6) * 0.095; k.box(0.14 + (i % 3) * 0.09, 0.12 + (i % 4) * 0.05, 0.22, -0.72 + Math.cos(a) * r, 0.1 + (0.55 - r) * 0.7, 0.62 + Math.sin(a) * r, junk[i % 6], { rx: a, ry: a * 1.7, metal: 0.45 }); }
    tyres(k, -1.22, 1.2, 3); tyres(k, -0.05, 1.22, 2); tyres(k, -1.25, -0.2, 2); for (const z of [-0.55, 0.05, 0.65]) k.box(0.05, 0.62 + (z > 0 ? 0.1 : 0), 0.62, 1.38, 0.12, z, z ? s.wall : s.tin, { rx: z * 0.05, metal: 0.3 });
    const crane = part(mv, 'sway', [0.42, 0.12, 0.72], 0.6); crane.cyl(0.24, 0.3, 0.18, 0, 0, 0, s.dark, { seg: 9 }).box(0.4, 0.36, 0.46, 0, 0.18, 0.04, WORK).box(0.3, 0.2, 0.05, 0, 0.28, -0.2, s.glass, { metal: 0.6 }).box(0.11, 1.25, 0.13, 0.12, 0.5, -0.22, WORK, { rx: -0.35 }).box(0.09, 0.09, 1.05, 0.12, 1.6, -0.86, WORK, { rx: -0.1 }).cyl(0.03, 0.03, 0.7, 0.12, 0.85, -0.38, CHROME, { rx: -0.6, seg: 6, metal: 0.9 }).cyl(0.012, 0.012, 0.5, 0.12, 1.1, -1.34, s.dark, { seg: 4 });
    for (let i = 0; i < 4; i++) crane.box(0.05, 0.3, 0.07, 0.12 + Math.cos(i * 1.571) * 0.12, 0.84, -1.34 + Math.sin(i * 1.571) * 0.12, s.metal, { rz: Math.cos(i * 1.571) * 0.5, rx: -Math.sin(i * 1.571) * 0.5, metal: 0.7 });
    k.flag(-1.32, 0.12, -0.45, s.team, { h: 1.7, w: 0.6, t: 0.36 }); if (s.age >= 4) neon(k, s, 1.6, -0.6, 0.95, -0.54);
    return { smoke: [] };
  },

  /** A lashed-up derrick, driven by a windmill of cut oil drums. */
  derrick(k, s, mv) {
    k.box(1.8, 0.7, 1.8, 0, -0.6, 0, s.slab, { b: 0.05 }); lattice(k, s, 0.05, 0, 0.1, 1.75, 0.5, 0.17, s.age >= 3 ? s.metal : 0x7a5230);
    k.box(0.5, 0.06, 0.5, 0.05, 1.72, 0, s.team).cyl(0.03, 0.03, 1.6, 0.05, 0.12, 0, CHROME, { seg: 6, metal: 0.9 }).cyl(0.13, 0.17, 0.24, 0.05, 0.1, 0, s.gun, { seg: 9, metal: 0.6 }).torus(0.17, 0.03, 0.05, 0.36, 0, HAZARD);
    // What used to be the back of a tanker.
    k.cyl(0.24, 0.24, 0.95, 0.62, 0.42, 0.45, s.tin, { axis: 'z', seg: 14, metal: 0.35 }); for (const z of [0.12, 0.78]) k.torus(0.245, 0.02, 0.62, 0.42, z, s.trim, { upright: true }).box(0.4, 0.14, 0.08, 0.62, 0.1, z, s.trim); k.cyl(0.035, 0.035, 0.5, 0.36, 0.2, 0.2, s.metal, { axis: 'x', seg: 7, metal: 0.6 });
    k.cyl(0.05, 0.07, 1.15, -0.66, 0.1, 0.6, CHROME, { seg: 8, metal: 0.8 }).sphere(0.07, -0.66, 1.28, 0.6, 0xff8a2a, { glow: 2.4, seg: 8, seg2: 6 }); tyres(k, -0.62, -0.6, 3); k.box(0.46, 0.3, 0.36, 0.6, 0.1, -0.6, s.wall2);
    const mill = part(mv, 'spin', [0.05, 1.78, 0], 2.6); mill.cyl(0.025, 0.03, 0.82, 0, 0, 0, s.metal, { seg: 6, metal: 0.8 }); for (const y of [0.05, 0.76]) mill.cyl(0.36, 0.36, 0.02, 0, y, 0, s.trim, { seg: 16 }); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { const a = -0.6 + i * 0.4; mill.box(0.12, 0.68, 0.025, d * (0.16 + Math.cos(a) * 0.12), 0.07, d * Math.sin(a) * 0.18, i % 2 ? s.team : BONE, { ry: 1.57 - a, b: 0.004 }); }
    if (s.age >= 4) k.box(0.52, 0.04, 0.52, 0.05, 1.68, 0, s.glow, { glow: 1.4 });
    return { smoke: [[-0.66, 1.36, 0.6]] };
  },

  /** The Chop Shop: a tin garage with a wheel for a sign and a bike on the ramp. */
  factory(k, s, mv) {
    ground(k, 4, s); const Z = -0.6;
    k.box(3.3, 1.15, 2.2, 0, 0.12, Z, s.wall, { b: 0.04 }); for (let i = 0; i < 13; i++) k.box(0.1, 1.05, 2.26, -1.56 + i * 0.26, 0.15, Z, i % 5 === 2 ? s.wall2 : s.wall, { b: 0.02 });
    // One slanted tin roof, patched, over the lit workshop.
    k.prism([[-1.2, 0], [1.2, 0], [1.2, 0.62], [-1.2, 0.16]], 3.36, 0, 1.24, Z, s.wall2).box(3.6, 0.07, 2.62, 0, 1.66, Z + 0.05, s.roof, { rx: -0.19 }); for (const [x, z, c] of [[-1, 0.2, s.tin], [0.2, -0.6, s.wall], [1.1, 0.35, s.metal]]) k.box(0.72, 0.05, 0.62, x, 1.72 + z * 0.19, Z + z, c, { rx: -0.19, metal: 0.3 });
    k.box(3.0, 0.24, 0.04, 0, 1.46, Z + 1.235, s.window, { glow: s.lit, b: 0.006 }); garage(k, s, -0.8, 0.54, 1.25, 0.95); garage(k, s, 0.75, 0.54, 1.05, 0.95); plates(k, s, 1.52, 0.2, 0.56, 0.4, 0.9, 2);
    const smoke = [pipe(k, s, 1.3, -1.45, 1.3, 1.5, 0.15), pipe(k, s, 0.88, -1.5, 1.3, 1.2, 0.13)];
    // The ramp: somebody's pride, half finished.
    k.box(0.62, 0.22, 1.35, 0.85, 0.12, 1.25, s.metal, { metal: 0.5 }).box(0.66, 0.05, 1.4, 0.85, 0.33, 1.25, WORK, { b: 0.01 }); parked(k, s, 0.85, 1.25, 0.12, 0.37); parked(k, s, -0.45, 1.5, 0.75); parked(k, s, -1.1, 1.35, 0.75);
    tyres(k, 1.68, 0.85, 4); tyres(k, 1.7, 1.55, 2); tyres(k, -1.72, 0.75, 3); k.flag(-1.75, 0.12, 1.65, s.team, { h: 2, w: 0.7, t: 0.42 });
    const sign = part(mv, 'spin', [-1.05, 1.78, -0.1], 0.8); sign.cyl(0.04, 0.05, 0.3, 0, 0, 0, s.dark, { seg: 7 }); rim(sign, s, 0.42, 0.72); if (s.age >= 4) neon(k, s, 3.3, 0, 1.24, 0.6);
    return { smoke };
  },

  /** The Burnout Yard: fuel silos and a furnace around a ring of burnt rubber. */
  heavyworks(k, s, mv) {
    ground(k, 4, s); container(k, s, { x: -0.55, z: -1.3, len: 2.5, w: 1, h: 1.1, color: s.wall2 }); container(k, s, { x: -0.9, y: 1.22, z: -1.25, len: 1.75, w: 0.95, h: 0.9, color: s.tin }); windows(k, s, { x: -0.9, y: 1.55, z: -1.25, w: 1.75, d: 1.02, n: 3, faces: 'f', size: 0.3 }); garage(k, s, -0.9, -0.77, 1.25, 0.88);
    k.box(1.8, 0.62, 0.06, -0.9, 2.16, -0.9, s.dark).box(1.9, 0.05, 0.08, -0.9, 2.76, -0.9, s.team); skull(k, -0.9, 2.54, -0.84, 0.19); neon(k, s, 0.4, -1.5, 2.45, -0.85); neon(k, s, 0.4, -0.3, 2.45, -0.85);
    // Fuel silos, as red as what is in them.
    for (const [x, z, h] of [[1.3, -1.35, 1.75], [1.42, -0.5, 1.35]]) { k.cyl(0.42, 0.42, h, x, 0.12, z, HAZARD, { seg: 16, metal: 0.35 }).dome(0.42, x, 0.12 + h, z, HAZARD, { scale: [1, 0.5, 1], metal: 0.35 }); for (const t of [0.25, 0.75]) k.torus(0.425, 0.025, x, 0.12 + h * t, z, s.trim, { seg: 22 }); k.torus(0.43, 0.04, x, 0.12 + h * 0.5, z, s.team, { seg: 22 }); } k.cyl(0.05, 0.05, 1.2, 0.75, 0.32, -0.62, s.metal, { axis: 'x', seg: 8, metal: 0.7 });
    k.box(0.72, 0.72, 0.6, 0.5, 0.12, -0.72, s.wall, { tx: 0.8, b: 0.05 }).box(0.46, 0.34, 0.08, 0.5, 0.2, -0.42, 0xff7a1e, { glow: 1.8 }); const smoke = [pipe(k, s, 0.5, -0.8, 0.8, 1.7, 0.16), pipe(k, s, 0.12, -1.6, 1.2, 1.35, 0.13)];
    for (const [r, c] of [[0.92, 0x1c1a18], [0.76, 0x24211e], [0.58, 0x1c1a18]]) k.torus(r, 0.035, -0.35, 0.14, 0.85, c, { seg: 30, scale: [1, 0.3, 1] }); parked(k, s, -1.0, 0.72, 2.6); for (let i = 0; i < 6; i++) tyres(k, 0.86 + (i % 2) * 0.05, 0.1 + i * 0.33, 1 + (i % 3 ? 1 : 0));
    for (const x of [-1.75, 0.35]) k.box(0.1, 1.6, 0.1, x, 0.12, 1.72, WORK, { b: 0.02 }); k.box(2.25, 0.13, 0.15, -0.7, 1.68, 1.72, WORK, { b: 0.02 });
    // An engine on a chain.
    const hook = part(mv, 'bob', [-0.7, 1.68, 1.72], 0.8); hook.box(0.24, 0.13, 0.24, 0, -0.08, 0, s.dark).cyl(0.012, 0.012, 0.5, 0, -0.56, 0, CHROME, { seg: 4 }).box(0.32, 0.24, 0.26, 0, -0.84, 0, s.gun, { metal: 0.6 }); for (const d of [-1, 1]) hook.cyl(0.07, 0.08, 0.2, d * 0.08, -0.66, 0, CHROME, { rz: -d * 0.45, seg: 8, metal: 0.9 });
    k.flag(1.75, 0.12, 1.7, s.team, { h: 2, w: 0.7, t: 0.42 }); if (s.age >= 4) neon(k, s, 1.9, -0.9, 2.12, -0.84);
    return { smoke, fires: [brazier(k, 1.55, 0.6)] };
  },

  /** The armoury is a bunker of tyres and plate with shells for doorposts. */
  armory(k, s, mv) {
    ground(k, 3, s); k.box(2.0, 0.95, 1.6, 0, 0.12, -0.35, s.wall, { tx: 0.92, tz: 0.88, b: 0.05 }); plates(k, s, 0, 0.16, 0.44, 1.95, 1.0, 6); k.box(0.05, 0.8, 1.3, 1.0, 0.16, -0.35, s.tin, { rz: 0.06, metal: 0.3 }).box(0.06, 0.5, 0.6, 1.02, 0.3, -0.1, s.metal, { rz: 0.06, metal: 0.4 }).box(2.25, 0.09, 1.85, 0, 1.06, -0.35, s.roof, { rx: 0.05 });
    k.box(0.72, 0.76, 0.1, 0, 0.12, 0.5, s.team).box(0.56, 0.66, 0.12, 0, 0.12, 0.51, s.dark).box(0.5, 0.06, 0.05, 0, 0.42, 0.59, CHROME, { metal: 0.9 }); spikes(k, -1.05, 0.58, 1.05, 0.58, 1.08, 8, { rx: 0.6, h: 0.26 });
    for (const x of [-0.62, 0.62]) k.cyl(0.17, 0.17, 0.7, x, 0.12, 0.78, BRASS, { seg: 13, metal: 0.95 }).cyl(0.175, 0.175, 0.06, x, 0.66, 0.78, s.team, { seg: 13 }).lathe([[0.16, 0], [0.14, 0.16], [0.09, 0.32], [0, 0.44]], x, 0.82, 0.78, s.metal, { metal: 0.7, seg: 13 });
    // Rockets on a rack, belts in crates.
    k.box(0.72, 0.08, 0.5, 1.02, 0.12, 0.95, s.trim); for (let i = 0; i < 3; i++) k.cyl(0.065, 0.065, 0.6, 0.82 + i * 0.2, 0.27, 0.95, BONE, { axis: 'z', seg: 9 }).cyl(0.002, 0.065, 0.18, 0.82 + i * 0.2, 0.18, 1.33, HAZARD, { rx: 1.571, seg: 9 }); crates(k, -1.2, 0.85, s);
    for (const [x, z, n] of [[-1.22, -1.1, 4], [-1.24, -0.72, 3], [-1.22, -0.34, 4], [1.24, -1.12, 4], [1.26, -0.74, 2]]) tyres(k, x, z, n); k.flag(1.2, 0.12, -1.3, s.team, { h: 2, w: 0.6, t: 0.36 });
    // Two crossed spanners turn above the roof.
    const sign = part(mv, 'spin', [0, 1.14, -0.35], 0.7); sign.cyl(0.05, 0.07, 0.36, 0, 0, 0, s.dark, { seg: 8 }).cyl(0.42, 0.42, 0.05, 0, 0.72, 0, s.team, { axis: 'z', seg: 20 }).torus(0.42, 0.035, 0, 0.72, 0, CHROME, { upright: true, metal: 0.9, seg: 24 });
    for (const d of [-1, 1]) { sign.box(0.09, 0.92, 0.09, 0, 0.26, 0, CHROME, { rz: d * 0.78, metal: 0.8, b: 0.02 }); for (const e of [-1, 1]) sign.torus(0.1, 0.045, d * e * 0.36, 0.72 + e * 0.36, 0, CHROME, { upright: true, metal: 0.8, seg: 10 }); }
    if (s.age >= 4) neon(k, s, 2.1, 0, 1.03, 0.6);
    return { smoke: [] };
  },

  /** Four poles, some plate and a stolen tank gun. */
  tower(k, s, mv) {
    ground(k, 2, s); lattice(k, s, 0, 0, 0.12, 1.8, 0.62, 0.46, s.age >= 3 ? s.trim : 0x6d4d30); k.box(0.72, 1.62, 0.72, 0, 0.12, 0, s.wall2, { tx: 0.85, tz: 0.85 });
    plates(k, s, 0, 0.62, 0.55, 1.05, 0.72, 3); for (const [y, z, c, h] of [[0.5, -0.2, s.tin, 0.7], [0.74, 0.22, s.wall, 0.62]]) k.box(0.05, h, 0.52, 0.56, y, z, c, { rz: 0.1, rx: z * 0.15, metal: 0.3 });
    k.box(1.3, 0.1, 1.3, 0, 1.8, 0, s.trim).box(1.32, 0.05, 1.32, 0, 1.74, 0, s.team); for (const d of [-1, 1]) { spikes(k, -0.6, d * 0.64, 0.6, d * 0.64, 1.8, 5, { rx: d * 0.9 }); spikes(k, d * 0.64, -0.6, d * 0.64, 0.6, 1.8, 5, { rz: -d * 0.9 }); }
    for (const [x, z, n] of [[-0.72, 0.76, 3], [-0.34, 0.8, 2], [0.72, 0.76, 2], [0.76, -0.66, 3], [-0.76, -0.6, 2]]) tyres(k, x, z, n); k.box(0.3, 1.6, 0.03, 0.1, 0.12, 0.72, 0x8f6b3e, { rx: -0.1 });
    const gun = part(mv, 'aim', [0, 1.9, 0]); gun.cyl(0.34, 0.4, 0.16, 0, 0, 0, s.dark, { seg: 9 }).box(0.3, 0.3, 0.7, 0, 0.2, -0.1, s.wall2); for (const d of [-1, 1]) gun.box(0.34, 0.56, 0.05, d * 0.27, 0.12, 0.3, d > 0 ? s.team : s.metal, { rx: -0.22, ry: -d * 0.3, metal: 0.2 }); gun.cyl(0.07, 0.085, 1.15, 0, 0.4, 0.8, GUN, { axis: 'z', seg: 10, metal: 0.6 }).cyl(0.12, 0.08, 0.2, 0, 0.4, 1.32, GUN, { axis: 'z', seg: 10, metal: 0.6 }).cyl(0.14, 0.14, 0.16, -0.24, 0.32, -0.1, BRASS, { axis: 'x', seg: 11, metal: 0.8 });
    if (s.age >= 4) for (const d of [-1, 1]) k.box(1.3, 0.04, 0.04, 0, 1.7, d * 0.66, s.glow, { glow: 1.5 }).box(0.04, 0.04, 1.3, d * 0.66, 1.7, 0, s.glow, { glow: 1.5 });
    return { smoke: [] };
  },

  /** Machine guns on a truck bed, pointed at the sky. */
  flak(k, s, mv) {
    ground(k, 2, s); k.box(1.3, 0.3, 1.5, 0, 0.3, -0.05, s.wall2, { b: 0.03 }).box(1.36, 0.08, 1.56, 0, 0.58, -0.05, s.team).box(1.1, 0.4, 0.42, 0, 0.3, 0.72, s.wall, { tz: 0.6, b: 0.05 }).box(0.8, 0.14, 0.05, 0, 0.48, 0.9, s.dark); for (const d of [-1, 1]) { for (const z of [-0.5, 0.42]) k.cyl(0.27, 0.27, 0.2, d * 0.7, 0.37, z, TYRE, { axis: 'x', seg: 16 }).cyl(0.12, 0.12, 0.22, d * 0.7, 0.37, z, s.metal, { axis: 'x', seg: 9, metal: 0.7 }); k.cyl(0.07, 0.07, 0.05, d * 0.38, 0.5, 0.92, 0xfff0c0, { axis: 'z', glow: 0.8, seg: 9 }); }
    k.cyl(0.4, 0.5, 0.48, 0, 0.62, -0.08, s.trim, { seg: 9 }); spikes(k, -0.6, -0.84, 0.6, -0.84, 0.5, 5, { rx: -1.1 }); tyres(k, -0.78, 0.82, 3, 0.12, 0.14); crates(k, 0.5, -0.86, s);
    const gun = part(mv, 'aim', [0, 1.11, -0.05]), e = -0.75, at = (d) => [0.5 + Math.sin(-e) * d, Math.cos(e) * d]; gun.cyl(0.3, 0.38, 0.14, 0, 0, 0, s.dark, { seg: 9 }).box(0.5, 0.36, 0.34, 0, 0.14, 0, s.wall);
    for (const x of [-0.32, 0, 0.32]) { const [y, z] = at(0.5), [ty, tz] = at(1.1); gun.cyl(0.035, 0.05, 1.2, x, y, z, GUN, { axis: 'z', rx: e, seg: 8, metal: 0.6 }).cyl(0.07, 0.045, 0.16, x, ty, tz, GUN, { axis: 'z', rx: e, seg: 8, metal: 0.6 }).cyl(0.13, 0.13, 0.1, x + 0.1, 0.5, -0.02, BRASS, { axis: 'x', seg: 11, metal: 0.8 }); } for (const d of [-1, 1]) gun.box(0.05, 0.46, 0.5, d * 0.5, 0.2, 0.12, d > 0 ? s.tin : s.metal, { rx: e / 2, metal: 0.3 });
    if (s.age >= 4) k.box(1.4, 0.045, 1.6, 0, 0.56, -0.05, s.glow, { glow: 1.3 });
    return { smoke: [] };
  },

  /** A power pole that was never meant to do this. */
  arctower(k, s, mv) {
    ground(k, 2, s); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; k.box(0.3, 0.26, 0.22, Math.cos(a) * 0.62, 0.12, Math.sin(a) * 0.62, i % 2 ? s.team : s.dark, { ry: -a }).cyl(0.03, 0.03, 0.06, Math.cos(a) * 0.62, 0.38, Math.sin(a) * 0.62, BRASS, { seg: 6, metal: 1 }); }
    lattice(k, s, 0, 0, 0.12, 2.0, 0.42, 0.2); k.cyl(0.09, 0.15, 3.1, 0, 0.12, 0, 0x5c4330, { seg: 8 }); for (const [y, w, ry] of [[2.15, 1.35, 0.5], [2.65, 1.0, 2.07]]) { k.box(w, 0.09, 0.1, 0, y, 0, 0x6d4d30, { ry }); for (const d of [-1, 1]) k.cyl(0.05, 0.07, 0.18, d * Math.cos(ry) * w * 0.44, y + 0.09, -d * Math.sin(ry) * w * 0.44, 0xbfeeff, { glow: 0.8, seg: 8 }); }
    for (let i = 0; i < 4; i++) k.torus(0.27 - i * 0.02, 0.045, 0, 1.0 + i * 0.22, 0, 0xc77b3a, { metal: 1, seg: 18 }); for (let i = 0; i < 6; i++) k.box(0.14, 0.42, 0.03, Math.sin(i * 1.047) * 0.2, 3.0, Math.cos(i * 1.047) * 0.2, i % 2 ? s.metal : s.tin, { ry: i * 1.047, rx: 0.35, metal: 0.5 });
    k.sphere(0.28, 0, 3.5, 0, 0xbfeeff, { glow: 1.6 }); tyres(k, 0.76, 0.76, 2, 0.12, 0.14); tyres(k, -0.78, 0.76, 3, 0.12, 0.14);
    const ring = part(mv, 'spin', [0, 3.5, 0], 2); for (let i = 0; i < 6; i++) ring.cyl(0.002, 0.05, 0.36, Math.cos(i * 1.047) * 0.46, -0.18, Math.sin(i * 1.047) * 0.46, CHROME, { rz: -Math.cos(i * 1.047) * 1.2, rx: Math.sin(i * 1.047) * 1.2, seg: 5, metal: 1 }); ring.torus(0.42, 0.035, 0, -0.04, 0, s.team, { seg: 22 });
    return { smoke: [] };
  },

  /** The Rig Foundry: a crucible, a row of exhausts, and the next truck's nose in the door. */
  lab(k, s, mv) {
    ground(k, 4, s); k.box(3.2, 1.55, 2.0, -0.05, 0.12, -0.8, s.wall, { tx: 0.95, tz: 0.92, b: 0.05 }).box(3.25, 0.14, 2.02, -0.05, 1.62, -0.8, s.team).box(2.4, 0.5, 1.2, -0.35, 1.74, -0.85, s.wall2, { tx: 0.9, tz: 0.8 }).box(2.3, 0.08, 1.1, -0.35, 2.22, -0.85, s.roof); windows(k, s, { x: -0.35, y: 1.88, z: -0.85, w: 2.5, d: 1.12, n: 5, faces: 'f', size: 0.3, h: 0.2 }); windows(k, s, { x: -0.05, y: 0.9, z: -0.8, w: 3.16, d: 1.95, n: 3, faces: 'r', size: 0.34 });
    k.box(1.9, 1.32, 0.12, -0.75, 0.12, 0.2, s.team).box(1.7, 1.22, 0.14, -0.75, 0.12, 0.215, s.dark).box(1.6, 0.5, 0.05, -0.75, 0.75, 0.27, s.window, { glow: s.lit * 0.7 }); plates(k, s, 0.95, 0.2, 0.24, 1.0, 1.25, 4);
    // The truck.
    k.prism([[0, 0.3], [0.9, 0.26], [1.04, 0.42], [0.96, 0.72], [0, 0.82]], 0.72, -0.75, 0.12, 0.25, s.tin).box(0.56, 0.28, 0.05, -0.75, 0.48, 1.28, CHROME, { metal: 0.8 }).box(1.5, 0.3, 0.08, -0.75, 0.16, 1.5, s.metal, { rx: -0.3, metal: 0.7 }); spikes(k, -1.38, 1.54, -0.12, 1.54, 0.26, 7, { rx: 1.25, h: 0.24 }); for (const d of [-1, 1]) k.cyl(0.29, 0.29, 0.24, -0.75 + d * 0.52, 0.41, 0.85, TYRE, { axis: 'x', seg: 16 }).cyl(0.13, 0.13, 0.26, -0.75 + d * 0.52, 0.41, 0.85, s.metal, { axis: 'x', seg: 9, metal: 0.7 }).cyl(0.075, 0.075, 0.05, -0.75 + d * 0.29, 0.58, 1.3, 0xfff0c0, { axis: 'z', glow: 1, seg: 9 }); skull(k, -0.75, 1.62, 0.32, 0.22);
    const smoke = []; for (let i = 0; i < 4; i++) smoke.push(pipe(k, s, 1.28 - (i % 2) * 0.12, -1.55 + i * 0.42, 1.6, 1.55 - i * 0.18, 0.15));
    // Crucible of molten scrap on its cradle.
    for (const d of [-1, 1]) k.box(0.1, 0.9, 0.3, 1.15 + d * 0.62, 0.12, 1.1, WORK, { tz: 0.6 }); k.lathe([[0.2, 0], [0.42, 0.14], [0.48, 0.62], [0.42, 0.62], [0.36, 0.5]], 1.15, 0.42, 1.1, s.gun, { metal: 0.5, seg: 16 }).cyl(0.42, 0.42, 0.04, 1.15, 0.94, 1.1, 0xff8a2a, { glow: 2.2, seg: 16 }).torus(0.47, 0.03, 1.15, 0.8, 1.1, s.team, { seg: 20 });
    const sign = part(mv, 'spin', [-1.2, 2.3, -0.85], 0.9); sign.cyl(0.04, 0.06, 0.3, 0, 0, 0, s.dark, { seg: 7 }); rim(sign, s, 0.4, 0.68); tyres(k, -1.72, 0.85, 4); tyres(k, -1.74, 0.45, 2); k.flag(-1.75, 0.12, 1.7, s.team, { h: 2.1, w: 0.75, t: 0.45 }); if (s.age >= 4) neon(k, s, 3.1, -0.05, 1.58, 0.2);
    return { smoke, fires: [[1.15, 1.02, 1.1, 0.9]] };
  },

  /** The Jump Tower: a rickety mast to practise from, a parachute drying on its arm, and a windsock. */
  jumptower(k, s, mv) {
    ground(k, 3, s); lattice(k, s, -0.35, -0.35, 0.12, 3.6, 0.62, 0.34); k.box(1.35, 0.09, 1.35, -0.35, 3.55, -0.35, s.wall2, { b: 0.02 }); for (const [w, d, x, z] of [[1.35, 0.05, -0.35, -1.0], [0.05, 1.35, -1.0, -0.35], [0.05, 1.35, 0.3, -0.35]]) k.box(w, 0.28, d, x, 3.64, z, s.tin, { b: 0.01 }); ladder(k, s, -0.35, 0.12, 3.6, 0.24, 0, 1);
    k.box(0.62, 0.05, 0.36, -0.35, 3.58, 0.48, WORK, { b: 0.01 }); spikes(k, -0.95, -1.03, 0.25, -1.03, 3.9, 6, { rx: -0.3, h: 0.22 }); skull(k, -0.35, 3.86, 0.36, 0.13);
    // The arm with its canopy, swinging in the wind.
    k.box(0.09, 1.35, 0.09, -0.35, 3.6, -0.75, s.trim, { b: 0.012 }).box(1.9, 0.09, 0.09, 0.45, 4.9, -0.75, s.trim, { b: 0.012 }).rod([-0.35, 4.5, -0.75], [0.5, 4.93, -0.75], 0.03, s.trim).rod([1.3, 4.9, -0.75], [1.3, 4.62, -0.75], 0.012, s.gun);
    const c = part(mv, 'sway', [1.3, 3.5, -0.75], 0.5); for (let i = 0; i < 8; i++) c.box(0.34, 0.05, 0.42, Math.sin(i * 0.785) * 0.36, 0.72, Math.cos(i * 0.785) * 0.36, i % 2 ? s.team : BONE, { ry: i * 0.785, rx: 0.75, b: 0.01 }).rod([Math.sin(i * 0.785) * 0.5, 0.6, Math.cos(i * 0.785) * 0.5], [0, -0.25, 0], 0.008, BONE, { seg: 4 }); c.dome(0.27, 0, 0.86, 0, s.team, { seg: 12, scale: [1, 0.75, 1] }).box(0.2, 0.3, 0.14, 0, -0.5, 0, 0x2e2723, { b: 0.03 }).sphere(0.09, 0, -0.12, 0, BONE, { seg: 9, seg2: 7 });
    // Ready room, packed chutes, a landing cross and an old propeller for a sign.
    container(k, s, { x: 0.72, z: 0.72, len: 1.25, w: 0.95, h: 0.85, color: s.wall }); k.box(0.5, 0.62, 0.05, 0.72, 0.14, 1.22, s.dark).box(0.4, 0.3, 0.05, 0.72, 0.4, 1.235, s.window, { glow: s.lit }); neon(k, s, 1.1, 0.72, 1.02, 1.22); k.box(1.0, 0.05, 0.6, 0.72, 0.97, 0.72, s.tin, { rx: 0.08, b: 0.01 });
    for (const r of [0.785, -0.785]) k.box(0.16, 0.014, 0.95, -0.85, 0.145, 0.95, BONE, { ry: r, b: 0.003 }); for (let i = 0; i < 3; i++) k.box(0.3, 0.2, 0.24, 1.18, 0.12 + (i > 1 ? 0.2 : 0), -0.2 - (i % 2) * 0.3, i % 2 ? s.team : s.wall2, { ry: i * 0.3, b: 0.04 });
    const prop = part(mv, 'spin', [0.72, 1.02, 0.6], 1.6); prop.cyl(0.03, 0.04, 0.3, 0, 0, 0, s.dark, { seg: 7 }).box(1.0, 0.03, 0.13, 0, 0.29, 0, s.metal, { metal: 0.6, b: 0.01 }).sphere(0.07, 0, 0.32, 0, s.team, { seg: 9, seg2: 7 });
    tyres(k, -1.2, 0.2, 3); k.flag(-1.25, 0.12, -1.25, s.team, { h: 2.3, w: 0.8, t: 0.45 }); const fire = brazier(k, 0.05, 1.22); if (s.age >= 4) for (const y of [1.2, 2.3]) k.torus(0.62, 0.025, -0.35, y, -0.35, s.glow, { glow: 1.6, seg: 24 });
    return { smoke: [], fires: [fire] };
  },

  /** Their Colossus is, of course, a motorcycle. */
  wonder(k, s, mv) {
    ground(k, 5, s); const rust = 0x7d5338, steel = 0x6b6d6c; k.box(4.2, 0.4, 4.2, 0, 0.12, 0, steel, { b: 0.05, metal: 0.3 }).box(3.4, 0.4, 3.4, 0, 0.5, 0, rust, { b: 0.05, metal: 0.3 }).box(2.7, 0.75, 2.9, 0, 0.88, 0, steel, { tx: 0.9, tz: 0.9, b: 0.05, metal: 0.3 }).box(2.55, 0.1, 2.75, 0, 1.62, 0, GOLD, { metal: 1 });
    plates(k, s, 0, 0.16, 2.12, 4.1, 0.34, 11); plates(k, s, 0, 0.54, 1.72, 3.3, 0.32, 9); k.box(1.5, 0.55, 0.06, 0, 0.98, 1.44, s.team, { rx: -0.1 }); skull(k, 0, 1.36, 1.5, 0.21); for (const d of [-1, 1]) spikes(k, d * 2.05, -1.9, d * 2.05, 1.9, 0.42, 9, { rz: -d * 0.8, h: 0.42 });
    // Exhaust pipes for torches.
    const fires = []; for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { k.cyl(0.17, 0.17, 2.2, x, 0.15, z, CHROME, { seg: 12, metal: 0.9 }).cyl(0.23, 0.23, 0.7, x, 0.7, z, s.gun, { seg: 12, metal: 0.5 }).torus(0.235, 0.03, x, 1.05, z, s.team).cyl(0.3, 0.17, 0.3, x, 2.3, z, GOLD, { seg: 12, metal: 1 }).sphere(0.17, x, 2.62, z, 0xff8a2a, { glow: 2.4, scale: [1, 1.5, 1] }); fires.push([x, 2.7, z]); }
    const g = part(mv, 'still', [0, 1.72, 0]); place(g, (b) => chopper(b, s, { w: 0.13 }), { y: 0.5, z: 0.2, rx: -0.38, scale: 3.1, tint: GOLD }); g.box(0.5, 0.75, 0.6, 0, 0, 0.2, rust, { tz: 0.6, metal: 0.4 });
    const halo = part(mv, 'spin', [0, 5.15, 0.3], 0.5); halo.torus(0.9, 0.05, 0, 0, 0, s.glow, { glow: 1.8, seg: 36 }); for (let i = 0; i < 10; i++) halo.cyl(0.002, 0.06, 0.36, Math.cos(i * 0.628) * 1.05, -0.18, Math.sin(i * 0.628) * 1.05, GOLD, { rz: -Math.cos(i * 0.628) * 1.4, rx: Math.sin(i * 0.628) * 1.4, seg: 5, metal: 1 });
    return { smoke: [], fires };
  },
};
