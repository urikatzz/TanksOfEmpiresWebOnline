import { GeoKit } from '../GeoKit.js';

/**
 * The Road Reapers' machines, built like the tanks (see tanks.js) with three additions:
 *   crew  - riders, a part of their own so that wrecks are left empty
 *   round - what is loaded in the barrel: gone after a shot, and pushed in again before the next
 *   ruts  - sideways offsets of the tyre marks, as shares of the unit's radius
 */
const LEATHER = 0x2e2723, DENIM = 0x3b4656, SKIN = 0xc79a74;
export const BONE = 0xd8d0b8, CHROME = 0xc9c6bd, HAZARD = 0xb8441e;

/** One seated rider: hips at (x, y, z), hands reaching forward to the bars. */
function rider(k, s, x, y, z, { lean = 0.45, reach = 0.3, helmet = s.team } = {}) {
  const sx = Math.sin(lean) * 0.3, top = Math.cos(lean) * 0.3;
  k.box(0.2, 0.12, 0.17, x, y - 0.02, z, DENIM).box(0.25, 0.32, 0.16, x, y + 0.05, z + sx * 0.45, LEATHER, { rx: lean, b: 0.04 }).box(0.17, 0.2, 0.02, x, y + 0.13, z + sx * 0.45 - 0.1, s.team, { rx: lean });
  k.sphere(0.095, x, y + top + 0.17, z + sx + 0.03, helmet, { seg: 10, seg2: 8, metal: 0.3 }).box(0.13, 0.05, 0.05, x, y + top + 0.14, z + sx + 0.1, s.glass, { metal: 0.8 }).cyl(0.035, 0.04, 0.06, x, y + top + 0.03, z + sx, SKIN, { seg: 6 });
  for (const d of [-1, 1]) {
    k.cyl(0.032, 0.036, 0.32, x + d * 0.15, y + top - 0.03, z + sx + reach * 0.45, LEATHER, { axis: 'z', rx: 0.42, seg: 6 }).sphere(0.036, x + d * 0.15, y + top - 0.1, z + sx + reach * 0.92, SKIN, { seg: 6, seg2: 5 });
    k.box(0.09, 0.09, 0.27, x + d * 0.13, y - 0.05, z + 0.12, DENIM, { rx: 0.35 }).box(0.075, 0.2, 0.08, x + d * 0.14, y - 0.24, z + 0.2, DENIM, { rx: -0.2 }).box(0.08, 0.06, 0.15, x + d * 0.14, y - 0.27, z + 0.24, 0x1b1816);
  }
}

/** A paratrooper's rocket on its way, nose towards +z. Drawn a little larger than it would fit the tube, to be seen from above. */
function rocket() {
  const k = new GeoKit(); k.cyl(0.055, 0.055, 0.36, 0, 0, 0, BONE, { axis: 'z', seg: 10 }).cyl(0.002, 0.062, 0.17, 0, -0.085, 0.26, HAZARD, { rx: Math.PI / 2, seg: 10 }).cyl(0.058, 0.058, 0.05, 0, 0, 0.1, HAZARD, { axis: 'z', seg: 10 }).cyl(0.05, 0.035, 0.07, 0, 0, -0.21, 0x2b2927, { axis: 'z', seg: 8, metal: 0.6 });
  for (const r of [0, Math.PI / 2]) k.box(0.26, 0.014, 0.12, 0, -0.007, -0.16, 0x35332f, { rz: r, b: 0.003 });
  return k.build({ ground: 0.001 });
}
let flying = null;
export const rocketModel = () => (flying ??= rocket());

/** Frame, engine, tank, fork and bars of a motorcycle whose wheels sit at z = +/-base. */
export function chopper(b, s, { x = 0, base = 0.44, r = 0.2, w = 0.1, seat = 0.42, side = -1 } = {}) {
  b.wheel({ x, z: base, r, w: w * 0.85, side }).wheel({ x, z: -base, r, w, side });
  b.box(0.13, 0.15, 0.26, x, 0.18, 0.0, s.gun, { metal: 0.6 }); for (const d of [-1, 1]) b.cyl(0.05, 0.06, 0.16, x, 0.29, d * 0.065, CHROME, { rx: d * 0.4, seg: 8, metal: 0.9 });
  b.box(0.13, 0.12, 0.28, x, seat - 0.02, 0.12, s.team, { tz: 0.8, b: 0.035 }).box(0.16, 0.06, 0.34, x, seat - 0.02, -0.16, LEATHER, { b: 0.025 }).box(0.13, 0.03, 0.3, x, r * 2 + 0.02, -base, s.paint, { b: 0.01 }).box(0.1, 0.025, 0.24, x, r * 2 + 0.02, base + 0.01, s.paint, { b: 0.01 });
  const h = seat + 0.14, z = base - 0.16;
  for (const d of [-1, 1]) b.cyl(0.016, 0.018, Math.hypot(h - r, 0.16) + 0.04, x + d * 0.065, r - 0.02, base - 0.08, CHROME, { rx: -Math.atan2(0.16, h - r), seg: 6, metal: 0.9 }).cyl(0.022, 0.026, 0.5, x + d * 0.1, 0.17, -0.3, CHROME, { axis: 'z', rx: 0.08, seg: 7, metal: 0.9 });
  b.cyl(0.015, 0.015, 0.36, x, h + 0.03, z, s.gun, { axis: 'x', seg: 6, metal: 0.7 }).cyl(0.055, 0.045, 0.06, x, h - 0.07, base - 0.05, 0xfff0c0, { axis: 'z', glow: 0.9, seg: 9 });
}

/** Age by age the gang bolts on more: spikes, plates, then lit exhausts. */
function trick(b, s, x, y, len) {
  if (s.age >= 2) for (const d of [-1, 1]) for (let i = 0; i < 3; i++) b.cyl(0.001, 0.022, 0.1, d * (x + 0.05), y, -len * 0.3 + i * len * 0.24, BONE, { rz: -d * 1.35, seg: 5, metal: 0.4 });
  if (s.age >= 3) for (const d of [-1, 1]) b.box(0.03, 0.15, len * 0.4, d * x, y - 0.12, -len * 0.05, s.light, { rz: d * 0.12 });
  if (s.age >= 4) for (const d of [-1, 1]) b.box(0.022, 0.022, len * 0.7, d * x, y - 0.17, 0, s.glow, { glow: 1.3, b: 0.004 });
}

/** What lies on a worker's bed, `y` high and `z` back: logs or lumps of ore. */
function load(y, z) {
  const logs = new GeoKit(), ore = new GeoKit();
  for (const [x, up, r] of [[-0.14, 0, 0], [0.03, 0, 0.08], [0.17, 0.01, -0.06], [-0.04, 0.13, 0.05]]) logs.cyl(0.075, 0.08, 0.5, x, y + up, z, 0x7a5230, { axis: 'z', ry: r, seg: 8 }).cyl(0.06, 0.06, 0.52, x, y + up, z, 0xc89a62, { axis: 'z', ry: r, seg: 8 });
  [[-0.14, 0, -0.1, 0.14], [0.12, 0, -0.12, 0.15], [0.02, 0.02, 0.1, 0.14], [0.01, 0.12, -0.04, 0.12]].forEach(([x, up, dz, r], i) => ore.sphere(r, x, y + up, z + dz, i % 2 ? 0x9a6a4a : 0x6f7680, { seg: 5, seg2: 4, metal: 0.5, flat: true, ry: i }));
  return { timber: logs.build(), steel: ore.build() };
}

/** The War Rig without its crew and guns: an open cage on four fat tyres, engine at the back. The Rig Foundry shows one too. */
export function buggy(b, s) {
  const WORK = 0xd9a022, FRONT = 1.0, BACK = -0.92;
  for (const d of [-1, 1]) {
    // Long-travel wheels: arms, springs and short mudguards that leave the tyres in the open.
    for (const [z, r, w] of [[FRONT, 0.42, 0.32], [BACK, 0.48, 0.4]]) b.wheel({ x: d * 0.66, z, r, w, side: d }).rod([d * 0.24, 0.36, z - 0.16], [d * 0.54, r, z], 0.035, s.gun, { metal: 0.6 }).rod([d * 0.24, 0.36, z + 0.16], [d * 0.54, r, z], 0.035, s.gun, { metal: 0.6 }).rod([d * 0.52, r + 0.02, z], [d * 0.3, 0.88, z - 0.06], 0.055, HAZARD, { seg: 9 }).box(w + 0.02, 0.05, 0.5, d * 0.66, r * 2 + 0.05, z, s.paint, { b: 0.02 }).box(0.12, 0.055, 0.5, d * 0.66, r * 2 + 0.054, z, s.team, { b: 0.012 });
    // The cage.
    const A = [d * 0.36, 0.66, 0.86], B = [d * 0.36, 1.2, 0.46], C = [d * 0.42, 1.2, -0.92], D = [d * 0.36, 0.56, -1.52], bar = (p, q) => b.rod(p, q, 0.04, s.team, { seg: 8, metal: 0.3 });
    bar(A, B); bar(B, C); bar(C, D); bar([d * 0.46, 0.44, 0.0], [d * 0.39, 1.2, -0.12]); bar([d * 0.4, 0.74, 0.8], [d * 0.45, 0.74, -0.7]);
    // Side plates, tool boxes, lamps and a spiked sill.
    b.box(0.06, 0.26, 0.86, d * 0.47, 0.42, 0.06, s.light, { b: 0.015 }).box(0.2, 0.16, 0.42, d * 0.58, 0.32, 0.1, WORK, { b: 0.025 }).cyl(0.085, 0.07, 0.08, d * 0.2, 0.64, 1.42, 0xfff0c0, { axis: 'z', glow: 1, seg: 10 }).cyl(0.06, 0.05, 0.06, d * 0.12, 1.27, 0.48, 0xfff0c0, { axis: 'z', glow: 1, seg: 9 }).cyl(0.06, 0.05, 0.06, d * 0.29, 1.27, 0.48, 0xfff0c0, { axis: 'z', glow: 1, seg: 9 });
    for (let i = 0; i < 3; i++) b.cyl(0.001, 0.035, 0.18, d * 0.69, 0.4, -0.04 + i * 0.14, BONE, { rz: -d * 1.5, seg: 5, metal: 0.4 });
    // Engine heads and open pipes.
    b.cyl(0.11, 0.13, 0.3, d * 0.1, 0.72, -1.24, CHROME, { rz: -d * 0.6, seg: 11, metal: 0.9 }).rod([d * 0.24, 0.6, -1.3], [d * 0.3, 0.98, -1.74], 0.055, CHROME, { seg: 9, metal: 0.9 }).sphere(0.05, d * 0.42, 0.62, -1.5, 0xff3a22, { glow: 1.2, seg: 8, seg2: 6 });
    if (s.age >= 4) b.box(0.03, 0.03, 1.3, d * 0.42, 0.27, 0.02, s.glow, { glow: 1.2, b: 0.004 });
  }
  for (const [y, z, w] of [[1.2, 0.46, 0.76], [1.2, -0.12, 0.8], [1.2, -0.92, 0.88], [0.56, -1.52, 0.76]]) b.cyl(0.04, 0.04, w, 0, y, z, s.team, { axis: 'x', seg: 8, metal: 0.3 });
  // Tub, a short sloping nose, seat, wheel and dashboard.
  b.box(0.84, 0.14, 2.5, 0, 0.27, -0.12, s.dark).prism([[0.62, 0.36], [1.42, 0.38], [1.48, 0.5], [1.3, 0.64], [0.62, 0.78]], 0.58, 0, 0, 0, s.paint).box(0.2, 0.025, 0.66, 0, 0.725, 0.98, s.team, { rx: 0.2, b: 0.008 }).box(0.36, 0.08, 0.36, 0, 0.42, 0.2, LEATHER, { b: 0.03 }).box(0.36, 0.46, 0.08, 0, 0.44, 0.0, LEATHER, { rx: -0.12, b: 0.03 }).torus(0.12, 0.018, 0, 0.75, 0.56, s.gun, { rx: 0.95, seg: 14 });
  b.box(0.46, 0.34, 0.6, 0, 0.42, -1.2, s.gun, { metal: 0.6 }).box(0.22, 0.12, 0.26, 0, 0.92, -1.26, CHROME, { metal: 0.9 }).box(0.78, 0.05, 0.86, 0, 1.2, -0.52, s.dark, { b: 0.015 });
  // Bull bar with teeth.
  for (const y of [0.34, 0.54]) b.cyl(0.04, 0.04, 0.9, 0, y, 1.62, s.metal, { axis: 'x', seg: 8, metal: 0.7 }); for (const x of [-0.3, 0.3]) b.box(0.06, 0.32, 0.06, x, 0.28, 1.62, s.metal, { metal: 0.7 }).box(0.06, 0.07, 0.3, x, 0.36, 1.48, s.dark); for (let i = 0; i < 5; i++) b.cyl(0.001, 0.045, 0.22, -0.36 + i * 0.18, 0.33, 1.72, BONE, { rx: 1.4, seg: 5, metal: 0.4 });
}

export const BIKES = {
  /** A salvage trike: yellow like every work machine, a claw in front, a small bed and a crane behind. */
  scrapper(s) {
    const b = new GeoKit(), c = new GeoKit(), Y = 0xd9a022;
    b.wheel({ z: 0.44, r: 0.2, w: 0.12 }); for (const d of [-1, 1]) b.wheel({ x: d * 0.4, z: -0.4, r: 0.23, w: 0.17, side: d }).box(0.2, 0.035, 0.42, d * 0.4, 0.48, -0.4, Y, { b: 0.012 }).cyl(0.017, 0.019, 0.42, d * 0.08, 0.18, 0.37, CHROME, { rx: -0.4, seg: 6, metal: 0.9 });
    b.cyl(0.03, 0.03, 0.72, 0, 0.23, -0.4, s.gun, { axis: 'x', seg: 7, metal: 0.6 }).box(0.22, 0.17, 0.36, 0, 0.17, 0.04, s.gun, { metal: 0.5 }).box(0.17, 0.13, 0.28, 0, 0.38, 0.17, s.team, { tz: 0.75, b: 0.035 }).box(0.22, 0.07, 0.2, 0, 0.38, -0.06, LEATHER, { b: 0.025 });
    b.cyl(0.015, 0.015, 0.42, 0, 0.58, 0.24, s.gun, { axis: 'x', seg: 6, metal: 0.7 }).cyl(0.055, 0.045, 0.06, 0, 0.46, 0.38, 0xfff0c0, { axis: 'z', glow: 0.9, seg: 9 }); rider(c, s, 0, 0.42, -0.07, { reach: 0.24 });
    // The bed, open at the back.
    b.box(0.56, 0.05, 0.52, 0, 0.34, -0.46, s.dark).box(0.56, 0.2, 0.04, 0, 0.38, -0.21, Y); for (const d of [-1, 1]) b.box(0.04, 0.17, 0.52, d * 0.28, 0.38, -0.46, Y).box(0.045, 0.05, 0.4, d * 0.285, 0.44, -0.46, s.team, { b: 0.008 });
    // Two arms past the front wheel carry the claw.
    for (const d of [-1, 1]) b.box(0.05, 0.06, 0.66, d * 0.2, 0.24, 0.42, Y).cyl(0.02, 0.02, 0.34, d * 0.2, 0.34, 0.36, CHROME, { axis: 'z', rx: 0.3, seg: 6, metal: 0.9 }); b.box(0.62, 0.09, 0.08, 0, 0.22, 0.75, s.team);
    for (let i = 0; i < 4; i++) b.box(0.05, 0.05, 0.2, -0.255 + i * 0.17, 0.17, 0.84, s.metal, { rx: 0.35, metal: 0.7 }).cyl(0.001, 0.032, 0.14, -0.255 + i * 0.17, 0.08, 0.95, BONE, { rx: 2.3, seg: 5, metal: 0.4 });
    b.cyl(0.035, 0.045, 0.62, 0.34, 0.36, -0.66, Y, { seg: 8 }).box(0.05, 0.05, 0.5, 0.2, 0.94, -0.52, Y, { ry: -0.75, b: 0.012 }).cyl(0.008, 0.008, 0.16, 0.05, 0.8, -0.36, s.gun, { seg: 4 }).torus(0.04, 0.012, 0.05, 0.77, -0.36, CHROME, { upright: true, metal: 0.9, seg: 10 }).sphere(0.045, 0.34, 1.01, -0.66, 0xff9a2a, { glow: 1.2, seg: 8, seg2: 6 });
    trick(b, s, 0.3, 0.42, 0.4);
    return { body: b.build({ ground: 0.15 }), crew: c.build({ ground: 0.05 }), ...load(0.44, -0.47), pivot: [0, 0, 0], muzzle: [0, 0.3, 0.9], exhaust: [0.16, 0.26, -0.3], ruts: [-0.85, 0.85] };
  },

  dirtbike(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    chopper(b, s, { base: 0.42, r: 0.2, w: 0.1 }); trick(b, s, 0.12, 0.42, 0.6); rider(c, s, 0, 0.45, -0.14);
    b.cyl(0.02, 0.02, 0.5, -0.1, 0.42, -0.5, 0x3a3632, { seg: 5 }).box(0.02, 0.15, 0.24, -0.1, 0.74, -0.62, s.team, { b: 0.004 });
    t.cyl(0.03, 0.04, 0.07, 0, 0, 0, s.dark, { seg: 7 });
    g.box(0.07, 0.07, 0.2, 0, 0.06, 0.04, s.dark).cyl(0.017, 0.02, 0.26, 0, 0.1, 0.26, s.gun, { axis: 'z', seg: 7, metal: 0.6 }).box(0.05, 0.08, 0.05, 0.05, 0.02, 0.02, s.metal);
    return { body: b.build({ ground: 0.12 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.01 }), barrel: g.build({ ground: 0.01 }), pivot: [0, 0.58, 0.3], muzzle: [0, 0.1, 0.42], exhaust: [0.1, 0.24, -0.58], ruts: [0] };
  },

  sidecar(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit(), X = -0.22, Y = 0.32;
    chopper(b, s, { x: X, base: 0.52, r: 0.23, w: 0.13, seat: 0.46 }); rider(c, s, X, 0.5, -0.16);
    // The boat: an armoured tub on its own wheel, tied to the frame.
    b.prism([[-0.42, 0.2], [0.3, 0.14], [0.58, 0.28], [0.34, 0.46], [-0.4, 0.5]], 0.3, Y - 0.04, 0, 0, s.paint).box(0.28, 0.03, 0.12, Y - 0.04, 0.37, 0.44, s.team, { rx: 0.62 }).box(0.38, 0.05, 0.5, Y - 0.04, 0.475, -0.1, s.dark, { b: 0.015 });
    b.wheel({ x: Y + 0.2, z: -0.06, r: 0.2, w: 0.1, side: 1 }).box(0.13, 0.03, 0.3, Y + 0.2, 0.42, -0.06, s.team, { b: 0.01 }); for (const z of [-0.22, 0.18]) b.cyl(0.02, 0.02, 0.36, 0.02, 0.27, z, s.gun, { axis: 'x', seg: 6, metal: 0.6 });
    b.box(0.2, 0.14, 0.14, Y - 0.04, 0.42, -0.45, s.canvas).cyl(0.012, 0.012, 0.6, Y + 0.1, 0.46, -0.44, s.gun, { seg: 5 }); trick(b, s, 0.46, 0.44, 0.7);
    // The gunner turns with the gun.
    c.box(0.22, 0.22, 0.16, Y - 0.04, 0.48, -0.1, LEATHER, { b: 0.04 }).sphere(0.09, Y - 0.04, 0.8, -0.1, BONE, { seg: 10, seg2: 8 }).box(0.12, 0.045, 0.05, Y - 0.04, 0.79, -0.03, s.glass, { metal: 0.8 });
    t.cyl(0.035, 0.05, 0.16, 0, 0, 0, s.dark, { seg: 8 }).box(0.3, 0.17, 0.025, 0, 0.1, 0.1, s.light, { rx: -0.15 }).box(0.3, 0.035, 0.03, 0, 0.27, 0.085, s.team);
    g.box(0.1, 0.09, 0.24, 0, 0.14, 0.02, s.dark).box(0.09, 0.1, 0.1, 0.1, 0.12, 0, s.canvas); for (const x of [-0.025, 0.025]) g.cyl(0.018, 0.02, 0.42, x, 0.19, 0.32, s.gun, { axis: 'z', seg: 7, metal: 0.6 });
    return { body: b.build({ ground: 0.15 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.01 }), barrel: g.build({ ground: 0.01 }), pivot: [Y - 0.04, 0.52, 0.14], muzzle: [0, 0.19, 0.56], exhaust: [X + 0.1, 0.26, -0.62], ruts: [-0.44, 0.9] };
  },

  torch(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    chopper(b, s, { base: 0.48, r: 0.22, w: 0.14, seat: 0.45 }); rider(c, s, 0, 0.49, -0.06, { helmet: HAZARD });
    // Twin fuel bottles over the back wheel feed the lance, and drip.
    for (const d of [-1, 1]) b.cyl(0.095, 0.095, 0.4, d * 0.17, 0.5, -0.42, HAZARD, { axis: 'z', seg: 12, metal: 0.35 }).sphere(0.095, d * 0.17, 0.5, -0.22, HAZARD, { metal: 0.35, seg: 10, seg2: 7 }).sphere(0.095, d * 0.17, 0.5, -0.62, HAZARD, { metal: 0.35, seg: 10, seg2: 7 }).torus(0.1, 0.012, d * 0.17, 0.5, -0.34, s.gun, { upright: true, seg: 14 }).cyl(0.035, 0.02, 0.12, d * 0.12, 0.2, -0.66, s.gun, { axis: 'z', seg: 7 }).sphere(0.028, d * 0.12, 0.2, -0.73, 0xff8a2a, { glow: 2.2, seg: 6, seg2: 5 });
    b.box(0.3, 0.05, 0.3, 0, 0.42, -0.42, s.dark); trick(b, s, 0.14, 0.42, 0.6);
    t.cyl(0.035, 0.045, 0.08, 0, 0, 0, s.dark, { seg: 7 });
    g.cyl(0.035, 0.03, 0.26, 0, 0.09, 0.1, s.gun, { axis: 'z', seg: 8, metal: 0.6 }).cyl(0.06, 0.038, 0.1, 0, 0.09, 0.27, s.gun, { axis: 'z', seg: 9, metal: 0.4 }).sphere(0.03, 0, 0.09, 0.32, 0xff8a2a, { glow: 2.2, seg: 7, seg2: 5 });
    return { body: b.build({ ground: 0.15 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.01 }), barrel: g.build({ ground: 0.01 }), pivot: [0, 0.62, 0.34], muzzle: [0, 0.09, 0.36], exhaust: [0.12, 0.24, -0.72], ruts: [0] };
  },

  trike(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.wheel({ z: 0.62, r: 0.22, w: 0.11 }); for (const d of [-1, 1]) b.wheel({ x: d * 0.38, z: -0.4, r: 0.27, w: 0.2, side: d }).box(0.24, 0.035, 0.44, d * 0.38, 0.55, -0.4, s.paint, { b: 0.012 }).box(0.24, 0.037, 0.1, d * 0.38, 0.552, -0.4, s.team, { b: 0.01 }).cyl(0.018, 0.02, 0.52, d * 0.075, 0.2, 0.53, CHROME, { rx: -0.42, seg: 6, metal: 0.9 }).cyl(0.03, 0.035, 0.6, d * 0.17, 0.24, -0.14, CHROME, { axis: 'z', rx: 0.06, seg: 7, metal: 0.9 });
    b.cyl(0.035, 0.035, 0.7, 0, 0.27, -0.4, s.gun, { axis: 'x', seg: 7, metal: 0.6 }).box(0.24, 0.18, 0.4, 0, 0.2, 0.06, s.gun, { metal: 0.5 }).box(0.18, 0.14, 0.32, 0, 0.42, 0.24, s.team, { tz: 0.75, b: 0.04 }).box(0.24, 0.07, 0.26, 0, 0.42, -0.06, LEATHER, { b: 0.025 }).box(0.46, 0.12, 0.5, 0, 0.4, -0.42, s.paint);
    b.cyl(0.016, 0.016, 0.46, 0, 0.66, 0.34, s.gun, { axis: 'x', seg: 6, metal: 0.7 }).cyl(0.07, 0.055, 0.07, 0, 0.5, 0.52, 0xfff0c0, { axis: 'z', glow: 0.9, seg: 9 }); trick(b, s, 0.3, 0.46, 0.6); rider(c, s, 0, 0.48, -0.04);
    // A whaler's gun on a post, with its drum of cable.
    t.cyl(0.06, 0.09, 0.26, 0, 0, 0, s.dark, { seg: 9 }).cyl(0.11, 0.11, 0.17, 0, 0.2, -0.22, 0x7a6a4c, { axis: 'x', seg: 12 }); for (const d of [-1, 1]) t.cyl(0.14, 0.14, 0.02, d * 0.1, 0.2, -0.22, s.metal, { axis: 'x', seg: 12, metal: 0.7 }).box(0.03, 0.16, 0.12, d * 0.09, 0.22, 0, s.light);
    g.cyl(0.055, 0.07, 0.6, 0, 0.36, 0.22, s.gun, { axis: 'z', seg: 9, metal: 0.6 }).cyl(0.016, 0.016, 0.34, 0, 0.36, 0.64, CHROME, { axis: 'z', seg: 6, metal: 0.9 }).cyl(0.001, 0.05, 0.16, 0, 0.36, 0.88, BONE, { rx: Math.PI / 2, seg: 5, metal: 0.7 }).parts.at(-1).geo.translate(0, -0.08, 0);
    for (const d of [-1, 1]) g.box(0.07, 0.012, 0.09, d * 0.045, 0.355, 0.8, CHROME, { ry: d * 0.6, metal: 0.9, b: 0.003 });
    return { body: b.build({ ground: 0.18 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.01 }), barrel: g.build({ ground: 0.01 }), pivot: [0, 0.52, -0.44], muzzle: [0, 0.36, 0.95], exhaust: [0.17, 0.28, -0.5], ruts: [-0.7, 0.7] };
  },

  /** A long bike held level by a wheel on either side, so that two heavy guns can point at the sky without tipping it over. */
  flakbike(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit(), BRASS = 0xb08a42;
    chopper(b, s, { base: 0.58, r: 0.23, w: 0.13, seat: 0.46 }); rider(c, s, 0, 0.5, 0.08); trick(b, s, 0.2, 0.44, 0.7);
    for (const d of [-1, 1]) b.wheel({ x: d * 0.44, z: -0.34, r: 0.19, w: 0.12, side: d }).box(0.15, 0.03, 0.34, d * 0.44, 0.41, -0.34, s.team, { b: 0.01 }).cyl(0.024, 0.024, 0.4, d * 0.22, 0.24, -0.24, s.gun, { axis: 'x', seg: 6, metal: 0.6 }).cyl(0.024, 0.024, 0.4, d * 0.22, 0.24, -0.44, s.gun, { axis: 'x', seg: 6, metal: 0.6 }).box(0.13, 0.15, 0.26, d * 0.25, 0.3, -0.34, s.canvas, { b: 0.02 });
    b.box(0.42, 0.05, 0.46, 0, 0.47, -0.36, s.dark, { b: 0.015 });
    t.cyl(0.08, 0.13, 0.2, 0, 0, 0, s.dark, { seg: 10 }); for (const d of [-1, 1]) t.box(0.03, 0.2, 0.16, d * 0.09, 0.16, 0, s.light, { b: 0.008 }).box(0.17, 0.26, 0.025, d * 0.25, 0.16, 0.14, d > 0 ? s.team : s.light, { rx: -0.35, b: 0.008 });
    // Two long barrels fed from drums, and a ring to aim through.
    const e = -0.65, at = (d) => [0.3 + Math.sin(-e) * d, Math.cos(e) * d]; g.box(0.3, 0.12, 0.24, 0, 0.24, 0, s.dark, { rx: e, b: 0.02 });
    for (const x of [-0.12, 0.12]) { const [y, z] = at(0.4), [ty, tz] = at(0.84); g.cyl(0.024, 0.036, 0.84, x, y, z, s.gun, { axis: 'z', rx: e, seg: 9, metal: 0.6 }).cyl(0.05, 0.034, 0.12, x, ty, tz, s.gun, { axis: 'z', rx: e, seg: 9, metal: 0.5 }).cyl(0.1, 0.1, 0.08, x * 1.9, 0.33, 0, BRASS, { axis: 'x', seg: 12, metal: 0.8 }); }
    { const [y, z] = at(0.3); g.torus(0.06, 0.009, 0, y + 0.12, z - 0.08, CHROME, { upright: true, metal: 0.9, seg: 14 }); }
    const [my, mz] = at(0.92);
    return { body: b.build({ ground: 0.15 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.01 }), barrel: g.build({ ground: 0.01 }), pivot: [0, 0.52, -0.36], muzzle: [0, my, mz], barrelGap: 0.12, exhaust: [0.12, 0.24, -0.74], ruts: [-0.8, 0, 0.8] };
  },

  quad(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    for (const d of [-1, 1]) for (const z of [-0.46, 0.46]) b.wheel({ x: d * 0.42, z, r: 0.25, w: 0.2, side: d }).box(0.26, 0.04, 0.46, d * 0.41, 0.5, z, s.paint, { b: 0.012 }).cyl(0.025, 0.025, 0.3, d * 0.24, 0.27, z, s.gun, { axis: 'x', rz: d * 0.2, seg: 6, metal: 0.6 });
    b.box(0.42, 0.18, 1.1, 0, 0.24, 0, s.dark).box(0.34, 0.14, 0.4, 0, 0.42, 0.42, s.team, { tz: 0.8, b: 0.04 }).box(0.24, 0.08, 0.3, 0, 0.44, 0.08, LEATHER, { b: 0.025 }).box(0.5, 0.05, 0.56, 0, 0.42, -0.4, s.metal, { metal: 0.4 });
    b.cyl(0.018, 0.018, 0.46, 0, 0.64, 0.42, s.gun, { axis: 'x', seg: 6, metal: 0.7 }).cyl(0.03, 0.03, 0.6, 0, 0.3, 0.72, s.metal, { axis: 'x', seg: 7, metal: 0.8 }); for (const d of [-1, 1]) b.cyl(0.05, 0.045, 0.05, d * 0.13, 0.46, 0.65, 0xfff0c0, { axis: 'z', glow: 0.9, seg: 8 }).cyl(0.035, 0.04, 0.4, d * 0.16, 0.26, -0.62, CHROME, { axis: 'z', rx: 0.15, seg: 7, metal: 0.9 });
    trick(b, s, 0.3, 0.44, 0.7); rider(c, s, 0, 0.5, 0.06);
    t.cyl(0.13, 0.17, 0.12, 0, 0, 0, s.dark, { seg: 10 }).box(0.05, 0.24, 0.14, -0.22, 0.08, 0, s.light).box(0.05, 0.24, 0.14, 0.22, 0.08, 0, s.light);
    // Four tubes, tilted up. The tips show when it is loaded, which is always: nobody counts.
    const tilt = -0.42; g.box(0.4, 0.27, 0.5, 0, 0.12, 0, s.paint, { rx: tilt }).box(0.42, 0.06, 0.52, 0, 0.225, 0, s.team, { rx: tilt });
    for (const x of [-0.1, 0.1]) for (const y of [-0.065, 0.065]) { const cy = 0.255 + Math.cos(tilt) * y - Math.sin(tilt) * 0.27, cz = Math.cos(tilt) * 0.27 + Math.sin(tilt) * y; g.cyl(0.055, 0.055, 0.05, x, cy, cz, s.gun, { axis: 'z', rx: tilt, seg: 9 }).cyl(0.004, 0.042, 0.11, x, cy - 0.03, cz + 0.05, HAZARD, { rx: Math.PI / 2 + tilt, seg: 8 }); }
    return { body: b.build({ ground: 0.18 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.01 }), barrel: g.build({ ground: 0.01 }), pivot: [0, 0.47, -0.42], muzzle: [0, 0.4, 0.36], barrelGap: 0.12, exhaust: [0.16, 0.32, -0.84], ruts: [-0.7, 0.7] };
  },

  /** The paratrooper: a light bike that jumps with its rider, a rocket launcher on a post behind the saddle. */
  trooper(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit(), n = new GeoKit();
    chopper(b, s, { base: 0.44, r: 0.21, w: 0.12 }); trick(b, s, 0.13, 0.42, 0.6); rider(c, s, 0, 0.45, -0.08);
    // The packed reserve on the rider's back, and the rings the canopy hangs from.
    c.box(0.2, 0.22, 0.1, 0, 0.55, -0.16, BONE, { rx: 0.45, b: 0.03 }).box(0.21, 0.05, 0.11, 0, 0.63, -0.14, s.team, { rx: 0.45, b: 0.01 });
    for (const z of [-0.6, 0.36]) b.torus(0.035, 0.01, 0, 0.47, z, CHROME, { upright: true, metal: 0.9, seg: 10 });
    // Spare rockets in a rack on either side of the back wheel.
    for (const d of [-1, 1]) b.box(0.05, 0.1, 0.3, d * 0.14, 0.33, -0.44, s.dark, { b: 0.012 }).cyl(0.032, 0.032, 0.34, d * 0.19, 0.38, -0.44, s.canvas, { axis: 'z', seg: 8 }).cyl(0.002, 0.034, 0.09, d * 0.19, 0.345, -0.23, HAZARD, { rx: Math.PI / 2, seg: 8 });
    t.cyl(0.03, 0.045, 0.3, 0, 0, 0, s.dark, { seg: 8 }).box(0.2, 0.05, 0.08, 0.07, 0.28, 0, s.metal, { b: 0.012 });
    g.cyl(0.05, 0.05, 0.78, 0.16, 0.36, 0.08, s.gun, { axis: 'z', seg: 10, metal: 0.4 }).cyl(0.05, 0.075, 0.1, 0.16, 0.36, -0.34, s.gun, { axis: 'z', seg: 10, metal: 0.4 }).cyl(0.057, 0.057, 0.06, 0.16, 0.36, 0.3, s.team, { axis: 'z', seg: 10 }).cyl(0.04, 0.04, 0.004, 0.16, 0.36, 0.471, 0x0d0c0b, { axis: 'z', seg: 10 });
    n.cyl(0.002, 0.055, 0.15, 0.16, 0.285, 0.53, HAZARD, { rx: Math.PI / 2, seg: 8 });
    return { body: b.build({ ground: 0.12 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.01 }), barrel: g.build({ ground: 0.01 }), round: n.build({ ground: 0.01 }), pivot: [0, 0.46, -0.4], muzzle: [0.16, 0.36, 0.64], exhaust: [0.1, 0.24, -0.6], ruts: [0] };
  },

  /** The War Rig: a buggy the size of a tank. The driver sits in the open cage, the guns turn on its roof, a crane at the back does the repairs. */
  warrig(s) {
    const b = new GeoKit(), c = new GeoKit(), t = new GeoKit(), g = new GeoKit(), WORK = 0xd9a022;
    buggy(b, s); rider(c, s, 0, 0.52, 0.16, { lean: 0.15, reach: 0.38 });
    b.cyl(0.05, 0.065, 0.6, -0.5, 0.62, -1.36, WORK, { seg: 8 }).box(0.2, 0.07, 0.2, -0.46, 0.58, -1.36, WORK).rod([-0.5, 1.2, -1.36], [-0.34, 1.36, -1.92], 0.04, WORK).cyl(0.01, 0.01, 0.3, -0.34, 1.05, -1.9, s.gun, { seg: 4 }).torus(0.05, 0.014, -0.34, 1.01, -1.9, CHROME, { upright: true, metal: 0.9, seg: 10 });
    t.cyl(0.32, 0.38, 0.12, 0, 0, 0, s.dark, { seg: 12 }).box(0.68, 0.3, 0.66, 0, 0.1, -0.04, s.paint, { tx: 0.8, tz: 0.8, b: 0.06 }).box(0.71, 0.07, 0.14, 0, 0.18, -0.04, s.team, { b: 0.012 }).cyl(0.12, 0.13, 0.08, 0.14, 0.4, -0.12, s.team, { seg: 10 }).sphere(0.1, -0.14, 0.45, -0.1, BONE, { seg: 9, seg2: 7, scale: [1, 1, 1.15] });
    for (const x of [-0.19, 0.19]) g.box(0.22, 0.22, 0.18, x, 0.15, 0.32, s.dark).cyl(0.06, 0.075, 0.98, x, 0.26, 0.82, s.gun, { axis: 'z', seg: 11, metal: 0.6 }).cyl(0.09, 0.09, 0.18, x, 0.26, 1.3, s.gun, { axis: 'z', seg: 11, metal: 0.5 });
    return { body: b.build({ ground: 0.25 }), crew: c.build({ ground: 0.05 }), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 1.24, -0.52], muzzle: [0, 0.26, 1.4], barrelGap: 0.19, exhaust: [0.3, 1.0, -1.76], ruts: [-0.66, 0.66] };
  },
};
