import { DECK_HALF } from '../../core/Bridges.js';
import { GeoKit } from '../GeoKit.js';

/** Red lead, as on every big steel bridge, so they stand out against water and sand. */
const RED = 0xa63f24, DARK_RED = 0x7c2f1d, CABLE = 0x3a3632, RAIL = 0x8a8880, STONE = 0x6f6a5e, PLANKS = [0x7a5230, 0x8f6b3e, 0x5b452b], LAMP = 0xffd9a0, HAZARD = [0xe0ac25, 0x2c2b29];
/** From this length on, a bridge hangs from towers; shorter ones from a pair of arches. */
const SUSPENDED = 16;
/** Bottom of everything that stands in the water. */
const BED = -2.1;
const PLANK = 0.42, POST = 1.05, RAIL_HEIGHT = 0.42;
/** Where towers and cables run, just outside the kerb. */
const SIDE = DECK_HALF + 0.2;

/** Calls fn(z, y, slope) for `n` places spread evenly over the bridge; slope is the angle of the deck there. */
function spread(b, n, fn) { const step = b.length / n; for (let i = 0; i < n; i++) { const z = (i + 0.5) * step; fn(z, b.deck(z), Math.atan2(b.deck(z + 0.1) - b.deck(z - 0.1), 0.2), i, step); } }

function deck(k, b) {
  spread(b, Math.round(b.length / PLANK), (z, y, tilt, i, step) => k.box(DECK_HALF * 2, 0.1, step * 0.93, 0, y - 0.1, z, PLANKS[(i * 7 + (i >> 2)) % 3], { rx: -tilt, b: 0.014 }));
  // Girders under the planks and along their edges.
  spread(b, Math.round(b.length / 1.4), (z, y, tilt, i, step) => {
    const l = step / Math.cos(tilt) + 0.02;
    for (const x of [-1, 1]) { k.box(0.16, 0.4, l, x * (DECK_HALF + 0.06), y - 0.36, z, RED, { rx: -tilt, b: 0.02 }); k.box(0.18, 0.26, l, x * 1.4, y - 0.38, z, DARK_RED, { rx: -tilt, b: 0.02 }); }
    k.box(DECK_HALF * 2, 0.16, 0.14, 0, y - 0.32, z, DARK_RED, { b: 0.015 });
  });
}

function railing(k, b) {
  const n = Math.round(b.length / POST), step = b.length / n;
  k.fine(() => {
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const x = s * (DECK_HALF + 0.06), z = i * step, y = b.deck(z), y2 = b.deck(z + step);
      k.box(0.06, RAIL_HEIGHT, 0.06, x, y, z, RED, { b: 0.008 });
      for (const h of [RAIL_HEIGHT, RAIL_HEIGHT * 0.52]) k.rod([x, y + h, z], [x, y2 + h, z + step], h === RAIL_HEIGHT ? 0.03 : 0.018, RAIL, { metal: 0.6, seg: 5 });
    }
  });
}

/** Stone blocks that carry both ends, with a lamp on each corner and a striped kerb in front. */
function banks(k, b) {
  for (const [z, out] of [[0, -1], [b.length, 1]]) {
    const y = b.deck(z), top = y - 0.12;
    k.box(DECK_HALF * 2 + 1, top - BED, 1.9, 0, BED, z - out * 0.95, STONE, { b: 0.06 });
    for (const x of [-1, 1]) {
      const px = x * (DECK_HALF + 0.42), pz = z - out * 0.3;
      k.box(0.62, y + 0.62 - BED, 0.9, px, BED, pz, STONE, { b: 0.05 }).box(0.74, 0.12, 1.02, px, y + 0.62, pz, 0x8b887c, { b: 0.03, surface: 1 });
      k.cyl(0.035, 0.05, 0.62, px, y + 0.74, pz, CABLE, { seg: 7, metal: 0.5 }).sphere(0.11, px, y + 1.42, pz, LAMP, { glow: 1, seg: 10, seg2: 8 });
      k.fine(() => { for (let i = 0; i < 5; i++) k.box(0.13, 0.1, 0.03, px - 0.26 + i * 0.13, y + 0.28, pz + out * 0.46, HAZARD[i % 2], { b: 0.004 }); });
    }
  }
}

/** A pier in the water: two legs, a footing and a crossbeam under the deck. */
function pier(k, b, z) {
  const y = b.deck(z) - 0.42;
  for (const x of [-1, 1]) k.cyl(0.24, 0.3, y - BED, x * 2, BED, z, STONE, { seg: 12 }).cyl(0.46, 0.52, 1.85, x * 2, BED, z, STONE, { seg: 12 });
  k.box(DECK_HALF * 2 - 0.3, 0.26, 0.5, 0, y - 0.16, z, STONE, { b: 0.04 });
}

/** A chain of straight rods along a curve: `at(t)` gives [x, y, z] for t from 0 to 1. */
function curve(k, at, n, r, color, o) { for (let i = 0; i < n; i++) k.rod(at(i / n), at((i + 1) / n), r, color, o); }

/** Two gate-shaped towers, a pair of cables slung over them, and hangers down to the deck. */
function suspension(k, b) {
  const L = b.length, feet = [L * 0.24, L * 0.76], tall = 2.5 + L * 0.055, top = (i) => b.deck(feet[i]) + tall;
  feet.forEach((z, i) => {
    const y = b.deck(z), peak = top(i);
    for (const s of [-1, 1]) {
      const x = s * (SIDE + 0.12);
      k.box(0.95, 1.95, 1.25, x, BED, z, STONE, { b: 0.07 }).box(0.42, peak - BED - 1.6, 0.56, x, BED + 1.6, z, RED, { b: 0.035, tx: 0.82, tz: 0.72 }).box(0.5, 0.16, 0.62, x, peak - 0.06, z, DARK_RED, { b: 0.03 }).sphere(0.09, x, peak + 0.2, z, 0xff4a30, { glow: 1, seg: 8, seg2: 6 });
      k.fine(() => { for (let q = 0.5; q < tall - 0.3; q += 0.5) k.box(0.46, 0.05, 0.6, x, y + q, z, DARK_RED, { b: 0.01 }); });
    }
    k.box(SIDE * 2, 0.3, 0.3, 0, peak - 0.42, z, RED, { b: 0.03 }).box(SIDE * 2, 0.2, 0.26, 0, peak - 1.05, z, RED, { b: 0.03 }).box(SIDE * 2 + 0.3, 0.36, 0.5, 0, y - 0.74, z, DARK_RED, { b: 0.03 });
    k.fine(() => { for (let q = 0; q < 8; q++) { const a = -SIDE + (q / 8) * SIDE * 2, w = SIDE / 4, up = q % 2; k.rod([a, peak - (up ? 0.4 : 0.88), z], [a + w, peak - (up ? 0.88 : 0.4), z], 0.035, RED, { seg: 5 }); } });
  });
  // The cable hangs like a parabola between the towers and runs straight down to the banks.
  const middle = L / 2, half = feet[1] - middle, low = b.deck(middle) + 0.62, main = (z) => { const q = (z - middle) / half; return low + (top(z < middle ? 0 : 1) - low) * q * q; };
  for (const s of [-1, 1]) {
    const x = s * SIDE, ends = [[0.3, 0], [L - 0.3, 1]];
    curve(k, (t) => { const z = feet[0] + (feet[1] - feet[0]) * t; return [x, main(z), z]; }, 14, 0.065, CABLE, { seg: 6, metal: 0.4 });
    for (const [z, i] of ends) k.rod([x, b.deck(z) + 0.6, z], [x, top(i), feet[i]], 0.065, CABLE, { seg: 6, metal: 0.4 });
    k.fine(() => {
      for (let z = feet[0] + 0.8; z < feet[1] - 0.4; z += 0.8) k.rod([x, b.deck(z) - 0.1, z], [x, main(z), z], 0.02, CABLE, { seg: 4, metal: 0.4 });
      for (const [from, i] of ends) for (let t = 0.3; t < 0.95; t += 0.2) { const z = from + (feet[i] - from) * t, y = b.deck(from) + 0.6; k.rod([x, b.deck(z) - 0.1, z], [x, y + (top(i) - y) * t, z], 0.02, CABLE, { seg: 4, metal: 0.4 }); }
    });
  }
}

/** A pair of steel arches that the deck hangs from, tied together over the road. */
function arches(k, b) {
  const L = b.length, tall = 1.35 + L * 0.1, from = 1.1, span = L - from * 2, lean = 0.35;
  const at = (s, lift = 0) => (t) => { const h = 4 * t * (1 - t); return [s * (SIDE - lean * h), b.deck(from + span * t) * 0.999 - 0.25 + h * tall + lift, from + span * t]; }, n = 14;
  for (const s of [-1, 1]) {
    curve(k, at(s), n, 0.15, RED, { seg: 8 }); curve(k, at(s, 0.34), n, 0.07, RED, { seg: 6 });
    k.fine(() => { for (let i = 1; i < n; i++) { const p = at(s)(i / n), q = at(s, 0.34)((i + (i % 2 ? 0.5 : -0.5)) / n); k.rod(p, q, 0.035, DARK_RED, { seg: 5 }); k.rod([s * SIDE, b.deck(p[2]) - 0.1, p[2]], p, 0.022, CABLE, { seg: 4, metal: 0.4 }); } });
  }
  for (const t of [0.34, 0.5, 0.66]) { const p = at(1)(t), q = at(-1)(t); k.rod(p, q, 0.075, RED, { seg: 7 }); }
  for (const z of L > 11 ? [L * 0.3, L * 0.7] : [L / 2]) pier(k, b, z);
}

/** A whole bridge in its own space: the deck starts at z = 0 and runs along z; heights are those of the map. */
export function bridgeModel(b) {
  const k = new GeoKit(); deck(k, b); railing(k, b); banks(k, b); if (b.length >= SUSPENDED) suspension(k, b); else arches(k, b);
  return k.build({ ground: 0.01 });
}
