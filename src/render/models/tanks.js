import { GeoKit } from '../GeoKit.js';
import { tankStyle } from '../palette.js';
import { BIKES } from './bikes.js';

/**
 * Procedural tank models, all facing +z. Each returns merged geometries:
 *   body   - moves with the hull          turret - yaws with the gun (optional)
 *   barrel - yaws and recoils (optional)  pivot  - turret ring position
 *   muzzle - gun tip relative to pivot    exhaust - where smoke leaves
 * Flying tanks add a spinning `rotor` drawn at each of the `rotors` positions.
 */
const MODELS = {
  dozer(s) {
    const b = new GeoKit(), Y = 0xd9a022;
    b.tracks({ x: 0.4, w: 0.22, len: 1.2, h: 0.36, wheels: 4 });
    b.box(0.6, 0.24, 1.02, 0, 0.2, 0, s.dark).box(0.62, 0.22, 0.46, 0, 0.42, 0.22, Y);
    b.box(0.5, 0.3, 0.34, 0, 0.44, -0.12, Y).box(0.44, 0.17, 0.36, 0, 0.54, -0.11, s.glass, { metal: 0.6 }).box(0.56, 0.05, 0.44, 0, 0.74, -0.12, s.team);
    b.box(0.66, 0.05, 0.44, 0, 0.42, -0.5, s.dark).box(0.05, 0.22, 0.44, -0.33, 0.44, -0.5, Y).box(0.05, 0.22, 0.44, 0.33, 0.44, -0.5, Y).box(0.66, 0.22, 0.05, 0, 0.44, -0.72, Y);
    b.cyl(0.04, 0.045, 0.3, 0.2, 0.6, 0.3, s.gun, { seg: 8, metal: 0.5 });
    // Blade and its hydraulic arms.
    b.box(1.12, 0.2, 0.06, 0, 0.08, 0.84, s.metal, { rx: -0.35, metal: 0.7 }).box(1.12, 0.22, 0.06, 0, 0.24, 0.8, s.team, { rx: 0.12 }).box(1.12, 0.05, 0.1, 0, 0.05, 0.9, 0xb8b4a8, { metal: 0.8 });
    for (const x of [-0.42, 0.42]) b.box(0.08, 0.08, 0.6, x, 0.24, 0.52, Y).cyl(0.03, 0.03, 0.4, x * 0.7, 0.42, 0.62, 0xc9c6bd, { axis: 'z', rx: 0.35, metal: 0.9, seg: 6 });
    for (let i = 0; i < 4; i++) b.box(0.13, 0.215, 0.065, -0.42 + i * 0.28, 0.245, 0.803, i % 2 ? s.dark : Y, { rx: 0.12, b: 0.005 });
    b.sphere(0.05, 0.2, 0.83, -0.2, 0xff9a2a, { glow: 1.2, seg: 8, seg2: 6 });
    if (s.age >= 3) b.cyl(0.012, 0.012, 0.5, -0.24, 0.78, -0.26, s.gun, { seg: 5 });
    const logs = new GeoKit(), ore = new GeoKit();
    for (const [x, y, r] of [[-0.18, 0.55, 0], [0, 0.55, 0.1], [0.18, 0.55, -0.06], [-0.09, 0.69, 0.04], [0.1, 0.69, -0.04]]) logs.cyl(0.085, 0.09, 0.56, x, y, -0.5, 0x7a5230, { axis: 'z', ry: r, seg: 8 }).cyl(0.07, 0.07, 0.58, x, y, -0.5, 0xc89a62, { axis: 'z', ry: r, seg: 8 });
    [[-0.17, 0.5, -0.58, 0.16], [0.13, 0.5, -0.6, 0.17], [-0.02, 0.52, -0.42, 0.17], [0.18, 0.5, -0.38, 0.13], [0, 0.66, -0.52, 0.13], [-0.2, 0.55, -0.38, 0.12]].forEach(([x, y, z, r], i) => ore.sphere(r, x, y, z, i % 2 ? 0x9a6a4a : 0x6f7680, { seg: 5, seg2: 4, metal: 0.5, flat: true, ry: i }));
    return { body: b.build(), timber: logs.build(), steel: ore.build(), pivot: [0, 0, 0], muzzle: [0, 0.4, 0.8], exhaust: [0.2, 0.95, 0.3] };
  },

  scout(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.36, w: 0.17, len: 1.12, h: 0.3, wheels: 4 });
    b.prism([[-0.55, 0.2], [0.42, 0.16], [0.6, 0.3], [0.2, 0.47], [-0.5, 0.45]], 0.5, 0, 0, 0, s.paint);
    b.box(0.2, 0.035, 0.98, -0.37, 0.32, -0.02, s.paint).box(0.2, 0.035, 0.98, 0.37, 0.32, -0.02, s.paint);
    b.box(0.1, 0.03, 0.4, -0.37, 0.352, 0.2, s.team).box(0.1, 0.03, 0.4, 0.37, 0.352, 0.2, s.team).box(0.3, 0.08, 0.24, 0, 0.44, -0.4, s.dark);
    for (const x of [-0.2, 0.2]) b.cyl(0.045, 0.045, 0.04, x, 0.3, 0.55, 0xfff0c0, { axis: 'z', glow: 0.8, seg: 8 });
    b.cyl(0.035, 0.035, 0.22, 0.3, 0.42, -0.5, s.gun, { axis: 'z', seg: 7, metal: 0.5 });
    t.cyl(0.17, 0.22, 0.17, 0, 0, 0, s.light, { seg: 9 }).cyl(0.09, 0.1, 0.06, -0.03, 0.17, -0.04, s.team, { seg: 9 }).box(0.16, 0.09, 0.12, 0, 0.03, -0.22, s.dark).cyl(0.008, 0.012, 0.55, -0.12, 0.14, -0.16, s.gun, { seg: 5 });
    g.box(0.13, 0.1, 0.12, 0, 0.04, 0.2, s.dark).cyl(0.022, 0.026, 0.42, -0.035, 0.09, 0.42, s.gun, { axis: 'z', seg: 7, metal: 0.6 }).cyl(0.022, 0.026, 0.42, 0.035, 0.09, 0.42, s.gun, { axis: 'z', seg: 7, metal: 0.6 });
    dress(b, s, 0.47, 0.98, 0.3);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.46, -0.06], muzzle: [0, 0.09, 0.66], exhaust: [0.3, 0.45, -0.62] };
  },

  battle(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.47, w: 0.24, len: 1.56, h: 0.4, wheels: 5 });
    b.prism([[-0.78, 0.26], [0.55, 0.18], [0.8, 0.34], [0.36, 0.6], [-0.66, 0.6], [-0.84, 0.46]], 0.68, 0, 0, 0, s.paint);
    for (const x of [-0.48, 0.48]) b.box(0.28, 0.04, 1.4, x, 0.42, 0, s.paint).box(0.28, 0.04, 0.2, x, 0.38, 0.75, s.paint, { rx: 0.5 }).box(0.18, 0.12, 0.34, x, 0.45, -0.42, s.dark).box(0.2, 0.09, 0.28, x, 0.45, 0.2, s.canvas);
    b.box(0.4, 0.05, 0.3, 0, 0.595, -0.48, s.dark); for (let i = 0; i < 4; i++) b.box(0.36, 0.02, 0.03, 0, 0.645, -0.58 + i * 0.07, s.gun);
    b.box(0.5, 0.03, 0.12, 0, 0.46, 0.58, s.team, { rx: 0.53 });
    for (const x of [-0.26, 0.26]) b.cyl(0.05, 0.05, 0.05, x, 0.42, 0.7, 0xfff0c0, { axis: 'z', glow: 0.8, seg: 8 }).cyl(0.05, 0.05, 0.26, x, 0.5, -0.86, s.gun, { axis: 'z', seg: 8, metal: 0.4 });
    t.cyl(0.3, 0.37, 0.24, 0, 0, 0, s.light, { seg: 10, scale: [1, 1, 1.12] }).box(0.36, 0.16, 0.24, 0, 0.05, -0.38, s.paint).cyl(0.12, 0.13, 0.08, -0.12, 0.23, -0.06, s.team, { seg: 10 }).box(0.13, 0.05, 0.16, 0.13, 0.23, 0.02, s.dark);
    t.box(0.6, 0.05, 0.12, 0, 0.13, -0.02, s.team, { b: 0.01 }).cyl(0.01, 0.014, 0.7, 0.2, 0.2, -0.34, s.gun, { seg: 5 });
    g.box(0.28, 0.2, 0.16, 0, 0.02, 0.36, s.dark, { tx: 0.8 }).cyl(0.045, 0.055, 0.78, 0, 0.12, 0.8, s.gun, { axis: 'z', seg: 10, metal: 0.6 }).cyl(0.07, 0.07, 0.13, 0, 0.12, 1.18, s.gun, { axis: 'z', seg: 10, metal: 0.5 });
    dress(b, s, 0.62, 1.4, 0.4);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.6, 0], muzzle: [0, 0.12, 1.28], exhaust: [0.26, 0.55, -1] };
  },

  flame(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.47, w: 0.25, len: 1.5, h: 0.42, wheels: 4 });
    b.prism([[-0.76, 0.24], [0.6, 0.18], [0.76, 0.36], [0.5, 0.56], [-0.76, 0.56]], 0.66, 0, 0, 0, s.paint);
    for (const x of [-0.48, 0.48]) b.box(0.29, 0.04, 1.36, x, 0.44, 0, s.paint);
    // Pressurised fuel: painted as a warning, and it looks like one.
    for (const x of [-0.2, 0.2]) b.cyl(0.18, 0.18, 0.56, x, 0.74, -0.46, 0xb8441e, { axis: 'z', seg: 14, metal: 0.35 }).sphere(0.18, x, 0.74, -0.74, 0xb8441e, { metal: 0.35 }).sphere(0.18, x, 0.74, -0.18, 0xb8441e, { metal: 0.35 }).torus(0.185, 0.016, x, 0.74, -0.32, s.gun, { upright: true }).torus(0.185, 0.016, x, 0.74, -0.6, s.gun, { upright: true });
    b.cyl(0.03, 0.03, 0.4, 0, 0.92, -0.46, s.metal, { axis: 'x', seg: 6, metal: 0.8 }).box(0.62, 0.03, 0.14, 0, 0.47, 0.6, s.team, { rx: 0.65 });
    for (let i = 0; i < 5; i++) b.box(0.09, 0.1, 0.02, -0.28 + i * 0.14, 0.3, 0.74, i % 2 ? s.dark : 0xd9a022, { b: 0.004 });
    t.cyl(0.26, 0.32, 0.22, 0, 0, 0, s.light, { seg: 8 }).cyl(0.11, 0.12, 0.07, 0, 0.21, -0.05, s.team, { seg: 8 }).cyl(0.03, 0.03, 0.34, 0.18, 0.14, -0.22, s.rust, { axis: 'z', seg: 6 });
    g.box(0.2, 0.17, 0.2, 0, 0.02, 0.3, s.dark).cyl(0.06, 0.05, 0.34, 0, 0.11, 0.54, s.gun, { axis: 'z', seg: 9, metal: 0.6 }).cyl(0.1, 0.065, 0.16, 0, 0.11, 0.76, s.gun, { axis: 'z', seg: 10, metal: 0.4 }).sphere(0.05, 0, 0.11, 0.84, 0xff8a2a, { glow: 2.2, seg: 8, seg2: 6 });
    dress(b, s, 0.62, 1.36, 0.42);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.56, 0.2], muzzle: [0, 0.11, 0.9], exhaust: [0.4, 0.5, -0.9] };
  },

  hunter(s) {
    const b = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.5, w: 0.24, len: 1.62, h: 0.36, wheels: 6 });
    b.prism([[-0.84, 0.22], [0.6, 0.16], [0.88, 0.3], [0.1, 0.74], [-0.5, 0.74], [-0.86, 0.48]], 0.72, 0, 0, 0, s.paint);
    for (const x of [-0.5, 0.5]) b.box(0.28, 0.035, 1.5, x, 0.38, 0, s.paint).box(0.04, 0.2, 1.3, x * 1.27, 0.2, -0.04, s.light).box(0.16, 0.1, 0.5, x, 0.41, -0.4, s.canvas);
    b.box(0.5, 0.03, 0.5, 0, 0.75, -0.2, s.dark).cyl(0.11, 0.12, 0.06, -0.18, 0.77, -0.2, s.team, { seg: 10 }).box(0.62, 0.03, 0.12, 0, 0.6, 0.32, s.team, { rx: 0.52 });
    // Foliage-net bundle and periscope.
    b.box(0.3, 0.1, 0.2, 0.18, 0.76, -0.36, 0x5f6b3a).box(0.08, 0.1, 0.06, 0.18, 0.77, 0, s.glass, { metal: 0.7 });
    g.sphere(0.17, 0, 0.48, 0.5, s.dark, { scale: [1.2, 0.9, 1] }).cyl(0.05, 0.065, 1.25, 0, 0.48, 1.1, s.gun, { axis: 'z', seg: 10, metal: 0.6 }).cyl(0.085, 0.085, 0.2, 0, 0.48, 1.74, s.gun, { axis: 'z', seg: 10, metal: 0.5 }).box(0.2, 0.04, 0.05, 0, 0.46, 1.74, s.dark);
    dress(b, s, 0.66, 1.4, 0.36, true);
    return { body: b.build(), barrel: g.build({ ground: 0.02 }), pivot: [0, 0, 0], muzzle: [0, 0.48, 1.9], exhaust: [0.3, 0.5, -0.95] };
  },

  heavy(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.62, w: 0.34, len: 2.0, h: 0.5, wheels: 6 });
    b.prism([[-1, 0.28], [0.75, 0.2], [1.05, 0.42], [0.62, 0.74], [-0.86, 0.74], [-1.06, 0.58]], 0.9, 0, 0, 0, s.paint);
    for (const x of [-0.63, 0.63]) b.box(0.38, 0.05, 1.86, x, 0.52, -0.02, s.paint).box(0.05, 0.26, 1.6, x * 1.29, 0.28, 0, s.light).box(0.24, 0.14, 0.5, x, 0.56, -0.5, s.dark).box(0.05, 0.2, 0.3, x * 1.31, 0.31, 0.3, s.team);
    b.box(0.6, 0.06, 0.4, 0, 0.73, -0.64, s.dark); for (let i = 0; i < 5; i++) b.box(0.54, 0.025, 0.035, 0, 0.785, -0.8 + i * 0.08, s.gun);
    for (const x of [-0.34, 0.34]) b.cyl(0.065, 0.065, 0.05, x, 0.52, 0.94, 0xfff0c0, { axis: 'z', glow: 0.8, seg: 8 }).cyl(0.07, 0.07, 0.4, x, 0.72, -1.02, s.gun, { rx: 0.2, seg: 8, metal: 0.4 });
    t.box(0.86, 0.34, 0.9, 0, 0, 0, s.light, { tx: 0.8, tz: 0.82, b: 0.06 }).box(0.62, 0.22, 0.32, 0, 0.06, -0.56, s.paint).cyl(0.15, 0.16, 0.1, -0.18, 0.33, -0.1, s.team, { seg: 12 }).cyl(0.12, 0.13, 0.05, 0.2, 0.33, -0.1, s.dark, { seg: 12 });
    t.box(0.9, 0.08, 0.14, 0, 0.1, 0.02, s.team, { b: 0.01 }).cyl(0.02, 0.02, 0.3, -0.18, 0.5, 0.02, s.gun, { axis: 'z', seg: 6 }).cyl(0.011, 0.016, 0.9, 0.3, 0.3, -0.36, s.gun, { seg: 5 });
    for (const x of [-0.5, 0.5]) for (let i = 0; i < 3; i++) t.cyl(0.035, 0.035, 0.14, x * 0.82, 0.16, 0.2 + i * 0.08, s.gun, { rx: 0.8, seg: 6 });
    g.box(0.44, 0.27, 0.2, 0, 0.03, 0.5, s.dark, { tx: 0.8 }).cyl(0.075, 0.095, 1.05, 0, 0.17, 1.08, s.gun, { axis: 'z', seg: 12, metal: 0.6 }).cyl(0.115, 0.115, 0.2, 0, 0.17, 1.62, s.gun, { axis: 'z', seg: 12, metal: 0.5 }).cyl(0.105, 0.105, 0.14, 0, 0.17, 1.0, s.dark, { axis: 'z', seg: 12 });
    dress(b, s, 0.84, 1.8, 0.5);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.74, 0.02], muzzle: [0, 0.17, 1.76], exhaust: [0.34, 1.05, -1.1] };
  },

  artillery(s) {
    const b = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.52, w: 0.26, len: 1.74, h: 0.4, wheels: 6 });
    b.box(0.76, 0.26, 1.6, 0, 0.22, 0, s.paint).box(0.7, 0.24, 0.5, 0, 0.46, 0.56, s.light, { tz: 0.7, sz: -0.06 }).box(0.5, 0.1, 0.05, 0, 0.54, 0.76, s.glass, { metal: 0.6, rx: -0.3 });
    for (const x of [-0.53, 0.53]) b.box(0.3, 0.04, 1.6, x, 0.42, 0, s.paint).box(0.06, 0.42, 0.6, x * 0.72, 0.46, -0.1, s.paint).box(0.14, 0.14, 0.4, x, 0.46, -0.5, s.canvas);
    for (let i = 0; i < 4; i++) b.cyl(0.05, 0.05, 0.26, -0.2 + i * 0.13, 0.48, -0.62, 0xb98a3a, { seg: 8, metal: 0.7 }).cyl(0.004, 0.05, 0.1, -0.2 + i * 0.13, 0.74, -0.62, s.team, { seg: 8 });
    b.box(0.9, 0.3, 0.06, 0, 0.1, -0.96, s.metal, { rx: 0.4, metal: 0.5 }).box(0.5, 0.03, 0.16, 0, 0.71, 0.54, s.team);
    // The howitzer sits raised; the whole assembly recoils.
    const e = -0.62, cy = 0.78;
    const along = (d) => [cy + Math.sin(-e) * d, -0.1 + Math.cos(e) * d];
    const tube = (r1, r2, len, d, c, o = {}) => { const [y, z] = along(d); g.cyl(r1, r2, len, 0, y, z, c, { axis: 'z', rx: e, seg: 12, metal: 0.55, ...o }); };
    tube(0.17, 0.17, 0.42, -0.05, s.dark); tube(0.085, 0.11, 1.5, 0.86, s.gun); tube(0.13, 0.13, 0.2, 1.62, s.gun); tube(0.13, 0.13, 0.1, 0.45, s.team, { metal: 0 });
    for (const x of [-0.12, 0.12]) { const [y, z] = along(0.4); g.cyl(0.035, 0.035, 0.8, x, y + 0.13, z, 0xc9c6bd, { axis: 'z', rx: e, seg: 7, metal: 0.9 }); }
    g.box(0.72, 0.4, 0.05, 0, 0.72, 0.2, s.light, { rx: -0.4 });
    dress(b, s, 0.68, 1.5, 0.4);
    const [my, mz] = along(1.75);
    return { body: b.build(), barrel: g.build({ ground: 0.02 }), pivot: [0, 0, 0], muzzle: [0, my, mz], exhaust: [0.4, 0.55, -1] };
  },

  tesla(s) {
    const b = new GeoKit(), t = new GeoKit();
    // No tracks: a hover skirt with a lit underside.
    b.box(1.24, 0.2, 1.56, 0, 0.22, 0, s.dark, { tx: 0.86, tz: 0.88, b: 0.08 }).box(1.12, 0.06, 1.44, 0, 0.14, 0, 0x7fd8ff, { glow: 1.1, b: 0.02 });
    b.prism([[-0.72, 0.42], [0.72, 0.42], [0.84, 0.48], [0.3, 0.7], [-0.6, 0.7]], 0.76, 0, 0, 0, s.paint);
    for (const x of [-0.5, 0.5]) b.cyl(0.17, 0.2, 0.18, x, 0.36, -0.52, s.metal, { seg: 12, metal: 0.7 }).cyl(0.12, 0.12, 0.03, x, 0.54, -0.52, 0x7fd8ff, { glow: 1.2, seg: 12 }).box(0.12, 0.05, 0.9, x, 0.42, 0.22, s.team).box(0.04, 0.03, 0.6, x * 0.82, 0.66, 0, 0x7fd8ff, { glow: 1 });
    t.cyl(0.24, 0.32, 0.16, 0, 0, 0, s.light, { seg: 10 }).cyl(0.07, 0.1, 0.62, 0, 0.14, 0, s.gun, { seg: 10, metal: 0.7 });
    for (let i = 0; i < 4; i++) t.torus(0.2 - i * 0.025, 0.035, 0, 0.26 + i * 0.12, 0, 0xc77b3a, { metal: 1, seg: 18 });
    t.sphere(0.17, 0, 0.84, 0, 0xbfeeff, { glow: 1.6 }).torus(0.24, 0.018, 0, 0.84, 0, s.metal, { metal: 1 });
    for (const x of [-0.16, 0.16]) t.box(0.06, 0.06, 0.5, x, 0.06, 0.36, s.team).cyl(0.02, 0.035, 0.24, x, 0.1, 0.68, 0xc77b3a, { axis: 'z', seg: 7, metal: 1 });
    return { body: b.build({ ground: 0.2 }), turret: t.build({ ground: 0.05 }), pivot: [0, 0.7, -0.08], muzzle: [0, 0.84, 0], exhaust: null };
  },

  titan(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    // Four track units under one hull.
    for (const z of [-0.78, 0.78]) b.tracks({ x: 0.86, w: 0.44, len: 1.42, h: 0.6, z, wheels: 4 });
    b.prism([[-1.5, 0.4], [1.2, 0.34], [1.6, 0.62], [1.1, 0.98], [-1.3, 0.98], [-1.56, 0.74]], 1.36, 0, 0, 0, s.paint);
    for (const x of [-0.88, 0.88]) {
      b.box(0.5, 0.07, 2.9, x, 0.62, 0, s.paint).box(0.07, 0.34, 1.2, x * 1.27, 0.32, 0.78, s.light).box(0.07, 0.34, 1.2, x * 1.27, 0.32, -0.78, s.light).box(0.08, 0.26, 0.4, x * 1.28, 0.36, 0, s.team);
      // Sponson guns.
      b.cyl(0.2, 0.22, 0.22, x * 0.98, 0.68, 0.72, s.light, { seg: 10 }).cyl(0.035, 0.04, 0.5, x * 0.98, 0.79, 1.08, s.gun, { axis: 'z', seg: 7, metal: 0.6 }).cyl(0.18, 0.2, 0.18, x * 0.98, 0.68, -0.9, s.dark, { seg: 10 });
      b.cyl(0.09, 0.11, 0.6, x * 0.45, 0.96, -1.22, s.gun, { rx: -0.12, seg: 9, metal: 0.5 }).cyl(0.07, 0.07, 0.05, x * 0.6, 0.74, 1.42, 0xfff0c0, { axis: 'z', glow: 1, seg: 8 });
    }
    b.box(1, 0.08, 0.6, 0, 0.97, -0.9, s.dark); for (let i = 0; i < 6; i++) b.box(0.9, 0.03, 0.045, 0, 1.045, -1.14 + i * 0.095, i % 2 ? s.gun : s.glow, { glow: i % 2 ? 0 : 0.7 });
    b.box(1.1, 0.04, 0.2, 0, 0.8, 1.32, s.team, { rx: 0.63 });
    t.box(1.36, 0.46, 1.36, 0, 0, 0, s.light, { tx: 0.78, tz: 0.8, b: 0.08 }).box(0.94, 0.3, 0.44, 0, 0.08, -0.84, s.paint).box(1.4, 0.1, 0.2, 0, 0.12, 0, s.team, { b: 0.015 });
    t.box(0.5, 0.26, 0.42, -0.2, 0.45, -0.2, s.paint, { tx: 0.86, tz: 0.86 }).box(0.44, 0.09, 0.38, -0.2, 0.55, -0.16, s.glow, { glow: 0.9 }).cyl(0.17, 0.18, 0.1, 0.3, 0.45, -0.16, s.team, { seg: 12 });
    t.cyl(0.013, 0.02, 1.1, 0.4, 0.4, -0.5, s.gun, { seg: 5 }).cyl(0.013, 0.02, 0.8, -0.46, 0.4, -0.5, s.gun, { seg: 5 }).torus(0.13, 0.02, 0.3, 0.68, -0.16, s.metal, { upright: true, metal: 1 });
    for (const x of [-0.28, 0.28]) g.box(0.34, 0.3, 0.26, x, 0.06, 0.74, s.dark).cyl(0.085, 0.11, 1.35, x, 0.22, 1.48, s.gun, { axis: 'z', seg: 12, metal: 0.6 }).cyl(0.13, 0.13, 0.26, x, 0.22, 2.16, s.gun, { axis: 'z', seg: 12, metal: 0.5 }).cyl(0.125, 0.125, 0.2, x, 0.22, 1.2, s.dark, { axis: 'z', seg: 12 }).torus(0.12, 0.02, x, 0.22, 1.9, s.glow, { upright: true, glow: 1.2 });
    return { body: b.build({ ground: 0.5 }), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.98, 0.05], muzzle: [0, 0.22, 2.32], barrelGap: 0.28, exhaust: [0.4, 1.6, -1.3] };
  },

  hornet(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit(), fans = [[-0.66, 0.4, 0.52], [0.66, 0.4, 0.52], [-0.66, 0.4, -0.56], [0.66, 0.4, -0.56]];
    // Still a tank: it keeps its tracks and simply carries them along.
    b.tracks({ x: 0.27, w: 0.13, len: 1.02, h: 0.24, wheels: 4 });
    b.prism([[-0.68, 0.2], [0.5, 0.14], [0.78, 0.27], [0.3, 0.48], [-0.5, 0.48], [-0.74, 0.38]], 0.46, 0, 0, 0, s.paint);
    b.box(0.3, 0.03, 0.14, 0, 0.36, 0.52, s.team, { rx: 0.42 }).box(0.3, 0.07, 0.26, 0, 0.47, -0.36, s.dark);
    for (const [x, y, z] of fans) duct(b, s, x, y, z, 0.3);
    for (const d of [-1, 1]) b.box(0.03, 0.26, 0.3, d * 0.2, 0.44, -0.62, s.team, { rx: -0.25, b: 0.01 }).cyl(0.045, 0.045, 0.04, d * 0.15, 0.27, 0.7, 0xfff0c0, { axis: 'z', glow: 0.8, seg: 8 });
    t.cyl(0.17, 0.22, 0.16, 0, 0, 0, s.light, { seg: 9 }).cyl(0.09, 0.1, 0.05, 0, 0.16, -0.04, s.team, { seg: 9 });
    g.box(0.14, 0.11, 0.12, 0, 0.03, 0.2, s.dark).cyl(0.032, 0.04, 0.5, 0, 0.085, 0.48, s.gun, { axis: 'z', seg: 8, metal: 0.6 }).cyl(0.05, 0.05, 0.09, 0, 0.085, 0.72, s.gun, { axis: 'z', seg: 8, metal: 0.5 });
    if (s.age >= 4) for (const d of [-1, 1]) b.box(0.03, 0.03, 0.8, d * 0.24, 0.45, -0.08, s.glow, { glow: 1.2, b: 0.004 });
    return { body: b.build({ ground: 0.15 }), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), rotor: rotor(s, 0.26), rotors: fans, pivot: [0, 0.47, 0], muzzle: [0, 0.085, 0.78], exhaust: [0, 0.45, -0.76] };
  },

  skybreaker(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit(), fans = [[-1.12, 0.62, 0.84], [1.12, 0.62, 0.84], [-1.12, 0.62, -0.86], [1.12, 0.62, -0.86]];
    b.tracks({ x: 0.5, w: 0.24, len: 1.8, h: 0.38, wheels: 5 });
    b.prism([[-1.15, 0.34], [0.85, 0.22], [1.25, 0.46], [0.6, 0.8], [-0.95, 0.8], [-1.25, 0.62]], 0.86, 0, 0, 0, s.paint);
    for (const [x, y, z] of fans) duct(b, s, x, y, z, 0.5);
    for (const d of [-1, 1]) {
      // Bomb racks under the spars, tail fins and engine nacelles.
      for (const z of [-0.22, 0, 0.22]) b.cyl(0.07, 0.07, 0.34, d * 0.72, 0.34, z, s.dark, { axis: 'z', seg: 8, metal: 0.4 }).sphere(0.07, d * 0.72, 0.34, z + 0.17, s.team, { seg: 8, seg2: 6 });
      b.box(0.36, 0.07, 0.9, d * 0.62, 0.44, 0, s.light).box(0.05, 0.5, 0.5, d * 0.36, 0.72, -1.05, s.team, { rx: -0.3, b: 0.015 }).cyl(0.13, 0.1, 0.62, d * 0.2, 0.86, -0.86, s.gun, { axis: 'z', seg: 10, metal: 0.5 }).sphere(0.08, d * 0.2, 0.86, -1.17, 0xff8a2a, { glow: 1.8, seg: 8, seg2: 6 });
      b.cyl(0.06, 0.06, 0.05, d * 0.28, 0.5, 1.14, 0xfff0c0, { axis: 'z', glow: 0.9, seg: 8 });
    }
    b.box(0.6, 0.04, 0.2, 0, 0.66, 0.86, s.team, { rx: 0.48 });
    t.box(0.7, 0.28, 0.74, 0, 0, 0, s.light, { tx: 0.78, tz: 0.8, b: 0.05 }).box(0.72, 0.07, 0.12, 0, 0.08, 0, s.team, { b: 0.01 }).cyl(0.13, 0.14, 0.08, -0.12, 0.28, -0.08, s.team, { seg: 11 }).box(0.16, 0.07, 0.18, 0.14, 0.28, 0.02, s.glass, { metal: 0.6 });
    for (const x of [-0.17, 0.17]) g.box(0.2, 0.17, 0.16, x, 0.04, 0.4, s.dark).cyl(0.055, 0.07, 0.66, x, 0.125, 0.76, s.gun, { axis: 'z', seg: 10, metal: 0.6 }).cyl(0.085, 0.085, 0.15, x, 0.125, 1.08, s.gun, { axis: 'z', seg: 10, metal: 0.5 });
    if (s.age >= 4) for (const d of [-1, 1]) b.box(0.03, 0.03, 1.4, d * 0.45, 0.72, -0.1, s.glow, { glow: 1.2, b: 0.004 });
    return resize({ body: b.build({ ground: 0.2 }), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), rotor: rotor(s, 0.45), rotors: fans, pivot: [0, 0.8, 0.12], muzzle: [0, 0.125, 1.18], barrelGap: 0.17, exhaust: [0, 0.9, -1.25] }, 0.8);
  },
};

/** The same model at another size, with everything that is attached to it. */
function resize(m, k) {
  for (const g of [m.body, m.turret, m.barrel, m.rotor]) g.scale(k, k, k);
  const at = (p) => p.map((v) => v * k);
  return { ...m, rotors: m.rotors.map(at), pivot: at(m.pivot), muzzle: at(m.muzzle), exhaust: at(m.exhaust), barrelGap: m.barrelGap * k };
}
/** A ducted fan housing on a spar that reaches back to the hull. */
function duct(b, s, x, y, z, r) {
  b.cyl(r + 0.04, r + 0.02, 0.15, x, y - 0.09, z, s.light, { seg: 18, open: true }).torus(r + 0.03, 0.035, x, y + 0.06, z, s.team, { seg: 20 }).torus(r + 0.02, 0.025, x, y - 0.09, z, s.dark, { seg: 20 });
  b.box(Math.abs(x) - r, 0.07, 0.11, (x / 2) * 0.85, y - 0.05, z * 0.92, s.metal, { metal: 0.5 }).box(r * 2, 0.025, 0.04, x, y - 0.07, z, s.dark);
}
/** Blades for one fan, centred on its hub. */
function rotor(s, r) {
  const k = new GeoKit(); k.cyl(r * 0.16, r * 0.2, 0.07, 0, -0.03, 0, s.dark, { seg: 8 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094; k.box(r * 0.84, 0.014, r * 0.24, Math.cos(a) * r * 0.52, 0, -Math.sin(a) * r * 0.52, s.gun, { ry: a, rx: 0.25, b: 0.003, metal: 0.4 }); }
  return k.build({ ground: 0.001 });
}

/** Extras bolted on as the ages go by: skirts, reactive bricks, then light strips. */
function dress(b, s, x, len, y, low = false) {
  if (s.age >= 2 && !low) for (const d of [-1, 1]) b.box(0.035, 0.17, len * 0.3, d * x, y - 0.12, -len * 0.18, s.light).box(0.035, 0.17, len * 0.3, d * x, y - 0.12, len * 0.16, s.light);
  if (s.age >= 3) for (const d of [-1, 1]) for (let i = 0; i < 4; i++) b.box(0.05, 0.1, 0.13, d * (x + 0.02), y + 0.03, -len * 0.3 + i * 0.17, s.canvas, { b: 0.012 });
  if (s.age >= 4) for (const d of [-1, 1]) b.box(0.03, 0.03, len * 0.8, d * (x - 0.02), y + 0.05, 0, s.glow, { glow: 1.2, b: 0.004 });
}

const ALL = { ...MODELS, ...BIKES }, cache = new Map();
export function tankModel(type, color, age) {
  const key = `${type}/${color}/${age}`;
  if (!cache.has(key)) cache.set(key, ALL[type](tankStyle(color, age)));
  return cache.get(key);
}
