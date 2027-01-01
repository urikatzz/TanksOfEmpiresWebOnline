import { CITY } from './config.js';
import { hypot } from './dmath.js';

/** What a tile is paved with. Houses stand on any of it; nothing grows on a road or a pavement. */
export const PAVING = { none: 0, road: 1, walk: 2, square: 3, yard: 4 };
/** Half the width of a street, the pavement beside it, and the room around a headquarters that stays unbuilt. */
export const STREET = 2, WALK = 1, DISTRICT = 15;
/** Half the width of the square in the middle of town, and how far from it the tall buildings reach. */
const SQUARE = 7, DOWNTOWN = 32;
/** Where a house looks, as quarter turns: 0 is +z, 1 is +x. `along` walks down a side of a block. */
const SIDES = [{ turn: 2, at: (b, t, n) => [b.x0 + t, b.z0], length: (b) => b.x1 - b.x0 }, { turn: 0, at: (b, t, n) => [b.x0 + t, b.z1 - n], length: (b) => b.x1 - b.x0 }, { turn: 3, at: (b, t, n) => [b.x0, b.z0 + t], length: (b) => b.z1 - b.z0 }, { turn: 1, at: (b, t, n) => [b.x1 - n, b.z0 + t], length: (b) => b.z1 - b.z0 }];

/** What gets built in each part of town, as type and how often, and how much room there is between neighbours. */
const ZONES = {
  downtown: { mix: [['office', 5], ['highrise', 2.4], ['tower', 2], ['flats', 3], ['towerblock', 1.5], ['shop', 4], ['terrace', 2], ['hotel', 0.8], ['carpark', 0.8], ['cinema', 0.8]], gap: [0, 1, 1], paving: PAVING.yard },
  homes: { mix: [['house', 9], ['terrace', 4], ['villa', 2.4], ['flats', 1.8], ['towerblock', 1.2], ['shop', 2], ['watertower', 0.4]], gap: [1, 1, 2], garden: 0.3 },
  yard: { mix: [['warehouse', 5], ['shop', 1], ['watertower', 1]], gap: [2, 3, 4], paving: PAVING.yard },
  works: { mix: [['warehouse', 6], ['watertower', 1], ['shop', 1]], gap: [1, 2, 3], paving: PAVING.yard },
  park: { mix: [], gap: [1] },
};
/** One of each of these somewhere in every half of the city, in the part of town that suits it. */
const LANDMARKS = [['townhall', 'downtown'], ['bank', 'downtown'], ['tower', 'downtown'], ['office', 'downtown'], ['towerblock', 'homes'], ['highrise', 'downtown'], ['hotel', 'downtown'], ['carpark', 'downtown'], ['cinema', 'downtown'], ['stadium', 'homes'], ['mall', 'homes'], ['church', 'homes'], ['hospital', 'homes'], ['school', 'homes'], ['firehouse', 'homes'], ['station', 'homes'], ['factory', 'works'], ['station', 'yard']];
/** How far from each headquarters there is a scrapyard with ore and oil, and how big its heap is. Parks get what is left nearby. */
const YARDS = [[29, 11], [36, 12], [45, 13], [54, 13]];
/** Share of the remaining blocks that are parks, land per group of trees in a park, and how many there are in each. */
const PARKS = 0.2, GROVE = 26, TREES = [6, 12];
/** Of these a block needs only one. */
const RARE = new Set(['watertower', 'hotel', 'carpark', 'cinema']);

/**
 * The plan of a city: a grid of streets, and blocks between them that become homes, offices, parks and
 * scrapyards. Like the whole map it is the same when turned by 180 degrees. Around each headquarters a
 * district stays open, with no streets through it, so there is room for a base.
 */
export class City {
  /** `streets` are the distances of the streets from the middle, the same both ways; the first may `wander` a little. */
  constructor(size, { streets, wander = 0 }, bases, rng) {
    this.size = size; this.bases = bases; this.rng = rng; this.structures = []; this.built = new Uint8Array(size * size); this.paving = new Uint8Array(size * size);
    const lines = () => { const shift = wander ? rng.int(-wander, wander) : 0, off = streets.map((d, i) => (i ? d : d + shift)); return [...new Set(off.flatMap((d) => [size / 2 - d, size / 2 + d]))].sort((a, b) => a - b); };
    /** Centre lines of the streets that run along z, and of those along x. */
    this.x = lines(); this.z = lines();
    const spans = (l) => [0, ...l, size].slice(1).map((to, i) => ({ from: i ? l[i - 1] + STREET : 0, to: to === size ? size : to - STREET }));
    const columns = spans(this.x), rows = spans(this.z); this.columns = columns.length; this.rows = rows.length;
    this.blocks = rows.flatMap((r, j) => columns.map((c, i) => this.block(i, j, c, r)));
    this.pave();
  }
  block(i, j, c, r) {
    const b = { i, j, x0: c.from, x1: c.to, z0: r.from, z1: r.to }; b.x = (b.x0 + b.x1) / 2; b.z = (b.z0 + b.z1) / 2; b.zone = null; b.landmarks = 0;
    b.district = this.bases.some((h) => b.x0 < h.x + DISTRICT && b.x1 > h.x - DISTRICT && b.z0 < h.z + DISTRICT && b.z1 > h.z - DISTRICT); return b;
  }
  at(i, j) { return i < 0 || j < 0 || i >= this.columns || j >= this.rows ? null : this.blocks[j * this.columns + i]; }
  opposite(b) { return this.at(this.columns - 1 - b.i, this.rows - 1 - b.j); }

  /** Streets run wherever at least one side is part of the town, so they end at the edge of a district. */
  pave() {
    const { size: S, paving, x, z } = this, town = (i, j) => { const b = this.at(i, j); return !!b && !b.district; };
    const fill = (x0, z0, x1, z1, kind) => { for (let q = Math.max(0, z0); q < Math.min(S, z1); q++) for (let p = Math.max(0, x0); p < Math.min(S, x1); p++) if (!paving[q * S + p] || kind === PAVING.road) paving[q * S + p] = kind; };
    const roads = [];
    x.forEach((c, i) => { for (let j = 0; j < this.rows; j++) if (town(i, j) || town(i + 1, j)) { const { z0, z1 } = this.at(0, j); roads.push([c - STREET, z0 - (j ? 2 * STREET : 0), c + STREET, z1 + 2 * STREET]); } });
    z.forEach((c, j) => { for (let i = 0; i < this.columns; i++) if (town(i, j) || town(i, j + 1)) { const { x0, x1 } = this.at(i, 0); roads.push([x0 - (i ? 2 * STREET : 0), c - STREET, x1 + 2 * STREET, c + STREET]); } });
    for (const r of roads) fill(...r, PAVING.road);
    for (const [a, b, c, d] of roads) fill(a - WALK, b - WALK, c + WALK, d + WALK, PAVING.walk);
    for (let q = S / 2 - SQUARE; q < S / 2 + SQUARE; q++) for (let p = S / 2 - SQUARE; p < S / 2 + SQUARE; p++) if (paving[q * S + p] !== PAVING.road || this.middleIsCrossing) paving[q * S + p] = PAVING.square;
  }
  /** With a street through the very middle, the square lies on top of the crossing. */
  get middleIsCrossing() { return this.x.includes(this.size / 2); }
  paved(x, z) { return this.paving[z * this.size + x]; }
  /** Does nothing grow here, because of a street or a house? */
  covered(x, z) { const i = z * this.size + x; return this.paving[i] > 0 || this.built[i] > 0; }

  /** Roads stay open for good; this marks them in `lanes`. */
  keepRoads(lanes) { this.paving.forEach((p, i) => { if (p === PAVING.road) lanes[i] = 1; }); }

  /** Hands out the blocks, then fills them. `layout` places everything twice. Returns false if the city came out wrong. */
  build(layout, near) {
    const S = this.size; this.layout = layout; this.paving.forEach((p, i) => { if (p === PAVING.road || p === PAVING.walk) layout.used[i] = 4; });
    this.raise('monument', S / 2 - 2, S / 2 - 2, 0, true); for (let q = S / 2 - SQUARE; q < S / 2 + SQUARE; q++) for (let p = S / 2 - SQUARE; p < S / 2 + SQUARE; p++) layout.used[q * S + p] ||= 4;
    for (const b of near) if (!this.settle(b)) return false;
    this.zone(near);
    if (!this.landmarks()) return false;
    for (const b of this.half()) this.fill(b);
    return near.every((b) => this.reachable(b));
  }

  /** What every headquarters starts with, all of it inside its district. */
  settle(base) {
    const { layout } = this, need = (dist, fn) => { for (let k = 0; k < 8; k++) { const p = layout.spot(base, dist + k * 0.5, 1); if (p && fn(p)) return true; } return false; };
    if (!need(9.5, (p) => layout.cluster('ore', p.x, p.z, 8) > 5) || !need(8.5, (p) => layout.put('vent', p.x, p.z, 2)) || !need(13.5, (p) => layout.cluster('ore', p.x, p.z, 9) > 5) || !need(13, (p) => layout.put('vent', p.x, p.z, 2))) return false;
    for (const d of [11, 13, 14.5]) need(d, (p) => layout.cluster('tree', p.x, p.z, 24));
    return true;
  }

  /** One of every pair of blocks that mirror each other. The block in the middle is its own mirror image. */
  half() { const n = this.blocks.length; return this.blocks.filter((b, i) => i <= (n - 1) / 2 && !b.district); }

  zone(near) {
    const { rng, size: S } = this, free = () => this.blocks.filter((b) => !b.zone && !b.district && this.opposite(b) !== b && Math.min(b.x1 - b.x0, b.z1 - b.z0) > 8), assign = (b, zone, more) => { Object.assign(b, { zone }, more); Object.assign(this.opposite(b), { zone }, more); };
    const middle = this.blocks.filter((b) => !b.district && hypot(b.x - S / 2, b.z - S / 2) < DOWNTOWN); for (const b of middle) if (!b.zone) assign(b, 'downtown');
    for (const [dist, heap] of YARDS) for (const h of near) {
      const best = free().map((b) => ({ b, d: Math.abs(hypot(b.x - h.x, b.z - h.z) - dist) + rng.next() * 5 })).sort((p, q) => p.d - q.d)[0]; if (best) assign(best.b, 'yard', { heap });
    }
    assign(rng.pick(free()), 'works'); // industry, with no scrap in its way
    for (let n = Math.round(free().length * PARKS / 2); n > 0; n--) assign(rng.pick(free()), 'park');
    for (const b of this.blocks) if (!b.zone && !b.district) b.zone = 'homes';
  }

  /** A block without its pavement. */
  inside(b) { const S = this.size; return { x0: Math.max(1, b.x0 + (b.i ? WALK : 0)), z0: Math.max(1, b.z0 + (b.j ? WALK : 0)), x1: Math.min(S - 1, b.x1 - (b.i < this.columns - 1 ? WALK : 0)), z1: Math.min(S - 1, b.z1 - (b.j < this.rows - 1 ? WALK : 0)) }; }
  sides(b) { return SIDES.filter(({ turn }) => this.streetAt(b, turn)); }

  /** They go first, and the biggest before the rest, or there would be no room for them. Returns whether all found some. */
  landmarks() { return LANDMARKS.map(([type, zone]) => ({ type, zone, size: CITY[type].size })).sort((a, b) => b.size - a.size).every((l) => this.landmark(l)); }
  /** Takes the block of the right kind that has the fewest so far, and any spot in it that is free and faces a street. */
  landmark({ type, zone, size }) {
    const { rng } = this, blocks = this.half().filter((b) => b.zone === zone && this.opposite(b) !== b).map((b) => ({ b, order: b.landmarks + rng.next() })).sort((p, q) => p.order - q.order);
    for (const { b } of blocks) {
      const inner = this.inside(b), spots = this.sides(b).flatMap((side) => Array.from({ length: Math.max(0, side.length(inner) - size + 1) }, (_, t) => ({ side, t })));
      for (let left = spots.length; left > 0; left--) { const i = rng.int(0, left - 1), { side, t } = spots[i]; spots[i] = spots[left - 1]; if (this.raise(type, ...side.at(inner, t, size), side.turn)) { b.landmarks++; return true; } }
    }
    return false;
  }

  fill(b) {
    const { rng, layout, size: S } = this, { mix, gap, garden, paving } = ZONES[b.zone], inner = this.inside(b);
    if (paving) for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) for (const i of [z * S + x, S * S - 1 - z * S - x]) this.paving[i] ||= paving;
    if (b.zone === 'yard') this.heap(inner, b.heap);
    // Every side with a street gets a row of houses that face it.
    const sides = this.sides(b); if (!sides.length) return;
    const total = mix.reduce((n, [, w]) => n + w, 0), pick = () => { let r = rng.next() * total; return mix.find(([, w]) => (r -= w) < 0)?.[0] ?? mix[0][0]; };
    const had = new Set();
    if (total) for (const side of sides) for (let t = 0; t < side.length(inner) - 1;) { let type = pick(); if (had.has(type)) type = mix[0][0]; const n = CITY[type].size; if (this.raise(type, ...side.at(inner, t, n), side.turn)) { t += n + rng.pick(gap); if (RARE.has(type)) had.add(type); } else t++; }
    if (b.zone === 'park') this.paths(b);
    b.inner = inner; b.garden = garden;
  }
  /** Two paths that cross in the middle of a park. */
  paths({ x0, z0, x1, z1, x, z }) {
    const S = this.size, { layout } = this, pave = (p, q) => { for (const i of [q * S + p, S * S - 1 - q * S - p]) { this.paving[i] = PAVING.square; layout.used[i] = 4; } };
    for (let p = x0; p < x1; p++) for (const q of [Math.floor(z) - 1, Math.floor(z)]) pave(p, q); for (let q = z0; q < z1; q++) for (const p of [Math.floor(x) - 1, Math.floor(x)]) pave(p, q);
  }

  /** Trees in gardens and parks. They come last: the streets lead everywhere, so none of them has to be cleared away again. */
  plant(near) {
    const { rng, layout } = this; for (const b of near) layout.replant(b);
    for (const b of this.half()) {
      if (!b.inner) continue; const { x0, z0, x1, z1 } = b.inner;
      if (b.zone === 'park') for (let n = Math.round(((x1 - x0) * (z1 - z0)) / GROVE); n > 0; n--) layout.cluster('tree', rng.int(x0, x1 - 1), rng.int(z0, z1 - 1), rng.int(...TREES));
      else if (b.garden) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (rng.next() < b.garden) layout.put('tree', x, z);
    }
  }
  streetAt(b, turn) { const { x, z } = b, S = this.size, p = { 0: [x, b.z1], 1: [b.x1, z], 2: [x, b.z0 - 1], 3: [b.x0 - 1, z] }[turn].map(Math.floor); return p[0] >= 0 && p[1] >= 0 && p[0] < S && p[1] < S && this.paved(...p) === PAVING.road; }

  /** A scrap heap and an oil seep, away from the edge so that there is a way to all of it. */
  heap({ x0, z0, x1, z1 }, count) {
    const { rng, layout } = this, spot = (n) => [rng.int(x0 + 2, x1 - 2 - n), rng.int(z0 + 2, z1 - 2 - n)];
    for (let k = 0; k < 200; k++) { const [x, z] = spot(2); if (layout.open(x - 1, z - 1, 4) && layout.put('vent', x, z, 2)) break; }
    for (let k = 0; k < 200; k++) { const [x, z] = spot(1); if (layout.open(x - 1, z - 1, 3) && layout.cluster('ore', x, z, count) > 3) break; }
  }

  /** Builds something and its mirror image, or only one right in the middle. Returns whether there was room. */
  raise(type, cx, cz, turn, alone = false) {
    const { layout, rng, size: S } = this, n = CITY[type].size, mx = S - n - cx, mz = S - n - cz;
    if (!alone && (!layout.open(cx, cz, n, 1) || !layout.open(mx, mz, n, 1) || (Math.abs(cx - mx) < n && Math.abs(cz - mz) < n))) return false;
    const look = rng.next(), put = (x, z, t) => { layout.mark(x, z, n, 3); for (let q = 0; q < n; q++) this.built.fill(1, (z + q) * S + x, (z + q) * S + x + n); this.structures.push({ type, cx: x, cz: z, turn: t, look }); };
    put(cx, cz, turn); if (!alone) put(mx, mz, (turn + 2) % 4); return true;
  }

  /** Can everything of value be driven to from a headquarters? Ore inside a heap waits until what surrounds it is gone. */
  reachable(base) {
    const { layout } = this, grid = layout.grid(false), home = grid.regionAt(base.x + 5, base.z), rect = (r) => ({ x0: r.cx, z0: r.cz, x1: r.cx + r.size - 1, z1: r.cz + r.size - 1 });
    const worth = layout.resources.filter((r) => r.kind !== 'tree'), found = worth.filter((r) => grid.touches(home, rect(r))); let hidden = worth.filter((r) => !found.includes(r));
    for (const r of found) hidden = hidden.filter((o) => { const beside = o.kind === 'ore' && r.kind === 'ore' && Math.abs(o.cx - r.cx) + Math.abs(o.cz - r.cz) === 1; if (beside) found.push(o); return !beside; });
    return !hidden.length && this.bases.every((b) => grid.regionAt(b.x + 5, b.z) === home);
  }
}
