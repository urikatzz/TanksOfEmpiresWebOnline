import { WATER_LEVEL } from '../core/MapGenerator.js';
import { EventBus, Rng, clamp } from '../core/math.js';

const TAU = Math.PI * 2;
/** Land per flock, and how many sheep keep together. */
const LAND = 1150, FLOCK = [6, 9];
/** How close a vehicle may come, beyond its own size, before sheep notice; and how fast they walk and run. */
const NOTICE = 1.7, WALK = 0.38, RUN = 1.9;
/** Seconds after a flock is gone before a new one turns up elsewhere, and how many carcasses are kept. */
const RETURN = 80, CARCASSES = 70;

/**
 * Where the sheep are and what they do: graze, wander, panic and get run over. Knows nothing about
 * drawing. Sheep are scenery: the herd reads the battle but never changes it, so vehicles are not
 * slowed down and online battles need not agree on where every sheep stands.
 *
 * Events: `crushed` {sheep, unit}, `blasted` {sheep}, `bleat` {sheep}.
 */
export class Herd {
  /** `free(x, z)` tells whether nothing stands there. */
  constructor(map, free, seed = map.seed) {
    this.map = map; this.free = free; this.rng = new Rng(seed + 77); this.events = new EventBus(); this.sheep = []; this.dead = []; this.flocks = [];
    // Some graze near each base, so there is something to see from the start.
    for (const b of map.bases) this.settle((x, z) => { const d = Math.hypot(x - b.x, z - b.z); return d > 8 && d < 17; });
    for (let n = Math.round((map.size * map.size) / LAND); n > 0; n--) this.settle();
  }

  /** Dry, open ground. */
  open(x, z) { const S = this.map.size; return x > 2 && z > 2 && x < S - 2 && z < S - 2 && this.free(x, z) && this.map.heightAt(x, z) > WATER_LEVEL + 0.2; }

  /** Puts a new flock on a spot that `fits`. Returns whether there was one. */
  settle(fits = () => true, flock = null) {
    const { rng } = this, S = this.map.size;
    for (let i = 0; i < 160; i++) {
      const x = rng.range(4, S - 4), z = rng.range(4, S - 4);
      if (!fits(x, z) || this.flocks.some((f) => f !== flock && Math.hypot(f.x - x, f.z - z) < 7) || [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([a, b]) => !this.open(x + a, z + b))) continue;
      const f = flock ?? { gone: 0 }; f.x = x; f.z = z; f.gone = 0; if (!flock) this.flocks.push(f);
      for (let n = rng.int(...FLOCK); n > 0; n--) this.add(f);
      return true;
    }
    return false;
  }
  add(flock) {
    const { rng } = this;
    for (let i = 0; i < 12; i++) {
      const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * 1.9, x = flock.x + Math.sin(a) * d, z = flock.z + Math.cos(a) * d; if (!this.open(x, z)) continue;
      this.sheep.push({ flock, x, z, h: rng.range(0, TAU), speed: 0, mood: 'graze', left: rng.range(0, 8), size: rng.next() < 0.2 ? rng.range(0.6, 0.72) : rng.range(0.9, 1.12), black: rng.next() < 0.07, stride: rng.range(0, 9), head: 1 }); return;
    }
  }

  /** `unseen(x, z)` says where a new flock may appear without anybody noticing. */
  update(dt, units, unseen = () => false) {
    for (let left = Math.min(dt, 1); left > 1e-6; left -= 0.1) this.step(Math.min(left, 0.1), units);
    for (const f of this.flocks) {
      const own = this.sheep.filter((s) => s.flock === f); if (own.length) { f.gone = 0; continue; }
      if ((f.gone += dt) > RETURN && !this.settle(unseen, f)) f.gone = RETURN - 10;
    }
  }
  step(dt, units) {
    const threats = units.filter((u) => !u.def.fly);
    for (const s of this.sheep) { this.watch(s, threats, dt); if (!s.dead) this.live(s, dt); }
    this.spread(dt);
    if (this.sheep.some((s) => s.dead)) this.sheep = this.sheep.filter((s) => !s.dead);
  }

  /** Looks out for vehicles, sometimes too late. */
  watch(s, units, dt) {
    for (const u of units) {
      const dx = s.x - u.x, dz = s.z - u.z, r = u.radius, near = r + NOTICE * (0.6 + u.pace); if (Math.abs(dx) > near || Math.abs(dz) > near) continue;
      const sn = Math.sin(u.heading), cs = Math.cos(u.heading), ahead = dx * sn + dz * cs, side = dx * cs - dz * sn, moving = u.mover.speed > 0.5;
      if (moving && Math.abs(ahead) < r * 1.15 && Math.abs(side) < r * 0.95) { this.kill(s); s.h = u.heading + side; this.events.emit('crushed', { sheep: s, unit: u, side }); return; }
      const under = Math.hypot(dx, dz) < r * 1.1;
      if (s.mood !== 'run' && s.mood !== 'freeze' && (under || (moving && this.rng.next() < dt * 3.2))) this.scare(s, u.x, u.z, !under);
    }
  }
  /** Most run, not very cleverly. A few stand and stare. */
  scare(s, x, z, mayFreeze = true) {
    const { rng } = this; if (rng.next() < 0.3) this.events.emit('bleat', { sheep: s });
    if (mayFreeze && rng.next() < 0.16) { s.mood = 'freeze'; s.left = rng.range(0.8, 1.8); return; }
    s.mood = 'run'; s.left = rng.range(1.2, 2.8); s.h = Math.atan2(s.x - x, s.z - z) + rng.range(-0.9, 0.9);
  }
  kill(s) { s.dead = true; s.speed = 0; this.dead.push(s); if (this.dead.length > CARCASSES) this.dead.shift(); }

  /** A bang: sheep closer than `deadly` die, those within `loud` run. */
  bang(x, z, deadly, loud) {
    for (const s of this.sheep) { if (s.dead) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < deadly) { this.kill(s); this.events.emit('blasted', { sheep: s }); } else if (d < loud && s.mood !== 'run') this.scare(s, x, z); }
  }

  live(s, dt) {
    const { rng } = this;
    if ((s.left -= dt) < 0) {
      const f = s.flock, away = Math.hypot(s.x - f.x, s.z - f.z);
      // After a fright the flock settles around wherever its members ended up.
      if (s.mood === 'run') { const x = f.x + (s.x - f.x) * 0.35, z = f.z + (s.z - f.z) * 0.35; if (this.open(x, z)) { f.x = x; f.z = z; } }
      if (s.mood === 'graze' || away > 3.5) { s.mood = 'walk'; s.left = rng.range(1, 3) + Math.max(0, away - 2) / WALK; s.h = away > 1.4 ? Math.atan2(f.x - s.x, f.z - s.z) + rng.range(-0.5, 0.5) : rng.range(0, TAU); } else { s.mood = 'graze'; s.left = rng.range(3, 11); }
      if (rng.next() < 0.05) this.events.emit('bleat', { sheep: s });
    }
    const want = s.mood === 'run' ? RUN * (0.85 + 0.3 * s.size) : s.mood === 'walk' ? WALK : 0; s.speed += clamp(want - s.speed, -6 * dt, 6 * dt); s.stride += s.speed * dt;
    s.head += ((s.mood === 'graze' ? 1 : 0) - s.head) * (1 - Math.exp(-dt * 5));
    if (s.speed > 0.01 && !this.move(s, Math.sin(s.h) * s.speed * dt, Math.cos(s.h) * s.speed * dt)) s.h += (s.turn ??= rng.next() < 0.5 ? -1 : 1) * rng.range(0.5, 1.4); else s.turn = undefined;
  }
  /** One that something was built on may walk out again. */
  move(s, dx, dz) { const x = s.x + dx, z = s.z + dz, S = this.map.size; if (x < 1 || z < 1 || x > S - 1 || z > S - 1 || (!this.open(x, z) && this.open(s.x, s.z))) return false; s.x = x; s.z = z; return true; }

  /** Sheep do not stand inside each other. */
  spread(dt) {
    const L = this.sheep;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].flock === L[i].flock; j++) {
      const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d > 0.36 || d < 1e-4) continue;
      const k = ((0.36 - d) / d) * Math.min(0.5, dt * 4); if (!a.dead) this.move(a, -dx * k, -dz * k); if (!b.dead) this.move(b, dx * k, dz * k);
    }
  }
}
