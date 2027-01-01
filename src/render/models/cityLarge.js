import { antenna, cooler, drum, ladder, vent } from './fittings.js';
import { crates } from './masonry.js';
import { BLOCKS, C, DARK, FLOOR, GLASS, GOLD, HOMES, LIT, PROUD, QUARTER, STEEL, STONE, TRIM, bush, entrance, fittings, gable, glaze, hedge, lettering, pane, parapet, parkedCar, plot, ribbons, slab, stackOf, wall, windows } from './cityKit.js';

/** Height of a floor in a high-rise: lower than at home, or they would reach the camera. */
const STOREY = 0.6;
const PAINT = [0x9c2f28, 0x2d5c86, 0xc9c5ba, 0x33363a, 0xc28a26, 0x5b7a5e];
/** Goes round a list, so that any `v` gets something. */
const pick = (list, v) => list[v % list.length];
const beacon = (k, x, y, z, h) => k.cyl(0.018, 0.05, h, x, y, z, STEEL, { seg: 7, metal: 0.5 }).sphere(0.055, x, y + h + 0.02, z, 0xff3a26, { glow: 1.6, seg: 8, seg2: 6 });

/** High-rises: a stepped one of stone, a slab of glass and a round one. */
const HIGHRISES = [
  (k, rnd, c) => {
    const [stone, glass] = pick([[0xb3a68c, 0x2b3c44], [0x8d6a55, 0x2f3f46]], c); let y = 0.05;
    for (const [w, floors, bays] of [[4.5, 3, 7], [3.5, 6, 6], [2.6, 4, 4], [1.7, 2, 3]]) {
      const b = { w, d: w }, h = floors * STOREY + 0.12; k.box(w, h, w, 0, y, 0, stone, { b: 0.02, ...C.stone }); ribbons(k, rnd, b, { y: y + 0.12, floors, step: STOREY, h: 0.42, bays, glass, lit: 0.26 });
      for (const t of [0, 1, 2, 3]) { const f = wall(b, t); for (let i = 0; i <= bays; i++) { const [x, z] = f.at((i - bays / 2) * ((w - 0.1) / bays), 0.03); slab(k, 0.11, h + 0.12, 0.11, x, y, z, stone, C.stone); } }
      y += h; slab(k, w + 0.12, 0.07, w + 0.12, 0, y, 0, TRIM, C.stone); y += 0.05;
    }
    k.cyl(0.1, 0.85, 1, 0, y, 0, 0x5d7a70, { seg: 4, ry: Math.PI / 4, flat: true, ...C.tin }); beacon(k, 0, y + 0.95, 0, 1); entrance(k, { w: 4.5, d: 4.5 }, 0, 0, { w: 0.9, h: 0.8, color: 0xd9b87a, frame: GOLD }); return y + 0.5;
  },
  (k, rnd, c) => {
    const [frame, glass] = pick([[0x4c5a63, 0x35637c], [0x54504a, 0x6a5a3c]], c), low = { w: 4.6, d: 4.3 }, b = { z: -0.5, w: 3.5, d: 2.3 }, floors = 14, h = floors * STOREY + 0.1;
    k.box(low.w, 1.24, low.d, 0, 0.05, 0, frame, { b: 0.02, ...C.stone }); ribbons(k, rnd, low, { y: 0.14, floors: 2, step: STOREY, h: 0.5, bays: 7, glass, lit: 0.55 }); parapet(k, low, 1.29, frame, C.stone, 0.12);
    k.box(b.w, h, b.d, 0, 1.29, b.z, frame, { b: 0.02, ...C.stone }); ribbons(k, rnd, b, { y: 1.42, floors, step: STOREY, h: 0.54, bays: 6, glass, lit: 0.24 }); for (const s of [-1, 1]) k.box(0.14, h + 0.7, b.d + 0.16, s * (b.w / 2 + 0.05), 1.29, b.z, TRIM, { b: 0.02, ...C.stone });
    const y = 1.29 + h; k.prism([[-b.d / 2, 0], [b.d / 2, 0], [-b.d / 2, 0.85]], b.w - 0.06, 0, y, b.z, glass, { glow: 0.05 }); beacon(k, 1.2, y + 0.5, b.z - 0.8, 1); entrance(k, low, 0, 0, { w: 1, h: 0.62, color: 0xd9b87a, frame: DARK });
    for (const x of [-1.5, 1.5]) { k.box(0.9, 0.16, 0.5, x, 1.3, 1.4, 0x8f8b80, { b: 0.02, ...C.stone }); bush(k, 0.2, x - 0.2, 1.4); } cooler(k, fittings, 1.5, 1.33, 1, 0.4); return y + 0.4;
  },
  (k, rnd, c) => {
    const [frame, glass] = pick([[0xc9c6bc, 0x2f5a6a], [0x5d6468, 0x3f6a60]], c), low = { w: 4.5, d: 4.5 }, r = 1.72, n = 18, floors = 13; k.box(low.w, 0.72, low.d, 0, 0.05, 0, frame, { b: 0.02, ...C.stone }); ribbons(k, rnd, low, { y: 0.14, floors: 1, h: 0.5, bays: 7, glass, lit: 0.6 }); parapet(k, low, 0.77, frame, C.stone, 0.12);
    k.cyl(r, r, floors * STOREY + 0.1, 0, 0.77, 0, glass, { seg: 36, glow: 0.04 });
    for (let f = 0; f <= floors; f++) k.cyl(r + 0.09, r + 0.09, 0.11, 0, 0.77 + f * STOREY, 0, frame, { seg: 36, ...C.stone });
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) if (rnd() < 0.26) { const a = ((i + 0.5) / n) * Math.PI * 2; pane(k, 0.5, 0.44, Math.sin(a) * (r + 0.012), 0.91 + f * STOREY, Math.cos(a) * (r + 0.012), a / QUARTER, LIT, { glow: 0.42 }); }
    k.fine(() => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; k.cyl(0.022, 0.022, floors * STOREY, Math.sin(a) * (r + 0.03), 0.8, Math.cos(a) * (r + 0.03), frame, { seg: 5 }); } });
    const y = 0.88 + floors * STOREY; k.cyl(r - 0.3, r - 0.3, 0.3, 0, y, 0, frame, { seg: 30, ...C.stone }).cyl(1.25, 1.25, 0.05, 0, y + 0.3, 0, 0x4f5254, { seg: 30, ...C.stone }).torus(1.05, 0.03, 0, y + 0.36, 0, 0xe8e2cf, { seg: 30, seg2: 4 }); for (const s of [-1, 1]) slab(k, 0.12, 0.02, 0.8, s * 0.26, y + 0.35, 0, 0xe8e2cf); slab(k, 0.42, 0.02, 0.12, 0, y + 0.35, 0, 0xe8e2cf);
    beacon(k, 1.25, y + 0.1, -0.5, 0.8); entrance(k, low, 0, 0, { w: 0.9, h: 0.56, color: 0xd9b87a, frame: DARK }); return y + 0.3;
  },
];

/** The large and the unusual ones. Each maker gets the kit, which look to build and a random generator, and returns the height of its walls. */
export const LARGE = {
  highrise(k, v, rnd) { plot(k, 5); return HIGHRISES[v % 3](k, rnd, Math.floor(v / 3)); },
  towerblock(k, v, rnd) {
    const s = pick([{ wall: 0xb7b0a0, band: 0x6f8894 }, { wall: 0xa9a397, band: 0xa8553f }, { wall: 0x9fa6a4, band: 0xc09a4a }], v), twin = v > 2, floors = twin ? 8 : 11, h = floors * STOREY + 0.1; plot(k, 4);
    const slabs = twin ? [{ x: -0.85, z: -0.5, w: 1.6, d: 2.5 }, { x: 0.9, z: 0.1, w: 1.6, d: 2.5, more: 2 }] : [{ x: 0, z: -0.25, w: 3.4, d: 2.1 }];
    for (const b of slabs) {
      const n = floors + (b.more ?? 0), t = n * STOREY + 0.1, f = b.z + b.d / 2, cols = twin ? [0] : [-1.05, 0, 1.05]; k.box(b.w, t, b.d, b.x, 0.04, b.z, s.wall, { b: 0.015, ...C.stone }); windows(k, rnd, b, { y: 0.24, floors: n, step: STOREY, h: 0.3, w: 0.28, every: 0.52, sill: false, turns: [1, 2, 3] });
      for (let i = 0; i < n; i++) for (const x of cols) { glaze(k, rnd, wall(b, 0), 0, x, 0.2 + i * STOREY, 0.72, 0.34, { sill: false }); if (i) { slab(k, 0.9, 0.04, 0.34, b.x + x, i * STOREY + 0.06, f + 0.17, 0x8f8b80, C.stone); k.box(0.9, 0.2, 0.03, b.x + x, i * STOREY + 0.1, f + 0.33, s.band, { b: 0.006, ...C.tin }); } }
      parapet(k, b, t + 0.04, s.band, C.stone); k.box(0.7, 0.5, 0.6, b.x - 0.3, t, b.z - 0.3, s.wall, { b: 0.015, ...C.stone }); cooler(k, fittings, b.x + 0.4, t + 0.07, b.z + 0.2, 0.36); antenna(k, fittings, b.x - 0.3, t + 0.5, b.z - 0.3, 0.7);
    }
    entrance(k, slabs[0], 0, twin ? -0.4 : 0.52, { w: 0.42, h: 0.5, color: 0x35474d }); for (const x of [-1.5, 0.1, 1.6]) bush(k, 0.2, x, 1.65); hedge(k, 1.1, 0.2, -0.75, 1.75); return h + (twin ? 2 * STOREY : 0) + 0.3;
  },
  hotel(k, v, rnd) {
    const s = pick([{ wall: 0xc9b48c, sign: 0xd8442e, roof: 0x7a3f2c }, { wall: 0x8c4f42, sign: 0x3aa0c8, roof: 0x4c5057 }, { wall: 0xd2cec2, sign: 0xe0a030, roof: 0x3f5f58 }], v), floors = 7, h = floors * 0.64 + 0.1, back = { z: -1.35, w: 4.5, d: 1.7 }, low = { z: 0.2, w: 4.5, d: 3.6 }; plot(k, 5, 0xa39a86);
    k.box(low.w, 0.9, low.d, 0, 0.05, low.z, s.wall, { b: 0.02, ...C.stone }); windows(k, rnd, low, { y: 0.2, h: 0.5, w: 0.4, every: 0.64, lit: 0.8, skip: (t, f, i, n) => t === 0 && Math.abs(i - (n - 1) / 2) < 1 }); parapet(k, low, 0.95, TRIM, C.stone);
    const wings = [back, ...[-1, 1].map((q) => ({ x: q * 1.55, z: 0.15, w: 1.4, d: 1.5 }))];
    for (const [i, b] of wings.entries()) { const t = i ? h - 0.64 : h; k.box(b.w, t, b.d, b.x ?? 0, 0.95, b.z, s.wall, { b: 0.015, ...C.stone }); windows(k, rnd, b, { y: 1.16, floors: i ? floors - 1 : floors, step: 0.64, h: 0.34, w: 0.26, every: 0.46, lit: 0.42, turns: i ? [0, 1, 3] : [0, 1, 2, 3], skip: (q, f, c, n) => !i && q === 0 && f < floors - 1 && Math.abs(c - (n - 1) / 2) > 1.6 }); for (const y of i ? [0.6, 1] : [0.6]) slab(k, b.w + 0.1, 0.07, b.d + 0.1, b.x ?? 0, 0.95 + t * y - (y < 1 ? 0 : 0.04), b.z, TRIM, C.stone); }
    const top = 0.95 + h; if (v % 2) { k.box(4.5, 0.55, 1.7, 0, top, back.z, s.roof, { b: 0.02, tx: 0.9, tz: 0.55, ...C.tiles }); } else parapet(k, back, top, TRIM, C.stone, 0.16);
    // Its name on the roof, and again down the side for those in the street.
    for (const x of [-1.2, 0, 1.2]) k.rod([x, top, back.z + 0.5], [x, top + 0.95, back.z + 0.5], 0.025, STEEL); k.box(3, 0.5, 0.05, 0, top + 0.5, back.z + 0.52, DARK, { b: 0.01 }); lettering(k, rnd, 5, { x: 0, y: top + 0.57, z: back.z + 0.555, w: 2.8, h: 0.34, color: s.sign, glow: 1.5 });
    k.box(0.12, 2, 0.42, 2.3, 2, 1, s.sign, { b: 0.02 }); k.fine(() => { for (let i = 0; i < 5; i++) for (const q of [1, 3]) pane(k, 0.24, 0.24, 2.3 + (q === 1 ? 0.068 : -0.068), 2.12 + i * 0.37, 1, q, 0xf8efd6, { glow: 1 }); });
    entrance(k, low, 0, 0, { w: 0.8, h: 0.66, color: 0xd9b87a, roof: false, frame: GOLD }); k.box(1.5, 0.08, 0.5, 0, 0.8, 2.22, s.sign, { b: 0.02 }); for (const x of [-0.65, 0.65]) k.cyl(0.03, 0.03, 0.75, x, 0.05, 2.38, GOLD, { seg: 8, metal: 0.8 }); slab(k, 0.7, 0.02, 0.55, 0, 0.05, 2.2, 0x9a2f28, C.rough);
    k.box(1.1, 0.08, 0.7, 0, 0.99, 1.35, 0xd8d2c4, { b: 0.01, ...C.stone }); slab(k, 0.95, 0.02, 0.55, 0, 1.065, 1.35, 0x3f9ab0, { glow: 0.2 }); return top + 0.3;
  },
  mall(k, v, rnd) {
    const s = pick([{ wall: 0xc9c2b0, band: 0xb23a2c }, { wall: 0xa9b0b0, band: 0x2d6a8c }, { wall: 0xbfa27c, band: 0x3f7a48 }], v), b = { z: -0.55, w: 5.7, d: 4.5 }, h = 1.6, f = b.z + b.d / 2; plot(k, 6, 0x9b9588); k.box(b.w, h, b.d, 0, 0.05, b.z, s.wall, { b: 0.02, ...C.stone }); k.box(b.w + 0.05, 0.16, b.d + 0.05, 0, h - 0.3, b.z, s.band, { b: 0.015 }); parapet(k, b, h + 0.05, s.wall, C.stone, 0.2);
    for (const x of [-2.1, 2.1]) for (const q of [-0.45, 0.45]) { pane(k, 0.8, 0.66, x + q, 0.14, f + PROUD, 0, DARK); pane(k, 0.72, 0.56, x + q, 0.19, f + PROUD * 2, 0, rnd() < 0.75 ? 0xe0bd80 : GLASS, { glow: 0.5 }); }
    for (const t of [1, 2, 3]) { const w = wall(b, t), n = Math.floor(w.wide / 1.3); for (let i = 0; i < n; i++) { const [x, z] = w.at((i - (n - 1) / 2) * 1.3, PROUD); pane(k, 0.9, 0.5, x, 0.3, z, t, rnd() < 0.5 ? 0xd9b87a : pick(PAINT, i + t), { glow: 0.3 }); } }
    // A hall of glass runs from the doors to the back, with a dome where the two arcades meet.
    k.vault(0.92, 4.5, 0, h + 0.05, b.z, 0x5f93a6, { seg: 14, glow: 0.14 }); for (let i = 0; i < 7; i++) k.torus(0.94, 0.03, 0, h + 0.05, f - 0.05 - i * 0.73, TRIM, { upright: true, seg: 22, seg2: 4 }); k.box(2, h + 0.05, 0.5, 0, 0.05, f + 0.1, TRIM, { b: 0.02, ...C.stone }); pane(k, 1.6, 1.2, 0, 0.1, f + 0.37, 0, 0xd9c48a, { glow: 0.5 }); k.fine(() => { for (let i = -2; i <= 2; i++) slab(k, 0.035, 1.2, 0.03, i * 0.36, 0.1, f + 0.38, DARK); });
    k.cyl(1.3, 1.36, 0.3, 0, h + 0.2, b.z - 0.5, TRIM, { seg: 28, ...C.stone }).dome(1.24, 0, h + 0.5, b.z - 0.5, 0x6aa0b4, { seg: 24, glow: 0.16 }); k.fine(() => { for (let i = 0; i < 6; i++) k.torus(1.25, 0.018, 0, h + 0.5, b.z - 0.5, TRIM, { upright: true, ry: (i / 6) * Math.PI, seg: 30, seg2: 4 }); });
    k.box(2.3, 0.5, 0.1, 0, h + 0.28, f + 0.3, s.band, { b: 0.02 }); lettering(k, rnd, 6, { x: 0, y: h + 0.38, z: f + 0.36, w: 2.1, h: 0.3 }); for (const x of [-2.25, 2.25]) { for (const z of [-2, -1, 0]) cooler(k, fittings, x, h + 0.08, z, 0.55); vent(k, fittings, x * 0.75, h + 0.08, 0.9, 0.14); }
    for (const x of [-2.4, -1.4, 1.4, 2.4]) { k.box(0.5, 0.18, 0.5, x, 0.04, 2.45, 0x8f8b80, { b: 0.02, ...C.stone }); k.cyl(0.04, 0.05, 0.5, x, 0.1, 2.45, 0x6a4b32, { seg: 7 }).sphere(0.3, x, 0.78, 2.45, 0x46652f, { seg: 8, seg2: 6, flat: true, ...C.rough }); } return h + 1.1;
  },
  stadium(k, v, rnd) {
    const seats = pick([[0xb23a2c, 0xd8d2c4], [0x2d5c86, 0xd8d2c4]], v), R = 3.78, r = 2.5, h = 1.75, o = { seg: 48, scale: [1, 1, 0.84] }, deep = 0.84; plot(k, 8, 0x8f8b80); slab(k, 4.9, 0.03, 4, 0, 0.05, 0, 0x8c5a3c, { ...C.rough, scale: [1, 1, 1] });
    // The stands: an outer wall, then rows of seats that step down to the pitch.
    k.lathe([[R, 0], [R, h], [R - 0.16, h], [R - 0.16, h - 0.15]], 0, 0.05, 0, 0xb7b1a2, { ...o, ...C.stone }); const rows = 7; for (let i = 0; i < rows; i++) { const a = R - 0.16 - (i * (R - 0.16 - r)) / rows, b = R - 0.16 - ((i + 1) * (R - 0.16 - r)) / rows, y = h - 0.15 - (i * (h - 0.45)) / rows, z = h - 0.15 - ((i + 1) * (h - 0.45)) / rows; k.lathe([[a, y], [b, y], [b, z]], 0, 0.05, 0, seats[i === 3 ? 1 : 0], { ...o, ...C.rough }); } k.lathe([[r, 0.3], [r - 0.06, 0.3], [r - 0.06, 0]], 0, 0.05, 0, TRIM, o);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a) * deep; k.rod([x * (R - 0.2), h - 0.07, z * (R - 0.2)], [x * (r + 0.02), 0.38, z * (r + 0.02)], 0.035, 0xc9c5ba, { seg: 4 }); slab(k, 0.16, h + 0.1, 0.16, x * (R + 0.02), 0.04, z * (R + 0.02), 0x9a958a, { ry: a, ...C.stone }); pane(k, 0.55, 0.5, Math.sin(a + 0.157) * (R + 0.02), 0.1, Math.cos(a + 0.157) * deep * (R + 0.03), (a + 0.157) / QUARTER, i % 5 ? 0x2c2b29 : 0xd9b87a, { glow: i % 5 ? 0 : 0.5 }); }
    // A roof over the upper rows, open above the pitch.
    k.lathe([[R + 0.1, h + 0.62], [R + 0.1, h + 0.7], [R - 1.05, h + 0.95], [R - 1.05, h + 0.87], [R + 0.1, h + 0.62]], 0, 0.05, 0, 0xd6d3c8, { ...o, ...C.tin }); for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a) * deep; k.rod([x * (R - 0.06), h, z * (R - 0.06)], [x * (R - 0.06), h + 0.75, z * (R - 0.06)], 0.035, STEEL, { metal: 0.5 }); }
    const w = 3.3, d = 2.1; for (let i = 0; i < 8; i++) slab(k, w / 8, 0.02, d, (i - 3.5) * (w / 8), 0.08, 0, i % 2 ? 0x4f7a34 : 0x5d8a3e, C.rough); const line = (lw, ld, x, z) => slab(k, lw, 0.012, ld, x, 0.1, z, 0xeee9da, { glow: 0.1 }); for (const q of [-1, 1]) { line(w - 0.1, 0.03, 0, q * (d / 2 - 0.06)); line(0.03, d - 0.1, q * (w / 2 - 0.06), 0); line(0.03, 1, q * 1.18, 0); for (const z of [-0.5, 0.5]) line(0.42, 0.03, q * 1.38, z); for (const z of [-0.24, 0.24]) k.cyl(0.018, 0.018, 0.24, q * 1.6, 0.1, z, 0xf2efe6, { seg: 6 }); k.rod([q * 1.6, 0.34, -0.24], [q * 1.6, 0.34, 0.24], 0.018, 0xf2efe6); } line(0.03, d - 0.1, 0, 0); k.torus(0.36, 0.015, 0, 0.105, 0, 0xeee9da, { seg: 26, seg2: 4 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const px = x * 3.5, pz = z * 3.5; k.cyl(0.05, 0.09, 3.6, px, 0.04, pz, STEEL, { seg: 8, metal: 0.5 }); const a = Math.atan2(-px, -pz); k.box(0.95, 0.55, 0.08, px, 3.5, pz, DARK, { ry: a, b: 0.01 }); for (const u of [-0.3, 0, 0.3]) for (const y of [3.64, 3.9]) pane(k, 0.22, 0.18, px + Math.cos(a) * u + Math.sin(a) * 0.05, y, pz - Math.sin(a) * u + Math.cos(a) * 0.05, a / QUARTER, 0xfff4d8, { glow: 1.3 }); ladder(k, fittings, px, 0.2, 3.3, pz, 0, z); }
    k.box(1.3, 0.62, 0.14, 0, h + 0.75, 2.5, DARK, { b: 0.02 }); pane(k, 1.14, 0.46, 0, h + 0.83, 2.42, 2, 0xd88a2a, { glow: 0.7 }); k.box(1.9, 0.36, 0.1, 0, 1.15, R * deep + 0.1, seats[0], { b: 0.02 }); lettering(k, rnd, 6, { x: 0, y: 1.22, z: R * deep + 0.16, w: 1.7, h: 0.22 }); return h + 0.7;
  },
  factory(k, v, rnd) {
    const s = pick([{ wall: 0x8c5444, tin: 0x7f8a8c }, { wall: 0x8a8478, tin: 0x6d7f6b }], v), b = { x: -0.65, z: -0.5, w: 4.3, d: 4.2 }, h = 1.5; plot(k, 6, 0x77746b); k.box(b.w, h, b.d, b.x, 0.05, b.z, s.wall, { b: 0.015, ...C.brick }); windows(k, rnd, b, { y: 0.5, h: 0.66, w: 0.5, every: 0.72, lit: 0.35, glass: 0x4a5c5c, skip: (t, f, i) => t === 0 && (i === 1 || i === 2) }); slab(k, b.w + 0.04, 0.1, b.d + 0.04, b.x, h, b.z, TRIM, C.stone);
    // Saw teeth: steep glass to one side, a long slope of tin to the other.
    const n = 4, t = b.d / n; for (let i = 0; i < n; i++) { const z = b.z - b.d / 2 + t * (i + 0.5); k.prism([[-t / 2, 0], [t / 2, 0], [t / 2, 0.68]], b.w - 0.04, b.x, h + 0.1, z, s.tin, { b: 0.01, ...C.tin }); for (let q = 0; q < 6; q++) pane(k, b.w / 6 - 0.07, 0.46, b.x + (q - 2.5) * (b.w / 6), h + 0.2, z + t / 2 + 0.03, 0, rnd() < 0.5 ? 0xd9b87a : 0x5a7a82, { glow: 0.3 }); }
    const f = b.z + b.d / 2; pane(k, 1.5, 1, b.x - 0.72, 0.06, f + 0.02, 0, 0xd0a530); pane(k, 1.34, 0.92, b.x - 0.72, 0.06, f + 0.035, 0, 0x55595a, C.tin); slab(k, 1.8, 0.16, 0.5, b.x - 0.72, 0.04, f + 0.3, 0x8f8b80, C.stone);
    for (const [x, z, t] of [[2.3, -2.2, 5], [2.3, -1.2, 4.3]]) { k.box(0.8, 0.5, 0.8, x, 0.04, z, 0x85817a, { b: 0.02, ...C.stone }).cyl(0.2, 0.33, t, x, 0.5, z, 0x8f5644, { seg: 16, ...C.brick }); for (const q of [0.82, 0.94]) k.cyl(0.235 + (1 - q) * 0.1, 0.24 + (1 - q) * 0.1, 0.2, x, 0.5 + t * q - 0.1, z, 0xd8d2c4, { seg: 16, ...C.stone }); }
    for (const z of [0.05, 1.15]) { k.cyl(0.5, 0.5, 1.7, 2.3, 0.3, z, 0xb9bcb8, { seg: 20, metal: 0.3, ...C.tin }).cyl(0.05, 0.54, 0.3, 2.3, 2, z, 0x8b8d8a, { seg: 20, metal: 0.3 }).cyl(0.54, 0.54, 0.28, 2.3, 0.04, z, 0x85817a, { seg: 20, ...C.stone }); ladder(k, fittings, 2.3, 0.3, 1.6, z + 0.5, 0, 1); } k.rod([2.3, 2.1, 0.05], [2.3, 2.1, 1.15], 0.05, STEEL, { metal: 0.5 }).rod([1.9, 1.3, 0.05], [1.4, 1.3, 0.05], 0.08, STEEL, { metal: 0.5 }).rod([2.3, 1, -0.9], [2.3, 1, -0.3], 0.08, STEEL, { metal: 0.5 });
    crates(k, 0.5, 2.3, { team: 0x8a6a3a }); crates(k, -2.3, 2.3, { team: 0x4f6a7c }); for (const [x, z] of [[1.3, 2.4], [1.6, 2.2], [1.5, 2.6]]) drum(k, x, 0.05, z, pick([0x9c4a2c, 0x49606e, 0x6a6a3a], Math.round(x * 10))); return h + 0.8;
  },
  carpark(k, v, rnd) {
    const band = pick([0xb9b3a4, 0x8f9a9c, 0xc2a878], v), b = { z: -0.25, w: 4.6, d: 4 }, floors = 4, step = 0.72; plot(k, 5, 0x77756e); for (const x of [-2.15, -0.72, 0.72, 2.15]) for (const z of [-2.1, -0.85, 0.35, 1.6]) k.box(0.18, floors * step, 0.18, x, 0.04, z, 0x9a958a, { b: 0.02, ...C.stone }); k.box(1, floors * step + 0.7, 1, -1.75, 0.04, -1.7, band, { b: 0.02, ...C.stone }); k.box(3.9, floors * step - 0.2, 3.3, 0, 0.05, b.z, 0x1d1c1b, { b: 0.01 });
    for (let i = 1; i <= floors; i++) { const y = i * step; slab(k, b.w, 0.1, b.d, 0, y, b.z, 0x8b877c, C.stone); for (const q of [-1, 1]) k.box(b.w + 0.06, 0.28, 0.07, 0, y - 0.04, b.z + q * (b.d / 2), band, { b: 0.01, ...C.stone }).box(0.07, 0.28, b.d, q * (b.w / 2), y - 0.04, b.z, band, { b: 0.01, ...C.stone }); }
    for (let i = 1; i < floors; i++) for (let q = 0; q < 6; q++) if (rnd() < 0.7) slab(k, 0.36, 0.12, 0.05, -1.85 + q * 0.74, i * step + 0.24, b.z + b.d / 2 - 0.02, pick(PAINT, (rnd() * 6) | 0));
    const y = floors * step + 0.1; for (let q = 0; q < 6; q++) { k.fine(() => slab(k, 0.025, 0.012, 1.1, -1.05 + q * 0.64, y, 1, 0xe8e2cf)); if (q < 5 && rnd() < 0.7) parkedCar(k, -0.73 + q * 0.64, y, 1, 0, pick(PAINT, (rnd() * 6) | 0)); if (q < 4 && rnd() < 0.6) parkedCar(k, -0.6 + q * 0.68, y, -1.55, 2, pick(PAINT, (rnd() * 6) | 0)); }
    k.box(1.4, 0.7, 0.3, 1.2, 0.05, b.z + b.d / 2 - 0.1, 0x191715, { b: 0.01 }).box(1.5, 0.14, 0.4, 1.2, 0.72, b.z + b.d / 2, 0xd0a530, { b: 0.01 }); k.box(0.6, 0.6, 0.1, -1.75, floors * step + 0.95, -1.17, 0x2b5f9e, { b: 0.02 }); k.fine(() => { slab(k, 0.08, 0.4, 0.02, -1.85, floors * step + 1.05, -1.11, 0xf2f0e8, { glow: 0.7 }); slab(k, 0.2, 0.07, 0.02, -1.75, floors * step + 1.38, -1.11, 0xf2f0e8, { glow: 0.7 }); slab(k, 0.2, 0.07, 0.02, -1.75, floors * step + 1.2, -1.11, 0xf2f0e8, { glow: 0.7 }); slab(k, 0.07, 0.25, 0.02, -1.65, floors * step + 1.2, -1.11, 0xf2f0e8, { glow: 0.7 }); }); k.rod([0.45, 0.45, 1.95], [1.95, 0.5, 1.95], 0.025, 0xd8442e); return floors * step + 0.4;
  },
  cinema(k, v, rnd) {
    const s = pick([{ wall: 0x8a3f38, neon: 0xe8b33a }, { wall: 0x38566a, neon: 0xe0503c }, { wall: 0xb9a276, neon: 0x3ab0c8 }], v), b = { z: -0.35, w: 3.6, d: 3 }, h = 2.1, f = b.z + b.d / 2; plot(k, 4); k.box(b.w, h, b.d, 0, 0.05, b.z, s.wall, { b: 0.02, ...C.brick }); parapet(k, b, h + 0.05, TRIM, C.stone); k.box(3.3, 0.9, 1.9, 0, h, b.z - 0.5, s.wall, { b: 0.02, ...C.brick }); slab(k, 3.34, 0.06, 1.94, 0, h + 0.9, b.z - 0.5, 0x6c6a64, C.rough);
    k.box(2.9, 2.5, 0.22, 0, 0.05, f + 0.05, TRIM, { b: 0.03, ...C.stone }); for (const x of [-1.1, -0.75, 0.75, 1.1]) k.box(0.14, 2.7, 0.14, x, 0.05, f + 0.18, s.wall, { b: 0.02 }); k.box(0.3, 3.1, 0.5, 0, 0.9, f + 0.24, s.wall, { b: 0.04 }); k.fine(() => { for (let i = 0; i < 6; i++) for (const q of [1, 3]) pane(k, 0.3, 0.26, q === 1 ? 0.158 : -0.158, 1.5 + i * 0.38, f + 0.26, q, s.neon, { glow: 1.5 }); for (let i = 0; i < 9; i++) pane(k, 0.16, 0.16, 0, 1.3 + i * 0.28, f + 0.5, 0, i % 2 ? 0xfff0c8 : s.neon, { glow: 1.4 }); });
    k.box(2.7, 0.3, 0.75, 0, 0.86, f + 0.45, 0xbfb8a6, { b: 0.02 }); lettering(k, rnd, 9, { x: 0, y: 0.94, z: f + 0.84, w: 2.4, h: 0.15, color: 0x26221e, glow: 0 }); for (let i = 0; i < 14; i++) k.sphere(0.035, -1.3 + i * 0.2, 0.86, f + 0.8, 0xffd890, { glow: 0.8, seg: 6, seg2: 4 });
    for (const x of [-0.45, 0, 0.45]) pane(k, 0.38, 0.66, x, 0.1, f + 0.165, 0, 0xd9b87a, { glow: 0.5 }); for (const x of [-1.55, 1.55]) { pane(k, 0.42, 0.62, x, 0.4, f + PROUD, 0, GOLD); pane(k, 0.34, 0.54, x, 0.44, f + PROUD * 2, 0, pick(PAINT, v + (x > 0 ? 1 : 4)), { glow: 0.35 }); } windows(k, rnd, b, { y: 0.5, turns: [1, 3], every: 1, floors: 2 }); cooler(k, fittings, -0.8, h + 0.97, b.z - 0.6, 0.5); cooler(k, fittings, 0.6, h + 0.97, b.z - 0.6, 0.5); return h + 1;
  },
  villa(k, v, rnd) {
    const pool = (x, z, w, d) => { k.box(w + 0.24, 0.07, d + 0.24, x, 0, z, 0xc9bfa9, { b: 0.01, ...C.stone }); slab(k, w, 0.02, d, x, 0.065, z, 0x3f9ab0, { glow: 0.2 }); k.fine(() => { for (const q of [-1, 1]) slab(k, 0.2, 0.05, 0.5, x + q * 0.2, 0.07, z - d / 2 - 0.42, 0xe8e2d2); }); };
    if (v % 2) { // flat roofs and a lot of glass
      const wood = pick([0x8a6a48, 0x6a7a80], v >> 1), a = { x: -0.45, z: -0.7, w: 2.8, d: 1.9 }, c = { x: 0.55, z: -0.55, w: 1.9, d: 2.1 }; k.box(a.w, 0.8, a.d, a.x, 0.02, a.z, 0xd9d5ca, { b: 0.015, ...C.stone }); parapet(k, a, 0.82, 0xd9d5ca, C.stone, 0.1); k.box(c.w, 0.72, c.d, c.x, 0.86, c.z, wood, { b: 0.015, ...C.wood }); parapet(k, c, 1.58, 0xd9d5ca, C.stone, 0.1);
      for (const [b, y, w] of [[a, 0.14, 2], [c, 0.98, 1.5]]) for (const t of [0, 2]) { const [x, z] = wall(b, t).at(0, PROUD), [gx, gz] = wall(b, t).at(0, PROUD * 2); pane(k, w + 0.08, 0.58, x, y - 0.03, z, t, DARK); pane(k, w, 0.5, gx, y, gz, t, rnd() < 0.6 ? LIT : 0x35505c, { glow: 0.4 }); } k.cyl(0.04, 0.04, 0.84, 1.35, 0.02, 0.4, STEEL, { seg: 8 }); pool(-0.4, 1.05, 1.5, 0.75); slab(k, 0.9, 0.03, 1.7, 1.35, 0, 1.1, 0x8f8b80, C.stone); parkedCar(k, 1.35, 0.02, 1.15, 0, pick(PAINT, v)); hedge(k, 3.8, 0.16, 0, -1.86, 0.3); hedge(k, 0.16, 3.6, -1.86, 0, 0.3); bush(k, 0.22, -1.5, 1.6); return 1.7;
    }
    const s = pick(HOMES, (v >> 1) * 2 + 1), b = { x: 0.1, z: -0.65, w: 3, d: 1.7 }, g = { x: -0.75, z: 0.25, w: 1.25, d: 1.5 }, h = FLOOR * 2; k.box(b.w, h + 0.3, b.d, b.x, -0.26, b.z, s.wall, { b: 0.012, ...s.skin }).box(g.w, h + 0.3, g.d, g.x, -0.26, g.z, s.wall, { b: 0.012, ...s.skin }); gable(k, { ...b, y: h + 0.03, rise: 0.66, color: s.roof, side: s.wall, ends: s.skin });
    k.prism([[-g.w / 2, 0], [g.w / 2, 0], [0, 0.55]], g.d, g.x, h + 0.03, g.z, s.wall, { ry: QUARTER, b: 0.004, ...s.skin }); const sl = Math.atan2(0.55, g.w / 2), l = (g.w / 2 + 0.12) / Math.cos(sl); for (const q of [-1, 1]) k.box(l, 0.07, g.d + 0.2, g.x + (q * Math.cos(sl) * l) / 2, h + 0.03 + 0.55 - (Math.sin(sl) * l) / 2 - 0.02, g.z, s.roof, { rz: -q * sl, b: 0.012, ...C.tiles });
    windows(k, rnd, b, { y: 0.32, floors: 2, turns: [0, 1, 2, 3], skip: (t, f, i) => t === 0 && i < 2 }); windows(k, rnd, g, { y: 0.32, floors: 2, turns: [0, 1, 3], every: 0.5 }); entrance(k, b, 0, 0.3, { color: s.door }); stackOf(k, 1.1, b.z - 0.3, h + 0.2, 0.65); stackOf(k, -0.9, b.z - 0.3, h + 0.2, 0.65); pool(0.95, 1.1, 1, 0.7); slab(k, 0.34, 0.03, 1.5, 0.28, -0.01, 1.05, 0x9a958a, C.stone); hedge(k, 1.7, 0.16, -1, 1.86, 0.28); hedge(k, 1.2, 0.16, 1.2, 1.86, 0.28); hedge(k, 0.16, 3.6, -1.86, 0, 0.28); hedge(k, 0.16, 3.6, 1.86, 0, 0.28); bush(k, 0.2, -1.5, 1.4); return h + 0.7;
  },
  firehouse(k, v, rnd) {
    const b = { z: -0.4, w: 3.6, d: 2.7 }, h = FLOOR * 2 + 0.2, f = b.z + b.d / 2, t = { x: -1.35, z: -1.3, w: 0.85, d: 0.85 }, brick = 0x96483a; plot(k, 4, 0x8b887f); k.box(b.w, h, b.d, 0, 0.05, b.z, brick, { b: 0.015, ...C.brick }); slab(k, b.w + 0.05, 0.08, b.d + 0.05, 0, 0.92, b.z, TRIM, C.stone); parapet(k, b, h + 0.05, TRIM, C.stone);
    for (const x of [-1.15, 0, 1.15]) { pane(k, 0.98, 0.84, x, 0.05, f + PROUD, 0, TRIM); pane(k, 0.86, 0.76, x, 0.05, f + PROUD * 2, 0, x ? 0xb5281e : 0x191715, C.tin); if (x) for (let i = 0; i < 3; i++) pane(k, 0.2, 0.12, x + (i - 1) * 0.26, 0.56, f + PROUD * 3, 0, LIT, { glow: 0.4 }); } windows(k, rnd, b, { y: 1.1, floors: 1, every: 0.6, turns: [0, 1, 2, 3] }); windows(k, rnd, b, { y: 0.34, floors: 1, every: 0.8, turns: [1, 2, 3] });
    k.box(t.w, 3.3, t.d, t.x, 0.05, t.z, brick, { b: 0.015, ...C.brick }); for (const q of [0, 1, 2, 3]) { const [x, z] = wall(t, q).at(0, PROUD); pane(k, 0.4, 0.5, x, 2.6, z, q, 0x191715); } k.cyl(0.05, 0.68, 0.5, t.x, 3.35, t.z, 0x4c5057, { seg: 4, ry: Math.PI / 4, flat: true, ...C.tiles });
    // The engine stands outside, ready to go.
    const red = 0xb5281e, y = 0.14; k.box(0.5, 0.34, 1.05, 0, y, 1.42, red, { b: 0.03 }).box(0.5, 0.3, 0.34, 0, y + 0.1, 1.76, red, { b: 0.03 }); pane(k, 0.42, 0.16, 0, y + 0.22, 1.935, 0, 0x1f2a30); for (const q of [-1, 1]) { k.rod([q * 0.13, y + 0.42, 0.9], [q * 0.13, y + 0.48, 1.75], 0.02, 0xd8d8d2, { metal: 0.6 }); for (const z of [1.1, 1.7]) k.cyl(0.11, 0.11, 0.08, q * 0.24, 0.13, z, 0x1f1d1b, { axis: 'x', seg: 12 }); } k.box(0.26, 0.05, 0.06, 0, y + 0.41, 1.7, 0x3a7ae0, { glow: 1.2, b: 0.01 });
    lettering(k, rnd, 6, { x: 0, y: 1.02 - 0.08, z: f + 0.05, w: 1.6, h: 0.1, color: 0x8a2a20, glow: 0 }); k.flag(1.6, h + 0.05, 0.6, red, { h: 0.9, w: 0.5, t: 0.32 }); cooler(k, fittings, 0.9, h + 0.08, -0.9, 0.5); return h + 0.3;
  },
};
/** How many looks each of them comes in. */
export const LARGE_LOOKS = { highrise: 6, towerblock: 6, hotel: 3, mall: 3, stadium: 2, factory: 2, carpark: 3, cinema: 3, villa: 4 };
