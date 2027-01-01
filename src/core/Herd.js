import { BRIDGE, WATER_LEVEL } from './MapGenerator.js';
import { EventBus, Rng, clamp } from './math.js';
import { atan2, cos, hypot, sin } from './dmath.js';

const TAU = Math.PI * 2;
/** Land per flock, how many sheep keep together, and how far apart flocks start. */
const LAND = 500, FLOCK = [7, 11], APART = 6;
/** How close a vehicle may come, beyond its own size, before sheep notice; and how fast they walk and run. */
const NOTICE = 1.7, WALK = 0.38, RUN = 1.9;
/** What guns make of a sheep: soft, and on the ground. */
const QUARRY = { armor: 'light', fly: false };
/** Seconds after a flock is gone before a new one turns up elsewhere, and how many carcasses are kept. */
const RETURN = 80, CARCASSES = 120;

/**
 * Where the sheep are and what they do: graze, wander, panic and get run over. Knows nothing about
 * drawing. Killing one pays, so the herd is part of the battle and has to be deterministic like the
 * rest of it. Vehicles are not slowed down by sheep. A sheep can be the target of an attack order, but
 * belongs to no team and nobody shoots at one unasked. Its id is negative, so it never clashes with a tank's.
 *
 * Events: `killed` {sheep, by}, then `crushed` {sheep, unit, side} or `blasted` {sheep}; `bleat` {sheep}.
 */
export class Herd {
  /** `free(x, z)` tells whether nothing stands there. `rest` is how many seconds a flock that is gone stays away. */
  constructor(map, free, seed = map.seed, rest = RETURN) {
    this.rest = rest; this.map = map; this.free = free; this.rng = new Rng(seed + 77); this.events = new EventBus(); this.sheep = []; this.byId = new Map(); this.dead = []; this.flocks = [];
    if (map.def.sheep === false) return;
    // Flocks come in pairs, turned 180 degrees like the map itself, so both sides find the same oil. Some graze near each base from the start.
    for (const b of map.bases.slice(0, map.bases.length / 2)) this.settlePair((x, z) => { const d = hypot(x - b.x, z - b.z); return d > 8 && d < 17; });
    for (let n = Math.round((map.size * map.size) / LAND / 2); n > 0; n--) this.settlePair();
  }

  /** Dry, open ground. Bridges do not count: there is nothing to graze. */
  open(x, z) { const S = this.map.size; return x > 2 && z > 2 && x < S - 2 && z < S - 2 && this.free(x, z) && this.map.cell(x | 0, z | 0) !== BRIDGE && this.map.heightAt(x, z) > WATER_LEVEL + 0.2; }
  roomy(x, z) { return [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([a, b]) => this.open(x + a, z + b)); }
  /** A random spot for a flock that `fits`, away from the others, or null. */
  spot(fits, except = null) {
    const { rng } = this, S = this.map.size;
    for (let i = 0; i < 160; i++) { const x = rng.range(4, S - 4), z = rng.range(4, S - 4); if (fits(x, z) && !this.flocks.some((f) => f !== except && hypot(f.x - x, f.z - z) < APART) && this.roomy(x, z)) return { x, z }; }
    return null;
  }
  /** A spot in the flock where one more sheep can stand, or null. */
  place(flock, fits = () => true) {
    const { rng } = this;
    for (let i = 0; i < 12; i++) { const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * 1.9, x = flock.x + sin(a) * d, z = flock.z + cos(a) * d; if (this.open(x, z) && fits(x, z)) return { x, z }; }
    return null;
  }

  settlePair(fits = () => true) {
    const S = this.map.size, at = this.spot((x, z) => fits(x, z) && hypot(S - 2 * x, S - 2 * z) > APART && this.roomy(S - x, S - z)); if (!at) return;
    const one = { ...at, count: 0, gone: 0 }, two = { x: S - at.x, z: S - at.z, count: 0, gone: 0 }; this.flocks.push(one, two); const spots = [];
    for (let n = this.rng.int(...FLOCK); n > 0; n--) { const p = this.place(one, (x, z) => this.open(S - x, S - z)); if (p) spots.push(p); }
    for (const p of spots) this.add(one, p.x, p.z); for (const p of spots) this.add(two, S - p.x, S - p.z);
  }
  /** A flock that is gone starts again elsewhere. Returns whether there was room. */
  resettle(flock, fits) {
    const at = this.spot(fits, flock); if (!at) return false; flock.x = at.x; flock.z = at.z; flock.gone = 0;
    for (let n = this.rng.int(...FLOCK); n > 0; n--) { const p = this.place(flock); if (p) this.add(flock, p.x, p.z); }
    this.sheep.sort((a, b) => this.flocks.indexOf(a.flock) - this.flocks.indexOf(b.flock)); return true; // spread() relies on flocks standing together in the list
  }
  /** px, pz and paced are where it was a tick ago, for drawing in between. */
  add(flock, x, z) {
    const { rng } = this, stride = rng.range(0, 9); flock.count++; this.lastId = (this.lastId ?? 0) - 1;
    const s = { id: this.lastId, kind: 'sheep', def: QUARRY, team: -1, owner: -1, radius: 0.25, alive: true, flock, x, z, px: x, pz: z, h: rng.range(0, TAU), speed: 0, mood: 'graze', left: rng.range(0, 8), size: rng.next() < 0.2 ? rng.range(0.6, 0.72) : rng.range(0.9, 1.12), black: rng.next() < 0.07, stride, paced: stride, head: 1 };
    this.sheep.push(s); this.byId.set(s.id, s);
  }

  get(id) { return this.byId.get(id); }

  /** `near(x, z, fn)` calls fn with the vehicles around a point. `unseen(x, z)` says where a new flock may appear without anybody noticing. */
  update(dt, near, unseen = () => false) {
    for (const s of this.sheep) { s.px = s.x; s.pz = s.z; s.paced = s.stride; }
    for (const s of this.sheep) { if (s.alive) this.watch(s, near, dt); if (s.alive) this.live(s, dt); }
    this.spread(dt);
    if (this.sheep.some((s) => !s.alive)) this.sheep = this.sheep.filter((s) => s.alive);
    for (const f of this.flocks) if (!f.count && (f.gone += dt) > this.rest && !this.resettle(f, unseen)) f.gone = this.rest - 10;
  }

  /** Looks out for vehicles, sometimes too late. */
  watch(s, near, dt) {
    near(s.x, s.z, (u) => {
      if (!s.alive) return; const dx = s.x - u.x, dz = s.z - u.z, r = u.radius, far = r + NOTICE * (0.6 + u.pace); if (Math.abs(dx) > far || Math.abs(dz) > far) return;
      const sn = sin(u.heading), cs = cos(u.heading), ahead = dx * sn + dz * cs, side = dx * cs - dz * sn, moving = u.mover.speed > 0.5;
      if (moving && Math.abs(ahead) < r * 1.15 && Math.abs(side) < r * 0.95) { this.kill(s, u); s.h = u.heading + side; this.events.emit('crushed', { sheep: s, unit: u, side }); return; }
      const under = hypot(dx, dz) < r * 1.1;
      if (s.mood !== 'run' && s.mood !== 'freeze' && (under || (moving && this.rng.next() < dt * 3.2))) this.scare(s, u.x, u.z, !under);
    });
  }
  /** Most run, not very cleverly. A few stand and stare. */
  scare(s, x, z, mayFreeze = true) {
    const { rng } = this; if (rng.next() < 0.3) this.events.emit('bleat', { sheep: s });
    if (mayFreeze && rng.next() < 0.16) { s.mood = 'freeze'; s.left = rng.range(0.8, 1.8); return; }
    s.mood = 'run'; s.left = rng.range(1.2, 2.8); s.h = atan2(s.x - x, s.z - z) + rng.range(-0.9, 0.9);
  }
  /** `by` is the unit or building to thank, if any. */
  kill(s, by) { s.alive = false; this.byId.delete(s.id); s.speed = 0; s.px = s.x; s.pz = s.z; s.paced = s.stride; s.flock.count--; this.dead.push(s); if (this.dead.length > CARCASSES) this.dead.shift(); this.events.emit('killed', { sheep: s, by }); }

  /** One hit from any gun is enough. */
  shoot(s, by) { if (s.alive) { this.kill(s, by); this.events.emit('blasted', { sheep: s }); } }
  /** A bang: sheep closer than `deadly` die, those within `loud` run. */
  bang(x, z, deadly, loud, by) {
    for (const s of this.sheep) { if (!s.alive) continue; const d = hypot(s.x - x, s.z - z); if (d < deadly) this.shoot(s, by); else if (d < loud && s.mood !== 'run') this.scare(s, x, z); }
  }

  live(s, dt) {
    const { rng } = this;
    if ((s.left -= dt) < 0) {
      const f = s.flock, away = hypot(s.x - f.x, s.z - f.z);
      // After a fright the flock settles around wherever its members ended up.
      if (s.mood === 'run') { const x = f.x + (s.x - f.x) * 0.35, z = f.z + (s.z - f.z) * 0.35; if (this.open(x, z)) { f.x = x; f.z = z; } }
      if (s.mood === 'graze' || away > 3.5) { s.mood = 'walk'; s.left = rng.range(1, 3) + Math.max(0, away - 2) / WALK; s.h = away > 1.4 ? atan2(f.x - s.x, f.z - s.z) + rng.range(-0.5, 0.5) : rng.range(0, TAU); } else { s.mood = 'graze'; s.left = rng.range(3, 11); }
      if (rng.next() < 0.05) this.events.emit('bleat', { sheep: s });
    }
    const want = s.mood === 'run' ? RUN * (0.85 + 0.3 * s.size) : s.mood === 'walk' ? WALK : 0; s.speed += clamp(want - s.speed, -6 * dt, 6 * dt); s.stride += s.speed * dt;
    s.head = clamp(s.head + (s.mood === 'graze' ? 3 : -3) * dt, 0, 1);
    if (s.speed > 0.01 && !this.move(s, sin(s.h) * s.speed * dt, cos(s.h) * s.speed * dt)) s.h += (s.turn ??= rng.next() < 0.5 ? -1 : 1) * rng.range(0.5, 1.4); else s.turn = undefined;
  }
  /** One that something was built on may walk out again. */
  move(s, dx, dz) { const x = s.x + dx, z = s.z + dz, S = this.map.size; if (x < 1 || z < 1 || x > S - 1 || z > S - 1 || (!this.open(x, z) && this.open(s.x, s.z))) return false; s.x = x; s.z = z; return true; }

  /** Sheep do not stand inside each other. */
  spread(dt) {
    const L = this.sheep;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].flock === L[i].flock; j++) {
      const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz); if (d > 0.36 || d < 1e-4) continue;
      const k = ((0.36 - d) / d) * Math.min(0.5, dt * 4); if (a.alive) this.move(a, -dx * k, -dz * k); if (b.alive) this.move(b, dx * k, dz * k);
    }
  }
}
