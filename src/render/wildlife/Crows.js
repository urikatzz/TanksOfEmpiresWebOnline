import { beat, bird, circle, steer } from './flight.js';

/** Land per flock, birds in one, where the flock of each base starts so that its HQ can see it (or further out if no trees are there), how near a machine may come, and how far the next roost is. */
const LAND = 3200, FLOCK = [6, 10], HOME = [7, 13], HOME_WIDE = [7, 22], NEAR = 3.6, NEXT = [8, 34];
const SPEED = 4.2, ABOVE = 2.6;

/** Crows sit in the treetops and burst out of them when a machine or a blast comes near. */
export class Crows {
  /** `scene` is {size, bases, height(x, z), trees, near, visible}; each tree is {node, x, y, z}, the top of a real one. */
  constructor(scene, rng) {
    Object.assign(this, { scene, rng }); this.birds = []; this.flocks = [];
    const around = (b, [lo, hi]) => (t) => { const d = Math.hypot(t.x - b.x, t.z - b.z); return d > lo && d < hi; };
    for (const b of scene.bases) if (!this.add(around(b, HOME))) this.add(around(b, HOME_WIDE)); for (let n = Math.round((scene.size ** 2) / LAND); n > 0; n--) this.add(() => true);
  }
  add(fits) {
    const { rng } = this, f = { x: 0, z: 0, state: 'roost', left: 0, way: rng.next() < 0.5 ? -1 : 1, look: rng.next() * 0.3, birds: [] };
    for (let n = rng.int(...FLOCK); n > 0; n--) f.birds.push(bird(rng)); if (!this.choose(f, fits)) return false;
    for (const b of f.birds) this.sit(b); f.left = rng.range(20, 80); this.flocks.push(f); this.birds.push(...f.birds); return true;
  }
  /** Gives every bird of a flock a treetop of its own. Returns whether there were any. */
  choose(f, fits) {
    const { rng, scene } = this, list = scene.trees.filter((t) => t.node.alive && fits(t)); if (!list.length) return false; const heart = rng.pick(list);
    const close = scene.trees.filter((t) => t.node.alive && Math.hypot(t.x - heart.x, t.z - heart.z) < 4.5).map((t) => ({ t, k: rng.next() })).sort((a, b) => a.k - b.k);
    f.x = heart.x; f.z = heart.z; f.birds.forEach((b, i) => { b.perch = close[i % close.length].t; b.aside = i < close.length ? 0 : rng.range(-0.16, 0.16); }); return true;
  }
  sit(b) { const p = b.perch; b.x = p.x + b.aside; b.y = p.y - Math.abs(b.aside) * 0.5; b.z = p.z + b.aside; b.vx = b.vy = b.vz = b.pitch = b.bank = b.flap = 0; b.fold = 1; b.down = true; }

  burst(f, x, z) {
    if (f.state === 'air') { f.left = Math.max(f.left, 4); return; } f.state = 'air'; f.left = this.rng.range(7, 12); const away = Math.atan2(f.x - x, f.z - z); f.x += Math.sin(away) * 2.5; f.z += Math.cos(away) * 2.5;
    for (const b of f.birds) { b.wait = b.down ? this.rng.next() * 0.55 : 0; b.ring = this.rng.range(1.8, 4.2); b.lift = this.rng.range(0, 1.6); }
  }
  startle(x, z, r) { for (const f of this.flocks) if (Math.hypot(f.x - x, f.z - z) < r + 2) this.burst(f, x, z); }

  update(dt) {
    const { scene, rng } = this;
    for (const f of this.flocks) {
      f.left -= dt;
      if (f.state !== 'air' && (f.look -= dt) < 0) { f.look = 0.3; this.watch(f); }
      if (f.state === 'roost' && f.left < 0) this.burst(f, f.x + rng.range(-1, 1), f.z + rng.range(-1, 1)); // crows get restless by themselves, too
      else if (f.state === 'air' && f.left < 0) { const { x, z } = f; if (this.choose(f, (t) => { const d = Math.hypot(t.x - x, t.z - z); return d > NEXT[0] && d < NEXT[1]; }) || this.choose(f, () => true)) f.state = 'land'; else f.left = 10; }
      else if (f.state === 'land' && f.birds.every((b) => b.down)) { f.state = 'roost'; f.left = rng.range(30, 90); }
      const sky = Math.max(0, scene.height(f.x, f.z)) + ABOVE; for (const b of f.birds) this.move(f, b, sky, dt);
    }
  }
  watch(f) {
    if (f.birds.some((b) => !b.perch.node.alive)) { // their tree was felled
      if (this.scene.visible(f.x, f.z)) { this.burst(f, f.x + 0.5, f.z); return; } if (this.choose(f, () => true)) for (const b of f.birds) this.sit(b); return;
    }
    if (f.state === 'roost') this.scene.near(f.x, f.z, NEAR + 1, (u) => { if (u.mover.speed > 0.3 && Math.hypot(u.x - f.x, u.z - f.z) < NEAR + u.radius) this.burst(f, u.x, u.z); });
  }
  move(f, b, sky, dt) {
    if (b.down) {
      if (f.state === 'air' && (b.wait -= dt) < 0) { b.down = false; b.vy = 2.5; } else { const t = (b.nod = (b.nod ?? b.seed) + dt); b.pitch = Math.max(0, Math.sin(t * 1.3) - 0.8) * 3; b.h += Math.sin(t * 0.7) > 0.97 ? dt * 3 : 0; } return; // looks about and preens
    }
    b.fold = Math.max(0, b.fold - dt * 5);
    if (f.state !== 'land') { circle(b, f.x, sky + b.lift, f.z, b.ring, f.way, SPEED, 3.2, dt); beat(b, 4.6, 0.75, 0.1, dt); return; }
    const p = b.perch, d = Math.hypot(p.x - b.x, p.z - b.z), slow = Math.min(1, 0.3 + d * 0.3); steer(b, p.x, p.y + Math.min(1.8, d * 0.4), p.z, SPEED * slow, 3 + 5 / (0.6 + d), dt); beat(b, 4.6, 0.7, 0.15, dt);
    if (d < 0.22 && Math.abs(b.y - p.y) < 0.35) this.sit(b);
  }
}
