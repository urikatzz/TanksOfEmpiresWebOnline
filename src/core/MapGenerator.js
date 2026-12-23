import { NODES } from './config.js';
import { Noise, Rng, clamp, lerp, smooth } from './math.js';
import { NavGrid } from './NavGrid.js';
import { cos, hypot, sin } from './dmath.js';

export const MAPS = {
  valley: { name: 'Green Valley', blurb: 'A river splits the land. Fords, but no bridges', barrier: 'river', biome: 'meadow', forest: 0.57 },
  mesa: { name: 'Red Mesa', blurb: 'Desert cut in two by a ridge with a few passes', barrier: 'ridge', biome: 'desert', forest: 0.63 },
  frost: { name: 'Frostline', blurb: 'Snowfields around a half-frozen lake. Room to flank', barrier: 'lake', biome: 'snow', forest: 0.56 },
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
const MIN_TREES = 45; // within easy reach of every base
export const GROUND = 0, WATER = 1, ROCK = 2, SHALLOW = 3;

/** Immutable terrain plus the starting layout of resources and bases. */
export class GameMap {
  constructor({ size, heights, cells, bases, resources, def, id, seed }) {
    Object.assign(this, { size, heights, cells, bases, resources, def, id, seed });
  }
  vertex(x, z) { const s = this.size; return this.heights[clamp(z, 0, s) * (s + 1) + clamp(x, 0, s)]; }
  /** Bilinear ground height at any point. */
  heightAt(x, z) {
    const s = this.size;
    x = clamp(x, 0, s - 0.001); z = clamp(z, 0, s - 0.001);
    const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi;
    return lerp(lerp(this.vertex(xi, zi), this.vertex(xi + 1, zi), fx), lerp(this.vertex(xi, zi + 1), this.vertex(xi + 1, zi + 1), fx), fz);
  }
  cell(cx, cz) { return cx < 0 || cz < 0 || cx >= this.size || cz >= this.size ? ROCK : this.cells[cz * this.size + cx]; }
}

/**
 * Builds a map with 180-degree rotational symmetry, so both teams get the same
 * ground, the same ore and the same number of ways in.
 */
export function generateMap({ seed = 1, mapId = 'valley', teamSize = 1 } = {}) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const map = tryGenerate(seed + attempt * 7919, mapId, LAYOUTS[teamSize]);
    if (map) { map.seed = seed; return map; }
  }
  throw new Error(`No playable map found for seed ${seed}`);
}

function tryGenerate(seed, mapId, plan) {
  const S = plan.size, def = MAPS[mapId], rng = new Rng(seed), noise = new Noise(rng);
  const mirrored = rng.next() < 0.5; // which diagonal the bases sit on
  const near = plan.bases.map(({ along, back }) => { const x = S / 2 + (along - back) / Math.SQRT2, z = S / 2 + (along + back) / Math.SQRT2; return { x: mirrored ? S - x : x, z }; });
  const bases = [...near, ...near.map((b) => ({ x: S - b.x, z: S - b.z }))];
  const surface = makeSurface(def, noise, plan, mirrored, bases);

  const heights = new Float32Array((S + 1) * (S + 1));
  for (let z = 0; z <= S; z++) for (let x = 0; x <= S; x++) heights[z * (S + 1) + x] = surface(x, z).h;
  const cells = new Uint8Array(S * S);
  for (let z = 0; z < S; z++) {
    for (let x = 0; x < S; x++) {
      const p = surface(x + 0.5, z + 0.5);
      cells[z * S + x] = p.rock > 0.35 ? ROCK : p.h < DEEP ? WATER : p.h < WATER_LEVEL ? SHALLOW : GROUND;
    }
  }

  const blocked = new Uint8Array(S * S);
  for (let i = 0; i < blocked.length; i++) blocked[i] = cells[i] === WATER || cells[i] === ROCK ? 1 : 0;
  const layout = new Layout(S, cells, blocked, rng, bases);
  if (!bases.slice(1).every((b) => layout.connected(bases[0], b))) return null;
  if (!placeResources(layout, noise, def, S, near, surface)) return null;
  layout.clearRoads(bases);
  for (const b of near) layout.replant(b);

  return new GameMap({ size: S, heights, cells, bases, resources: layout.resources, def, id: mapId, seed });
}

/** Returns a function giving terrain height and rockiness at a point. */
function makeSurface(def, noise, plan, mirrored, bases) {
  const S = plan.size, R2 = Math.SQRT2, grow = S / LAYOUTS[1].size;
  // Averaging each point with its mirror image keeps the terrain fair; `o` picks a different patch of noise.
  const sym = (x, z, scale, oct, o = 0) => (noise.fbm(x / scale + o, z / scale + o, oct) + noise.fbm((S - x) / scale + o, (S - z) / scale + o, oct)) / 2;
  const crossing = (s) => Math.max(...plan.crossings.map((c) => smooth(5, 2.6, Math.abs(s - c))));
  return (px, pz) => {
    const x = mirrored ? S - px : px, z = pz;
    const s = (x + z - S) / R2, t = (x - z) / R2; // s runs along the front line, t between the bases
    let h = (sym(x, z, 19, 3) - 0.5) * 3.2;
    let rock = 0;
    const bd = Math.min(...bases.map((b) => hypot(px - b.x, pz - b.z)));
    const wander = 5 * sin(s * 0.085) + 2 * sin(s * 0.21);

    if (def.barrier === 'river') {
      const cut = smooth(6, 2.6, Math.abs(t - wander));
      h = lerp(h * 0.75 + 0.35, lerp(-1.7, -0.42, crossing(s)), cut);
    } else if (def.barrier === 'ridge') {
      const up = smooth(6.5, 2.8, Math.abs(t - wander)) * (1 - crossing(s));
      rock = up;
      h = h * 0.8 + 0.3 + up * (2.6 + sym(x, z, 5, 2) * 3.4);
    } else {
      const wob = (sym(x, z, 8, 2) - 0.5) * 14;
      const r = hypot(s * 0.8, t * 1.25) / grow + wob;
      const side = hypot(Math.abs(s) - 52 * grow, t) / grow + wob;
      const cut = Math.max(smooth(17, 12, r), smooth(11, 7, side));
      h = lerp(h * 0.8 + 0.4, -1.6, cut);
    }

    // Scattered outcrops give cover and break up the open ground.
    const crag = smooth(0.66, 0.74, sym(x, z, 8.5, 2, 47)) * smooth(17, 22, bd) * smooth(8, 12, Math.abs(t - wander));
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
    for (let i = 0; i < this.used.length; i++) if (this.used[i] === 3 || (withTrees && this.used[i] === 2)) g.occupant[i] = 1;
    return g;
  }
  connected(a, b) {
    const g = this.grid(false);
    return g.findPath(a.x, a.z, { x0: b.x | 0, z0: b.z | 0, x1: b.x | 0, z1: b.z | 0 }, 1e6).reached;
  }
  /** Fells trees that would wall anything off, so every deposit and base is reachable. */
  clearRoads([a, ...others]) {
    const targets = [...others, ...this.resources.filter((r) => r.kind !== 'tree').map((r) => ({ x: r.cx + 0.5, z: r.cz + 0.5 }))];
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
function placeResources(layout, noise, def, S, near, surface) {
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
