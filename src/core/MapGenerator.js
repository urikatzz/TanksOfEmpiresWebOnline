import { Bridge, Bridges, DECK_HALF, LANE_HALF } from './Bridges.js';
import { NODES } from './config.js';
import { Noise, Rng, clamp, lerp, smooth } from './math.js';
import { NavGrid } from './NavGrid.js';
import { cos, hypot, sin } from './dmath.js';

export const MAPS = {
  valley: { name: 'Green Valley', blurb: 'A river splits the land. Fords, but no bridges', barrier: 'river', biome: 'meadow', forest: 0.57 },
  mesa: { name: 'Red Mesa', blurb: 'Desert cut in two by a ridge with a few passes', barrier: 'ridge', biome: 'desert', forest: 0.63 },
  frost: { name: 'Frostline', blurb: 'Snowfields around a half-frozen lake. Room to flank', barrier: 'lake', biome: 'snow', forest: 0.56 },
  isles: { name: 'Coral Isles', blurb: 'Desert islands in deep water. Every way across is a bridge', barrier: 'sea', biome: 'desert', forest: 0.54 },
  peak: { name: 'Thunder Peak', blurb: 'A snow-capped mountain in the middle, with bases all around its foot', barrier: 'mountain', biome: 'meadow', forest: 0.57, snowline: 6.5 },
};

export const WATER_LEVEL = -0.28;
const DEEP = -0.62;
/**
 * Where the first team's bases sit, in tiles from the middle: `along` the front line and
 * `back` from it. The second team gets the mirror image. Facing bases are equally far
 * apart in both layouts, so attacks take as long to arrive.
 */
const LAYOUTS = {
  1: { size: 112, bases: [{ along: 0, back: 37 * Math.SQRT2 }], crossings: [0, 27, -27] },
  2: { size: 152, bases: [{ along: -30, back: 52 }, { along: 30, back: 52 }], crossings: [0, 30, -30, 62, -62] },
};
/**
 * What a map lays out differently. `islands` are [along, back, radius] on top of one under every base, and
 * `links` the pairs that bridges join: b0 and b1 are the first team's bases, a number is an island and a
 * minus sign means its mirror image. Only half of each is listed, the other half follows by turning the map.
 */
const SPECIAL = {
  sea: {
    1: { home: 21, islands: [[0, 0, 14], [30, 24, 10.5], [-30, 24, 10.5], [52, 0, 10]], links: [['b0', 1], ['b0', 2], ['b0', 3], [2, 1], [3, 1], [2, 4], [3, -4]] },
    2: { home: 20, islands: [[0, 0, 13], [0, 31, 9.5], [33, 0, 12.5], [62, 24, 10], [-62, 24, 10], [77, 0, 9]], links: [['b0', 2], ['b1', 2], ['b0', -3], ['b1', 3], ['b1', 4], ['b0', 5], [2, 1], [1, 3], [4, 3], [5, -3], [4, 6], [5, -6]] },
  },
  mountain: {
    1: { foot: 24 },
    2: { foot: 29, bases: [{ along: -42, back: 42 }, { along: 42, back: 42 }] }, // a quarter turn apart: everyone has a friend on one side and an enemy on the other
  },
};
const layoutOf = (def, teamSize) => ({ ...LAYOUTS[teamSize], ...SPECIAL[def.barrier]?.[teamSize] });
/** Height of the mountain; water that a bridge has to cross at least; and how far its ends reach inland. */
const SUMMIT = 14, SHORTEST = 2, LANDING = 1.5;
/** Tiles around a bridge that stay free of trees, deposits and buildings. */
const BRIDGEHEAD = 2;
const MIN_TREES = 45; // within easy reach of every base
export const GROUND = 0, WATER = 1, ROCK = 2, SHALLOW = 3, BRIDGE = 4;

/** Immutable terrain plus the starting layout of resources and bases. */
export class GameMap {
  constructor({ size, heights, cells, bases, resources, bridges, def, id, seed }) {
    Object.assign(this, { size, heights, cells, bases, resources, bridges, def, id, seed });
  }
  vertex(x, z) { const s = this.size; return this.heights[clamp(z, 0, s) * (s + 1) + clamp(x, 0, s)]; }
  /** Height of whatever a tank stands on at a point: the deck of a bridge, or the ground. */
  heightAt(x, z) { const ground = this.groundAt(x, z); return this.bridges.list.length ? Math.max(ground, this.bridges.heightAt(clamp(x, 0, this.size - 0.001), clamp(z, 0, this.size - 0.001))) : ground; }
  /** Bilinear height of the ground itself, also under bridges. */
  groundAt(x, z) {
    const s = this.size;
    x = clamp(x, 0, s - 0.001); z = clamp(z, 0, s - 0.001);
    const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi;
    return lerp(lerp(this.vertex(xi, zi), this.vertex(xi + 1, zi), fx), lerp(this.vertex(xi, zi + 1), this.vertex(xi + 1, zi + 1), fx), fz);
  }
  cell(cx, cz) { return cx < 0 || cz < 0 || cx >= this.size || cz >= this.size ? ROCK : this.cells[cz * this.size + cx]; }
  /** Would something built here stand in the way of a bridge? */
  blocksBridge(cx, cz, size) {
    if (!this.bridges.list.length) return false;
    for (let z = cz - BRIDGEHEAD; z < cz + size + BRIDGEHEAD; z++) for (let x = cx - BRIDGEHEAD; x < cx + size + BRIDGEHEAD; x++) if (this.cell(x, z) === BRIDGE) return true;
    return false;
  }
}

/**
 * Builds a map with 180-degree rotational symmetry, so both teams get the same
 * ground, the same ore and the same number of ways in.
 */
export function generateMap({ seed = 1, mapId = 'valley', teamSize = 1 } = {}) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const map = tryGenerate(seed + attempt * 7919, mapId, layoutOf(MAPS[mapId], teamSize));
    if (map) { map.seed = seed; return map; }
  }
  throw new Error(`No playable map found for seed ${seed}`);
}

function tryGenerate(seed, mapId, plan) {
  const S = plan.size, def = MAPS[mapId], rng = new Rng(seed), noise = new Noise(rng);
  const mirrored = rng.next() < 0.5; // which diagonal the bases sit on
  const place = ({ along, back }) => { const x = S / 2 + (along - back) / Math.SQRT2, z = S / 2 + (along + back) / Math.SQRT2; return { x: mirrored ? S - x : x, z }; };
  const near = plan.bases.map(place);
  const bases = [...near, ...near.map((b) => ({ x: S - b.x, z: S - b.z }))];
  const islands = (plan.islands ?? []).map(([along, back, r]) => ({ ...place({ along, back }), r }));
  const surface = makeSurface(def, noise, plan, mirrored, bases, islands);

  const heights = new Float32Array((S + 1) * (S + 1));
  for (let z = 0; z <= S; z++) for (let x = 0; x <= S; x++) heights[z * (S + 1) + x] = surface(x, z).h;
  const cells = new Uint8Array(S * S);
  for (let z = 0; z < S; z++) {
    for (let x = 0; x < S; x++) {
      const p = surface(x + 0.5, z + 0.5);
      cells[z * S + x] = p.rock > 0.35 ? ROCK : p.h < DEEP ? WATER : p.h < WATER_LEVEL ? SHALLOW : GROUND;
    }
  }

  const bridges = spanBridges(S, plan, near, islands, surface, cells);
  if (!bridges) return null;

  const blocked = new Uint8Array(S * S);
  for (let i = 0; i < blocked.length; i++) blocked[i] = cells[i] === WATER || cells[i] === ROCK ? 1 : 0;
  const layout = new Layout(S, cells, blocked, rng, bases), heads = bridges.list.flatMap((b) => [b.a, b.b]);
  layout.keepClear();
  if (![...bases.slice(1), ...heads].every((b) => layout.connected(bases[0], b))) return null;
  if (!placeResources(layout, noise, def, S, near, surface, islands)) return null;
  layout.clearRoads(bases, heads);
  for (const b of near) layout.replant(b);

  return new GameMap({ size: S, heights, cells, bases, resources: layout.resources, bridges, def, id: mapId, seed });
}

/** Bridges for every link of the plan, drawn into `cells`. Null if two banks are too close together for one. */
function spanBridges(S, plan, near, islands, surface, cells) {
  const spot = (k) => { if (k[0] === 'b') return near[+k[1]]; const { x, z } = islands[Math.abs(k) - 1]; return k < 0 ? { x: S - x, z: S - z } : { x, z }; };
  const half = (plan.links ?? []).map(([a, b]) => spanBetween(spot(a), spot(b), surface));
  if (half.includes(null)) return null;
  const bridges = new Bridges(S, half.flatMap((b) => [b, b.mirrored(S)]));
  // Half of them are drawn twice, so both sides get exactly the same tiles.
  for (const b of half) bridges.near(b, LANE_HALF + 2, 0.5, (i, along, across) => {
    const open = Math.abs(across) <= LANE_HALF; if (!open && cells[i] !== SHALLOW) return; // no wading onto the deck from the side
    cells[i] = cells[S * S - 1 - i] = open ? BRIDGE : WATER;
  });
  return bridges;
}
/** A bridge between the shores that face each other on the way from one place to another. */
function spanBetween(from, to, surface) {
  const d = hypot(to.x - from.x, to.z - from.z), at = (k) => ({ x: lerp(from.x, to.x, k / d), z: lerp(from.z, to.z, k / d) }), high = (p) => surface(p.x, p.z).h;
  let a = 0, b = d;
  while (a < d && high(at(a)) > 0) a += 0.25;
  while (b > 0 && high(at(b)) > 0) b -= 0.25;
  if (b - a < SHORTEST) return null;
  // The shore may curve away beside the road, so each end moves inland until both its corners are on dry land too.
  const dx = (to.x - from.x) / d, dz = (to.z - from.z) / d, dry = (k) => { const { x, z } = at(k); return [-DECK_HALF, 0, DECK_HALF].every((w) => high({ x: x + dz * w, z: z - dx * w }) > 0); };
  while (a > 0 && !dry(a)) a -= 0.25;
  while (b < d && !dry(b)) b += 0.25;
  const end = (k) => { const p = at(k); return { ...p, y: high(p) }; };
  return new Bridge(end(a - LANDING), end(b + LANDING));
}

/** Returns a function giving terrain height and rockiness at a point. */
function makeSurface(def, noise, plan, mirrored, bases, islands) {
  const S = plan.size, R2 = Math.SQRT2, grow = S / LAYOUTS[1].size;
  // Averaging each point with its mirror image keeps the terrain fair; `o` picks a different patch of noise.
  const sym = (x, z, scale, oct, o = 0) => (noise.fbm(x / scale + o, z / scale + o, oct) + noise.fbm((S - x) / scale + o, (S - z) / scale + o, oct)) / 2;
  const crossing = (s) => Math.max(...plan.crossings.map((c) => smooth(5, 2.6, Math.abs(s - c))));
  const shores = [...bases.map((b) => ({ ...b, r: plan.home })), ...islands, ...islands.map((i) => ({ x: S - i.x, z: S - i.z, r: i.r }))];
  return (px, pz) => {
    const x = mirrored ? S - px : px, z = pz;
    const s = (x + z - S) / R2, t = (x - z) / R2; // s runs along the front line, t between the bases
    let h = (sym(x, z, 19, 3) - 0.5) * 3.2;
    let rock = 0, road = 1; // `road` is 0 where scattered rocks would block the only way through
    const bd = Math.min(...bases.map((b) => hypot(px - b.x, pz - b.z)));
    const wander = 5 * sin(s * 0.085) + 2 * sin(s * 0.21);

    if (def.barrier === 'river') {
      const cut = smooth(6, 2.6, Math.abs(t - wander));
      h = lerp(h * 0.75 + 0.35, lerp(-1.7, -0.42, crossing(s)), cut);
    } else if (def.barrier === 'ridge') {
      const up = smooth(6.5, 2.8, Math.abs(t - wander)) * (1 - crossing(s));
      rock = up;
      h = h * 0.8 + 0.3 + up * (2.6 + sym(x, z, 5, 2) * 3.4);
    } else if (def.barrier === 'sea') {
      // `inland` is the way to the nearest shore, negative out at sea.
      const inland = Math.max(...shores.map((i) => i.r - hypot(px - i.x, pz - i.z))) + (sym(x, z, 7, 3) - 0.5) * 9;
      h = lerp(-1.7, 0.4 + h * 0.3, smooth(-1.6, 1.4, inland));
    } else if (def.barrier === 'mountain') {
      const r = hypot(s, t) / (plan.foot + (sym(x, z, 13, 2) - 0.5) * 22), up = clamp(1 - r, 0, 1);
      const ridges = Math.max(-1, 1 - Math.abs(sym(x, z, 15, 4, 23) - 0.5) * 11); // sharp where the noise crosses its middle
      rock = smooth(0, 0.09, up); road = smooth(1.12, 1.35, r);
      // Gentle at the foot, steep near the top; ridges and gullies are deepest halfway up.
      h = h * 0.75 + 0.35 + rock * 0.6 + up * (0.35 + 0.65 * up) * SUMMIT + up * (1 - up * 0.85) * 9 * ridges;
      if (rock > 0) h = Math.max(h, 0.3); // no ponds in the gullies
    } else {
      const wob = (sym(x, z, 8, 2) - 0.5) * 14;
      const r = hypot(s * 0.8, t * 1.25) / grow + wob;
      const side = hypot(Math.abs(s) - 52 * grow, t) / grow + wob;
      const cut = Math.max(smooth(17, 12, r), smooth(11, 7, side));
      h = lerp(h * 0.8 + 0.4, -1.6, cut);
    }

    // Scattered outcrops give cover and break up the open ground.
    const crag = smooth(0.66, 0.74, sym(x, z, 8.5, 2, 47)) * smooth(17, 22, bd) * road * (def.barrier === 'sea' ? 0 : def.barrier === 'mountain' ? 1 : smooth(8, 12, Math.abs(t - wander)));
    if (h > 0) { rock = Math.max(rock, crag); h += crag * (1.6 + sym(x, z, 3.5, 2) * 2.2); }

    // Level ground around each headquarters.
    const flat = smooth(17, 11, bd);
    return { h: lerp(h, 0.3, flat), rock: rock * (1 - flat) };
  };
}

/** Tracks what is placed where while the map is being laid out. Everything is placed twice. */
class Layout {
  constructor(size, cells, blocked, rng, bases) {
    Object.assign(this, { size, cells, blocked, rng, bases, resources: [] });
    this.used = new Uint8Array(size * size);
    for (const b of bases) this.mark(Math.round(b.x) - 4, Math.round(b.z) - 4, 8, 1);
  }
  mark(cx, cz, n, v) {
    for (let z = cz; z < cz + n; z++) for (let x = cx; x < cx + n; x++) if (x >= 0 && z >= 0 && x < this.size && z < this.size) this.used[z * this.size + x] = v;
  }
  /** Nothing grows on a bridge or in front of one. */
  keepClear() { this.cells.forEach((c, i) => { if (c === BRIDGE) this.mark((i % this.size) - BRIDGEHEAD, ((i / this.size) | 0) - BRIDGEHEAD, BRIDGEHEAD * 2 + 1, 4); }); }
  open(cx, cz, n = 1, margin = 2) {
    for (let z = cz; z < cz + n; z++) {
      for (let x = cx; x < cx + n; x++) {
        if (x < margin || z < margin || x >= this.size - margin || z >= this.size - margin) return false;
        const i = z * this.size + x;
        if (this.cells[i] !== GROUND || this.used[i]) return false;
      }
    }
    return true;
  }
  put(kind, cx, cz, n = 1) {
    const mx = this.size - n - cx, mz = this.size - n - cz;
    if (!this.open(cx, cz, n) || !this.open(mx, mz, n)) return false;
    if (Math.abs(cx - mx) < n && Math.abs(cz - mz) < n) return false;
    for (const [x, z] of [[cx, cz], [mx, mz]]) {
      this.mark(x, z, n, kind === 'tree' ? 2 : 3);
      this.resources.push({ kind, cx: x, cz: z, size: n, amount: NODES[kind].amount });
    }
    return true;
  }
  /** Grows an irregular blob of single-tile nodes from a seed tile. */
  cluster(kind, x, z, count) {
    const frontier = [[Math.round(x), Math.round(z)]];
    let placed = 0, guard = 400;
    while (frontier.length && placed < count && guard-- > 0) {
      const [cx, cz] = frontier.splice(Math.floor(this.rng.next() * Math.min(4, frontier.length)), 1)[0];
      if (!this.put(kind, cx, cz)) continue;
      placed++;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.rng.next() < 0.85) frontier.push([cx + a, cz + b]);
    }
    return placed;
  }
  /** Finds a spot at a given distance from a base where a blob of radius r fits. */
  spot(base, dist, r, tries = 60) {
    for (let i = 0; i < tries; i++) {
      const a = this.rng.range(0, Math.PI * 2), d = dist + this.rng.range(-1, 1.5);
      const x = Math.round(base.x + cos(a) * d), z = Math.round(base.z + sin(a) * d);
      if (this.open(x - r, z - r, r * 2 + 1, 3)) return { x, z };
    }
    return null;
  }
  grid(withTrees) {
    const g = new NavGrid(this.size, this.blocked);
    for (let i = 0; i < this.used.length; i++) if (this.used[i] === 3 || (withTrees && this.used[i] === 2)) g.occupy(i, 1);
    return g;
  }
  connected(a, b) {
    const g = this.grid(false);
    return g.findPath(a.x, a.z, { x0: b.x | 0, z0: b.z | 0, x1: b.x | 0, z1: b.z | 0 }, 1e6).reached;
  }
  /** Fells trees that would wall anything off, so every deposit, base and bridge is reachable. */
  clearRoads([a, ...others], more) {
    const targets = [...others, ...more, ...this.resources.filter((r) => r.kind !== 'tree').map((r) => ({ x: r.cx + 0.5, z: r.cz + 0.5 }))];
    const g = this.grid(false), cut = new Set();
    for (const t of targets) {
      const goal = { x0: t.x | 0, z0: t.z | 0, x1: t.x | 0, z1: t.z | 0 };
      const { points } = g.findPath(a.x, a.z, goal, 1e6);
      let prev = a;
      for (const p of points) {
        const n = Math.ceil(hypot(p.x - prev.x, p.z - prev.z) * 2) || 1;
        for (let i = 0; i <= n; i++) {
          const x = Math.floor(lerp(prev.x, p.x, i / n)), z = Math.floor(lerp(prev.z, p.z, i / n));
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            cut.add((z + dz) * this.size + x + dx);
            cut.add((this.size - 1 - z - dz) * this.size + this.size - 1 - x - dx);
          }
        }
        prev = p;
      }
    }
    this.resources = this.resources.filter((r) => {
      const i = r.cz * this.size + r.cx, felled = r.kind === 'tree' && cut.has(i);
      if (felled) this.used[i] = 0;
      return !felled;
    });
    for (const i of cut) this.used[i] ||= 4; // stays a road
  }
  /** Roads can cost a base most of its timber. Grows some back beside them. */
  replant(base) {
    const trees = () => this.resources.reduce((n, r) => n + (r.kind === 'tree' && hypot(r.cx + 0.5 - base.x, r.cz + 0.5 - base.z) < 20 ? 1 : 0), 0);
    for (let k = 0; k < 24 && trees() < MIN_TREES; k++) { const p = this.spot(base, 10 + (k % 5) * 1.6, 1); if (p) this.cluster('tree', p.x, p.z, 12); }
  }
}

/** Stocks the first team's half, base by base; Layout mirrors every deposit for the other team. */
function placeResources(layout, noise, def, S, near, surface, islands) {
  const need = (base, dist, r, fn) => { for (let k = 0; k < 6; k++) { const p = layout.spot(base, dist + k * 0.6, r); if (p) return fn(p); } return false; };
  // Starting economy: close ore and oil, then a second helping slightly further out.
  for (const b of near) {
    const ok = need(b, 9.5, 1, (p) => layout.cluster('ore', p.x, p.z, 7) > 3)
      && need(b, 8.5, 1, (p) => layout.put('vent', p.x, p.z, 2))
      && need(b, 15, 1, (p) => layout.cluster('ore', p.x, p.z, 9) > 3)
      && need(b, 16, 1, (p) => layout.put('vent', p.x, p.z, 2));
    if (!ok) return false;
    for (const [d, n] of [[10.5, 24], [12, 24], [14, 30]]) need(b, d, 1, (p) => layout.cluster('tree', p.x, p.z, n));
  }
  // Contested ground: richer deposits towards the middle and the far flanks.
  for (const [d, n] of [[27, 11], [34, 11], [42, 13], [50, 12]]) {
    for (const b of near) {
      need(b, d, 1, (p) => layout.cluster('ore', p.x, p.z, n));
      need(b, d + 2, 1, (p) => layout.put('vent', p.x, p.z, 2));
    }
  }
  // Every island is worth a bridge, also those the rings around the bases have missed.
  for (const i of islands) {
    const has = (kind) => layout.resources.some((r) => r.kind === kind && hypot(r.cx - i.x, r.cz - i.z) < i.r);
    if (!has('ore')) need(i, 3, 1, (p) => layout.cluster('ore', p.x, p.z, 9));
    if (!has('vent')) need(i, 4, 1, (p) => layout.put('vent', p.x, p.z, 2));
  }
  // Forests fill what is left, thinning out near bases and shorelines.
  for (let z = 1; z < S - 1; z++) {
    for (let x = 1; x < S - 1; x++) {
      if (z * S + x > (S * S) / 2) break;
      const home = Math.min(...layout.bases.map((b) => hypot(b.x - x, b.z - z)));
      if (home < 14 || surface(x + 0.5, z + 0.5).h < 0) continue;
      const n = (noise.fbm(x / 8 + 90, z / 8 + 90, 2) + noise.fbm((S - 1 - x) / 8 + 90, (S - 1 - z) / 8 + 90, 2)) / 2;
      if (n > def.forest && layout.rng.next() < 0.86) layout.put('tree', x, z);
    }
  }
  return true;
}
