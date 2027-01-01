import * as THREE from 'three';
import { SURFACE } from '../TextureLibrary.js';

/**
 * What the buildings of a city are put together from: walls with windows, doors, roofs and gardens. Windows are
 * flat panes instead of boxes, as a street has hundreds of them in view. Everything adds to a GeoKit `k`.
 */
const { brick, concrete, corrugated, planks, rough, tiles } = SURFACE;
export const TRIM = 0xd8d2c4, DARK = 0x2c2b29, GLASS = 0x263640, LIT = 0xe2b466, STEEL = 0x6f7375, LEAF = 0x3d5a2a, STONE = 0xb5ab96, GOLD = 0xc9a04a;
/** How many floors are lit, how high a floor is, and how far windows stand out of a wall. */
export const LIGHTS_ON = 0.3, FLOOR = 0.72, PROUD = 0.016;
export const QUARTER = Math.PI / 2, fittings = { trim: 0x4a4b4a, metal: STEEL, dark: DARK, team: 0x8a8274, age: 2 };

export const C = { brick: { surface: brick }, stone: { surface: concrete }, tiles: { surface: tiles }, tin: { surface: corrugated }, rough: { surface: rough }, wood: { surface: planks } };
/** Random numbers that are the same for the same model every time. */
export const dice = (seed) => { let s = (seed * 7919 + 131) % 233280; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };

/** A flat pane that looks along `turn`, in quarter turns from +z. */
export const pane = (k, w, h, x, y, z, turn, color, o = {}) => k.solid(`pane${w.toFixed(3)},${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h), color, x, y + h / 2, z, { ...o, ry: turn * QUARTER });
/** A plain block without bevels, for small things. */
export const slab = (k, w, h, d, x, y, z, color, o = {}) => k.solid(`slab${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`, () => new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o);

/** The four sides of a block: where its wall is, how wide it is, and a point on it. */
export const wall = ({ x = 0, z = 0, w, d }, turn) => { const wide = turn % 2 ? d : w, out = (turn % 2 ? w : d) / 2, sn = [0, 1, 0, -1][turn], cs = [1, 0, -1, 0][turn]; return { wide, at: (side, off) => [x + sn * (out + off) + cs * side, z + cs * (out + off) - sn * side] }; };

/** One window: a frame, the glass in front of it, and a sill. Some are lit. */
export function glaze(k, rnd, face, turn, side, y, w, h, { frame = TRIM, glass = GLASS, lit = LIGHTS_ON, sill = true } = {}) {
  const on = rnd() < lit, [fx, fz] = face.at(side, PROUD), [gx, gz] = face.at(side, PROUD * 2);
  pane(k, w + 0.07, h + 0.07, fx, y - 0.035, fz, turn, frame); pane(k, w, h, gx, y, gz, turn, on ? LIT : glass, { glow: on ? 0.5 : 0.03 });
  k.fine(() => { const [bx, bz] = face.at(side, PROUD * 2.6); pane(k, 0.022, h, bx, y, bz, turn, frame); if (sill) { const [sx, sz] = face.at(side, 0.03); slab(k, turn % 2 ? 0.08 : w + 0.12, 0.035, turn % 2 ? w + 0.12 : 0.08, sx, y - 0.06, sz, frame); } });
}
/** Rows of windows on some sides of a block. `skip` leaves room for doors: it gets the side, the floor and the column. */
export function windows(k, rnd, block, { y = 0.3, floors = 1, step = FLOOR, turns = [0, 1, 2, 3], w = 0.26, h = 0.36, every = 0.55, skip = () => false, ...look }) {
  for (const turn of turns) { const face = wall(block, turn), n = Math.max(1, Math.floor((face.wide - 0.25) / every)); for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) if (!skip(turn, f, i, n)) glaze(k, rnd, face, turn, (i - (n - 1) / 2) * every, y + f * step, w, h, look); }
}
/** One long band of glass around every floor. */
export function ribbons(k, rnd, block, { y, floors, step = FLOOR, h = 0.4, bays = 5, glass = 0x2f4654, turns = [0, 1, 2, 3], lit = 0.2 }) {
  for (const turn of turns) { const face = wall(block, turn), w = (face.wide - 0.2) / bays; for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i++) { const on = rnd() < lit, [x, z] = face.at((i - (bays - 1) / 2) * w, PROUD); pane(k, w - 0.035, h, x, y + f * step, z, turn, on ? LIT : glass, { glow: on ? 0.42 : 0.05 }); } }
}
export function entrance(k, block, turn, side, { w = 0.34, h = 0.58, color = 0x5b3524, y = 0.06, roof = true, frame = TRIM } = {}) {
  const face = wall(block, turn), [fx, fz] = face.at(side, PROUD), [dx, dz] = face.at(side, PROUD * 2), [sx, sz] = face.at(side, 0.14), deep = turn % 2; pane(k, w + 0.1, h + 0.06, fx, y, fz, turn, frame); pane(k, w, h, dx, y, dz, turn, color);
  slab(k, deep ? 0.3 : w + 0.2, 0.08, deep ? w + 0.2 : 0.3, sx, 0, sz, 0x9a958a, C.stone); if (roof) slab(k, deep ? 0.34 : w + 0.24, 0.05, deep ? w + 0.24 : 0.34, sx, y + h + 0.08, sz, frame);
}
/** A roof with its ridge along x, gables included. `rise` is how much higher the ridge is than the eaves. */
export function gable(k, { x = 0, z = 0, w, d, y, rise, color, side, over = 0.14, skin = C.tiles, ends = C.brick }) {
  const slope = Math.atan2(rise, d / 2), long = (d / 2 + over) / Math.cos(slope), t = 0.07;
  k.prism([[-d / 2, 0], [d / 2, 0], [0, rise]], w - 0.02, x, y, z, side, { b: 0.004, ...ends });
  for (const s of [-1, 1]) k.box(w + over * 2, t, long, x, y + rise - (Math.sin(slope) * long) / 2 - t * 0.35, z + (s * Math.cos(slope) * long) / 2, color, { rx: s * slope, b: 0.012, ...skin });
  slab(k, w + over * 2, 0.05, 0.1, x, y + rise, z, color, C.rough);
}
/** A low wall around a flat roof, and the gravel inside it. */
export function parapet(k, { x = 0, z = 0, w, d }, y, color, o, h = 0.14) {
  const t = 0.09; slab(k, w - 0.04, 0.03, d - 0.04, x, y, z, 0x6c6a64, C.rough); for (const s of [-1, 1]) k.box(w + 0.06, h, t, x, y, z + s * (d / 2 - t / 2 + 0.03), color, { b: 0.012, ...o }).box(t, h, d + 0.06 - 2 * t, x + s * (w / 2 - t / 2 + 0.03), y, z, color, { b: 0.012, ...o });
}
/** The ground a house stands on. It reaches down a little, as no ground is quite level. */
export const plot = (k, n, color = 0x8f8b80, h = 0.05, o = C.stone) => k.box(n - 0.06, 0.3 + h, n - 0.06, 0, -0.3, 0, color, { b: 0.02, ...o });
export const stackOf = (k, x, z, y, h) => { k.box(0.24, h, 0.24, x, y, z, 0x7c4a39, { b: 0.01, ...C.brick }); slab(k, 0.3, 0.05, 0.3, x, y + h, z, 0x8f8b80, C.stone); k.fine(() => { for (const d of [-0.05, 0.06]) k.cyl(0.035, 0.045, 0.1, x + d, y + h + 0.05, z, 0x8a4f38, { seg: 8 }); }); };
export const hedge = (k, w, d, x, z, h = 0.22) => k.box(w, h, d, x, 0, z, LEAF, { b: 0.05, ...C.rough });
export const bush = (k, r, x, z) => k.sphere(r, x, r * 0.7, z, 0x46652f, { seg: 7, seg2: 5, flat: true, ...C.rough });
/** The letter H, for a sign or a landing pad lying flat. */
export function letterH(k, x, y, z, size, color, flat = false, o = {}) { const t = size * 0.2; for (const s of [-1, 1]) flat ? slab(k, t, 0.02, size, x + s * size * 0.32, y, z, color, o) : slab(k, t, size, 0.03, x + s * size * 0.32, y, z, color, o); if (flat) slab(k, size * 0.5, 0.02, t, x, y, z, color, o); else slab(k, size * 0.5, t, 0.03, x, y + size * 0.4, z, color, o); }

/** Wall, roof and door colours, and what the walls are made of. */
export const HOMES = [
  { wall: 0x96543f, roof: 0x5a4a46, door: 0x2f4f5d, skin: C.brick }, { wall: 0xcfc0a0, roof: 0x93492f, door: 0x6a2f24, skin: C.stone }, { wall: 0xd3d0c6, roof: 0x4c5057, door: 0x8b2f27, skin: C.stone },
  { wall: 0x7d5a48, roof: 0x8a4630, door: 0xd0c8b4, skin: C.brick }, { wall: 0x8ea0a6, roof: 0x55504e, door: 0xd6d0c2, skin: C.wood }, { wall: 0xbf9f62, roof: 0x77402d, door: 0x3f4f38, skin: C.stone },
];
export const SHOPS = [{ wall: 0x94584a, sign: 0xb23a2c, skin: C.brick }, { wall: 0xc4b99e, sign: 0x2d6a8c, skin: C.stone }, { wall: 0x857a6c, sign: 0x3f7a48, skin: C.brick }, { wall: 0xb9b6ac, sign: 0xc98a24, skin: C.stone }];
export const BLOCKS = [{ wall: 0xb9ab90, band: 0x8c7f68, skin: C.stone }, { wall: 0x93584a, band: 0xc9c0ac, skin: C.brick }, { wall: 0x9ba29f, band: 0x6d7a80, skin: C.stone }];

/** A solid triangle standing on its long side, over a row of columns. */
export function pediment(w, h, d) { const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map((p) => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); return g.translate(0, 0, -d / 2); }

/** A car parked on a roof, too far away to need details. */
export function parkedCar(k, x, y, z, turn, color) { k.box(0.4, 0.15, 0.94, x, y + 0.04, z, color, { ry: turn * QUARTER, b: 0.03 }); k.box(0.34, 0.11, 0.5, x, y + 0.19, z, 0x1f2a30, { ry: turn * QUARTER, b: 0.02, glow: 0.03 }); }
/** The letters on a sign, as blocks of light: nobody can read them from up here. `along` is the axis they run on. */
export function lettering(k, rnd, n, { x, y, z, w, h, turn = 0, color = 0xf4e6c0, glow = 0.9 }) { const face = [0, 1, 0, -1][turn], cs = [1, 0, -1, 0][turn], step = w / n; k.fine(() => { for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * step; pane(k, step * (0.5 + rnd() * 0.3), h, x + cs * a, y, z - face * a, turn, color, { glow }); } }); }
