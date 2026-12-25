import { BUILDINGS } from '../../core/config.js';
import { DEFAULT_RACE } from '../../core/Race.js';
import { GeoKit } from '../GeoKit.js';
import { buildingStyle, campStyle, surfacesOf } from '../palette.js';
import { SURFACE } from '../TextureLibrary.js';
import { CAMP } from './camp.js';
import { antenna, cooler, drainpipe, drum, grille, ladder, light, pipe, railing, vent } from './fittings.js';
import { chimney, crates, door, part, sandbags, windows } from './masonry.js';

/**
 * Procedural buildings centred on their footprint. Every function receives (kit, style, moving)
 * where `moving` collects animated sub-parts:
 *   { kit, pos, anim: 'spin' | 'sway' | 'pump' | 'aim' | 'bob' | 'gear', speed }
 * `smoke` lists chimney tops, `fires` open flames [x, y, z, size]. Styles change with the owner's age, so a base visibly modernises.
 *
 * These are the Iron Legion's. The Road Reapers' are in camp.js.
 */
function slab(k, S, s) {
  k.box(S - 0.12, 0.9, S - 0.12, 0, -0.78, 0, s.slab, { b: 0.05, ao: 0 });
  k.box(S - 0.5, 0.05, S - 0.5, 0, 0.11, 0, s.age >= 4 ? s.wall2 : 0x6f6a5e, { b: 0.02 });
  // A kerb, and joints between the cast plates.
  k.fine((f) => { const e = S / 2 - 0.13; for (const d of [-1, 1]) f.box(S - 0.2, 0.05, 0.07, 0, 0.11, d * e, s.trim, { b: 0.01 }).box(0.07, 0.05, S - 0.2, d * e, 0.11, 0, s.trim, { b: 0.01 }); for (let i = 1; i < S; i++) f.box(0.018, 0.006, S - 0.5, i - S / 2, 0.158, 0, 0x2e2c28, { b: 0.001 }).box(S - 0.5, 0.006, 0.018, 0, 0.158, i - S / 2, 0x2e2c28, { b: 0.001 }); });
}

const MAKERS = {
  hq(k, s, mv) {
    slab(k, 5, s);
    k.box(3.7, 1.25, 3.3, 0, 0.12, -0.25, s.wall, { tx: 0.95, tz: 0.95, b: 0.08 }).box(3.8, 0.16, 3.4, 0, 1.3, -0.25, s.trim).box(3.72, 0.12, 3.32, 0, 0.62, -0.25, s.team);
    k.box(2.5, 0.95, 2.1, 0, 1.44, -0.35, s.wall, { tx: 0.92, tz: 0.92, b: 0.07 }).box(2.55, 0.14, 2.15, 0, 2.36, -0.35, s.roof);
    windows(k, s, { y: 0.86, z: -0.25, w: 3.6, d: 3.24, n: 5, faces: 'blr' }); windows(k, s, { y: 1.75, z: -0.35, w: 2.38, d: 2.02, n: 4, faces: 'fblr' });
    door(k, s, 0, 1.36, 1.3, 0.92);
    for (const x of [-1.25, 1.25]) k.box(0.34, 1.35, 0.4, x, 0.12, 1.4, s.wall2, { tx: 0.8, b: 0.05 }).sphere(0.07, x, 1.54, 1.42, 0xffd58a, { glow: 1.4, seg: 8, seg2: 6 });
    // Watchtower with the radar.
    k.box(0.95, 2.9, 0.95, -1.75, 0.12, -1.65, s.wall2, { tx: 0.82, tz: 0.82, b: 0.06 }).box(1.12, 0.12, 1.12, -1.75, 3, -1.65, s.trim).box(0.86, 0.44, 0.86, -1.75, 3.1, -1.65, s.window, { glow: s.lit * 0.7 }).box(1.16, 0.12, 1.16, -1.75, 3.54, -1.65, s.roof);
    const dish = part(mv, 'spin', [-1.75, 3.66, -1.65], 0.9);
    if (s.age === 1) dish.cyl(0.03, 0.03, 0.5, 0, 0, 0, s.dark, { seg: 6 }).box(0.7, 0.3, 0.03, 0, 0.3, 0, s.team).torus(0.13, 0.02, 0, 0.62, 0, s.metal, { upright: true, metal: 1 });
    else dish.cyl(0.05, 0.07, 0.26, 0, 0, 0, s.dark, { seg: 8 }).lathe([[0.02, 0], [0.24, 0.05], [0.42, 0.16], [0.5, 0.3], [0.47, 0.31], [0.38, 0.18], [0.02, 0.03]], 0, 0.34, 0.05, 0xd9dad3, { rx: 1.15, seg: 18, metal: 0.2 }).cyl(0.02, 0.02, 0.4, 0, 0.42, 0.24, s.metal, { axis: 'z', seg: 6 });
    // Annex, fuel and defences.
    k.vault(0.62, 1.7, 1.72, 0.12, -1.35, s.age === 1 ? 0x7f7a4f : s.roof).box(0.5, 0.6, 0.06, 1.72, 0.12, -0.5, s.dark).cyl(0.26, 0.26, 0.62, 1.95, 0.12, 0.5, s.team, { seg: 14, metal: 0.3 }).cyl(0.26, 0.26, 0.62, 1.95, 0.12, 1.08, s.metal, { seg: 14, metal: 0.4 });
    sandbags(k, -1.6, 2.1, 5); sandbags(k, 1.55, 2.1, 5); crates(k, -2, 0.7, s);
    railing(k, s, 1.46, [[-1.86, 1.4], [1.86, 1.4], [1.86, -1.9], [-1.2, -1.9]]); railing(k, s, 2.5, [[-1.2, 0.66], [1.2, 0.66], [1.2, -1.36], [-1.2, -1.36], [-1.2, 0.66]], 0.2); ladder(k, s, 1.27, 1.46, 2.5, -0.8, 1, 0); ladder(k, s, -1.75, 0.2, 3.05, -1.18, 0, 1);
    cooler(k, s, 1.5, 1.46, 0.6, 0.42); cooler(k, s, 1.5, 1.46, 0.05, 0.42); vent(k, s, -1.55, 1.46, 0.9); vent(k, s, -1.55, 1.46, 0.55); drainpipe(k, s, -1.78, 0.12, 1.3, 1.42); drainpipe(k, s, 1.78, 0.12, 1.3, 1.42); pipe(k, [[1.95, 0.72, 0.5], [1.95, 0.86, 0.5], [1.95, 0.86, 0.1], [1.78, 0.86, 0.1]], 0.035, s.metal); for (const x of [-0.62, 0.62]) light(k, s, x, 1.16, 1.4); railing(k, s, 3.12, [[-2.28, -1.12], [-1.22, -1.12], [-1.22, -2.18], [-2.28, -2.18], [-2.28, -1.12]], 0.18);
    k.flag(1.05, 2.45, -1.1, s.team, { h: 1.5, w: 1, t: 0.6 }); k.flag(-1.05, 2.45, -1.1, s.team, { h: 1.1, w: 0.7, t: 0.42 });
    if (s.age >= 3) { k.box(0.6, 0.3, 0.8, 0.62, 2.48, -0.7, s.metal, { metal: 0.4 }); for (let i = 0; i < 3; i++) k.cyl(0.015, 0.03, 1.2 + i * 0.3, -2.05 + i * 0.3, 3.66, -1.95, s.metal, { seg: 5, metal: 1 }); }
    if (s.age >= 4) k.torus(1.36, 0.05, 0, 2.42, -0.35, s.glow, { glow: 1.4, scale: [0.98, 1, 0.82], seg: 28 }).box(3.5, 0.05, 0.05, 0, 1.16, 1.42, s.glow, { glow: 1.2 });
    const gun = part(mv, 'aim', [0, 2.5, -0.35]);
    gun.cyl(0.42, 0.52, 0.18, 0, 0, 0, s.trim, { seg: 12 }).box(0.76, 0.4, 0.8, 0, 0.18, 0, s.wall2, { tx: 0.78, tz: 0.8, b: 0.05 }).box(0.8, 0.09, 0.14, 0, 0.3, 0, s.team);
    for (const x of [-0.15, 0.15]) gun.cyl(0.05, 0.065, 0.95, x, 0.38, 0.8, 0x3c3b38, { axis: 'z', seg: 9, metal: 0.6 }).cyl(0.08, 0.08, 0.14, x, 0.38, 1.24, 0x3c3b38, { axis: 'z', seg: 9, metal: 0.6 });
    return { smoke: [] };
  },

  depot(k, s) {
    slab(k, 2, s);
    k.vault(0.56, 1.5, -0.32, 0.12, 0, s.age === 1 ? 0x7f7a4f : s.roof); for (let i = 0; i < 4; i++) k.vault(0.585, 0.07, -0.32, 0.12, -0.6 + i * 0.4, s.trim);
    k.box(0.44, 0.44, 0.06, -0.32, 0.12, 0.76, s.team).box(0.34, 0.36, 0.08, -0.32, 0.12, 0.76, s.dark);
    for (const [x, z, c] of [[0.5, -0.55, s.team], [0.8, -0.55, 0x9b4a28], [0.5, -0.25, 0x9b4a28], [0.8, -0.25, s.metal]]) k.cyl(0.13, 0.13, 0.36, x, 0.12, z, c, { seg: 11, metal: 0.3 }).torus(0.132, 0.012, x, 0.3, z, s.dark);
    k.cyl(0.13, 0.13, 0.36, 0.65, 0.48, -0.4, s.team, { seg: 11, metal: 0.3 }); crates(k, 0.45, 0.45, s);
    vent(k, s, -0.32, 0.66, -0.4, 0.08); vent(k, s, -0.32, 0.66, 0.2, 0.08); light(k, s, -0.32, 0.6, 0.76); k.box(0.7, 0.03, 0.64, 0.65, 0.115, -0.4, 0x8f6b3e, { b: 0.006 });
    k.flag(-0.8, 0.12, 0.8, s.team, { h: 1.25, w: 0.5, t: 0.3 });
    if (s.age >= 4) k.box(0.05, 0.05, 1.4, -0.32, 0.68, 0, s.glow, { glow: 1.4 });
  },

  yard(k, s, mv) {
    slab(k, 3, s);
    k.box(1.3, 0.9, 1.1, -0.75, 0.12, -0.8, s.wall, { b: 0.05 }).prism([[-0.7, 0], [0.7, 0], [0.7, 0.12], [-0.7, 0.42]], 1.45, -0.75, 1.02, -0.8, s.roof); windows(k, s, { x: -0.75, y: 0.6, z: -0.8, w: 1.3, d: 1.1, n: 3, faces: 'fl' });
    k.box(1.32, 0.09, 1.12, -0.75, 0.36, -0.8, s.team);
    drainpipe(k, s, -0.13, 0.12, 1.02, -0.22); vent(k, s, -1.1, 1.3, -1.05); light(k, s, -0.75, 0.96, -0.24); railing(k, s, 0.12, [[1.3, -1.3], [1.3, -0.2], [1.3, 0.4]]); drum(k, 1.15, 0.12, 0.9, 0x9b4a28); drum(k, 1.2, 0.12, 1.2, s.team); drum(k, 0.92, 0.12, 1.2, s.metal); k.fine((f) => { for (const d of [-1, 1]) for (let i = 0; i < 4; i++) f.rod([0.75 + d * 0.15, 0.12, -0.35 + i * 0.28], [0.75 + d * 0.15, 0.72 - i * 0.11, -0.35 + i * 0.28], 0.018, s.trim); });
    // Crusher hopper and its conveyor.
    k.cyl(0.55, 0.25, 0.5, 0.75, 0.75, -0.75, s.metal, { seg: 4, ry: Math.PI / 4, metal: 0.5 }).box(0.5, 0.65, 0.5, 0.75, 0.12, -0.75, s.dark).box(0.3, 0.07, 1.25, 0.75, 0.42, 0.1, s.dark, { rx: 0.35 }).box(0.34, 0.03, 1.3, 0.75, 0.37, 0.1, 0xd9a022, { rx: 0.35 });
    const junk = [0x7a4526, 0x6f7680, 0x8a5a34, 0x5a5f66, s.team, 0x99703f];
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.1 + (i % 5) * 0.1; k.box(0.16 + (i % 3) * 0.08, 0.14 + (i % 4) * 0.05, 0.2, -0.7 + Math.cos(a) * r, 0.1 + (0.5 - r) * 0.65, 0.75 + Math.sin(a) * r, junk[i % 6], { rx: a, ry: a * 1.7, metal: 0.45 }); }
    k.torus(0.17, 0.065, -1.2, 0.2, 0.95, 0x24221f, { rx: 0.4 }).torus(0.17, 0.065, -0.3, 0.2, 1.15, 0x24221f);
    const crane = part(mv, 'sway', [0.35, 0.12, 0.75], 0.5);
    crane.cyl(0.2, 0.26, 0.2, 0, 0, 0, s.dark, { seg: 10 }).box(0.16, 1.7, 0.16, 0, 0.2, 0, 0xd9a022, { tx: 0.8, tz: 0.8 }).box(0.13, 0.13, 1.75, 0, 1.84, -0.4, 0xd9a022, { b: 0.02 }).box(0.3, 0.26, 0.3, 0, 1.6, 0.32, s.dark).cyl(0.012, 0.012, 0.8, 0, 1.05, -1.1, s.dark, { seg: 4 }).cyl(0.2, 0.2, 0.09, 0, 0.98, -1.1, s.metal, { seg: 12, metal: 0.8 }).box(0.22, 0.24, 0.24, 0, 0.98, 0.02, s.team);
    k.flag(-1.3, 0.12, -0.05, s.team, { h: 1.5, w: 0.55, t: 0.34 });
    return { smoke: [] };
  },

  derrick(k, s, mv) {
    k.box(1.8, 0.7, 1.8, 0, -0.6, 0, s.slab, { b: 0.05 });
    k.box(0.62, 0.36, 0.5, 0, 0.1, -0.62, s.team).cyl(0.17, 0.17, 0.1, 0.36, 0.34, -0.62, s.dark, { axis: 'x', seg: 14 });
    // A-frame carrying the walking beam.
    for (const x of [-0.18, 0.18]) k.box(0.08, 1.2, 0.09, x, 0.1, 0.14, s.trim, { rx: 0.2, metal: 0.3 }).box(0.08, 1.2, 0.09, x, 0.1, -0.12, s.trim, { rx: -0.2, metal: 0.3 });
    k.cyl(0.05, 0.05, 0.5, 0, 1.26, 0.01, s.metal, { axis: 'x', seg: 8, metal: 0.8 }).cyl(0.09, 0.12, 0.34, 0, 0.1, 0.78, s.metal, { seg: 10, metal: 0.6 }).torus(0.14, 0.03, 0, 0.36, 0.78, 0x9b2f1c);
    railing(k, s, 0.1, [[-0.82, -0.85], [-0.82, 0.3]]); railing(k, s, 0.1, [[0.3, -0.85], [0.82, -0.85], [0.82, -0.1]]); ladder(k, s, 0.87, 0.1, 0.75, 0.3, 1, 0); pipe(k, [[0, 0.24, 0.92], [-0.3, 0.24, 0.92], [-0.66, 0.24, 0.72]], 0.03, s.metal); grille(k, s, 0, 0.46, -0.62, 0.4, 0.3, 5); k.fine((f) => { for (let i = 0; i < 4; i++) for (const x of [-0.18, 0.18]) f.rod([x, 0.35 + i * 0.22, 0.29 - i * 0.05], [x, 0.35 + i * 0.22, -0.27 + i * 0.05], 0.013, s.trim); });
    k.cyl(0.25, 0.25, 0.62, 0.62, 0.1, 0.3, s.age >= 3 ? 0xd4d6d0 : s.metal, { seg: 14, metal: 0.4 }).dome(0.25, 0.62, 0.72, 0.3, s.team).cyl(0.035, 0.035, 0.7, 0.3, 0.2, 0.75, s.metal, { axis: 'x', seg: 7, metal: 0.6 });
    k.cyl(0.06, 0.08, 1.15, -0.66, 0.1, 0.6, s.dark, { seg: 8 }).sphere(0.075, -0.66, 1.3, 0.6, 0xff8a2a, { glow: 2.4, seg: 8, seg2: 6 });
    const beam = part(mv, 'pump', [0, 1.28, 0.01], 1.5), c = s.age === 1 ? 0x9b4a28 : s.age === 4 ? s.wall2 : 0xd9a022;
    beam.box(0.14, 0.16, 1.6, 0, -0.06, 0.05, c, { b: 0.03 }).box(0.17, 0.62, 0.22, 0, -0.26, 0.82, c, { tz: 1.35 }).box(0.36, 0.3, 0.26, 0, -0.16, -0.66, s.dark).cyl(0.014, 0.014, 0.85, 0, -0.98, 0.86, 0xc9c6bd, { seg: 5, metal: 1 });
    if (s.age >= 4) { beam.box(0.03, 0.03, 1.4, 0, 0.11, 0.05, s.glow, { glow: 1.4 }); k.torus(0.27, 0.03, 0.62, 0.45, 0.3, s.glow, { glow: 1.3 }); }
    return { smoke: [[-0.66, 1.4, 0.6]] };
  },

  factory(k, s, mv) {
    slab(k, 4, s);
    k.box(3.3, 1.2, 2.7, 0, 0.12, -0.35, s.wall, { b: 0.05 }).box(3.34, 0.12, 2.74, 0, 0.72, -0.35, s.team);
    // Saw-tooth roof with north lights.
    for (let i = 0; i < 3; i++) { const z = -1.25 + i * 0.9; k.prism([[-0.45, 0], [0.45, 0], [0.42, 0.52]], 3.36, 0, 1.3, z, s.roof).box(3.0, 0.32, 0.03, 0, 1.38, z + 0.455, s.window, { glow: s.lit * 0.8, b: 0.005 }); }
    windows(k, s, { y: 0.92, z: -0.35, w: 3.3, d: 2.7, n: 5, faces: 'blr', size: 0.28 });
    door(k, s, -0.55, 1.02, 1.35, 0.95);
    k.box(0.85, 0.75, 0.6, 1.1, 0.12, 1.2, s.wall2).box(0.92, 0.08, 0.68, 1.1, 0.86, 1.2, s.roof).box(0.5, 0.24, 0.04, 1.1, 0.46, 1.51, s.window, { glow: s.lit, b: 0.006 });
    const smoke = [chimney(k, s, 1.35, -1.35, 1.2, 1.7, 0.22), chimney(k, s, 0.75, -1.35, 1.2, 1.35, 0.18)];
    k.box(1.5, 0.02, 0.5, -0.55, 0.15, 1.5, 0xe0ac25, { b: 0.004 }).box(1.36, 0.022, 0.42, -0.55, 0.153, 1.5, 0x5d594e, { b: 0.004 }); crates(k, 0.25, 1.55, s);
    ladder(k, s, 1.68, 0.12, 1.32, 0.4, 1, 0); drainpipe(k, s, -1.62, 0.12, 1.3, 1.04); drainpipe(k, s, 0.45, 0.12, 1.3, 1.04); cooler(k, s, 1.1, 0.94, 1.2, 0.36); light(k, s, -0.95, 1.16, 1.06); light(k, s, -0.15, 1.16, 1.06); light(k, s, -1.72, 0.12, 0.6, 0); pipe(k, [[1.68, 0.4, -0.2], [1.8, 0.4, -0.2], [1.8, 1.0, -0.2], [1.8, 1.0, -1.35], [1.62, 1.0, -1.35]], 0.05, s.metal); railing(k, s, 0.12, [[0.6, 1.8], [1.55, 1.8]]); drum(k, 0.5, 0.12, 1.25, s.metal); for (const z of [-1.0, 0.8]) vent(k, s, 1.3, 1.45, z, 0.1);
    k.flag(-1.75, 0.12, 1.6, s.team, { h: 2, w: 0.7, t: 0.42 });
    const fan = part(mv, 'spin', [-0.9, 1.86, -0.8], 5); fan.cyl(0.05, 0.05, 0.1, 0, 0, 0, s.dark, { seg: 6 }); for (let i = 0; i < 4; i++) fan.box(0.42, 0.02, 0.1, Math.cos(i * 1.571) * 0.2, 0.05, Math.sin(i * 1.571) * -0.2, s.metal, { ry: i * 1.571, rx: 0.2, metal: 0.7, b: 0.004 });
    k.cyl(0.26, 0.28, 0.24, -0.9, 1.6, -0.8, s.trim, { seg: 12 });
    if (s.age >= 4) k.box(3.36, 0.05, 0.05, 0, 1.28, 1.02, s.glow, { glow: 1.4 });
    return { smoke };
  },

  heavyworks(k, s, mv) {
    slab(k, 4, s);
    k.box(3.4, 1.25, 2.5, 0, 0.12, -0.55, s.wall2, { b: 0.06 }).vault(1.25, 3.4, 0, 1.35, -0.55, s.roof, { ry: Math.PI / 2, scale: [1, 0.62, 1] });
    for (let i = 0; i < 5; i++) k.vault(1.29, 0.1, -1.5 + i * 0.75, 1.35, -0.55, s.trim, { ry: Math.PI / 2, scale: [1, 0.62, 1] });
    k.box(3.44, 0.14, 2.54, 0, 1.24, -0.55, s.team);
    // The furnace mouth.
    k.box(1.15, 1.05, 0.5, 1.05, 0.12, 0.85, s.age === 1 ? 0x7b4a35 : s.wall, { tx: 0.86, b: 0.05 }).box(0.66, 0.5, 0.1, 1.05, 0.2, 1.08, 0xff7a1e, { glow: 1.7 }).box(0.8, 0.08, 0.16, 1.05, 0.72, 1.1, s.dark);
    door(k, s, -0.7, 0.72, 1.5, 1.05);
    windows(k, s, { y: 0.8, z: -0.55, w: 3.4, d: 2.5, n: 4, faces: 'blr', size: 0.3 });
    ladder(k, s, -1.72, 0.12, 1.4, 0.3, -1, 0); drainpipe(k, s, -1.62, 0.12, 1.3, 0.72); drainpipe(k, s, 0.2, 0.12, 1.3, 0.72); for (const x of [-1.1, -0.35, 0.4]) vent(k, s, x, 2.1, -0.55, 0.13); light(k, s, -1.15, 1.26, 0.74); light(k, s, -0.25, 1.26, 0.74); pipe(k, [[1.05, 1.1, 0.85], [1.05, 1.5, 0.85], [1.3, 1.5, 0.2], [1.3, 1.5, -1.15]], 0.08, 0x6b4630); drum(k, 1.72, 0.12, 1.15, 0x9b4a28); drum(k, 1.72, 0.12, 0.85, s.metal); k.fine((f) => { for (const x of [-1.72, 0.3]) f.rod([x, 1.4, 1.62], [x + (x < 0 ? 0.4 : -0.4), 1.84, 1.62], 0.03, 0xd9a022); });
    const smoke = [chimney(k, s, 1.3, -1.35, 1.2, 2.3, 0.3), chimney(k, s, 0.5, -1.45, 1.3, 1.6, 0.2)];
    // Gantry crane over the apron.
    for (const x of [-1.72, 0.3]) k.box(0.12, 1.75, 0.12, x, 0.12, 1.62, 0xd9a022, { b: 0.02 });
    k.box(2.2, 0.16, 0.18, -0.71, 1.82, 1.62, 0xd9a022, { b: 0.02 });
    const hook = part(mv, 'bob', [-0.7, 1.82, 1.62], 0.8); hook.box(0.28, 0.16, 0.3, 0, -0.1, 0, s.dark).cyl(0.012, 0.012, 0.7, 0, -0.8, 0, s.dark, { seg: 4 }).box(0.34, 0.2, 0.42, 0, -0.98, 0, s.metal, { metal: 0.6 });
    const gear = part(mv, 'gear', [1.74, 0.75, -0.3], 0.7); gear.cyl(0.42, 0.42, 0.1, 0, 0, 0, s.metal, { axis: 'x', seg: 16, metal: 0.8 }).cyl(0.13, 0.13, 0.16, 0, 0, 0, s.team, { axis: 'x', seg: 10 }); for (let i = 0; i < 10; i++) { const a = i * 0.6283; gear.box(0.1, 0.13, 0.13, 0, Math.sin(a) * 0.46 - 0.065, Math.cos(a) * 0.46, s.metal, { rx: -a, metal: 0.8 }); }
    k.flag(1.75, 0.12, 1.65, s.team, { h: 2, w: 0.7, t: 0.42 });
    if (s.age >= 4) k.box(3.3, 0.05, 0.05, 0, 2.13, -0.55, s.glow, { glow: 1.4 });
    return { smoke };
  },

  armory(k, s, mv) {
    slab(k, 3, s);
    k.box(2.4, 0.85, 2.2, 0, 0.12, -0.15, s.wall, { tx: 0.86, tz: 0.86, b: 0.07 }).box(2.12, 0.1, 1.94, 0, 0.96, -0.15, s.team).dome(0.78, 0, 1.04, -0.15, s.roof, { scale: [1, 0.72, 1] }).torus(0.79, 0.05, 0, 1.06, -0.15, s.trim, { seg: 26 });
    for (let i = 0; i < 6; i++) k.box(0.1, 0.26, 0.04, Math.sin(i * 1.047) * 0.72, 1.18, -0.15 + Math.cos(i * 1.047) * 0.72, s.window, { ry: i * 1.047, glow: s.lit, b: 0.006 });
    k.cyl(0.36, 0.36, 0.16, 0, 0.52, 0.92, s.trim, { axis: 'z', seg: 18, metal: 0.5 }).cyl(0.27, 0.27, 0.2, 0, 0.52, 0.94, s.metal, { axis: 'z', seg: 18, metal: 0.8 }).box(0.42, 0.06, 0.06, 0, 0.49, 1.06, s.dark).box(0.06, 0.42, 0.06, 0, 0.31, 1.06, s.dark);
    // Showpiece shells flank the vault door.
    for (const x of [-0.95, 0.95]) k.cyl(0.2, 0.2, 0.72, x, 0.12, 1.02, 0xc79a45, { seg: 14, metal: 0.95 }).cyl(0.205, 0.205, 0.07, x, 0.7, 1.02, s.team, { seg: 14 }).lathe([[0.19, 0], [0.17, 0.18], [0.11, 0.36], [0, 0.5]], x, 0.84, 1.02, s.metal, { metal: 0.7, seg: 14 });
    crates(k, -1.15, 0.15, s); railing(k, s, 1.06, [[-0.98, 0.74], [0.98, 0.74], [0.98, -1.04], [-0.98, -1.04], [-0.98, 0.74]], 0.16); ladder(k, s, 1.12, 0.12, 1.1, -0.5, 1, 0); cooler(k, s, 1.2, 0.12, 0.35, 0.34); for (const x of [-0.5, 0.5]) light(k, s, x, 0.88, 0.86); k.flag(1.2, 0.12, -1.2, s.team, { h: 1.9, w: 0.6, t: 0.36 });
    const ring = part(mv, 'spin', [0, 1.62, -0.15], 0.6); ring.cyl(0.05, 0.08, 0.3, 0, 0, 0, s.dark, { seg: 8 }).box(0.9, 0.05, 0.07, 0, 0.26, 0, s.metal, { metal: 0.6 }).sphere(0.08, 0.45, 0.29, 0, s.age >= 3 ? s.glow : 0xffc36b, { glow: 1.4, seg: 8, seg2: 6 }).sphere(0.08, -0.45, 0.29, 0, s.team, { seg: 8, seg2: 6 });
    return { smoke: [] };
  },

  tower(k, s, mv) {
    slab(k, 2, s);
    k.box(1.35, 1.75, 1.35, 0, 0.12, 0, s.wall, { tx: 0.74, tz: 0.74, b: 0.06 }).box(1.32, 0.14, 1.32, 0, 1.84, 0, s.trim).box(1.2, 0.12, 1.2, 0, 1.0, 0, s.team, { b: 0.02 });
    for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) k.box(0.22, 0.22, 0.22, x, 1.96, z, s.wall2);
    for (let i = 0; i < 4; i++) k.box(0.1, 0.34, 0.05, Math.sin(i * 1.571) * 0.56, 1.3, Math.cos(i * 1.571) * 0.56, s.window, { ry: i * 1.571, glow: s.lit * 1.3, b: 0.006 });
    sandbags(k, 0, 0.82, 5); sandbags(k, 0.82, 0, 5, Math.PI / 2); sandbags(k, -0.82, 0, 5, Math.PI / 2); ladder(k, s, 0, 0.12, 1.95, -0.6, 0, -1); railing(k, s, 1.98, [[-0.44, 0.6], [0.44, 0.6]], 0.16); railing(k, s, 1.98, [[0.6, -0.44], [0.6, 0.44]], 0.16); railing(k, s, 1.98, [[-0.6, -0.44], [-0.6, 0.44]], 0.16); k.box(0.34, 0.56, 0.06, 0, 0.14, 0.66, s.dark, { rx: -0.1 }); light(k, s, 0, 0.82, 0.62); antenna(k, s, -0.55, 2.18, -0.55, 0.7);
    const gun = part(mv, 'aim', [0, 1.98, 0]);
    gun.cyl(0.36, 0.42, 0.14, 0, 0, 0, s.dark, { seg: 12 }).box(0.62, 0.38, 0.7, 0, 0.14, 0, s.wall2, { tx: 0.76, tz: 0.8, b: 0.05 }).box(0.66, 0.08, 0.12, 0, 0.25, 0, s.team).cyl(0.065, 0.085, 1.05, 0, 0.32, 0.82, 0x3c3b38, { axis: 'z', seg: 10, metal: 0.6 }).cyl(0.1, 0.1, 0.18, 0, 0.32, 1.32, 0x3c3b38, { axis: 'z', seg: 10, metal: 0.6 });
    if (s.age >= 4) k.torus(0.62, 0.035, 0, 1.55, 0, s.glow, { glow: 1.4, seg: 4, ry: Math.PI / 4 });
    return { smoke: [] };
  },

  flak(k, s, mv) {
    slab(k, 2, s);
    k.cyl(0.66, 0.82, 0.85, 0, 0.12, 0, s.wall, { seg: 8 }).torus(0.7, 0.05, 0, 0.62, 0, s.team, { seg: 24 }).cyl(0.78, 0.7, 0.14, 0, 0.97, 0, s.trim, { seg: 8 });
    for (let i = 0; i < 8; i++) k.box(0.34, 0.2, 0.1, Math.sin(i * 0.785) * 0.72, 1.1, Math.cos(i * 0.785) * 0.72, i % 2 ? s.wall2 : s.wall, { ry: i * 0.785 });
    sandbags(k, 0, 0.84, 5); crates(k, -0.72, -0.7, s); ladder(k, s, -0.76, 0.12, 1.05, 0, -1, 0); light(k, s, 0.5, 0.82, 0.5); antenna(k, s, 0.6, 1.2, -0.45, 0.6); k.fine((f) => { for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; f.box(0.04, 0.8, 0.04, Math.sin(a) * 0.76, 0.13, Math.cos(a) * 0.76, s.trim, { ry: a, b: 0.008 }); } });
    for (let i = 0; i < 3; i++) k.cyl(0.05, 0.05, 0.28, 0.6 + (i % 2) * 0.13, 0.12, -0.78 + i * 0.1, 0xc79a45, { seg: 8, metal: 0.9 });
    // Four long barrels that only ever point at the sky.
    const gun = part(mv, 'aim', [0, 1.11, 0]), e = -0.75, at = (d) => [0.5 + Math.sin(-e) * d, Math.cos(e) * d];
    gun.cyl(0.34, 0.42, 0.16, 0, 0, 0, s.dark, { seg: 12 }).box(0.6, 0.12, 0.5, 0, 0.15, -0.05, s.wall2).box(0.12, 0.42, 0.34, -0.32, 0.22, 0, s.team, { b: 0.03 }).box(0.12, 0.42, 0.34, 0.32, 0.22, 0, s.team, { b: 0.03 });
    for (const x of [-0.18, 0.18]) for (const up of [0, 0.13]) { const [y, z] = at(0.5), [ty, tz] = at(1.08); gun.cyl(0.032, 0.045, 1.15, x, y + up, z - up * 0.9, 0x3c3b38, { axis: 'z', rx: e, seg: 8, metal: 0.6 }).cyl(0.055, 0.045, 0.13, x, ty + up, tz - up * 0.9, 0x3c3b38, { axis: 'z', rx: e, seg: 8, metal: 0.6 }); }
    gun.box(0.5, 0.26, 0.3, 0, 0.4, 0.02, s.dark, { rx: e });
    if (s.age >= 4) k.torus(0.76, 0.03, 0, 0.98, 0, s.glow, { glow: 1.4, seg: 24 });
    return { smoke: [] };
  },

  airfield(k, s, mv) {
    slab(k, 4, s);
    // Landing pad: a painted ring, an H and edge lights.
    const paint = 0xe9e2c8, px = -0.55, pz = 0.72;
    k.cyl(1.12, 1.16, 0.07, px, 0.14, pz, s.age >= 4 ? s.wall2 : 0x4f5250, { seg: 28 }).torus(0.94, 0.03, px, 0.21, pz, s.team, { seg: 32 }).box(0.13, 0.02, 0.8, px - 0.26, 0.2, pz, paint, { b: 0.004 }).box(0.13, 0.02, 0.8, px + 0.26, 0.2, pz, paint, { b: 0.004 }).box(0.42, 0.02, 0.13, px, 0.2, pz, paint, { b: 0.004 });
    for (let i = 0; i < 8; i++) k.sphere(0.05, px + Math.cos(i * 0.785 + 0.39) * 1.08, 0.24, pz + Math.sin(i * 0.785 + 0.39) * 1.08, i % 2 ? 0xffd58a : s.glow, { glow: 1.6, seg: 7, seg2: 5 });
    // Hangar with its doors towards the pad.
    k.vault(0.95, 1.5, -0.6, 0.12, -1.05, s.roof, { scale: [1.2, 1, 1] }); for (let i = 0; i < 4; i++) k.vault(0.98, 0.08, -0.6, 0.12, -1.7 + i * 0.43, s.trim, { scale: [1.2, 1, 1] });
    k.box(1.7, 0.66, 0.08, -0.6, 0.12, -0.31, s.team).box(1.5, 0.58, 0.1, -0.6, 0.12, -0.3, s.dark); for (let i = 0; i < 5; i++) k.box(0.02, 0.56, 0.03, -1.2 + i * 0.3, 0.13, -0.25, 0x55534c, { metal: 0.6, b: 0.004 });
    // Control tower.
    k.box(0.72, 1.7, 0.72, 1.35, 0.12, -1.2, s.wall, { tx: 0.8, tz: 0.8, b: 0.05 }).box(0.68, 0.1, 0.68, 1.35, 1.0, -1.2, s.team).box(0.98, 0.1, 0.98, 1.35, 1.8, -1.2, s.trim).box(0.86, 0.4, 0.86, 1.35, 1.9, -1.2, s.window, { glow: s.lit, tx: 1.1, tz: 1.1 }).box(1.06, 0.1, 1.06, 1.35, 2.3, -1.2, s.roof);
    k.box(0.95, 0.6, 0.8, 1.32, 0.12, -0.25, s.wall2).box(1.02, 0.08, 0.88, 1.32, 0.72, -0.25, s.roof); windows(k, s, { x: 1.32, y: 0.34, z: -0.25, w: 0.95, d: 0.8, n: 2, faces: 'fr' });
    railing(k, s, 1.9, [[0.9, -0.75], [1.8, -0.75], [1.8, -1.65], [0.9, -1.65], [0.9, -0.75]], 0.16); ladder(k, s, 0.98, 0.12, 1.85, -1.2, -1, 0); cooler(k, s, 1.32, 0.8, -0.25, 0.36); pipe(k, [[1.45, 0.64, 0.72], [1.45, 0.78, 0.72], [1.45, 0.78, 1.24], [1.45, 0.64, 1.24]], 0.03, s.metal); light(k, s, -1.72, 0.12, 1.75, 0.8); light(k, s, 0.65, 0.12, 1.75, 0.8); light(k, s, -0.6, 0.8, -0.25); antenna(k, s, 1.7, 2.4, -1.5, 0.6);
    for (const z of [0.72, 1.24]) k.cyl(0.24, 0.24, 0.8, 1.45, 0.4, z, s.age >= 3 ? 0xd4d6d0 : s.metal, { axis: 'x', seg: 14, metal: 0.4 }).torus(0.245, 0.02, 1.45, 0.4, z, s.team, { upright: true, ry: Math.PI / 2 });
    const dish = part(mv, 'spin', [1.35, 2.4, -1.2], 1.4); dish.cyl(0.03, 0.05, 0.22, 0, 0, 0, s.dark, { seg: 7 }).box(0.72, 0.24, 0.05, 0, 0.2, 0.05, s.metal, { metal: 0.5, rx: -0.15 }).sphere(0.05, 0, 0.48, 0, 0xff5a3a, { glow: 2, seg: 7, seg2: 5 });
    k.flag(-1.78, 0.12, -0.1, s.team, { h: 1.8, w: 0.75, t: 0.3 });
    if (s.age >= 4) k.torus(1.12, 0.025, px, 0.22, pz, s.glow, { glow: 1.5, seg: 36 });
    return { smoke: [] };
  },

  /** Bomber Command: a bunker with a map room, a big turning radar, an antenna farm and the next load of bombs outside. */
  bomber(k, s, mv) {
    slab(k, 4, s);
    k.box(2.5, 0.85, 2.0, -0.45, 0.12, -0.65, s.wall, { tx: 0.9, tz: 0.86, b: 0.07 }).box(2.34, 0.12, 1.84, -0.45, 0.94, -0.65, s.trim).box(1.5, 0.62, 1.2, -0.55, 1.04, -0.75, s.wall2, { tx: 0.9, tz: 0.9, b: 0.05 }).box(1.52, 0.1, 1.2, -0.55, 1.64, -0.75, s.roof).box(2.44, 0.1, 1.94, -0.45, 0.62, -0.65, s.team);
    windows(k, s, { x: -0.55, y: 1.22, z: -0.75, w: 1.42, d: 1.14, n: 3, faces: 'fr' }); door(k, s, -0.9, 0.32, 0.72, 0.6); windows(k, s, { x: 0.25, y: 0.34, z: -0.65, w: 1, d: 1.9, n: 2, faces: 'f' });
    // Radar tower.
    k.box(0.86, 2.3, 0.86, 1.35, 0.12, -1.3, s.wall2, { tx: 0.74, tz: 0.74, b: 0.05 }).box(0.92, 0.1, 0.92, 1.35, 2.4, -1.3, s.trim).box(0.76, 0.12, 0.76, 1.35, 1.6, -1.3, s.team); railing(k, s, 2.5, [[0.92, -0.87], [1.78, -0.87], [1.78, -1.73], [0.92, -1.73], [0.92, -0.87]], 0.16); ladder(k, s, 1.35, 0.12, 2.42, -0.9, 0, 1);
    const dish = part(mv, 'spin', [1.35, 2.5, -1.3], 1.1); dish.cyl(0.07, 0.12, 0.36, 0, 0, 0, s.dark, { seg: 10 }).box(1.5, 0.62, 0.06, 0, 0.34, 0.08, s.metal, { rx: -0.2, metal: 0.4, b: 0.02 }); for (let i = 0; i < 6; i++) dish.box(0.03, 0.62, 0.05, -0.62 + i * 0.25, 0.34, 0.12, s.dark, { rx: -0.2, b: 0.004 }); dish.rod([0, 0.36, 0.1], [0, 0.56, 0.62], 0.025, s.dark).sphere(0.07, 0, 0.58, 0.64, s.team, { seg: 8, seg2: 6 }).box(1.5, 0.05, 0.08, 0, 0.94, 0.02, s.team, { b: 0.01 });
    // A pit of big bombs on trolleys, noses up, with hazard stripes around it.
    k.box(1.5, 0.05, 1.3, 1.0, 0.13, 0.95, s.dark, { b: 0.01 }); for (let i = 0; i < 7; i++) k.box(0.2, 0.02, 0.09, 0.36 + i * 0.215, 0.18, 1.6, i % 2 ? 0xe0ac25 : 0x23221f, { b: 0.003 });
    for (const [x, z] of [[0.55, 0.65], [1.0, 0.65], [1.45, 0.65], [0.78, 1.15], [1.23, 1.15]]) { k.lathe([[0, 0], [0.09, 0.02], [0.16, 0.2], [0.17, 0.5], [0.11, 0.78], [0, 0.9]], x, 0.3, z, 0x4b5140, { seg: 14 }).torus(0.172, 0.016, x, 0.78, z, 0xe0ac25, { seg: 16 }).box(0.42, 0.1, 0.05, x, 0.2, z, s.metal, { metal: 0.5 }).box(0.05, 0.1, 0.42, x, 0.2, z, s.metal, { metal: 0.5 }); }
    // Signal lights and masts.
    for (let i = 0; i < 3; i++) k.sphere(0.08, -1.7, 0.3, 0.7 + i * 0.4, [0xff4a3a, 0xffc04a, 0x5dff7a][i], { glow: 1.8, seg: 9, seg2: 6 }).cyl(0.04, 0.06, 0.16, -1.7, 0.12, 0.7 + i * 0.4, s.dark, { seg: 7 });
    antenna(k, s, -1.4, 1.02, -1.35, 1.7); antenna(k, s, -1.15, 1.02, -1.45, 1.25); cooler(k, s, 0.42, 1.04, -0.95, 0.42); cooler(k, s, 0.42, 1.04, -0.4, 0.36); sandbags(k, -0.9, 1.25, 4); crates(k, -1.35, 1.55, s); light(k, s, 0.1, 0.12, 1.75, 0.8); k.flag(-1.75, 0.12, -1.75, s.team, { h: 2.5, w: 0.85, t: 0.5 });
    if (s.age >= 4) k.torus(1.0, 0.035, -0.55, 1.72, -0.75, s.glow, { glow: 1.5, scale: [0.72, 1, 0.56], seg: 30 });
    return { smoke: [] };
  },

  arctower(k, s, mv) {
    slab(k, 2, s);
    k.cyl(0.62, 0.8, 0.5, 0, 0.12, 0, s.wall, { seg: 8 }).box(0.3, 0.4, 0.06, 0, 0.12, 0.72, s.dark, { rx: -0.3 }).torus(0.68, 0.05, 0, 0.52, 0, s.team, { seg: 24 });
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; k.cyl(0.05, 0.08, 2.5, Math.cos(a) * 0.36, 0.6, Math.sin(a) * 0.36, s.trim, { rx: Math.sin(a) * -0.12, rz: Math.cos(a) * 0.12, seg: 7, metal: 0.5 }).cyl(0.16, 0.2, 0.28, Math.cos(a) * 0.72, 0.12, Math.sin(a) * 0.72, s.metal, { seg: 10, metal: 0.6 }); }
    k.cyl(0.13, 0.2, 2.6, 0, 0.6, 0, s.dark, { seg: 10, metal: 0.4 });
    for (let i = 0; i < 6; i++) k.torus(0.42 - i * 0.045, 0.055, 0, 1.0 + i * 0.36, 0, 0xc77b3a, { metal: 1, seg: 22 });
    k.sphere(0.34, 0, 3.5, 0, 0xbfeeff, { glow: 1.5 }); ladder(k, s, 0, 0.55, 2.4, -0.3, 0, -1); k.fine((f) => { for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, c = Math.cos(a), d = Math.sin(a); for (let j = 0; j < 3; j++) f.cyl(0.085, 0.085, 0.03, c * 0.72, 0.42 + j * 0.06, d * 0.72, 0xd8d2c4, { seg: 12 }); f.rod([c * 0.72, 0.62, d * 0.72], [c * 0.36, 1.3, d * 0.36], 0.018, 0x2f2d2a); } });
    const ring = part(mv, 'spin', [0, 3.5, 0], 1.6); ring.torus(0.52, 0.035, 0, 0, 0, s.metal, { metal: 1, rx: 0.35, seg: 26 }).torus(0.6, 0.025, 0, 0, 0, s.team, { rz: 0.6, seg: 26 });
    return { smoke: [] };
  },

  lab(k, s, mv) {
    slab(k, 4, s);
    k.box(3.3, 0.95, 2.4, 0, 0.12, -0.6, s.wall, { tx: 0.92, tz: 0.84, b: 0.09 }).box(3.1, 0.06, 0.06, 0, 0.8, 0.52, s.glow, { glow: 1.6 }).box(2.3, 0.7, 1.7, -0.2, 1.05, -0.7, s.wall2, { tx: 0.82, tz: 0.76, b: 0.08 }).box(2.0, 0.09, 1.4, -0.2, 1.72, -0.7, s.team);
    windows(k, s, { x: -0.2, y: 1.28, z: -0.7, w: 2.2, d: 1.5, n: 5, faces: 'fb', size: 0.26, h: 0.16 });
    door(k, s, -0.55, 0.62, 1.7, 0.95, 0.12);
    railing(k, s, 1.07, [[-1.5, 0.35], [1.1, 0.35]]); railing(k, s, 1.8, [[-1.05, -0.1], [0.65, -0.1], [0.65, -1.3], [-1.05, -1.3], [-1.05, -0.1]], 0.16); ladder(k, s, -1.62, 0.12, 1.1, -0.6, -1, 0); cooler(k, s, -0.65, 1.8, -0.8, 0.4); cooler(k, s, -0.05, 1.8, -0.8, 0.4); antenna(k, s, 0.4, 1.8, -1.1, 0.8); light(k, s, -1.2, 1.18, 0.66); light(k, s, 0.1, 1.18, 0.66); pipe(k, [[1.35, 0.35, -0.8], [1.0, 0.35, -0.2], [1.0, 0.35, 0.7], [1.2, 0.35, 0.75]], 0.06, s.metal); pipe(k, [[1.5, 0.35, 0.05], [1.5, 0.35, 0.9], [1.4, 0.35, 1.0]], 0.06, 0xb06f38);
    // Cooling towers.
    const smoke = [];
    for (const [x, z, h] of [[1.35, -1.35, 1], [1.45, -0.35, 0.8]]) { k.lathe([[0.5, 0], [0.42, 0.5], [0.34, 1.05], [0.33, 1.3], [0.4, 1.75], [0.36, 1.75], [0.29, 1.3]], x, 0.12, z, 0xc2c6c8, { scale: [1, h, 1], seg: 20 }).torus(0.42 * 0.98, 0.03, x, 0.12 + 0.55 * h, z, s.team); smoke.push([x, 0.2 + 1.75 * h, z]); }
    // Reactor on the apron: a caged star.
    k.cyl(0.55, 0.66, 0.24, 1.2, 0.12, 1.15, s.trim, { seg: 12 }); for (let i = 0; i < 3; i++) k.box(0.09, 1.1, 0.12, 1.2 + Math.cos(i * 2.094) * 0.55, 0.3, 1.15 + Math.sin(i * 2.094) * 0.55, s.metal, { ry: -i * 2.094, metal: 0.5 });
    k.sphere(0.27, 1.2, 0.86, 1.15, 0xaef0ff, { glow: 2 });
    const r1 = part(mv, 'spin', [1.2, 0.86, 1.15], 2.2); r1.torus(0.42, 0.035, 0, 0, 0, s.team, { rx: 0.5 }).torus(0.48, 0.022, 0, 0, 0, s.metal, { rz: 0.9, metal: 1 });
    k.flag(-1.75, 0.12, 1.65, s.team, { h: 2.1, w: 0.75, t: 0.45 });
    return { smoke };
  },

  wonder(k, s, mv) {
    const stone = 0xd8d0bd, stone2 = 0xb9af98, gold = 0xe2ab35;
    k.box(4.9, 0.9, 4.9, 0, -0.75, 0, stone2, { b: 0.05 }).box(4.3, 0.35, 4.3, 0, 0.15, 0, stone, { b: 0.04 }).box(3.6, 0.35, 3.6, 0, 0.5, 0, stone2, { b: 0.04 }).box(3, 0.9, 3.1, 0, 0.85, 0, stone, { tx: 0.9, tz: 0.9, b: 0.05 }).box(2.9, 0.12, 3, 0, 1.72, 0, gold, { metal: 1 });
    for (let i = 0; i < 3; i++) k.box(1.3, 0.13, 0.3, 0, 0.16 + i * 0.12, 2.2 - i * 0.22, stone2, { b: 0.015 });
    k.box(1.5, 0.5, 0.05, 0, 1.05, 1.5, s.team, { rx: -0.09 }).box(0.9, 0.12, 0.08, 0, 1.24, 1.51, gold, { metal: 1, rx: -0.09 });
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { k.cyl(0.2, 0.24, 2.1, x, 0.15, z, stone, { seg: 12 }).box(0.62, 0.14, 0.62, x, 0.15, z, stone2).box(0.6, 0.14, 0.6, x, 2.2, z, stone2).cyl(0.34, 0.16, 0.26, x, 2.34, z, gold, { metal: 1, seg: 12 }).sphere(0.18, x, 2.68, z, 0xff8a2a, { glow: 2.4, scale: [1, 1.5, 1] }); }
    // The Colossus itself: a golden tank rearing on its plinth.
    const g = part(mv, 'still', [0, 1.84, 0]);
    g.tracks({ x: 0.82, w: 0.42, len: 2.7, h: 0.7, wheels: 5, belt: 0x9a6f1e, hub: 0xf2cf6d, rim: 0xb8862a });
    g.prism([[-1.35, 0.45], [0.95, 0.32], [1.4, 0.6], [0.65, 1.02], [-1.15, 1.02], [-1.42, 0.8]], 1.2, 0, 0, 0, gold, { metal: 1 });
    for (const x of [-0.84, 0.84]) g.box(0.5, 0.07, 2.45, x, 0.73, 0, gold, { metal: 1 });
    g.cyl(0.54, 0.66, 0.44, 0, 1.02, 0, 0xf0c04c, { seg: 14, metal: 1 }).box(0.66, 0.28, 0.42, 0, 1.1, -0.66, gold, { metal: 1 }).cyl(0.2, 0.22, 0.14, -0.2, 1.45, -0.08, s.team, { seg: 12 }).cyl(0.09, 0.12, 1.5, 0, 1.48, 1.2, gold, { axis: 'z', rx: -0.18, seg: 12, metal: 1 }).cyl(0.15, 0.15, 0.24, 0, 1.62, 1.96, gold, { axis: 'z', rx: -0.18, seg: 12, metal: 1 });
    const halo = part(mv, 'spin', [0, 3.95, 0], 0.5); halo.torus(0.95, 0.045, 0, 0, 0, s.glow, { glow: 1.8, seg: 36 }); for (let i = 0; i < 8; i++) halo.box(0.07, 0.3, 0.07, Math.cos(i * 0.785) * 0.95, -0.1, Math.sin(i * 0.785) * 0.95, gold, { metal: 1 });
    return { smoke: [], fires: [[-2, 2.75, -2], [2, 2.75, -2], [-2, 2.75, 2], [2, 2.75, 2]] };
  },
};

const cache = new Map();
/** How each race builds. A type that a race has no model for looks like the Legion's. */
const RACE_LOOKS = { legion: [MAKERS, buildingStyle], reapers: [CAMP, campStyle] };

export function buildingModel(type, color, age, race = DEFAULT_RACE) {
  const key = `${type}/${color}/${age}/${race}`, [makers, style] = RACE_LOOKS[race]?.[0][type] ? RACE_LOOKS[race] : RACE_LOOKS[DEFAULT_RACE];
  if (cache.has(key)) return cache.get(key);
  const look = style(color, age), surfaces = surfacesOf(look), k = new GeoKit(surfaces), mv = Object.assign([], { surfaces }), extra = makers[type](k, look, mv) ?? {};
  const model = { body: k.build({ ground: 0.55 }), moving: mv.map(({ kit, ...m }) => ({ ...m, geo: kit.build({ ground: 0.01 }) })), smoke: extra.smoke ?? [], fires: extra.fires ?? [] };
  model.height = model.body.boundingBox.max.y;
  cache.set(key, model);
  return model;
}

/** Poles, planks and a site crane, shown while a building goes up. */
export function scaffoldModel(size, height) {
  const key = `scaffold/${size}/${Math.round(height * 2)}`;
  if (cache.has(key)) return cache.get(key);
  const k = new GeoKit(), r = size / 2 - 0.08, wood = 0xa88453, h = Math.max(1, height * 0.8), n = Math.max(2, Math.round(size / 1.3));
  for (let i = 0; i <= n; i++) for (const [x, z] of [[-r + (i / n) * 2 * r, -r], [-r + (i / n) * 2 * r, r], [-r, -r + (i / n) * 2 * r], [r, -r + (i / n) * 2 * r]]) k.box(0.06, h, 0.06, x, 0, z, wood, { b: 0.01 });
  for (let y = 0.6; y < h; y += 0.75) { for (const s of [-1, 1]) k.box(2 * r, 0.05, 0.16, 0, y, s * r, 0xc4a06a, { b: 0.01 }).box(0.16, 0.05, 2 * r, s * r, y, 0, 0xc4a06a, { b: 0.01 }); }
  k.box(0.14, h + 1.3, 0.14, r, 0, -r, 0xd9a022, { b: 0.02 }).box(size * 0.9, 0.12, 0.12, r - size * 0.36, h + 1.25, -r, 0xd9a022, { b: 0.02, ry: 0 }).cyl(0.012, 0.012, 0.9, r - size * 0.7, h + 0.36, -r, 0x33312c, { seg: 4 }).box(0.24, 0.2, 0.24, r - size * 0.7, h + 0.2, -r, 0x77756c);
  const g = k.build(); cache.set(key, g); return g;
}

export function rubbleModel(size) {
  const key = `rubble/${size}`;
  if (cache.has(key)) return cache.get(key);
  const k = new GeoKit(), c = [0x3b3733, 0x57514a, 0x2a2725, 0x6a6157, 0x4a2f20];
  let r = 0.37; const rnd = () => (r = (r * 16807.13) % 1);
  for (let i = 0; i < size * size * 2.6; i++) { const w = 0.15 + rnd() * 0.4; k.box(w, 0.1 + rnd() * 0.3, 0.15 + rnd() * 0.45, (rnd() - 0.5) * size * 0.86, rnd() * 0.12 - 0.05, (rnd() - 0.5) * size * 0.86, c[(rnd() * 5) | 0], { surface: SURFACE.concrete, rx: rnd() * 0.9, ry: rnd() * 6, rz: rnd() * 0.9 }); }
  for (let i = 0; i < size * 1.4; i++) k.box(0.08, 0.6 + rnd() * 0.7, 0.08, (rnd() - 0.5) * size * 0.7, -0.1, (rnd() - 0.5) * size * 0.7, 0x55524c, { rx: (rnd() - 0.5) * 1.2, rz: (rnd() - 0.5) * 1.2, metal: 0.6 });
  const g = k.build({ ground: 0.3 }); cache.set(key, g); return g;
}
/** What has already fallen off a badly damaged building: heaps along its walls. */
export function debrisModel(size) {
  const key = `debris/${size}`; if (cache.has(key)) return cache.get(key);
  const k = new GeoKit(), c = [0x57514a, 0x6a6157, 0x3b3733, 0x4a2f20], r0 = size / 2 - 0.3; let r = 0.61; const rnd = () => (r = (r * 16807.13) % 1);
  for (let h = 0; h < size + 1; h++) { const a = (h / (size + 1)) * 6.283 + 0.7, m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), x = (Math.cos(a) / m) * r0, z = (Math.sin(a) / m) * r0; for (let i = 0; i < 9; i++) { const w = 0.07 + rnd() * 0.2; k.box(w, 0.06 + rnd() * 0.13, 0.07 + rnd() * 0.2, x + (rnd() - 0.5) * 0.6, 0.1 + rnd() * 0.08, z + (rnd() - 0.5) * 0.6, c[(rnd() * 4) | 0], { surface: SURFACE.concrete, rx: rnd(), ry: rnd() * 6, rz: rnd() }); } k.rod([x, 0.12, z], [x + (rnd() - 0.5) * 0.7, 0.35 + rnd() * 0.3, z + (rnd() - 0.5) * 0.7], 0.018, 0x55524c, { metal: 0.6 }); }
  const g = k.build({ ground: 0.3 }); cache.set(key, g); return g;
}
export const footprint = (type) => BUILDINGS[type].size;
