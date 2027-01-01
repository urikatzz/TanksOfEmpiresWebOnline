import { beat, bird } from './flight.js';

/** Birds in a skein, seconds before the first and between two, and how far outside the map they come and go. */
const SKEIN = [7, 11], FIRST = [8, 18], PAUSE = [45, 90], OUTSIDE = 9;
const SPEED = 4.4, BACK = 0.72, ASIDE = 0.62;

/** Now and then a V of wild geese crosses the map, passing near what the player is looking at. */
export class Geese {
  /** `scene` is {size, height(x, z), high(), focus()}; focus() is the point the camera looks at. */
  constructor(scene, rng) { Object.assign(this, { scene, rng }); this.birds = []; this.wait = rng.range(...FIRST); }
  /** Starts at the edge of the map on a straight line that passes near the focus. */
  launch() {
    const { rng, scene } = this, { x, z } = scene.focus(), h = rng.range(0, 6.28); this.h = h; this.x = x + rng.range(-7, 7); this.z = z + rng.range(-7, 7); while (this.inside()) { this.x -= Math.sin(h); this.z -= Math.cos(h); }
    this.y = scene.high(); this.birds = Array.from({ length: rng.int(...SKEIN) }, (_, i) => Object.assign(bird(rng), { h, rank: Math.ceil(i / 2), side: i % 2 ? 1 : -1 })); this.place(0);
  }
  inside() { const S = this.scene.size; return this.x > -OUTSIDE && this.z > -OUTSIDE && this.x < S + OUTSIDE && this.z < S + OUTSIDE; }
  startle() {}

  update(dt) {
    if (!this.birds.length) { if ((this.wait -= dt) < 0) this.launch(); return; }
    this.x += Math.sin(this.h) * SPEED * dt; this.z += Math.cos(this.h) * SPEED * dt; this.y += (Math.max(this.scene.high(), this.scene.height(this.x, this.z) + 2.5) - this.y) * (1 - Math.exp(-dt)); this.place(dt);
    if (!this.inside() && this.leaving()) { this.birds = []; this.wait = this.rng.range(...PAUSE); }
  }
  /** Flying away from the middle of the map, not towards it. */
  leaving() { const c = this.scene.size / 2; return (this.x - c) * Math.sin(this.h) + (this.z - c) * Math.cos(this.h) > 0; }
  place(dt) {
    const sn = Math.sin(this.h), cs = Math.cos(this.h);
    for (const b of this.birds) { b.seed += dt; const back = b.rank * BACK + Math.sin(b.seed * 0.7) * 0.1, side = b.side * b.rank * ASIDE + Math.sin(b.seed * 0.9) * 0.09; b.x = this.x - sn * back + cs * side; b.z = this.z - cs * back - sn * side; b.y = this.y + Math.sin(b.seed * 1.1) * 0.08; beat(b, 2.6, 0.6, 0.08, dt); }
  }
}
