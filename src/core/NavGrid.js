import { clamp } from './math.js';
import { hypot } from './dmath.js';

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], COST = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/** Tile occupancy plus A* over it. Terrain never changes; occupants (trees, ore, buildings) do. */
export class NavGrid {
  constructor(size, terrainBlocked) {
    this.size = size;
    this.terrain = terrainBlocked;
    this.occupant = new Int32Array(size * size); // entity id, 0 = free
    const n = size * size;
    /** 1 where a tile is free: terrain and occupant in one look, as this is asked thousands of times a tick. */
    this.open = Uint8Array.from(terrainBlocked, (t) => (t ? 0 : 1));
    this.g = new Float32Array(n);
    this.from = new Int32Array(n);
    this.stamp = new Int32Array(n);
    this.closed = new Int32Array(n);
    this.search = 0;
    this.heap = new Heap(n);
    this.queue = [];
    this.region = new Int32Array(n); this.stack = new Int32Array(n);
    this.dirty = true;
  }

  inside(cx, cz) { return cx >= 0 && cz >= 0 && cx < this.size && cz < this.size; }
  free(cx, cz) { return cx >= 0 && cz >= 0 && cx < this.size && cz < this.size && this.open[cz * this.size + cx] === 1; }
  freeAt(x, z) { return this.free(Math.floor(x), Math.floor(z)); }
  occupantAt(cx, cz) { return this.inside(cx, cz) ? this.occupant[cz * this.size + cx] : 0; }

  /** Labels connected open ground, so "can I get there?" is a lookup instead of a search. */
  relabel() {
    this.dirty = false;
    const S = this.size, { region: reg, open, stack } = this, last = S * (S - 1);
    reg.fill(0);
    let label = 0;
    for (let i = 0; i < reg.length; i++) {
      if (reg[i] || !open[i]) continue;
      reg[i] = ++label; let top = 0; stack[top++] = i; // each tile is put on the stack once at most
      while (top) {
        const c = stack[--top], x = c % S;
        if (x > 0 && !reg[c - 1] && open[c - 1]) { reg[c - 1] = label; stack[top++] = c - 1; }
        if (x < S - 1 && !reg[c + 1] && open[c + 1]) { reg[c + 1] = label; stack[top++] = c + 1; }
        if (c >= S && !reg[c - S] && open[c - S]) { reg[c - S] = label; stack[top++] = c - S; }
        if (c < last && !reg[c + S] && open[c + S]) { reg[c + S] = label; stack[top++] = c + S; }
      }
    }
  }

  regionAt(x, z) {
    if (this.dirty) this.relabel();
    const cx = Math.floor(x), cz = Math.floor(z);
    if (!this.inside(cx, cz)) return 0;
    const r = this.region[cz * this.size + cx];
    if (r) return r;
    const p = this.nearestFree(x, z, 4);
    return p ? this.region[(p.z | 0) * this.size + (p.x | 0)] : 0;
  }

  /** Can something in `region` stand on or right next to this rectangle? */
  touches(region, { x0, z0, x1, z1 }) {
    if (this.dirty) this.relabel();
    for (let z = Math.max(0, z0 - 1); z <= Math.min(this.size - 1, z1 + 1); z++) {
      for (let x = Math.max(0, x0 - 1); x <= Math.min(this.size - 1, x1 + 1); x++) if (this.region[z * this.size + x] === region) return true;
    }
    return false;
  }

  occupy(i, id) { this.occupant[i] = id; this.open[i] = this.terrain[i] || id ? 0 : 1; }
  fill(cx, cz, size, id) {
    this.dirty = true;
    for (let z = cz; z < cz + size; z++) for (let x = cx; x < cx + size; x++) if (this.inside(x, z)) this.occupy(z * this.size + x, id);
  }

  /** Closest free tile centre to a point, searching outward in rings. */
  nearestFree(x, z, maxRing = 14) {
    const cx = Math.floor(x), cz = Math.floor(z);
    if (this.free(cx, cz)) return { x: cx + 0.5, z: cz + 0.5 };
    for (let r = 1; r <= maxRing; r++) {
      let best = null, bd = Infinity;
      for (let i = -r; i <= r; i++) {
        for (const [a, b] of [[i, -r], [i, r], [-r, i], [r, i]]) {
          if (!this.free(cx + a, cz + b)) continue;
          const px = cx + a + 0.5, pz = cz + b + 0.5, d = (px - x) * (px - x) + (pz - z) * (pz - z);
          if (d < bd) { bd = d; best = { x: px, z: pz }; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Queue a path request. Requests are spread over ticks so mass orders never spike a frame. */
  request(req) { this.queue.push(req); return req; }

  process(budget = 14) {
    while (budget-- > 0 && this.queue.length) {
      const r = this.queue.shift();
      if (r.cancelled) { budget++; continue; }
      r.done(this.findPath(r.x, r.z, r.goal));
    }
  }

  /**
   * A* to a goal rectangle {x0,z0,x1,z1} in tiles (inclusive). When the rectangle itself is
   * occupied (a building, an ore node) any tile touching it counts as arrival. If the goal
   * cannot be reached the path leads to the closest tile that can.
   */
  findPath(x, z, goal, limit = 9000) {
    const S = this.size;
    const sx = clamp(Math.floor(x), 0, S - 1), sz = clamp(Math.floor(z), 0, S - 1);
    const pad = this.free(goal.x0, goal.z0) && goal.x0 === goal.x1 ? 0 : 1;
    const gx0 = goal.x0 - pad, gz0 = goal.z0 - pad, gx1 = goal.x1 + pad, gz1 = goal.z1 + pad;
    const h = (cx, cz) => {
      const dx = cx < gx0 ? gx0 - cx : cx > gx1 ? cx - gx1 : 0;
      const dz = cz < gz0 ? gz0 - cz : cz > gz1 ? cz - gz1 : 0;
      return dx > dz ? dx + 0.4142 * dz : dz + 0.4142 * dx;
    };
    if (!this.touches(this.regionAt(x, z), goal)) limit = Math.min(limit, 1200); // cannot be reached: just get closer
    const { open, g, from, stamp, closed } = this, run = ++this.search, start = sz * S + sx, heap = this.heap;
    heap.clear();
    g[start] = 0; from[start] = -1; stamp[start] = run;
    heap.push(start, h(sx, sz));
    let best = start, bestH = h(sx, sz), found = -1;
    while (heap.length && limit-- > 0) {
      const cur = heap.pop();
      if (closed[cur] === run) continue;
      closed[cur] = run;
      const cx = cur % S, cz = (cur / S) | 0, hh = h(cx, cz);
      if (hh < bestH) { bestH = hh; best = cur; }
      if (hh === 0) { found = cur; break; }
      const here = g[cur];
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k], nz = cz + DZ[k];
        if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
        const ni = nz * S + nx;
        if (!open[ni] || (k > 3 && (!open[cz * S + nx] || !open[nz * S + cx]))) continue; // no cutting corners
        const ng = here + COST[k];
        if (stamp[ni] === run && ng >= g[ni]) continue;
        stamp[ni] = run; g[ni] = ng; from[ni] = cur;
        heap.push(ni, ng + h(nx, nz) * 1.001);
      }
    }
    const end = found >= 0 ? found : best;
    const cells = [];
    for (let c = end; c !== -1; c = from[c]) cells.push({ x: (c % S) + 0.5, z: ((c / S) | 0) + 0.5 });
    cells.reverse();
    return { points: this.pull(x, z, cells), reached: found >= 0 };
  }

  /** String-pull the tile path into straight legs a tank can drive. */
  pull(x, z, cells) {
    if (cells.length <= 1) return cells;
    const out = [];
    let ax = x, az = z, i = 0;
    while (i < cells.length - 1) {
      let j = Math.min(cells.length - 1, i + 24);
      while (j > i + 1 && !this.clear(ax, az, cells[j].x, cells[j].z)) j--;
      out.push(cells[j]); ax = cells[j].x; az = cells[j].z; i = j;
    }
    return out;
  }

  /** True when a tank-width corridor between two points is free. */
  clear(ax, az, bx, bz, r = 0.38) {
    const dx = bx - ax, dz = bz - az, d = hypot(dx, dz);
    if (d < 0.01) return true;
    const n = Math.ceil(d / 0.25), px = (-dz / d) * r, pz = (dx / d) * r;
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = ax + dx * t, z = az + dz * t;
      if (!this.freeAt(x + px, z + pz) || !this.freeAt(x - px, z - pz)) return false;
    }
    return true;
  }
}

/** Binary heap over typed arrays; duplicates are allowed and skipped via the closed stamp. */
class Heap {
  constructor(n) { this.k = new Int32Array(n * 8); this.p = new Float32Array(n * 8); this.length = 0; }
  clear() { this.length = 0; }
  push(k, p) {
    let i = this.length++;
    const K = this.k, P = this.p;
    while (i > 0) { const q = (i - 1) >> 1; if (P[q] <= p) break; K[i] = K[q]; P[i] = P[q]; i = q; }
    K[i] = k; P[i] = p;
  }
  pop() {
    const K = this.k, P = this.p, top = K[0], n = --this.length;
    if (n > 0) {
      const k = K[n], p = P[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && P[c + 1] < P[c]) c++;
        if (P[c] >= p) break;
        K[i] = K[c]; P[i] = P[c]; i = c;
      }
      K[i] = k; P[i] = p;
    }
    return top;
  }
}
