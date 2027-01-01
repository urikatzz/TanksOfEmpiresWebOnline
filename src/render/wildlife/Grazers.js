import { angleDelta, clamp, turnToward } from '../../core/math.js';

const TAU = Math.PI * 2;
/** Herds start this far from each other and from a base. One more for each base starts where its HQ can see it, or a little further out if there is no room. */
const APART = 13, WILD = 16, HOME = [10.5, 13], HOME_WIDE = [10.5, 22];
/** How far members stray, how much room each wants, and how often a herd looks around, in seconds. */
const STRAY = 2.6, ROOM = 0.6, LOOK_EVERY = 0.25;
/** Longest stretch of time worked out at once, so nothing jumps over a wall when the picture stutters. */
const STEP = 0.05;
/** Ways around an obstacle, tried in this order. */
const DETOURS = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, Math.PI];
/** Ways out of danger, as turns from straight away from it. */
const ESCAPES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5];

/** Deer and their like: they graze in herds, look up at machines, and all run when one comes too close. Knows nothing about drawing. */
export class Grazers {
  /**
   * `ground` is {size, bases, built, open(x, z), wooded(x, z)}, where `built` is true in a city, which has none; `kind` comes from FAUNA.
   * `near(x, z, r, fn)` calls fn with the machines around a point that the player can see.
   */
  constructor(ground, kind, rng, near) {
    Object.assign(this, { ground, kind, rng, near }); this.herds = []; this.all = []; if (ground.built) return;
    const around = (b, [lo, hi]) => (x, z) => { const d = Math.hypot(x - b.x, z - b.z); return d > lo && d < hi; };
    for (const b of ground.bases) if (!this.settle(around(b, HOME), 1500)) this.settle(around(b, HOME_WIDE), 1500);
    for (let n = Math.round((ground.size ** 2) / kind.land); n > 0; n--) this.settle((x, z) => ground.bases.every((b) => Math.hypot(b.x - x, b.z - z) > WILD), 240);
    this.all = this.herds.flatMap((h) => h.members);
  }

  /** Starts a herd on a random spot that `fits`. Returns whether one was found. */
  settle(fits, tries) {
    const { rng, ground: g, kind } = this;
    for (let i = 0; i < tries; i++) {
      const x = rng.range(4, g.size - 4), z = rng.range(4, g.size - 4);
      if (!fits(x, z) || !g.open(x, z) || this.herds.some((h) => Math.hypot(h.x - x, h.z - z) < APART)) continue;
      if (kind.woods && i < tries * 0.7 && !g.wooded(x, z)) continue; // where trees are rare, open ground has to do
      const herd = { x, z, h: 0, look: rng.range(0, LOOK_EVERY), members: [] };
      for (let n = rng.int(...kind.herd), left = 60; n > 0 && left > 0; left--) {
        const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * STRAY, mx = x + Math.sin(a) * d, mz = z + Math.cos(a) * d;
        if (g.open(mx, mz)) { herd.members.push(this.member(mx, mz)); n--; }
      }
      if (herd.members.length) { this.herds.push(herd); return true; }
    }
    return false;
  }
  /** `head` is 1 while it is down in the grass, `gait` how far it has walked, `bolt` that it is about to run. */
  member(x, z) {
    const { rng } = this, young = rng.next() < 0.2;
    return { x, z, h: rng.range(0, TAU), goal: 0, speed: 0, gait: rng.range(0, 9), mood: 'graze', bolt: false, left: rng.range(0, 9), head: 1, size: young ? rng.range(0.66, 0.76) : rng.range(0.92, 1.1), horned: !young && rng.next() < this.kind.horned, tone: rng.range(0.82, 1.12), seed: rng.range(0, 9) };
  }

  update(dt) { for (let left = Math.min(dt, 0.5); left > 1e-6; left -= STEP) { const t = Math.min(STEP, left); for (const h of this.herds) { this.look(h, t); for (const m of h.members) this.live(h, m, t); this.spread(h, t); } } }

  /** A bang: herds closer than `r` run from it. */
  startle(x, z, r) { for (const h of this.herds) if (h.members.some((m) => Math.hypot(m.x - x, m.z - z) < r)) this.scatter(h, x, z); }

  look(herd, dt) {
    if ((herd.look -= dt) > 0) return; herd.look = LOOK_EVERY; const { wary, flee } = this.kind, { members } = herd;
    let x = 0, z = 0; for (const m of members) { x += m.x / members.length; z += m.z / members.length; } herd.mx = x; herd.mz = z;
    const walled = members.find((m) => !this.ground.open(m.x, m.z)); if (walled && walled.mood !== 'run') this.scatter(herd, walled.x - Math.sin(walled.h), walled.z - Math.cos(walled.h)); // something was built here
    this.near(x, z, wary + STRAY, (u) => {
      const moving = u.mover.speed > 0.3; let d = Infinity; for (const m of members) d = Math.min(d, Math.hypot(m.x - u.x, m.z - u.z) - u.radius);
      if (d < (moving ? flee : 1.4)) this.scatter(herd, u.x, u.z);
      else if (moving && d < wary) for (const m of members) if (m.mood !== 'run') { m.mood = 'watch'; m.left = Math.max(m.left, 1.2); m.goal = Math.atan2(u.x - m.x, u.z - m.z); }
    });
  }

  /** The whole herd takes the longest clear way out that leads away from a point, and looks for another once that one is blocked. Cornered, it slips past. */
  scatter(herd, x, z) {
    const { rng, kind } = this, cx = herd.mx ?? herd.x, cz = herd.mz ?? herd.z, away = Math.atan2(cx - x, cz - z), running = herd.members.some((m) => m.mood === 'run');
    if (!running || Math.abs(angleDelta(herd.h, away)) > 1.3 || this.clear(cx, cz, herd.h) < 3) { let best = -Infinity; for (const turn of ESCAPES) { const score = this.clear(cx, cz, away + turn) - Math.abs(turn) * 2.2; if (score > best) { best = score; herd.h = away + turn; } } }
    for (const m of herd.members) {
      if (m.mood === 'run') { m.left = Math.max(m.left, 1.6); m.goal = herd.h + (m.seed - 4.5) * 0.06; continue; }
      if (m.bolt) continue; m.bolt = true; m.mood = 'watch'; m.goal = m.h; m.left = rng.next() * 0.3 * (6 / kind.run); // not all at the same moment
    }
  }
  /** Steps of open ground in a direction, up to ten. */
  clear(x, z, h) { for (let i = 1; i <= 10; i++) if (!this.ground.open(x + Math.sin(h) * i, z + Math.cos(h) * i)) return i - 1; return 10; }

  live(herd, m, dt) {
    const { rng, kind } = this;
    if ((m.left -= dt) < 0) {
      if (m.bolt) { m.bolt = false; m.mood = 'run'; m.left = rng.range(2.4, 3.6); m.goal = herd.h + (m.seed - 4.5) * 0.06; }
      else if (m.mood === 'run') { m.mood = 'watch'; m.left = rng.range(0.8, 2.2); m.goal = m.h; if (!herd.members.some((o) => o.mood === 'run')) { herd.x = m.x; herd.z = m.z; } } // the last to stop chooses the new pasture
      else {
        const away = Math.hypot(m.x - herd.x, m.z - herd.z);
        if (m.mood === 'graze' || away > STRAY * 1.6) { m.mood = 'walk'; m.left = rng.range(1.2, 3.4) + Math.max(0, away - STRAY) / kind.walk; m.goal = away > STRAY * 0.7 ? Math.atan2(herd.x - m.x, herd.z - m.z) + rng.range(-0.5, 0.5) : rng.range(0, TAU); }
        else { m.mood = rng.next() < 0.18 ? 'watch' : 'graze'; m.left = m.mood === 'watch' ? rng.range(1, 3) : rng.range(4, 12); m.goal = m.h; }
      }
    }
    const run = m.mood === 'run', want = run ? kind.run * (0.9 + 0.1 * m.size) : m.mood === 'walk' ? kind.walk : 0;
    m.speed += clamp(want - m.speed, -9 * dt, 11 * dt); m.head = clamp(m.head + (m.mood === 'graze' ? 1.6 : -4.5) * dt, 0, 1);
    if (m.speed < 0.01) { if (m.mood === 'watch') m.h = turnToward(m.h, m.goal, 2.2 * dt); return; }
    m.h = turnToward(m.h, this.way(m, run ? 1.2 : 0.5), (run ? 9 : 3) * dt);
    const d = m.speed * dt; if (this.step(m, Math.sin(m.h) * d, Math.cos(m.h) * d)) m.gait += d; else { m.h = this.way(m, 0.45); m.speed *= 0.6; }
  }
  /** The heading closest to where it wants to go with nothing in the way for `far`. */
  way(m, far) {
    const { open } = this.ground; if (!open(m.x, m.z)) return m.goal;
    for (const turn of DETOURS) { const h = m.goal + turn, sn = Math.sin(h), cs = Math.cos(h); if (open(m.x + sn * far * 0.5, m.z + cs * far * 0.5) && open(m.x + sn * far, m.z + cs * far)) return h; }
    return m.goal + Math.PI;
  }
  /** One that something was built on may walk out again. */
  step(m, dx, dz) { const { open, size } = this.ground, x = m.x + dx, z = m.z + dz; if (x < 1 || z < 1 || x > size - 1 || z > size - 1 || (!open(x, z) && open(m.x, m.z))) return false; m.x = x; m.z = z; return true; }

  spread({ members }, dt) {
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
      const a = members[i], b = members[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d > ROOM || d < 1e-4) continue;
      const k = ((ROOM - d) / d) * Math.min(0.5, dt * 3); this.step(a, -dx * k, -dz * k); this.step(b, dx * k, dz * k);
    }
  }
}
