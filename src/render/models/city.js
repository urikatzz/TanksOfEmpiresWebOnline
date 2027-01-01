import * as THREE from 'three';
import { CITY } from '../../core/config.js';
import { GeoKit } from '../GeoKit.js';
import { SURFACE } from '../TextureLibrary.js';
import { antenna, cooler, drum, ladder, vent } from './fittings.js';
import { crates } from './masonry.js';

/**
 * Everything that stands in a city. Each type comes in a few looks; the front faces +z. Windows are
 * flat panes instead of boxes, as a street has hundreds of them in view.
 */
const { brick, concrete, corrugated, planks, rough, tiles } = SURFACE;
const TRIM = 0xd8d2c4, DARK = 0x2c2b29, GLASS = 0x263640, LIT = 0xe2b466, STEEL = 0x6f7375, LEAF = 0x3d5a2a, STONE = 0xb5ab96, GOLD = 0xc9a04a;
/** How many floors are lit, how high a floor is, and how far windows stand out of a wall. */
const LIGHTS_ON = 0.3, FLOOR = 0.72, PROUD = 0.016;
const QUARTER = Math.PI / 2, fittings = { trim: 0x4a4b4a, metal: STEEL, dark: DARK, team: 0x8a8274, age: 2 };

const C = { brick: { surface: brick }, stone: { surface: concrete }, tiles: { surface: tiles }, tin: { surface: corrugated }, rough: { surface: rough }, wood: { surface: planks } };
/** Random numbers that are the same for the same model every time. */
const dice = (seed) => { let s = (seed * 7919 + 131) % 233280; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };

/** A flat pane that looks along `turn`, in quarter turns from +z. */
const pane = (k, w, h, x, y, z, turn, color, o = {}) => k.solid(`pane${w.toFixed(3)},${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h), color, x, y + h / 2, z, { ...o, ry: turn * QUARTER });
/** A plain block without bevels, for small things. */
const slab = (k, w, h, d, x, y, z, color, o = {}) => k.solid(`slab${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`, () => new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o);

/** The four sides of a block: where its wall is, how wide it is, and a point on it. */
const wall = ({ x = 0, z = 0, w, d }, turn) => { const wide = turn % 2 ? d : w, out = (turn % 2 ? w : d) / 2, sn = [0, 1, 0, -1][turn], cs = [1, 0, -1, 0][turn]; return { wide, at: (side, off) => [x + sn * (out + off) + cs * side, z + cs * (out + off) - sn * side] }; };

/** One window: a frame, the glass in front of it, and a sill. Some are lit. */
function glaze(k, rnd, face, turn, side, y, w, h, { frame = TRIM, glass = GLASS, lit = LIGHTS_ON, sill = true } = {}) {
  const on = rnd() < lit, [fx, fz] = face.at(side, PROUD), [gx, gz] = face.at(side, PROUD * 2);
  pane(k, w + 0.07, h + 0.07, fx, y - 0.035, fz, turn, frame); pane(k, w, h, gx, y, gz, turn, on ? LIT : glass, { glow: on ? 0.5 : 0.03 });
  k.fine(() => { const [bx, bz] = face.at(side, PROUD * 2.6); pane(k, 0.022, h, bx, y, bz, turn, frame); if (sill) { const [sx, sz] = face.at(side, 0.03); slab(k, turn % 2 ? 0.08 : w + 0.12, 0.035, turn % 2 ? w + 0.12 : 0.08, sx, y - 0.06, sz, frame); } });
}
/** Rows of windows on some sides of a block. `skip` leaves room for doors: it gets the side, the floor and the column. */
function windows(k, rnd, block, { y = 0.3, floors = 1, step = FLOOR, turns = [0, 1, 2, 3], w = 0.26, h = 0.36, every = 0.55, skip = () => false, ...look }) {
  for (const turn of turns) { const face = wall(block, turn), n = Math.max(1, Math.floor((face.wide - 0.25) / every)); for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) if (!skip(turn, f, i, n)) glaze(k, rnd, face, turn, (i - (n - 1) / 2) * every, y + f * step, w, h, look); }
}
/** One long band of glass around every floor. */
function ribbons(k, rnd, block, { y, floors, step = FLOOR, h = 0.4, bays = 5, glass = 0x2f4654, turns = [0, 1, 2, 3], lit = 0.2 }) {
  for (const turn of turns) { const face = wall(block, turn), w = (face.wide - 0.2) / bays; for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i++) { const on = rnd() < lit, [x, z] = face.at((i - (bays - 1) / 2) * w, PROUD); pane(k, w - 0.035, h, x, y + f * step, z, turn, on ? LIT : glass, { glow: on ? 0.42 : 0.05 }); } }
}
function entrance(k, block, turn, side, { w = 0.34, h = 0.58, color = 0x5b3524, y = 0.06, roof = true, frame = TRIM } = {}) {
  const face = wall(block, turn), [fx, fz] = face.at(side, PROUD), [dx, dz] = face.at(side, PROUD * 2), [sx, sz] = face.at(side, 0.14), deep = turn % 2; pane(k, w + 0.1, h + 0.06, fx, y, fz, turn, frame); pane(k, w, h, dx, y, dz, turn, color);
  slab(k, deep ? 0.3 : w + 0.2, 0.08, deep ? w + 0.2 : 0.3, sx, 0, sz, 0x9a958a, C.stone); if (roof) slab(k, deep ? 0.34 : w + 0.24, 0.05, deep ? w + 0.24 : 0.34, sx, y + h + 0.08, sz, frame);
}
/** A roof with its ridge along x, gables included. `rise` is how much higher the ridge is than the eaves. */
function gable(k, { x = 0, z = 0, w, d, y, rise, color, side, over = 0.14, skin = C.tiles, ends = C.brick }) {
  const slope = Math.atan2(rise, d / 2), long = (d / 2 + over) / Math.cos(slope), t = 0.07;
  k.prism([[-d / 2, 0], [d / 2, 0], [0, rise]], w - 0.02, x, y, z, side, { b: 0.004, ...ends });
  for (const s of [-1, 1]) k.box(w + over * 2, t, long, x, y + rise - (Math.sin(slope) * long) / 2 - t * 0.35, z + (s * Math.cos(slope) * long) / 2, color, { rx: s * slope, b: 0.012, ...skin });
  slab(k, w + over * 2, 0.05, 0.1, x, y + rise, z, color, C.rough);
}
/** A low wall around a flat roof, and the gravel inside it. */
function parapet(k, { x = 0, z = 0, w, d }, y, color, o, h = 0.14) {
  const t = 0.09; slab(k, w - 0.04, 0.03, d - 0.04, x, y, z, 0x6c6a64, C.rough); for (const s of [-1, 1]) k.box(w + 0.06, h, t, x, y, z + s * (d / 2 - t / 2 + 0.03), color, { b: 0.012, ...o }).box(t, h, d + 0.06 - 2 * t, x + s * (w / 2 - t / 2 + 0.03), y, z, color, { b: 0.012, ...o });
}
/** The ground a house stands on. It reaches down a little, as no ground is quite level. */
const plot = (k, n, color = 0x8f8b80, h = 0.05, o = C.stone) => k.box(n - 0.06, 0.3 + h, n - 0.06, 0, -0.3, 0, color, { b: 0.02, ...o });
const stackOf = (k, x, z, y, h) => { k.box(0.24, h, 0.24, x, y, z, 0x7c4a39, { b: 0.01, ...C.brick }); slab(k, 0.3, 0.05, 0.3, x, y + h, z, 0x8f8b80, C.stone); k.fine(() => { for (const d of [-0.05, 0.06]) k.cyl(0.035, 0.045, 0.1, x + d, y + h + 0.05, z, 0x8a4f38, { seg: 8 }); }); };
const hedge = (k, w, d, x, z, h = 0.22) => k.box(w, h, d, x, 0, z, LEAF, { b: 0.05, ...C.rough });
const bush = (k, r, x, z) => k.sphere(r, x, r * 0.7, z, 0x46652f, { seg: 7, seg2: 5, flat: true, ...C.rough });
/** The letter H, for a sign or a landing pad lying flat. */
function letterH(k, x, y, z, size, color, flat = false, o = {}) { const t = size * 0.2; for (const s of [-1, 1]) flat ? slab(k, t, 0.02, size, x + s * size * 0.32, y, z, color, o) : slab(k, t, size, 0.03, x + s * size * 0.32, y, z, color, o); if (flat) slab(k, size * 0.5, 0.02, t, x, y, z, color, o); else slab(k, size * 0.5, t, 0.03, x, y + size * 0.4, z, color, o); }

/** Wall, roof and door colours, and what the walls are made of. */
const HOMES = [
  { wall: 0x96543f, roof: 0x5a4a46, door: 0x2f4f5d, skin: C.brick }, { wall: 0xcfc0a0, roof: 0x93492f, door: 0x6a2f24, skin: C.stone }, { wall: 0xd3d0c6, roof: 0x4c5057, door: 0x8b2f27, skin: C.stone },
  { wall: 0x7d5a48, roof: 0x8a4630, door: 0xd0c8b4, skin: C.brick }, { wall: 0x8ea0a6, roof: 0x55504e, door: 0xd6d0c2, skin: C.wood }, { wall: 0xbf9f62, roof: 0x77402d, door: 0x3f4f38, skin: C.stone },
];
const SHOPS = [{ wall: 0x94584a, sign: 0xb23a2c, skin: C.brick }, { wall: 0xc4b99e, sign: 0x2d6a8c, skin: C.stone }, { wall: 0x857a6c, sign: 0x3f7a48, skin: C.brick }, { wall: 0xb9b6ac, sign: 0xc98a24, skin: C.stone }];
const BLOCKS = [{ wall: 0xb9ab90, band: 0x8c7f68, skin: C.stone }, { wall: 0x93584a, band: 0xc9c0ac, skin: C.brick }, { wall: 0x9ba29f, band: 0x6d7a80, skin: C.stone }];

const MAKERS = {
  house(k, v, rnd) {
    const s = HOMES[v % HOMES.length], two = v % 3 === 2, b = { x: v % 3 === 1 ? -0.38 : 0, z: -0.2, w: v % 3 === 1 ? 1.75 : 2.2, d: 1.6 }, h = two ? FLOOR * 2 : 0.86;
    k.box(b.w + 0.1, 0.36, b.d + 0.1, b.x, -0.3, b.z, 0x85817a, { b: 0.01, ...C.stone }).box(b.w, h, b.d, b.x, 0.04, b.z, s.wall, { b: 0.012, ...s.skin });
    windows(k, rnd, b, { y: 0.34, floors: two ? 2 : 1, skip: (t, f, i, n) => t === 0 && f === 0 && i === (n >> 1) }); entrance(k, b, 0, b.w > 2 ? 0 : 0.28, { color: s.door });
    gable(k, { ...b, y: h + 0.03, rise: 0.62, color: s.roof, side: s.wall, ends: s.skin }); stackOf(k, b.x - b.w * 0.3, b.z - 0.25, h + 0.25, 0.55);
    for (const t of [1, 3]) { const f = wall(b, t); glaze(k, rnd, f, t, 0, h + 0.14, 0.2, 0.22); }
    if (v % 3 === 1) { const g = { x: 0.95, z: -0.15, w: 0.92, d: 1.3 }; k.box(g.w, 0.95, g.d, g.x, -0.25, g.z, s.wall, { b: 0.012, ...s.skin }).box(g.w + 0.1, 0.07, g.d + 0.14, g.x, 0.7, g.z, s.roof, { b: 0.012, ...C.rough }); pane(k, 0.7, 0.52, g.x, 0.02, g.z + g.d / 2 + PROUD, 0, 0xd0ccc0, C.tin); slab(k, 0.8, 0.03, 0.85, g.x, -0.01, 1, 0x8f8b80, C.stone); }
    // The garden: a path to the door, hedges along the street, and something at the back.
    const px = b.w > 2 ? 0 : b.x + 0.28; slab(k, 0.34, 0.03, 0.86, px, -0.01, 1.05, 0x9a958a, C.stone); hedge(k, px + 1.18, 0.16, (px - 1.42 - 0.24) / 2, 1.36); if (v % 3 !== 1) hedge(k, 1.18 - px, 0.16, (px + 0.24 + 1.42) / 2, 1.36);
    bush(k, 0.17, b.x - b.w / 2 + 0.1, 0.85); k.fine(() => { for (const d of [-1, 1]) for (let i = 0; i < 7; i++) slab(k, 0.03, 0.26, 0.03, d * 1.42, 0, -1.4 + i * 0.4, 0xb9b2a0); for (const d of [-1, 1]) slab(k, 0.02, 0.03, 2.5, d * 1.42, 0.18, -0.2, 0xb9b2a0); });
    return h + 0.7;
  },
  terrace(k, v, rnd) {
    const s = HOMES[(v * 2 + 3) % HOMES.length], b = { z: -0.14, w: 1.9, d: 1.55 }, h = FLOOR * 2 + 0.06;
    k.box(b.w, h + 0.26, b.d, 0, -0.26, b.z, s.wall, { b: 0.01, ...s.skin }); slab(k, b.w + 0.02, 0.05, b.d + 0.02, 0, FLOOR + 0.06, b.z, TRIM);
    windows(k, rnd, b, { y: 0.32, floors: 2, turns: [0, 2], skip: (t, f, i) => t === 0 && f === 0 && i === 0 }); entrance(k, b, 0, -0.55, { color: s.door, w: 0.3 }); gable(k, { ...b, y: h, rise: 0.5, color: s.roof, side: s.wall, ends: s.skin, over: 0.05 });
    if (v % 2) { k.box(0.72, 0.6, 0.26, 0.35, 0.02, b.z + b.d / 2 + 0.1, TRIM, { b: 0.02 }); pane(k, 0.58, 0.34, 0.35, 0.2, b.z + b.d / 2 + 0.247, 0, LIT, { glow: 0.4 }); } else k.box(0.4, 0.42, 0.5, 0.35, h + 0.05, b.z + 0.42, TRIM, { b: 0.02, ...C.stone });
    stackOf(k, 0.68, b.z, h + 0.2, 0.5); slab(k, 0.5, 0.05, 0.3, -0.5, -0.02, 0.82, 0x9a958a, C.stone); return h + 0.5;
  },
  shop(k, v, rnd) {
    const s = SHOPS[v % SHOPS.length], b = { z: -0.18, w: 2.8, d: 2.3 }, two = v % 2, h = two ? 1.6 : 0.98; plot(k, 3);
    k.box(b.w, h, b.d, 0, 0.04, b.z, s.wall, { b: 0.012, ...s.skin }); parapet(k, b, h + 0.04, s.wall, s.skin); const f = b.z + b.d / 2;
    for (const x of [-0.82, 0.82]) { pane(k, 1.06, 0.56, x, 0.12, f + PROUD, 0, DARK); pane(k, 0.98, 0.48, x, 0.16, f + PROUD * 2, 0, rnd() < 0.7 ? 0xd9b87a : GLASS, { glow: 0.45 }); } entrance(k, b, 0, 0, { color: 0x3a4a50, w: 0.36, roof: false, frame: DARK });
    for (let i = 0; i < 14; i++) k.box(0.192, 0.03, 0.5, -1.25 + i * 0.192, 0.7, f + 0.22, i % 2 ? 0xd9d3c4 : s.sign, { rx: 0.42, b: 0.004, ...C.rough });
    k.box(2.5, 0.22, 0.07, 0, two ? 0.86 : 0.84, f + 0.03, s.sign, { b: 0.015 }); k.fine(() => { for (let i = 0; i < 5; i++) slab(k, 0.1 + rnd() * 0.16, 0.09, 0.02, -0.72 + i * 0.36, two ? 0.925 : 0.905, f + 0.075, 0xf0e6cc, { glow: 0.5 }); });
    if (two) windows(k, rnd, b, { y: 1.18, h: 0.3, turns: [0] }); windows(k, rnd, b, { y: 0.4, turns: [1, 2, 3], floors: two ? 2 : 1, every: 0.8 });
    cooler(k, fittings, -0.7, h + 0.07, -0.4, 0.46); vent(k, fittings, 0.5, h + 0.07, -0.7, 0.1); k.fine(() => { slab(k, 0.5, 0.2, 0.2, -1.1, 0.04, 1.24, 0x7a5230, C.wood); for (const x of [-1.25, -1.1, -0.95]) bush(k, 0.07, x, 1.24); }); return h + 0.2;
  },
  flats(k, v, rnd) {
    const s = BLOCKS[v % BLOCKS.length], floors = 4 + (v % 2), b = { z: -0.2, w: 3.5, d: 2.7 }, h = floors * FLOOR + 0.12; plot(k, 4);
    k.box(b.w, h, b.d, 0, 0.04, b.z, s.wall, { b: 0.015, ...s.skin }); for (let f = 1; f < floors; f++) slab(k, b.w + 0.03, 0.05, b.d + 0.03, 0, f * FLOOR + 0.06, b.z, s.band, C.stone);
    windows(k, rnd, b, { y: 0.3, floors, turns: [1, 2, 3], every: 0.62 }); windows(k, rnd, b, { y: 0.3, floors, turns: [0], every: 0.56, skip: (t, f, i, n) => f === 0 && Math.abs(i - (n - 1) / 2) < 0.6 }); entrance(k, b, 0, 0, { w: 0.5, h: 0.6, color: 0x35474d });
    const f = b.z + b.d / 2; for (let i = 1; i < floors; i++) for (const x of [-1.12, 1.12]) { slab(k, 0.98, 0.05, 0.42, x, i * FLOOR + 0.08, f + 0.21, s.band, C.stone); k.box(0.98, 0.2, 0.035, x, i * FLOOR + 0.13, f + 0.41, s.band, { b: 0.008, ...C.tin }); if (rnd() < 0.3) k.fine(() => slab(k, 0.3, 0.16, 0.02, x + rnd() * 0.4 - 0.2, i * FLOOR + 0.26, f + 0.44, [0xa84a3c, 0xd6cfbd, 0x46708a][(rnd() * 3) | 0], C.rough)); }
    parapet(k, b, h + 0.04, s.band, C.stone); k.box(0.9, 0.42, 0.8, 0.7, h, -0.5, s.wall, { b: 0.015, ...s.skin }); cooler(k, fittings, -0.9, h + 0.07, -0.6, 0.42); antenna(k, fittings, 1, h + 0.4, -0.6, 0.6); for (const x of [-1.5, 1.5]) bush(k, 0.2, x, 1.5); return h + 0.3;
  },
  office(k, v, rnd) {
    const look = [[0xa9a69b, 0x2f4654], [0x6c747b, 0x3d5c6c], [0x9a7f68, 0x2b3c44]][v % 3], floors = 5 + (v % 2), b = { z: -0.12, w: 3.4, d: 3.1 }, h = floors * FLOOR + 0.15; plot(k, 4);
    k.box(b.w, h, b.d, 0, 0.04, b.z, look[0], { b: 0.02, ...C.stone }); ribbons(k, rnd, b, { y: 0.28 + FLOOR, floors: floors - 1, glass: look[1] }); ribbons(k, rnd, b, { y: 0.1, floors: 1, h: 0.56, bays: 4, glass: look[1], lit: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.16, h, 0.16, sx * (b.w / 2 - 0.02), 0.04, b.z + sz * (b.d / 2 - 0.02), look[0], { b: 0.02, ...C.stone }); k.box(1.3, 0.07, 0.55, 0, 0.72, b.z + b.d / 2 + 0.24, DARK, { b: 0.015 }); for (const x of [-0.55, 0.55]) k.cyl(0.03, 0.03, 0.7, x, 0.03, b.z + b.d / 2 + 0.44, STEEL, { seg: 8, metal: 0.6 });
    parapet(k, b, h + 0.04, look[0], C.stone, 0.2); cooler(k, fittings, -0.7, h + 0.07, -0.5, 0.6); cooler(k, fittings, 0.2, h + 0.07, -0.5, 0.6); k.box(0.8, 0.4, 0.7, 0.95, h, 0.3, look[0], { b: 0.02, ...C.stone }); antenna(k, fittings, 1.1, h + 0.4, 0.3, 0.8); return h + 0.4;
  },
  tower(k, v, rnd) {
    const [frame, glass] = [[0x596670, 0x3c6075], [0x8f8a7c, 0x35505c], [0x3f464c, 0x4a6a62]][v % 3], low = { w: 3.5, d: 3.5 }, mid = { w: 2.7, d: 2.7 }, top = { w: 1.9, d: 1.9 }; plot(k, 4);
    const tier = (b, y, floors, bays) => { k.box(b.w, floors * 0.62 + 0.1, b.d, 0, y, 0, frame, { b: 0.02, ...C.stone }); ribbons(k, rnd, b, { y: y + 0.1, floors, step: 0.62, h: 0.5, bays, glass, lit: 0.28 }); return y + floors * 0.62 + 0.1; };
    let y = tier(low, 0.04, 2, 6); parapet(k, low, y, frame, C.stone, 0.1); y = tier(mid, y, 5, 5); parapet(k, mid, y, frame, C.stone, 0.1); y = tier(top, y, 3, 4); parapet(k, top, y, frame, C.stone, 0.14);
    entrance(k, low, 0, 0, { w: 0.9, h: 0.62, color: 0xd9b87a, frame: DARK }); k.box(0.8, 0.3, 0.8, 0, y, 0, frame, { b: 0.02, ...C.stone }).cyl(0.02, 0.05, 1.1, 0, y + 0.3, 0, STEEL, { seg: 7, metal: 0.5 }).sphere(0.05, 0, y + 1.42, 0, 0xff3a26, { glow: 1.6, seg: 8, seg2: 6 }); cooler(k, fittings, -0.55, y + 0.04, 0.55, 0.36); return y + 0.5;
  },
  warehouse(k, v, rnd) {
    const color = [0x7f8a8c, 0x8c6f52, 0x6d7f6b][v % 3], b = { w: 3.6, d: 2.9, z: -0.3 }, h = 1.15; plot(k, 4, 0x7f7c73);
    k.box(b.w, h, b.d, 0, 0.04, b.z, color, { b: 0.015, ...C.tin }); slab(k, b.w + 0.03, 0.22, b.d + 0.03, 0, 0.03, b.z, 0x807c72, C.stone); gable(k, { ...b, y: h + 0.03, rise: 0.5, color: 0x8b8d8a, side: color, skin: C.tin, ends: C.tin, over: 0.1 });
    const f = b.z + b.d / 2; for (const x of [-0.85, 0.85]) { pane(k, 1.2, 0.9, x, 0.05, f + 0.022, 0, 0xd0a530); pane(k, 1.06, 0.82, x, 0.05, f + 0.034, 0, 0x55595a, C.tin); } windows(k, rnd, b, { y: 0.78, h: 0.2, w: 0.4, turns: [1, 2, 3], every: 0.75, sill: false });
    crates(k, -1.45, 1.5, { team: 0x4f6a7c }); drum(k, 1.5, 0.05, 1.5, 0x9c4a2c); drum(k, 1.2, 0.05, 1.62, 0x49606e); for (const x of [-0.9, 0.9]) vent(k, fittings, x, h + 0.42, b.z, 0.13); return h + 0.6;
  },
  station(k, v) {
    plot(k, 4, 0x77756e); const red = [0xb5342a, 0x2b6b9a][v % 2], b = { x: -0.1, z: -1.25, w: 3.2, d: 1.2 }; k.box(b.w, 0.9, b.d, b.x, 0.04, b.z, 0xc9c4b6, { b: 0.015, ...C.stone }).box(b.w + 0.1, 0.17, b.d + 0.1, b.x, 0.9, b.z, red, { b: 0.02, ...C.stone });
    for (const x of [-1.1, 0.1]) { pane(k, 1.1, 0.5, x, 0.18, b.z + b.d / 2 + PROUD, 0, 0xe0c184, { glow: 0.5 }); } entrance(k, b, 0, 1.25, { color: 0x3a4a50, frame: DARK, roof: false });
    k.box(3.3, 0.2, 1.8, 0, 1.3, 0.75, 0xc4c0b4, { b: 0.02, ...C.stone }).box(3.36, 0.1, 1.86, 0, 1.33, 0.75, red, { b: 0.02, ...C.stone }); for (const x of [-0.95, 0.95]) { k.box(0.14, 1.28, 0.14, x, 0.03, 0.75, 0xbdb9ae, { b: 0.02 }).box(0.7, 0.08, 0.42, x, 0.03, 0.75, 0x9c978b, { b: 0.02, ...C.stone }); }
    for (const x of [-1.2, -0.7, 0.7, 1.2]) { k.box(0.2, 0.46, 0.2, x, 0.1, 0.75, red, { b: 0.02 }); for (const [t, z] of [[0, 0.856], [2, 0.644]]) pane(k, 0.14, 0.12, x, 0.38, z, t, 0xdfe8d8, { glow: 0.6 }); } k.fine(() => { for (const x of [-1.2, -0.7, 0.7, 1.2]) k.rod([x + 0.11, 0.42, 0.75], [x + 0.16, 0.16, 0.8], 0.014, DARK, C.rough); });
    slab(k, 1, 0.02, 0.3, -0.95, 1.285, 0.75, 0xfff0cf, { glow: 0.9 }); slab(k, 1, 0.02, 0.3, 0.95, 1.285, 0.75, 0xfff0cf, { glow: 0.9 }); k.box(0.1, 1.5, 0.1, 1.8, 0.03, -0.35, STEEL, { b: 0.01 }).box(0.5, 0.6, 0.1, 1.66, 1.4, -0.35, red, { b: 0.02 }); for (const y of [1.48, 1.72]) pane(k, 0.36, 0.14, 1.66, y, -0.295, 0, 0xf4e9c8, { glow: 0.9 }); k.cyl(0.26, 0.26, 1, 1.7, 0.36, -1.35, 0xc9cbc8, { axis: 'z', seg: 14, metal: 0.4 }); return 1.5;
  },
  watertower(k, v) {
    const color = [0x8fa3a8, 0xa06a48][v % 2]; plot(k, 2, 0x8f8b80, 0.03); for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod([x * 0.78, 0, z * 0.78], [x * 0.52, 2.2, z * 0.52], 0.055, STEEL, { metal: 0.4 }); for (const y of [0.75, 1.5]) { const r = 0.78 - (y / 2.2) * 0.26; for (const s of [-1, 1]) k.rod([-r, y, s * r], [r, y, s * r], 0.028, STEEL, { metal: 0.4 }).rod([s * r, y, -r], [s * r, y, r], 0.028, STEEL, { metal: 0.4 }); k.rod([-r, y, r], [r * 1.02, y - 0.7, r], 0.016, STEEL).rod([r, y, r], [r, y - 0.7, -r], 0.016, STEEL); }
    k.cyl(0.8, 0.8, 0.9, 0, 2.2, 0, color, { seg: 22, ...C.tin }).cyl(0.06, 0.86, 0.36, 0, 3.1, 0, 0x6b5a4c, { seg: 22, ...C.tin }).torus(0.81, 0.025, 0, 2.24, 0, STEEL).torus(0.81, 0.025, 0, 3.06, 0, STEEL).cyl(0.07, 0.07, 2.2, 0, 0, 0, STEEL, { seg: 10 }); ladder(k, fittings, 0, 0.2, 3, 0.8, 0, 1); return 3.4;
  },
  bank(k, v, rnd) {
    const b = { z: -0.42, w: 3.5, d: 2.7 }, h = 1.75; plot(k, 4, 0xa39a86); k.box(b.w, h, b.d, 0, 0.1, b.z, STONE, { b: 0.02, ...C.stone }); for (let i = 0; i < 3; i++) k.box(3.1 - i * 0.16, 0.07, 0.95 - i * 0.16, 0, 0.03 + i * 0.07, 1.36 - i * 0.08, 0xa39a86, { b: 0.01, ...C.stone });
    for (let i = 0; i < 6; i++) { const x = -1.3 + i * 0.52; k.cyl(0.095, 0.115, 1.3, x, 0.3, 1.42, 0xc9bfa9, { seg: 12, ...C.stone }); slab(k, 0.28, 0.07, 0.28, x, 0.24, 1.42, 0xc9bfa9, C.stone); slab(k, 0.28, 0.07, 0.28, x, 1.58, 1.42, 0xc9bfa9, C.stone); }
    k.box(3.1, 0.2, 0.85, 0, 1.65, 1.26, 0xc0b6a0, { b: 0.02, ...C.stone }); k.add(pediment(3.1, 0.48, 0.85), 0xc0b6a0, 0, 1.85, 1.26, { flat: true, ...C.stone }); k.cyl(0.13, 0.13, 0.03, 0, 2.02, 1.7, GOLD, { axis: 'z', seg: 16, metal: 0.9 }); entrance(k, b, 0, 0, { w: 0.56, h: 0.9, color: 0x6a4a25, roof: false, y: 0.24 }); windows(k, rnd, b, { y: 0.5, h: 0.7, w: 0.3, every: 0.72, skip: (t, f, i, n) => t === 0 && i === (n >> 1) }); parapet(k, b, h + 0.1, 0xc0b6a0, C.stone, 0.2); return 2.3;
  },
  church(k, v, rnd) {
    const b = { x: 0.5, z: 0, w: 2.7, d: 1.9 }, h = 1.3, t = { x: -1.3, z: 0, w: 1.05, d: 1.05 }, s = 0xaaa08c; k.box(3.9, 0.34, 2.5, 0, -0.3, 0, 0x8f8b80, { b: 0.02, ...C.stone }).box(b.w, h, b.d, b.x, 0.02, 0, s, { b: 0.015, ...C.stone }); gable(k, { ...b, y: h, rise: 0.9, color: 0x54545a, side: s, ends: C.stone });
    for (const side of [0, 2]) { const f = wall(b, side); for (let i = 0; i < 4; i++) { const at = -0.95 + i * 0.63, [x, z] = f.at(at, PROUD), [gx, gz] = f.at(at, PROUD * 2), [bx, bz] = f.at(at + 0.315, 0.06), c = [0x9a4a3a, 0x3f6a92, 0xb08a3a, 0x4a7a56][i]; pane(k, 0.3, 0.8, x, 0.3, z, side, TRIM); pane(k, 0.22, 0.72, gx, 0.34, gz, side, c, { glow: 0.5 }); if (i < 3) slab(k, 0.14, 1, 0.16, bx, 0.02, bz, s, C.stone); } }
    k.box(t.w, 2.6, t.d, t.x, 0.02, 0, s, { b: 0.02, ...C.stone }).box(t.w + 0.1, 0.09, t.d + 0.1, t.x, 2.6, 0, TRIM, { b: 0.02, ...C.stone }); k.cyl(0.03, 0.72, 1.75, t.x, 2.69, 0, 0x4f5257, { seg: 4, ry: Math.PI / 4, flat: true, ...C.tiles }); slab(k, 0.035, 0.4, 0.035, t.x, 4.4, 0, GOLD, { metal: 0.8 }); slab(k, 0.035, 0.035, 0.24, t.x, 4.62, 0, GOLD, { metal: 0.8 });
    for (const q of [0, 1, 2, 3]) { const f = wall(t, q), [x, z] = f.at(0, PROUD), [lx, lz] = f.at(0, PROUD * 2); pane(k, 0.4, 0.5, x, 1.95, z, q, TRIM); pane(k, 0.32, 0.42, lx, 1.99, lz, q, 0x191715); } entrance(k, t, 3, 0, { w: 0.44, h: 0.74, color: 0x5b3a22, roof: false }); entrance(k, t, 0, 0, { w: 0.44, h: 0.74, color: 0x5b3a22, roof: false });
    for (let i = 0; i < 5; i++) slab(k, 0.16, 0.2 + rnd() * 0.1, 0.05, 0 + i * 0.36, 0, 1.55, 0x8a867c, C.stone); bush(k, 0.2, 1.75, 1.5); bush(k, 0.18, 1.7, -1.5); return 2.9;
  },
  school(k, v, rnd) {
    const a = { z: -1.1, w: 4.6, d: 1.9 }, c = { x: -1.5, z: 0.95, w: 1.6, d: 2.2 }, h = FLOOR * 2 + 0.12, w = 0x98604c; plot(k, 5, 0x8b887f); for (const b of [a, c]) { k.box(b.w, h, b.d, b.x ?? 0, 0.04, b.z, w, { b: 0.012, ...C.brick }); slab(k, b.w + 0.03, 0.06, b.d + 0.03, b.x ?? 0, FLOOR + 0.06, b.z, TRIM, C.stone); parapet(k, b, h + 0.04, TRIM, C.stone); }
    windows(k, rnd, a, { y: 0.28, floors: 2, w: 0.4, every: 0.62, turns: [0, 1, 2, 3], skip: (t, f, i) => t === 0 && i < 3 || (t === 0 && f === 0 && i === 4) }); windows(k, rnd, c, { y: 0.28, floors: 2, w: 0.4, every: 0.62, turns: [0, 1, 3] }); entrance(k, a, 0, 0.62, { w: 0.6, h: 0.62, color: 0x35606a });
    // The yard: a hoop, a court and a flag.
    slab(k, 2.3, 0.02, 1.9, 0.95, 0.05, 1.2, 0x4f6b62, C.rough); for (const d of [-1, 1]) slab(k, 2.2, 0.022, 0.035, 0.95, 0.052, 1.2 + d * 0.88, 0xd8d2c4); for (const d of [-1, 0, 1]) slab(k, 0.035, 0.022, 1.76, 0.95 + d * 1.08, 0.052, 1.2, 0xd8d2c4); k.cyl(0.03, 0.03, 0.85, 2.1, 0.05, 1.2, STEEL, { seg: 7 }); slab(k, 0.03, 0.28, 0.4, 2.05, 0.8, 1.2, 0xe2ddd0); k.torus(0.08, 0.01, 1.95, 0.88, 1.2, 0xc4502a, { seg: 12, seg2: 5 }); k.flag(-0.35, 0.05, 2.1, 0x3b6ea0, { h: 1.7, w: 0.6, t: 0.38 }); cooler(k, fittings, 1.2, h + 0.07, -1.2, 0.5); return h + 0.2;
  },
  hospital(k, v, rnd) {
    const a = { z: -0.95, w: 4.6, d: 2.3 }, c = { x: 0, z: 0.9, w: 2.2, d: 1.5 }, h = FLOOR * 4 + 0.1, l = FLOOR * 2 + 0.1, w = 0xcfccc2, band = 0x4f8a96; plot(k, 5, 0x8f8b80); k.box(a.w, h, a.d, 0, 0.04, a.z, w, { b: 0.015, ...C.stone }).box(c.w, l, c.d, 0, 0.04, c.z, w, { b: 0.015, ...C.stone });
    for (let f = 1; f < 4; f++) slab(k, a.w + 0.03, 0.06, a.d + 0.03, 0, f * FLOOR + 0.02, a.z, band); slab(k, c.w + 0.03, 0.06, c.d + 0.03, 0, FLOOR + 0.02, c.z, band); windows(k, rnd, a, { y: 0.28, floors: 4, w: 0.32, every: 0.56, lit: 0.5, skip: (t, f, i, n) => t === 0 && f < 2 && Math.abs(i - (n - 1) / 2) < 2 }); windows(k, rnd, c, { y: 0.28, floors: 2, w: 0.32, every: 0.56, lit: 0.5, turns: [0, 1, 3], skip: (t, f) => t === 0 && f === 0 });
    entrance(k, c, 0, 0, { w: 0.8, h: 0.6, color: 0xd9c48a, roof: false, frame: band }); k.box(1.9, 0.08, 0.75, 0, 0.72, 2, band, { b: 0.015, ...C.stone }); for (const x of [-0.85, 0.85]) k.cyl(0.035, 0.035, 0.7, x, 0.04, 2.28, STEEL, { seg: 8 }); parapet(k, a, h + 0.04, w, C.stone); parapet(k, c, l + 0.04, w, C.stone); k.box(0.6, 0.6, 0.1, 0, l + 0.1, 1.55, 0x2b5f9e, { b: 0.02 }); letterH(k, 0, l + 0.19, 1.62, 0.42, 0xf2f0e8, false, { glow: 0.7 });
    k.cyl(0.86, 0.86, 0.06, 1.2, h + 0.05, a.z, 0x55585a, { seg: 28, ...C.stone }).torus(0.74, 0.025, 1.2, h + 0.11, a.z, 0xe8e2cf, { seg: 30, seg2: 4 }); letterH(k, 1.2, h + 0.11, a.z, 0.66, 0xe8e2cf, true); cooler(k, fittings, -1.3, h + 0.07, -1.1, 0.6); cooler(k, fittings, -0.5, h + 0.07, -1.1, 0.5); for (const x of [-2, 2]) { hedge(k, 0.8, 0.3, x * 0.92, 0.7); bush(k, 0.2, x, 1.7); } return h + 0.2;
  },
  townhall(k, v, rnd) {
    const b = { z: -0.5, w: 4.5, d: 2.9 }, h = FLOOR * 3 + 0.05, t = { z: 0.55, w: 1.25, d: 1.25 }; plot(k, 5, 0xa39a86); k.box(b.w, h, b.d, 0, 0.06, b.z, STONE, { b: 0.02, ...C.stone }); slab(k, b.w + 0.06, 0.08, b.d + 0.06, 0, FLOOR + 0.08, b.z, 0xc9bfa9, C.stone); slab(k, b.w + 0.14, 0.1, b.d + 0.14, 0, h + 0.03, b.z, 0xc9bfa9, C.stone); gable(k, { ...b, y: h + 0.1, rise: 0.75, color: 0x5d7a70, side: STONE, ends: C.stone, skin: C.tin, over: 0.06 });
    windows(k, rnd, b, { y: 0.32, floors: 3, every: 0.6, lit: 0.4, skip: (q, f, i, n) => q === 0 && Math.abs(i - (n - 1) / 2) < 1.2 }); k.box(t.w, 3.9, t.d, 0, 0.06, t.z, STONE, { b: 0.02, ...C.stone }); for (const y of [2.6, 3.9]) slab(k, t.w + 0.14, 0.09, t.d + 0.14, 0, y, t.z, 0xc9bfa9, C.stone); k.cyl(0.08, 0.84, 0.95, 0, 3.99, t.z, 0x5d7a70, { seg: 4, ry: Math.PI / 4, flat: true, ...C.tin }).sphere(0.09, 0, 5, t.z, GOLD, { metal: 0.9, seg: 10, seg2: 8 });
    for (const q of [0, 1, 2, 3]) { const f = wall(t, q), ax = q % 2 ? 'x' : 'z', [x, z] = f.at(0, 0.02), [hx, hz] = f.at(0, 0.05); k.cyl(0.44, 0.44, 0.05, x, 3.24, z, GOLD, { axis: ax, seg: 24, metal: 0.8 }).cyl(0.38, 0.38, 0.06, x, 3.24, z, 0xf1ead6, { axis: ax, seg: 24, glow: 0.35 }); pane(k, 0.04, 0.3, hx, 3.24, hz, q, DARK); const [mx, mz] = f.at(0.1, 0.055); pane(k, 0.22, 0.04, mx, 3.22, mz, q, DARK); }
    entrance(k, t, 0, 0, { w: 0.6, h: 0.84, color: 0x5b3a22, roof: false, y: 0.2 }); for (let i = 0; i < 3; i++) k.box(1.7 - i * 0.2, 0.06, 0.7 - i * 0.16, 0, 0.04 + i * 0.06, 1.55 - i * 0.07, 0xa39a86, { b: 0.01, ...C.stone }); for (const s of [-1, 1]) { k.flag(s * 1.5, 0.05, 1.5, s < 0 ? 0x9a3a30 : 0x3b6ea0, { h: 1.6, w: 0.62, t: 0.4 }); hedge(k, 1.1, 0.24, s * 1.75, 1.9); } return h + 0.6;
  },
  monument(k) {
    k.cyl(1.9, 1.96, 0.34, 0, -0.28, 0, 0xa39a86, { seg: 32, ...C.stone }).torus(1.72, 0.13, 0, 0.14, 0, 0xb9af9a, { seg: 36, seg2: 8, ...C.stone }).cyl(1.64, 1.64, 0.03, 0, 0.08, 0, 0x2f6a78, { seg: 32, glow: 0.12 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; k.cyl(0.05, 0.07, 0.16, Math.cos(a) * 1.28, 0.08, Math.sin(a) * 1.28, STONE, { seg: 8, ...C.stone }); }
    k.box(1.7, 0.3, 2.1, 0, 0.06, 0, 0xb5ab96, { b: 0.03, ...C.stone }).box(1.4, 0.72, 1.8, 0, 0.34, 0, 0xa79d88, { b: 0.03, tx: 0.92, tz: 0.94, ...C.stone }).box(1.5, 0.1, 1.9, 0, 1.06, 0, 0xb5ab96, { b: 0.02, ...C.stone }); pane(k, 0.6, 0.28, 0, 0.55, 0.9, 0, GOLD, { metal: 0.9 });
    const y = 1.16, m = 0x6b7a5c, o = { metal: 0.25 }; k.tracks({ x: 0.42, w: 0.2, len: 1.5, h: 0.34, y, wheels: 5, rim: m }); k.prism([[-0.7, 0.16], [0.62, 0.16], [0.78, 0.3], [0.5, 0.5], [-0.66, 0.5]], 0.68, 0, y, 0, m, o).box(0.56, 0.24, 0.66, 0, y + 0.5, -0.08, m, { tx: 0.8, tz: 0.8, b: 0.03, ...o }).rod([0, y + 0.63, 0.2], [0, y + 0.86, 1.2], 0.035, m, { seg: 10, ...o }).cyl(0.13, 0.14, 0.05, 0.1, y + 0.74, -0.16, m, { seg: 12, ...o }); return 2;
  },
};
/** How many looks each type comes in. */
const LOOKS = { house: 6, terrace: 6, shop: 4, flats: 6, office: 6, tower: 3, warehouse: 3, station: 2, watertower: 2 };

/** A solid triangle standing on its long side, over a row of columns. */
function pediment(w, h, d) { const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map((p) => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); return g.translate(0, 0, -d / 2); }

/** Squares per tile in a relief. */
const RELIEF = 4;
/** How high a house is at every spot of its plot, as (x, z) => height in the model's own coordinates. Tells walls from gardens. */
function relief(geo, size) {
  const n = size * RELIEF, map = new Float32Array(n * n), P = geo.attributes.position, I = geo.index, cell = (v) => (v + size / 2) * RELIEF - 0.5;
  for (let t = 0; t < I.count; t += 3) {
    const [a, b, c] = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], ax = cell(P.getX(a)), az = cell(P.getZ(a)), bx = cell(P.getX(b)), bz = cell(P.getZ(b)), cx = cell(P.getX(c)), cz = cell(P.getZ(c)), area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(area) < 1e-6) continue; // a wall, seen from above
    for (let z = Math.max(0, Math.ceil(Math.min(az, bz, cz))); z <= Math.min(n - 1, Math.max(az, bz, cz)); z++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(n - 1, Math.max(ax, bx, cx)); x++) {
      const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area; if (v < 0 || w < 0 || v + w > 1) continue;
      map[z * n + x] = Math.max(map[z * n + x], P.getY(a) * (1 - v - w) + P.getY(b) * v + P.getY(c) * w);
    }
  }
  const at = (v) => Math.floor((v + size / 2) * RELIEF); return (x, z) => { const i = at(x), j = at(z); return i >= 0 && j >= 0 && i < n && j < n ? map[j * n + i] : 0; };
}

const cache = new Map();
/** `look` runs from 0 to 1. Returns its geometry, how high its walls reach, without spires and masts, and its relief. */
export function cityModel(type, look) {
  const v = Math.floor(look * (LOOKS[type] ?? 1)), key = `${type}/${v}`; if (cache.has(key)) return cache.get(key);
  const k = new GeoKit(), height = MAKERS[type](k, v, dice(v + type.length * 17)), model = { key, geo: k.build({ ground: 0.3 }), height }; model.relief = relief(model.geo, CITY[type].size); cache.set(key, model); return model;
}

/** Cars as they stand along the kerb, and what a tank leaves of one. */
const PAINTS = [0x9c2f28, 0x2d5c86, 0xc9c5ba, 0x33363a, 0xc28a26, 0x5b7a5e];
export const CARS = PAINTS.length;
/** Which of them a car with this `look` is. */
export const carKind = (look) => Math.min(CARS - 1, Math.floor(look * CARS));
export function carModel(i) {
  const key = `car/${i}`; if (cache.has(key)) return cache.get(key); const k = new GeoKit(), c = PAINTS[i], van = i % 3 === 2, h = van ? 0.34 : 0.2;
  k.box(0.46, 0.17, 1.12, 0, 0.09, 0, c, { b: 0.035 }).box(0.42, h, van ? 0.9 : 0.56, 0, 0.25, van ? -0.08 : -0.06, c, { b: 0.03, tx: 0.84, tz: van ? 0.94 : 0.7 }); const y = van ? 0.38 : 0.28, hh = van ? 0.14 : 0.11, half = van ? 0.45 : 0.28, z = van ? -0.08 : -0.06;
  for (const s of [-1, 1]) { k.box(0.02, hh, half * 1.5, s * 0.2, y, z, 0x1f2a30, { b: 0.004, glow: 0.03 }).box(0.34, hh, 0.03, 0, y, z + s * half * 0.92, 0x1f2a30, { b: 0.004, rx: -s * 0.3, glow: 0.03 }); for (const w of [-0.34, 0.34]) k.cyl(0.095, 0.095, 0.08, s * 0.2, 0.095, w, 0x1f1d1b, { axis: 'x', seg: 12, ...C.rough }).cyl(0.05, 0.05, 0.09, s * 0.2, 0.095, w, 0x9a978c, { axis: 'x', seg: 8, metal: 0.7 }); }
  k.fine(() => { for (const s of [-1, 1]) { slab(k, 0.09, 0.05, 0.02, s * 0.15, 0.17, 0.56, 0xfff2d0, { glow: 0.4 }); slab(k, 0.08, 0.05, 0.02, s * 0.16, 0.17, -0.56, 0xa02018, { glow: 0.3 }); } slab(k, 0.48, 0.04, 0.05, 0, 0.1, 0.56, DARK); slab(k, 0.48, 0.04, 0.05, 0, 0.1, -0.56, DARK); });
  const g = k.build({ ground: 0.2 }); cache.set(key, g); return g;
}
/** Things that stand along a street. All of them can be knocked over. */
export function furnitureModel(type) {
  const key = `street/${type}`; if (cache.has(key)) return cache.get(key); const k = new GeoKit(), iron = 0x3c4244, o = { seg: 7, metal: 0.5 };
  if (type === 'lamp') k.cyl(0.05, 0.07, 0.14, 0, 0, 0, iron, { seg: 8 }).cyl(0.022, 0.032, 1.6, 0, 0.1, 0, iron, o).rod([0, 1.68, 0], [0, 1.78, 0.34], 0.018, iron, o).box(0.1, 0.04, 0.24, 0, 1.76, 0.42, iron, { b: 0.01 }).box(0.07, 0.016, 0.18, 0, 1.75, 0.42, 0xffdfa0, { b: 0.003, glow: 2.2 });
  else if (type === 'signal') { k.cyl(0.05, 0.06, 0.1, 0, 0, 0, iron, { seg: 8 }).cyl(0.022, 0.028, 1.15, 0, 0.08, 0, iron, o).box(0.12, 0.34, 0.1, 0, 1.1, 0.04, 0x24282a, { b: 0.012 }); [0x3a1512, 0xffb020, 0x14301c].forEach((c, i) => k.cyl(0.036, 0.036, 0.02, 0, 1.37 - i * 0.1, 0.098, c, { axis: 'z', seg: 10, glow: i === 1 ? 1.6 : 0.05 })); }
  else if (type === 'bench') { for (const y of [[0.17, 0], [0.17, 0.09], [0.28, -0.06]]) slab(k, 0.56, 0.025, 0.08, 0, y[0], y[1], 0x8f6b3e, C.wood); for (const s of [-1, 1]) slab(k, 0.03, 0.3, 0.2, s * 0.22, 0, 0.02, iron); }
  else if (type === 'hydrant') k.cyl(0.05, 0.06, 0.2, 0, 0, 0, 0xb5342a, { seg: 9 }).dome(0.055, 0, 0.2, 0, 0xb5342a, { seg: 9 }).cyl(0.025, 0.025, 0.17, 0, 0.13, 0, 0xb5342a, { axis: 'x', seg: 7 });
  const g = k.build({ ground: 0.2 }); cache.set(key, g); return g;
}
