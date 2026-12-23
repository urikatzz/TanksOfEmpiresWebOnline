import { atan2 } from './dmath.js';
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
/** Shortest signed rotation from a to b. */
export const angleDelta = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const lerpAngle = (a, b, t) => a + angleDelta(a, b) * t;
export const turnToward = (a, b, maxStep) => a + clamp(angleDelta(a, b), -maxStep, maxStep);
/** Heading 0 faces +z; matches a three.js rotation.y. */
export const headingTo = (dx, dz) => atan2(dx, dz);

/** Seedable PRNG (mulberry32) so maps and matches can be replayed in tests. */
export class Rng {
  constructor(seed = 1) { this.s = seed >>> 0; }
  next() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
}

/** Smooth value noise with a few octaves, enough for terrain. */
export class Noise {
  constructor(rng) { this.t = new Float32Array(4096); for (let i = 0; i < 4096; i++) this.t[i] = rng.next(); }
  at(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const h = (a, b) => this.t[(Math.imul(a, 73) + Math.imul(b, 1297)) & 4095];
    return lerp(lerp(h(xi, zi), h(xi + 1, zi), u), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
  }
  fbm(x, z, oct = 3) {
    let a = 0.5, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * this.at(x, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; }
    return s / n;
  }
}

export class EventBus {
  constructor() { this.map = new Map(); }
  on(type, fn) { if (!this.map.has(type)) this.map.set(type, []); this.map.get(type).push(fn); return this; }
  emit(type, data) { const l = this.map.get(type); if (l) for (const fn of l) fn(data); }
}
