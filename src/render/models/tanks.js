import { GeoKit } from '../GeoKit.js';
import { tankStyle } from '../palette.js';
import { BIKES } from './bikes.js';
import { antenna, basket, cable, cupola, grab, grille, gun, hatch, hook, jerry, ladder, lamp, links, mg, muffler, pipe, railing, roll, smokers, tools } from './fittings.js';

/**
 * Procedural tank models, all facing +z. Each returns merged geometries:
 *   body   - moves with the hull          turret - yaws with the gun (optional)
 *   barrel - yaws and recoils (optional)  pivot  - turret ring position
 *   muzzle - gun tip relative to pivot    exhaust - where smoke leaves
 * Flying tanks add a spinning `rotor` drawn at each of the `rotors` positions.
 */
const MODELS = {
  dozer(s) {
    const b = new GeoKit(), Y = 0xc9941f;
    b.tracks({ x: 0.4, w: 0.22, len: 1.2, h: 0.36, wheels: 4, rim: Y });
    b.box(0.6, 0.24, 1.02, 0, 0.2, 0, s.dark).prism([[0, 0.42], [0.46, 0.42], [0.46, 0.6], [0.4, 0.64], [0, 0.66]], 0.5, 0, 0, 0, Y);
    grille(b, s, 0, 0.655, 0.2, 0.3, 0.24, 5); for (const d of [-1, 1]) b.box(0.012, 0.13, 0.3, d * 0.265, 0.46, 0.24, s.dark, { b: 0.004 });
    // Cab: four posts, glass between them and a roof in the side's colour.
    b.box(0.5, 0.16, 0.36, 0, 0.42, -0.13, Y).box(0.42, 0.22, 0.3, 0, 0.57, -0.13, s.glass, { metal: 0.7, tx: 0.96 }).box(0.56, 0.045, 0.46, 0, 0.8, -0.13, s.team, { b: 0.015 });
    for (const x of [-0.22, 0.22]) for (const z of [-0.29, 0.03]) b.rod([x, 0.56, z], [x, 0.81, z], 0.02, Y);
    b.box(0.66, 0.05, 0.44, 0, 0.42, -0.5, s.dark).box(0.05, 0.22, 0.44, -0.33, 0.44, -0.5, Y).box(0.05, 0.22, 0.44, 0.33, 0.44, -0.5, Y).box(0.66, 0.22, 0.05, 0, 0.44, -0.72, Y);
    b.fine((k) => { for (const d of [-1, 1]) for (let i = 0; i < 3; i++) k.box(0.02, 0.2, 0.03, d * 0.36, 0.45, -0.66 + i * 0.16, Y, { b: 0.004 }); k.torus(0.05, 0.012, -0.12, 0.66, 0.02, s.gun, { seg: 12, seg2: 5, rx: 0.5 }); });
    b.cyl(0.032, 0.036, 0.3, 0.17, 0.64, 0.32, s.gun, { seg: 10, metal: 0.5 }).cyl(0.045, 0.045, 0.14, 0.17, 0.69, 0.32, 0x6b4630, { seg: 10, metal: 0.3 });
    // Blade with a curved face, its push arms and hydraulic rams.
    for (let i = 0; i < 4; i++) { const a = -0.75 + i * 0.42; b.box(1.14, 0.13, 0.045, 0, 0.05 + i * 0.105, 0.86 - Math.cos(a) * 0.06, i === 3 ? s.team : s.metal, { rx: -a * 0.7, metal: i === 3 ? 0 : 0.7, b: 0.01 }); }
    b.box(1.16, 0.05, 0.1, 0, 0.03, 0.89, 0xb8b4a8, { metal: 0.8 }); for (const d of [-1, 1]) b.box(0.03, 0.42, 0.14, d * 0.575, 0.05, 0.84, s.metal, { metal: 0.6 });
    for (const x of [-0.42, 0.42]) { b.box(0.07, 0.09, 0.62, x, 0.2, 0.52, Y); b.rod([x * 0.62, 0.5, 0.4], [x * 0.7, 0.42, 0.64], 0.035, s.dark).rod([x * 0.7, 0.42, 0.64], [x * 0.78, 0.34, 0.82], 0.02, 0xc9c6bd, { metal: 0.9 }); lamp(b, s, x * 0.45, 0.6, 0.45, 0.035); }
    b.fine((k) => { for (let i = 0; i < 8; i++) k.box(0.07, 0.1, 0.01, -0.5 + i * 0.143, 0.38, 0.872, i % 2 ? s.dark : Y, { rx: -0.3, b: 0.002 }); });
    b.cyl(0.03, 0.035, 0.03, 0.2, 0.845, -0.2, s.dark, { seg: 8 }).sphere(0.036, 0.2, 0.89, -0.2, 0xff9a2a, { glow: 1.2, seg: 10, seg2: 6 }); jerry(b, -0.36, 0.42, 0.02, 1.571);
    if (s.age >= 3) antenna(b, s, -0.2, 0.84, -0.28, 0.45);
    const logs = new GeoKit(), ore = new GeoKit();
    for (const [x, y, r] of [[-0.18, 0.55, 0], [0, 0.55, 0.1], [0.18, 0.55, -0.06], [-0.09, 0.69, 0.04], [0.1, 0.69, -0.04]]) logs.cyl(0.085, 0.09, 0.56, x, y, -0.5, 0x7a5230, { axis: 'z', ry: r, seg: 11 }).cyl(0.07, 0.07, 0.58, x, y, -0.5, 0xc89a62, { axis: 'z', ry: r, seg: 11 });
    [[-0.17, 0.5, -0.58, 0.16], [0.13, 0.5, -0.6, 0.17], [-0.02, 0.52, -0.42, 0.17], [0.18, 0.5, -0.38, 0.13], [0, 0.66, -0.52, 0.13], [-0.2, 0.55, -0.38, 0.12]].forEach(([x, y, z, r], i) => ore.sphere(r, x, y, z, i % 2 ? 0x9a6a4a : 0x6f7680, { seg: 7, seg2: 5, metal: 0.5, flat: true, ry: i }));
    return { body: b.build(), timber: logs.build(), steel: ore.build(), pivot: [0, 0, 0], muzzle: [0, 0.4, 0.8], exhaust: [0.17, 0.95, 0.32] };
  },

  scout(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.36, w: 0.17, len: 1.12, h: 0.3, wheels: 5, rim: s.dark });
    b.prism([[-0.55, 0.2], [0.42, 0.16], [0.6, 0.3], [0.2, 0.47], [-0.5, 0.45]], 0.5, 0, 0, 0, s.paint);
    fenders(b, s, 0.37, 0.2, 0.33, 1, 0.03);
    for (const d of [-1, 1]) { b.box(0.1, 0.02, 0.4, d * 0.37, 0.355, 0.2, s.team); lamp(b, s, d * 0.2, 0.37, 0.5, 0.036); hook(b, s, d * 0.16, 0.24, 0.6); }
    grille(b, s, 0, 0.455, -0.37, 0.3, 0.22, 5); hatch(b, s, 0.1, 0.42, 0.24, 0.07); muffler(b, s, 0.36, 0.4, -0.4, 0.22); tools(b, s, -0.4, 0.37, -0.2, 0.3); cable(b, [[-0.2, 0.47, -0.2], [-0.23, 0.44, 0.1], [-0.2, 0.36, 0.42]]);
    t.lathe([[0.215, 0], [0.225, 0.04], [0.205, 0.09], [0.145, 0.16], [0, 0.17]], 0, 0, 0, s.light, { seg: 22, scale: [1, 1, 1.12] }); cupola(t, s, -0.04, 0.165, -0.05, 0.085);
    roll(t, 0, 0.07, -0.26, 0.28, 0.045); antenna(t, s, -0.13, 0.12, -0.17, 0.5); smokers(t, s, 0.18, 0.09, 0.08, 1); smokers(t, s, -0.18, 0.09, 0.08, -1);
    g.sphere(0.09, 0, 0.09, 0.2, s.dark, { scale: [1.15, 0.75, 0.9], seg: 16 }); for (const x of [-0.035, 0.035]) gun(g, s, { x, y: 0.09, z0: 0.22, z1: 0.63, r: 0.018, evac: 0, brake: false }).cyl(0.026, 0.026, 0.06, x, 0.09, 0.61, s.gun, { axis: 'z', seg: 10, metal: 0.5 });
    dress(b, s, 0.47, 0.98, 0.3);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.46, -0.06], muzzle: [0, 0.09, 0.66], exhaust: [0.36, 0.52, -0.6] };
  },

  battle(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.47, w: 0.24, len: 1.56, h: 0.4, wheels: 6, rim: s.dark });
    b.prism([[-0.78, 0.26], [0.55, 0.18], [0.8, 0.34], [0.36, 0.6], [-0.66, 0.6], [-0.84, 0.46]], 0.68, 0, 0, 0, s.paint);
    fenders(b, s, 0.48, 0.28, 0.43, 1.42, 0.035);
    grille(b, s, 0, 0.6, -0.47, 0.44, 0.3, 7); b.box(0.5, 0.03, 0.12, 0, 0.46, 0.58, s.team, { rx: 0.53 }); hatch(b, s, -0.2, 0.595, 0.3, 0.08); links(b, 0.12, 0.42, 0.7, 4, { rx: 0.55 });
    for (const d of [-1, 1]) { lamp(b, s, d * 0.28, 0.5, 0.62, 0.042); hook(b, s, d * 0.24, 0.29, 0.78); muffler(b, s, d * 0.24, 0.52, -0.92, 0.18); }
    b.box(0.17, 0.12, 0.34, 0.49, 0.46, -0.44, s.paint, { b: 0.02 }); roll(b, -0.49, 0.52, -0.42, 0.36, 0.055, 'z'); tools(b, s, 0.46, 0.475, 0.1); jerry(b, -0.46, 0.46, 0.02, 1.571); jerry(b, -0.52, 0.46, 0.02, 1.571); cable(b, [[-0.36, 0.5, -0.6], [-0.3, 0.63, -0.2], [-0.33, 0.62, 0.24], [-0.3, 0.45, 0.62]]);
    // Cast turret: one smooth shell, flatter in front, with a basket behind.
    t.lathe([[0.35, 0], [0.385, 0.04], [0.375, 0.1], [0.27, 0.215], [0.24, 0.225], [0, 0.23]], 0, 0, 0, s.light, { seg: 28, scale: [1, 1, 1.12] }); t.box(0.62, 0.035, 0.1, 0, 0.09, -0.16, s.team, { b: 0.01 });
    cupola(t, s, -0.13, 0.22, -0.07, 0.115); hatch(t, s, 0.14, 0.215, -0.04, 0.075); mg(t, s, -0.13, 0.3, 0.02, 0.15); basket(t, s, 0, 0.04, -0.46, 0.46, 0.15, 0.15); antenna(t, s, 0.24, 0.16, -0.28, 0.66);
    smokers(t, s, 0.32, 0.13, 0.17, 1); smokers(t, s, -0.32, 0.13, 0.17, -1); grab(t, s, [0.33, 0.12, -0.12], [0.36, 0.12, 0.05], [0.03, 0.02, 0]);
    g.sphere(0.16, 0, 0.115, 0.36, s.dark, { scale: [1.05, 0.72, 0.75], seg: 18 }); gun(g, s, { y: 0.12, z0: 0.42, z1: 1.26, r: 0.05 });
    dress(b, s, 0.62, 1.4, 0.4);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.6, 0], muzzle: [0, 0.12, 1.28], exhaust: [0.24, 0.68, -1.1] };
  },

  flame(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit(), red = 0x9c3a1d;
    b.tracks({ x: 0.47, w: 0.25, len: 1.5, h: 0.42, wheels: 5, rim: s.dark });
    b.prism([[-0.76, 0.24], [0.6, 0.18], [0.76, 0.36], [0.5, 0.56], [-0.76, 0.56]], 0.66, 0, 0, 0, s.paint); fenders(b, s, 0.48, 0.29, 0.45, 1.36, 0.035);
    // Pressurised fuel: painted as a warning, and it looks like one.
    for (const x of [-0.2, 0.2]) { b.cyl(0.175, 0.175, 0.5, x, 0.75, -0.46, red, { axis: 'z', seg: 20, metal: 0.35 }); for (const d of [-1, 1]) b.sphere(0.175, x, 0.75, -0.46 + d * 0.25, red, { metal: 0.35, seg: 18, scale: [1, 1, 0.55] }); for (const z of [-0.32, -0.6]) b.torus(0.18, 0.014, x, 0.75, z, s.gun, { upright: true, seg: 22 }); b.box(0.3, 0.06, 0.05, x, 0.55, -0.32, s.dark).box(0.3, 0.06, 0.05, x, 0.55, -0.6, s.dark); }
    b.fine((k) => { for (const x of [-0.2, 0.2]) k.cyl(0.03, 0.03, 0.04, x, 0.92, -0.4, s.metal, { seg: 9, metal: 0.8 }).torus(0.035, 0.008, x, 0.975, -0.4, 0xc03a20, { seg: 12, seg2: 5 }).cyl(0.022, 0.022, 0.012, x + 0.06, 0.92, -0.48, 0xe8e2d0, { seg: 9 }); });
    pipe(b, [[-0.2, 0.96, -0.4], [0, 0.98, -0.34], [0.2, 0.96, -0.4]], 0.016, s.metal); pipe(b, [[0, 0.98, -0.34], [0, 0.8, -0.12], [0, 0.6, 0.0]], 0.02, s.metal);
    b.box(0.62, 0.03, 0.14, 0, 0.47, 0.6, s.team, { rx: 0.65 }); for (let i = 0; i < 5; i++) b.box(0.09, 0.1, 0.02, -0.28 + i * 0.14, 0.3, 0.74, i % 2 ? s.dark : 0xc9941f, { b: 0.004 });
    for (const d of [-1, 1]) { lamp(b, s, d * 0.27, 0.56, 0.56, 0.04); hook(b, s, d * 0.24, 0.27, 0.76); } tools(b, s, 0.46, 0.49, 0.1); jerry(b, -0.48, 0.48, 0.1, 1.571, red); jerry(b, -0.48, 0.48, -0.04, 1.571, red); cable(b, [[0.36, 0.52, -0.3], [0.3, 0.59, 0.1], [0.3, 0.52, 0.52]]);
    t.lathe([[0.31, 0], [0.33, 0.04], [0.3, 0.12], [0.215, 0.2], [0, 0.21]], 0, 0, 0, s.light, { seg: 24 }); cupola(t, s, 0, 0.2, -0.05, 0.105); smokers(t, s, -0.27, 0.12, 0.12, -1); pipe(t, [[0.16, 0.1, -0.3], [0.25, 0.14, -0.08], [0.17, 0.13, 0.2]], 0.024, s.rust);
    g.sphere(0.13, 0, 0.11, 0.3, s.dark, { scale: [1, 0.8, 0.9], seg: 16 }).cyl(0.045, 0.055, 0.36, 0, 0.11, 0.52, s.gun, { axis: 'z', seg: 14, metal: 0.6 }).lathe([[0.05, 0], [0.095, 0.05], [0.1, 0.15], [0.085, 0.16], [0.07, 0.06]], 0, 0.11, 0.68, s.gun, { rx: Math.PI / 2, seg: 16, metal: 0.4 }).sphere(0.045, 0, 0.11, 0.79, 0xff8a2a, { glow: 2.2, seg: 8, seg2: 6 });
    g.fine((k) => { for (let i = 0; i < 4; i++) k.cyl(0.065, 0.065, 0.014, 0, 0.11, 0.42 + i * 0.06, s.gun, { axis: 'z', seg: 14, metal: 0.5 }); k.rod([0, 0.17, 0.5], [0, 0.19, 0.8], 0.01, 0xb98a3a, { metal: 0.8 }); });
    dress(b, s, 0.62, 1.36, 0.42);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.56, 0.2], muzzle: [0, 0.11, 0.9], exhaust: [0.4, 0.5, -0.9] };
  },

  /** Four light guns in an open mount that point at the sky, and a radar dish to find something there. */
  flaktank(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit(), brass = 0xb08a42;
    b.tracks({ x: 0.47, w: 0.23, len: 1.54, h: 0.38, wheels: 6, rim: s.dark });
    b.prism([[-0.8, 0.24], [0.56, 0.17], [0.8, 0.32], [0.46, 0.54], [-0.8, 0.54]], 0.68, 0, 0, 0, s.paint); fenders(b, s, 0.48, 0.27, 0.41, 1.42, 0.035);
    b.box(0.5, 0.03, 0.12, 0, 0.42, 0.62, s.team, { rx: 0.58 }); hatch(b, s, -0.18, 0.54, 0.38, 0.075); grille(b, s, 0, 0.54, -0.62, 0.46, 0.2, 6);
    for (const d of [-1, 1]) { lamp(b, s, d * 0.27, 0.46, 0.64, 0.04); hook(b, s, d * 0.24, 0.27, 0.78); muffler(b, s, d * 0.24, 0.46, -0.9, 0.17); b.box(0.17, 0.13, 0.4, d * 0.49, 0.43, -0.4, s.canvas, { b: 0.02 }); } tools(b, s, 0.46, 0.45, 0.16); jerry(b, -0.47, 0.44, 0.08, 1.571); cable(b, [[-0.36, 0.48, -0.55], [-0.31, 0.57, -0.1], [-0.31, 0.5, 0.52]]);
    // Low walls, open on top so that the crew sees the sky.
    t.cyl(0.36, 0.4, 0.07, 0, 0, 0, s.dark, { seg: 24 }).box(0.6, 0.05, 0.66, 0, 0.06, -0.06, s.paint, { b: 0.015 }).box(0.6, 0.24, 0.04, 0, 0.08, -0.4, s.light, { rx: -0.12, b: 0.012 });
    for (const d of [-1, 1]) { t.box(0.045, 0.3, 0.62, d * 0.35, 0.07, -0.06, s.light, { rz: d * 0.1, b: 0.012 }).box(0.05, 0.06, 0.5, d * 0.375, 0.26, -0.06, s.team, { rz: d * 0.1, b: 0.01 }).box(0.17, 0.24, 0.035, d * 0.25, 0.08, 0.27, s.light, { rx: -0.2, b: 0.01 }); t.sphere(0.07, d * 0.13, 0.33, -0.24, s.dark, { seg: 12, seg2: 8 }).box(0.13, 0.16, 0.1, d * 0.13, 0.13, -0.25, s.canvas, { b: 0.03 }); }
    t.rod([0, 0.28, -0.42], [0, 0.6, -0.44], 0.022, s.gun).lathe([[0, 0], [0.09, 0.015], [0.16, 0.055], [0.17, 0.06], [0.09, 0.03], [0, 0.015]], 0, 0.62, -0.42, s.metal, { rx: 1.05, seg: 20, metal: 0.5 }).rod([0, 0.62, -0.42], [0, 0.69, -0.3], 0.01, s.gun); antenna(t, s, 0.3, 0.3, -0.36, 0.6);
    // The guns sit raised, two above two.
    const e = -0.6, at = (d) => [0.24 + Math.sin(-e) * d, 0.08 + Math.cos(e) * d]; g.box(0.4, 0.2, 0.28, 0, 0.14, 0.06, s.dark, { rx: e, b: 0.03 });
    for (const x of [-0.15, 0.15]) { g.cyl(0.09, 0.09, 0.08, x * 1.75, 0.27, 0.06, brass, { axis: 'x', seg: 14, metal: 0.8 }); for (const up of [0, 0.09]) { const [y, z] = at(0.42), [ty, tz] = at(0.88); g.cyl(0.022, 0.032, 0.86, x, y + up, z - up * 0.7, s.gun, { axis: 'z', rx: e, seg: 10, metal: 0.6 }).cyl(0.042, 0.032, 0.1, x, ty + up, tz - up * 0.7, s.gun, { axis: 'z', rx: e, seg: 10, metal: 0.5 }); } }
    dress(b, s, 0.62, 1.38, 0.39);
    const [my, mz] = at(0.96);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.54, -0.06], muzzle: [0, my + 0.04, mz], barrelGap: 0.15, exhaust: [0.24, 0.62, -1.06] };
  },

  hunter(s) {
    const b = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.5, w: 0.24, len: 1.62, h: 0.36, wheels: 7, rim: s.dark });
    b.prism([[-0.84, 0.22], [0.6, 0.16], [0.88, 0.3], [0.1, 0.74], [-0.5, 0.74], [-0.86, 0.48]], 0.72, 0, 0, 0, s.paint); fenders(b, s, 0.5, 0.28, 0.38, 1.54, 0.03);
    for (const d of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(0.025, 0.19, 0.34, d * 0.64, 0.19, -0.56 + i * 0.355, s.light, { b: 0.008 }); lamp(b, s, d * 0.3, 0.42, 0.72, 0.04); hook(b, s, d * 0.26, 0.24, 0.86); }
    roll(b, 0.5, 0.45, -0.42, 0.5, 0.055, 'z'); roll(b, -0.5, 0.45, -0.42, 0.5, 0.055, 'z', 0x5f6b3a); tools(b, s, 0.48, 0.42, 0.2); jerry(b, -0.5, 0.4, 0.05, 1.571);
    b.box(0.46, 0.022, 0.46, 0, 0.75, -0.2, s.dark); cupola(b, s, -0.17, 0.765, -0.17, 0.105); hatch(b, s, 0.16, 0.765, -0.02, 0.075); mg(b, s, 0.16, 0.785, -0.08, 0.3); b.box(0.62, 0.03, 0.12, 0, 0.6, 0.32, s.team, { rx: 0.52 });
    // Camouflage net, periscope, and an engine deck behind the fighting compartment.
    roll(b, 0.1, 0.8, -0.42, 0.4, 0.06, 'x', 0x5f6b3a); b.box(0.07, 0.09, 0.05, 0.02, 0.77, 0.04, s.glass, { metal: 0.7 }); grille(b, s, 0, 0.62, -0.69, 0.5, 0.2, 5); muffler(b, s, 0.28, 0.4, -0.94, 0.16); muffler(b, s, -0.28, 0.4, -0.94, 0.16); links(b, 0, 0.32, -0.88, 5, { rx: 1.3 }); links(b, -0.18, 0.4, 0.71, 3, { rx: 0.55 });
    cable(b, [[-0.37, 0.52, -0.5], [-0.385, 0.5, 0], [-0.36, 0.4, 0.5]]); antenna(b, s, -0.28, 0.75, -0.46, 0.6);
    g.sphere(0.19, 0, 0.48, 0.48, s.dark, { scale: [1.2, 0.85, 1], seg: 20 }).cyl(0.11, 0.15, 0.16, 0, 0.48, 0.64, s.dark, { axis: 'z', seg: 18 }); gun(g, s, { y: 0.48, z0: 0.6, z1: 1.86, r: 0.06, evac: 0 });
    dress(b, s, 0.66, 1.4, 0.36, true);
    return { body: b.build(), barrel: g.build({ ground: 0.02 }), pivot: [0, 0, 0], muzzle: [0, 0.48, 1.9], exhaust: [0.28, 0.55, -1.08] };
  },

  heavy(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.62, w: 0.34, len: 2.0, h: 0.5, wheels: 7, rim: s.dark });
    b.prism([[-1, 0.28], [0.75, 0.2], [1.05, 0.42], [0.62, 0.74], [-0.86, 0.74], [-1.06, 0.58]], 0.9, 0, 0, 0, s.paint); fenders(b, s, 0.63, 0.38, 0.53, 1.86, 0.045);
    for (const d of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(0.035, 0.25, 0.4, d * 0.82, 0.29, -0.62 + i * 0.415, i === 2 ? s.team : s.light, { b: 0.012 }); lamp(b, s, d * 0.36, 0.62, 0.86, 0.055); hook(b, s, d * 0.32, 0.36, 1.03); muffler(b, s, d * 0.34, 0.64, -1.14, 0.22); b.box(0.24, 0.13, 0.44, d * 0.63, 0.57, -0.52, s.paint, { b: 0.025 }); }
    grille(b, s, 0, 0.74, -0.62, 0.62, 0.4, 8); hatch(b, s, -0.24, 0.735, 0.46, 0.1); hatch(b, s, 0.24, 0.735, 0.46, 0.1); tools(b, s, 0.6, 0.585, 0.15, 0.5); roll(b, -0.63, 0.64, 0.12, 0.5, 0.065, 'z'); links(b, 0, 0.56, 0.9, 6, { rx: 0.62 }); cable(b, [[0.47, 0.66, -0.8], [0.44, 0.76, -0.3], [0.44, 0.76, 0.4], [0.4, 0.62, 0.8]], 0.014);
    // Welded turret with cheeks swept back from the gun.
    t.box(0.84, 0.32, 0.86, 0, 0, -0.02, s.light, { tx: 0.8, tz: 0.82, b: 0.05 }).prism([[0.3, 0.02], [0.6, 0.06], [0.52, 0.24], [0.3, 0.31]], 0.62, 0, 0, 0, s.light).box(0.62, 0.22, 0.28, 0, 0.06, -0.54, s.paint, { b: 0.03 }); t.box(0.88, 0.05, 0.1, 0, 0.1, -0.08, s.team, { b: 0.01 });
    cupola(t, s, -0.18, 0.32, -0.12, 0.145); hatch(t, s, 0.18, 0.32, -0.1, 0.1); mg(t, s, -0.18, 0.41, -0.02, -0.1); mg(t, s, 0.2, 0.34, 0.08, 0.12); basket(t, s, 0, 0.05, -0.78, 0.62, 0.18, 0.18); antenna(t, s, 0.28, 0.32, -0.34, 0.85); antenna(t, s, -0.3, 0.3, -0.36, 0.6, 0.12);
    for (const d of [-1, 1]) { smokers(t, s, d * 0.41, 0.2, 0.2, d); links(t, d * 0.425, 0.13, -0.26, 4, { along: 'z' }); grab(t, s, [d * 0.37, 0.27, -0.02], [d * 0.37, 0.27, 0.14], [d * 0.04, 0.02, 0]); }
    g.box(0.42, 0.25, 0.16, 0, 0.04, 0.54, s.dark, { tx: 0.86, b: 0.06 }).cyl(0.13, 0.16, 0.14, 0, 0.17, 0.66, s.dark, { axis: 'z', seg: 20 }); gun(g, s, { y: 0.17, z0: 0.64, z1: 1.74, r: 0.085 }); g.fine((k) => k.cyl(0.02, 0.02, 0.12, 0.14, 0.2, 0.64, s.gun, { axis: 'z', seg: 9 }));
    dress(b, s, 0.84, 1.8, 0.5);
    return { body: b.build(), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.74, 0.02], muzzle: [0, 0.17, 1.76], exhaust: [0.34, 0.8, -1.32] };
  },

  artillery(s) {
    const b = new GeoKit(), g = new GeoKit();
    b.tracks({ x: 0.52, w: 0.26, len: 1.74, h: 0.4, wheels: 7, rim: s.dark });
    b.box(0.76, 0.26, 1.6, 0, 0.22, 0, s.paint).box(0.7, 0.24, 0.5, 0, 0.46, 0.56, s.light, { tz: 0.7, sz: -0.06 }); fenders(b, s, 0.53, 0.3, 0.43, 1.62, 0.035);
    for (const d of [-1, 1]) { b.box(0.2, 0.09, 0.02, d * 0.17, 0.55, 0.745, s.glass, { metal: 0.7, rx: -0.3, b: 0.006 }).box(0.05, 0.4, 0.62, d * 0.38, 0.46, -0.1, s.paint, { b: 0.015 }); lamp(b, s, d * 0.3, 0.42, 0.83, 0.04); hook(b, s, d * 0.24, 0.3, 0.84); } roll(b, 0.54, 0.51, -0.5, 0.42, 0.06, 'z'); b.box(0.16, 0.13, 0.4, -0.54, 0.46, -0.5, s.paint, { b: 0.02 }); tools(b, s, -0.52, 0.475, 0.15); jerry(b, 0.52, 0.46, -0.1, 1.571); jerry(b, 0.52, 0.46, -0.02, 1.571); hatch(b, s, -0.18, 0.705, 0.5, 0.085);
    for (let i = 0; i < 5; i++) b.cyl(0.045, 0.045, 0.24, -0.22 + i * 0.11, 0.48, -0.64, 0xb08a42, { seg: 12, metal: 0.8 }).lathe([[0.045, 0], [0.035, 0.06], [0, 0.13]], -0.22 + i * 0.11, 0.72, -0.64, i % 2 ? s.team : 0x55584a, { seg: 12 }); b.box(0.62, 0.05, 0.13, 0, 0.55, -0.64, s.dark, { b: 0.01 });
    // Recoil spade, dug in behind.
    b.box(0.9, 0.3, 0.05, 0, 0.1, -0.96, s.metal, { rx: 0.4, metal: 0.5 }).box(0.5, 0.03, 0.16, 0, 0.71, 0.54, s.team); for (const d of [-1, 1]) b.rod([d * 0.3, 0.42, -0.78], [d * 0.34, 0.24, -0.98], 0.03, s.dark); railing(b, s, 0.44, [[-0.42, -0.42], [-0.42, -0.8]], 0.16); railing(b, s, 0.44, [[0.42, -0.42], [0.42, -0.8]], 0.16); antenna(b, s, 0.3, 0.7, 0.36, 0.6);
    // The howitzer sits raised; the whole assembly recoils.
    const e = -0.62, cy = 0.78, along = (d) => [cy + Math.sin(-e) * d, -0.1 + Math.cos(e) * d];
    const tube = (r1, r2, len, d, c, o = {}, k = g) => { const [y, z] = along(d); k.cyl(r1, r2, len, 0, y, z, c, { axis: 'z', rx: e, seg: 18, metal: 0.55, ...o }); };
    { const [y, z] = along(-0.05); g.box(0.32, 0.3, 0.4, 0, y - 0.15, z, s.dark, { b: 0.04 }).parts.at(-1).geo.translate(0, -y, -z).rotateX(e).translate(0, y, z); } tube(0.09, 0.12, 0.5, 0.36, s.gun); tube(0.075, 0.09, 1.0, 1.08, s.gun); for (const d of [1.52, 1.6, 1.68]) tube(0.125, 0.125, 0.045, d, s.gun); tube(0.095, 0.095, 0.22, 1.6, s.gun); tube(0.13, 0.13, 0.08, 0.5, s.team, { metal: 0 }); g.fine((k) => tube(0.06, 0.06, 0.006, 1.715, 0x060606, { surface: 4 }, k));
    for (const x of [-0.11, 0.11]) { const [y0, z0] = along(0), [y1, z1] = along(0.82); g.rod([x, y0 + 0.14, z0], [x, y1 + 0.12, z1], 0.034, 0xc9c6bd, { seg: 12, metal: 0.9 }); } g.fine((k) => { k.torus(0.09, 0.012, -0.24, 0.8, -0.08, s.gun, { upright: true, ry: 1.571, seg: 16, seg2: 5 }).box(0.06, 0.08, 0.1, 0.22, 0.92, -0.08, s.dark, { b: 0.01 }); });
    for (const d of [-1, 1]) g.box(0.27, 0.4, 0.035, d * 0.24, 0.72, 0.2, s.light, { rx: -0.4, ry: d * 0.22, b: 0.01 });
    dress(b, s, 0.68, 1.5, 0.4);
    const [my, mz] = along(1.75);
    return { body: b.build(), barrel: g.build({ ground: 0.02 }), pivot: [0, 0, 0], muzzle: [0, my, mz], exhaust: [0.4, 0.55, -1] };
  },

  tesla(s) {
    const b = new GeoKit(), t = new GeoKit(), arc = 0x7fd8ff, copper = 0xb06f38;
    // No tracks: a hover skirt with a lit underside.
    b.box(1.24, 0.2, 1.56, 0, 0.22, 0, s.rubber, { tx: 0.86, tz: 0.88, b: 0.08 }).box(1.12, 0.06, 1.44, 0, 0.14, 0, arc, { glow: 0.9, b: 0.02 }); b.fine((k) => { for (const d of [-1, 1]) for (let i = 0; i < 9; i++) k.box(0.02, 0.17, 0.025, d * 0.6, 0.23, -0.64 + i * 0.16, s.dark, { rz: d * 0.4, b: 0.005 }); });
    b.prism([[-0.72, 0.42], [0.72, 0.42], [0.84, 0.48], [0.3, 0.7], [-0.6, 0.7]], 0.76, 0, 0, 0, s.paint);
    for (const d of [-1, 1]) { const x = d * 0.5; b.cyl(0.17, 0.2, 0.18, x, 0.36, -0.52, s.metal, { seg: 20, metal: 0.7 }).cyl(0.12, 0.12, 0.03, x, 0.53, -0.52, arc, { glow: 1, seg: 18 }).torus(0.15, 0.02, x, 0.55, -0.52, s.dark, { seg: 20 }).box(0.12, 0.05, 0.9, x, 0.42, 0.22, s.team).box(0.03, 0.025, 0.6, x * 0.76, 0.66, 0, arc, { glow: 1 }); pipe(b, [[x, 0.5, -0.36], [x * 0.92, 0.58, -0.1], [x * 0.55, 0.7, -0.12]], 0.024, copper, { metal: 1 }); lamp(b, s, x * 0.6, 0.58, 0.68, 0.04); }
    grille(b, s, 0, 0.7, -0.46, 0.44, 0.24, 6); hatch(b, s, 0.2, 0.68, 0.24, 0.075); antenna(b, s, -0.3, 0.68, -0.52, 0.5);
    t.lathe([[0.32, 0], [0.32, 0.05], [0.25, 0.13], [0.12, 0.17], [0, 0.17]], 0, 0, 0, s.light, { seg: 24 }).cyl(0.06, 0.09, 0.62, 0, 0.14, 0, 0x5a4a3c, { seg: 16 });
    for (let i = 0; i < 9; i++) t.torus(0.17 - i * 0.008, 0.021, 0, 0.23 + i * 0.05, 0, copper, { metal: 1, seg: 22, seg2: 6 }); t.torus(0.2, 0.055, 0, 0.8, 0, 0xb9bcbc, { metal: 1, seg: 26, seg2: 10 }).sphere(0.13, 0, 0.86, 0, 0xbfeeff, { glow: 1.5, seg: 18 });
    for (const x of [-0.16, 0.16]) { t.box(0.06, 0.06, 0.5, x, 0.06, 0.36, s.team).cyl(0.012, 0.03, 0.24, x, 0.1, 0.68, copper, { axis: 'z', seg: 10, metal: 1 }); t.fine((k) => { for (let i = 0; i < 3; i++) k.cyl(0.045, 0.045, 0.018, x, 0.1, 0.6 + i * 0.04, 0xd8d2c4, { axis: 'z', seg: 12 }); }); }
    return { body: b.build({ ground: 0.2 }), turret: t.build({ ground: 0.05 }), pivot: [0, 0.7, -0.08], muzzle: [0, 0.84, 0], exhaust: null };
  },

  titan(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit();
    // Four track units under one hull.
    for (const z of [-0.78, 0.78]) b.tracks({ x: 0.86, w: 0.44, len: 1.42, h: 0.6, z, wheels: 4, rim: s.dark });
    b.prism([[-1.5, 0.4], [1.2, 0.34], [1.6, 0.62], [1.1, 0.98], [-1.3, 0.98], [-1.56, 0.74]], 1.36, 0, 0, 0, s.paint); fenders(b, s, 0.88, 0.5, 0.64, 2.9, 0.06);
    for (const d of [-1, 1]) {
      const x = d * 0.88; for (const z of [-0.98, -0.58, 0.58, 0.98]) b.box(0.05, 0.33, 0.38, d * 1.12, 0.33, z, s.light, { b: 0.015 }); b.box(0.06, 0.27, 0.4, d * 1.12, 0.36, 0, s.team);
      // Sponson guns.
      b.lathe([[0.22, 0], [0.23, 0.06], [0.18, 0.2], [0, 0.24]], x * 0.98, 0.68, 0.72, s.light, { seg: 20 }); gun(b, s, { x: x * 0.98, y: 0.8, z0: 0.86, z1: 1.36, r: 0.035, evac: 0, brake: false }); b.lathe([[0.2, 0], [0.2, 0.06], [0.15, 0.18], [0, 0.2]], x * 0.98, 0.68, -0.9, s.dark, { seg: 20 }); hatch(b, s, x * 0.98, 0.87, -0.9, 0.08);
      b.rod([d * 0.4, 0.96, -1.18], [d * 0.4, 1.56, -1.28], 0.1, s.gun, { r1: 0.085, seg: 14, metal: 0.5 }); b.fine((k) => { for (let i = 0; i < 4; i++) k.torus(0.1, 0.014, d * 0.4, 1.06 + i * 0.12, -1.2 - i * 0.02, s.dark, { seg: 14, seg2: 5 }); });
      lamp(b, s, d * 0.5, 0.86, 1.36, 0.065); hook(b, s, d * 0.5, 0.52, 1.58); links(b, d * 0.3, 0.63, 1.56, 5, { rx: 0.3 }); tools(b, s, x, 0.72, 0.15, 0.55); jerry(b, x, 0.7, -0.42, 1.571); jerry(b, x, 0.7, -0.34, 1.571); railing(b, s, 0.98, [[d * 0.64, 0.3], [d * 0.64, 0.85]], 0.14); cable(b, [[d * 0.7, 0.85, -1.2], [d * 0.7, 0.99, -0.6], [d * 0.7, 0.99, 0.2], [d * 0.66, 0.9, 1.15]], 0.017);
    }
    grille(b, s, 0, 0.98, -0.88, 1, 0.6, 10); b.box(0.9, 0.02, 0.04, 0, 1.0, -0.56, s.glow, { glow: 0.8, b: 0.004 }).box(1.1, 0.04, 0.2, 0, 0.8, 1.32, s.team, { rx: 0.63 }); hatch(b, s, 0.3, 0.98, 0.82, 0.12);
    t.box(1.32, 0.44, 1.3, 0, 0, -0.02, s.light, { tx: 0.78, tz: 0.8, b: 0.07 }).prism([[0.4, 0.03], [0.86, 0.08], [0.74, 0.34], [0.4, 0.43]], 1.02, 0, 0, 0, s.light).box(0.94, 0.3, 0.4, 0, 0.08, -0.82, s.paint, { b: 0.04 }).box(1.36, 0.07, 0.14, 0, 0.12, -0.1, s.team, { b: 0.012 });
    t.box(0.5, 0.24, 0.42, -0.2, 0.43, -0.2, s.paint, { tx: 0.86, tz: 0.86, b: 0.03 }).box(0.45, 0.06, 0.39, -0.2, 0.55, -0.2, s.glow, { glow: 0.7 }); cupola(t, s, 0.3, 0.43, -0.16, 0.165); mg(t, s, 0.3, 0.53, -0.04, 0.1); mg(t, s, -0.2, 0.68, -0.08, -0.1); basket(t, s, 0, 0.1, -1.12, 0.92, 0.22, 0.2); antenna(t, s, 0.4, 0.42, -0.5, 1.05); antenna(t, s, -0.46, 0.4, -0.5, 0.8, 0.1); t.torus(0.12, 0.014, -0.32, 0.8, -0.3, s.metal, { upright: true, metal: 1, seg: 20, seg2: 6 }); t.rod([-0.32, 0.66, -0.3], [-0.32, 0.7, -0.3], 0.02, s.gun);
    for (const d of [-1, 1]) { smokers(t, s, d * 0.62, 0.26, 0.36, d); smokers(t, s, d * 0.62, 0.26, 0.14, d); links(t, d * 0.655, 0.16, -0.36, 5, { along: 'z' }); ladder(t, s, d * 0.56, 0, 0.42, -0.5, d, 0); }
    for (const x of [-0.28, 0.28]) { g.box(0.32, 0.28, 0.22, x, 0.07, 0.78, s.dark, { b: 0.05 }).cyl(0.15, 0.18, 0.16, x, 0.22, 0.94, s.dark, { axis: 'z', seg: 20 }); gun(g, s, { x, y: 0.22, z0: 0.9, z1: 2.3, r: 0.1 }); g.torus(0.115, 0.016, x, 0.22, 1.84, s.glow, { upright: true, glow: 1.2, seg: 20 }); }
    return { body: b.build({ ground: 0.5 }), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), pivot: [0, 0.98, 0.05], muzzle: [0, 0.22, 2.32], barrelGap: 0.28, exhaust: [0.4, 1.6, -1.3] };
  },

  hornet(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit(), fans = [[-0.66, 0.4, 0.52], [0.66, 0.4, 0.52], [-0.66, 0.4, -0.56], [0.66, 0.4, -0.56]];
    // Still a tank: it keeps its tracks and simply carries them along.
    b.tracks({ x: 0.27, w: 0.13, len: 1.02, h: 0.24, wheels: 5, rim: s.dark });
    b.prism([[-0.68, 0.2], [0.5, 0.14], [0.78, 0.27], [0.3, 0.48], [-0.5, 0.48], [-0.74, 0.38]], 0.46, 0, 0, 0, s.paint); b.box(0.3, 0.03, 0.14, 0, 0.36, 0.52, s.team, { rx: 0.42 }); grille(b, s, 0, 0.48, -0.34, 0.3, 0.24, 6);
    for (const [x, y, z] of fans) duct(b, s, x, y, z, 0.3);
    for (const d of [-1, 1]) { b.box(0.025, 0.26, 0.3, d * 0.2, 0.44, -0.62, s.team, { rx: -0.25, tz: 0.7, b: 0.01 }); lamp(b, s, d * 0.15, 0.3, 0.7, 0.036); b.cyl(0.06, 0.045, 0.2, d * 0.1, 0.36, -0.72, s.gun, { axis: 'z', seg: 14, metal: 0.5 }); pipe(b, [[d * 0.22, 0.44, 0.3], [d * 0.34, 0.41, 0.44]], 0.016, s.gun); } cable(b, [[-0.24, 0.4, -0.4], [-0.25, 0.46, 0], [-0.22, 0.38, 0.4]]); antenna(b, s, 0.14, 0.47, -0.46, 0.34);
    t.lathe([[0.22, 0], [0.22, 0.04], [0.17, 0.13], [0.08, 0.16], [0, 0.165]], 0, 0, 0, s.light, { seg: 22 }); cupola(t, s, 0, 0.145, -0.04, 0.085); smokers(t, s, 0.17, 0.08, 0.08, 1);
    g.sphere(0.09, 0, 0.085, 0.2, s.dark, { scale: [1.1, 0.8, 0.9], seg: 16 }); gun(g, s, { y: 0.085, z0: 0.22, z1: 0.77, r: 0.034, evac: 0 });
    if (s.age >= 4) for (const d of [-1, 1]) b.box(0.03, 0.03, 0.8, d * 0.24, 0.45, -0.08, s.glow, { glow: 1.2, b: 0.004 });
    return { body: b.build({ ground: 0.15 }), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), rotor: rotor(s, 0.26), rotors: fans, pivot: [0, 0.47, 0], muzzle: [0, 0.085, 0.78], exhaust: [0, 0.45, -0.76] };
  },

  skybreaker(s) {
    const b = new GeoKit(), t = new GeoKit(), g = new GeoKit(), fans = [[-1.12, 0.62, 0.84], [1.12, 0.62, 0.84], [-1.12, 0.62, -0.86], [1.12, 0.62, -0.86]];
    b.tracks({ x: 0.5, w: 0.24, len: 1.8, h: 0.38, wheels: 6, rim: s.dark });
    b.prism([[-1.15, 0.34], [0.85, 0.22], [1.25, 0.46], [0.6, 0.8], [-0.95, 0.8], [-1.25, 0.62]], 0.86, 0, 0, 0, s.paint);
    for (const [x, y, z] of fans) duct(b, s, x, y, z, 0.5);
    for (const d of [-1, 1]) {
      // Bombs under the spars, tail fins and engine nacelles.
      for (const z of [-0.24, 0, 0.24]) { b.cyl(0.06, 0.06, 0.2, d * 0.72, 0.33, z, 0x4c5140, { axis: 'z', seg: 12 }).sphere(0.06, d * 0.72, 0.33, z + 0.1, s.team, { seg: 12, seg2: 8, scale: [1, 1, 1.4] }); b.fine((k) => k.box(0.12, 0.012, 0.06, d * 0.72, 0.325, z - 0.13, s.dark, { b: 0.003 }).box(0.012, 0.12, 0.06, d * 0.72, 0.27, z - 0.13, s.dark, { b: 0.003 })); }
      b.box(0.36, 0.07, 0.9, d * 0.62, 0.44, 0, s.light).box(0.04, 0.5, 0.5, d * 0.36, 0.72, -1.05, s.team, { rx: -0.3, tz: 0.65, b: 0.015 }).lathe([[0.1, 0], [0.14, 0.12], [0.14, 0.4], [0.1, 0.62], [0.07, 0.62]], d * 0.2, 0.86, -1.17, s.gun, { rx: Math.PI / 2, seg: 18, metal: 0.5 }).sphere(0.075, d * 0.2, 0.86, -1.17, 0xff8a2a, { glow: 1.8, seg: 10, seg2: 6 });
      lamp(b, s, d * 0.28, 0.6, 1.08, 0.05); railing(b, s, 0.8, [[d * 0.4, -0.5], [d * 0.4, 0.3]], 0.1); hatch(b, s, d * 0.24, 0.795, 0.42, 0.085); pipe(b, [[d * 0.43, 0.7, -0.5], [d * 0.6, 0.55, -0.62]], 0.028, s.metal);
    }
    b.box(0.6, 0.04, 0.2, 0, 0.66, 0.86, s.team, { rx: 0.48 }); grille(b, s, 0, 0.8, -0.66, 0.36, 0.3, 6);
    t.box(0.7, 0.28, 0.74, 0, 0, 0, s.light, { tx: 0.78, tz: 0.8, b: 0.05 }).box(0.72, 0.05, 0.1, 0, 0.08, -0.06, s.team, { b: 0.01 }); cupola(t, s, -0.13, 0.27, -0.08, 0.125); hatch(t, s, 0.14, 0.275, -0.08, 0.085); mg(t, s, 0.14, 0.29, 0.06); antenna(t, s, 0.2, 0.27, -0.24, 0.6); basket(t, s, 0, 0.03, -0.46, 0.5, 0.15, 0.14); for (const d of [-1, 1]) smokers(t, s, d * 0.33, 0.17, 0.2, d);
    for (const x of [-0.17, 0.17]) { g.box(0.2, 0.17, 0.16, x, 0.04, 0.4, s.dark, { b: 0.03 }); gun(g, s, { x, y: 0.125, z0: 0.46, z1: 1.16, r: 0.06, evac: 0 }); }
    if (s.age >= 4) for (const d of [-1, 1]) b.box(0.03, 0.03, 1.4, d * 0.45, 0.72, -0.1, s.glow, { glow: 1.2, b: 0.004 });
    return resize({ body: b.build({ ground: 0.2 }), turret: t.build({ ground: 0.02 }), barrel: g.build({ ground: 0.02 }), rotor: rotor(s, 0.45), rotors: fans, pivot: [0, 0.8, 0.12], muzzle: [0, 0.125, 1.18], barrelGap: 0.17, exhaust: [0, 0.9, -1.25] }, 0.8);
  },
};

/** Mudguards over both tracks: flat on top, turned down at the ends, held by brackets. */
function fenders(b, s, x, w, y, len, t) {
  for (const d of [-1, 1]) {
    b.box(w, t, len, d * x, y - t / 2, 0, s.paint, { b: 0.01 }); for (const e of [-1, 1]) b.box(w, t * 0.8, 0.17, d * x, y - 0.06, e * (len / 2 + 0.06), s.paint, { rx: e * 0.55, b: 0.008 }).box(w * 0.92, 0.1, 0.012, d * x, y - 0.17, e * (len / 2 + 0.135), 0x24221f, { rx: e * -0.1, b: 0.003 });
    b.fine((k) => { for (let i = 0; i < 4; i++) k.box(w, t * 0.5, 0.018, d * x, y + t * 0.4, len * (i / 3 - 0.5) * 0.9, s.dark, { b: 0.003 }); });
  }
}

/** The same model at another size, with everything that is attached to it. */
function resize(m, k) {
  for (const g of [m.body, m.turret, m.barrel, m.rotor]) g.scale(k, k, k);
  const at = (p) => p.map((v) => v * k);
  return { ...m, rotors: m.rotors.map(at), pivot: at(m.pivot), muzzle: at(m.muzzle), exhaust: at(m.exhaust), barrelGap: m.barrelGap * k };
}
/** A ducted fan housing on a spar that reaches back to the hull. */
function duct(b, s, x, y, z, r) {
  // A hollow ring with a rounded lip, then struts under the hub.
  b.lathe([[r + 0.015, -0.09], [r + 0.045, -0.06], [r + 0.05, 0.03], [r + 0.03, 0.065], [r + 0.008, 0.05], [r + 0.005, -0.06], [r + 0.015, -0.09]], x, y, z, s.light, { seg: 30 }).torus(r + 0.04, 0.02, x, y + 0.035, z, s.team, { seg: 28 });
  b.box(Math.abs(x) - r, 0.07, 0.11, (x / 2) * 0.85, y - 0.05, z * 0.92, s.metal, { metal: 0.5 }); for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.4; b.rod([x - Math.cos(a) * r, y - 0.06, z - Math.sin(a) * r], [x + Math.cos(a) * r, y - 0.06, z + Math.sin(a) * r], 0.014, s.dark); } b.cyl(r * 0.2, r * 0.16, 0.08, x, y - 0.1, z, s.gun, { seg: 14, metal: 0.5 });
}
/** Blades for one fan, centred on its hub. */
function rotor(s, r) {
  const k = new GeoKit(); k.cyl(r * 0.16, r * 0.2, 0.07, 0, -0.03, 0, s.dark, { seg: 8 });
  k.lathe([[r * 0.17, 0], [r * 0.12, 0.05], [0, 0.07]], 0, 0.03, 0, s.gun, { seg: 12 }); for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.box(r * 0.84, 0.014, r * 0.24, Math.cos(a) * r * 0.52, 0, -Math.sin(a) * r * 0.52, s.gun, { ry: a, rx: 0.25, b: 0.003, metal: 0.4 }); }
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
