import { beat, bird, circle } from './flight.js';

/** Land per group, birds in one, seconds between moves, and how long a wreck keeps them and from how far it draws them. */
const LAND = 3600, GROUP = [3, 4], STAY = [30, 60], FEAST = 45, SMELL = 70;
const SPEED = 2.3, DRIFT = 1.1, HURRY = 3.4;

/** Vultures circle high up without beating their wings much, and gather above fresh wrecks. */
export class Vultures {
  /** `scene` is {size, bases, height(x, z), high()}; high() is the height planes cruise at now. */
  constructor(scene, rng) {
    Object.assign(this, { scene, rng }); this.birds = []; this.groups = []; const S = scene.size;
    const add = (x, z) => { const g = { x, z, gx: x, gz: z, left: rng.range(...STAY), feast: false, way: rng.next() < 0.5 ? -1 : 1, birds: [] }; for (let n = rng.int(...GROUP); n > 0; n--) { const a = rng.range(0, 6.28), b = bird(rng, x + Math.sin(a) * 3, scene.high(), z + Math.cos(a) * 3); b.ring = rng.range(2, 4.4); b.lift = rng.range(-0.5, 0.9); b.rest = rng.range(2, 9); g.birds.push(b); } this.groups.push(g); this.birds.push(...g.birds); };
    for (const b of scene.bases) { const a = rng.range(0, 6.28); add(b.x + Math.sin(a) * 9, b.z + Math.cos(a) * 9); } for (let n = Math.round((S * S) / LAND); n > 0; n--) add(rng.range(8, S - 8), rng.range(8, S - 8));
  }
  /** Something died here. The nearest group without a wreck of its own comes over. */
  carrion(x, z) {
    let best = null, bd = SMELL;
    for (const g of this.groups) { const d = Math.hypot(g.gx - x, g.gz - z); if (g.feast) { if (d < 9) { g.left = FEAST; return; } } else if (d < bd) { bd = d; best = g; } }
    if (best) { best.gx = x; best.gz = z; best.left = FEAST; best.feast = true; }
  }
  /** Nothing down there reaches them. */
  startle() {}

  update(dt) {
    const { rng, scene } = this, S = scene.size;
    for (const g of this.groups) {
      if ((g.left -= dt) < 0) { g.feast = false; g.left = rng.range(...STAY); g.gx = Math.min(S - 6, Math.max(6, g.x + rng.range(-16, 16))); g.gz = Math.min(S - 6, Math.max(6, g.z + rng.range(-16, 16))); }
      const dx = g.gx - g.x, dz = g.gz - g.z, d = Math.hypot(dx, dz), k = Math.min(1, ((g.feast ? HURRY : DRIFT) * dt) / (d || 1)); g.x += dx * k; g.z += dz * k;
      for (const b of g.birds) {
        const pace = g.feast && d > 3 ? HURRY * 1.25 : SPEED, y = Math.max(scene.high(), scene.height(b.x, b.z) + 2.5) + b.lift; circle(b, g.x, y, g.z, b.ring, g.way, pace, 1.5, dt);
        if ((b.rest -= dt) < -1) b.rest = rng.range(5, 12); const work = b.rest < 0 || pace > SPEED; beat(b, 1.9, work ? 0.5 : 0.03, 0.2, dt);
      }
    }
  }
}
