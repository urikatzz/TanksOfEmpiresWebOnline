import { angleDelta, clamp } from '../../core/math.js';

/**
 * A bird as the view draws it. `flap` is the angle of the wings, `fold` is 1 when they lie on its back.
 * `size` is its own, `seed` keeps it out of step with the others.
 */
export const bird = (rng, x = 0, y = 0, z = 0) => ({ x, y, z, vx: 0, vy: 0, vz: 0, h: rng.range(0, 6.28), pitch: 0, bank: 0, flap: 0, fold: 0, beat: rng.range(0, 6.28), size: rng.range(0.9, 1.1), seed: rng.range(0, 9) });

/** Flies towards a point. `grip` is how quickly it can change direction. */
export function steer(b, x, y, z, speed, grip, dt) {
  if (dt <= 0) return; const dx = x - b.x, dy = y - b.y, dz = z - b.z, d = Math.hypot(dx, dy, dz) || 1, k = 1 - Math.exp(-grip * dt);
  b.vx += ((dx / d) * speed - b.vx) * k; b.vy += ((dy / d) * speed - b.vy) * k; b.vz += ((dz / d) * speed - b.vz) * k; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const level = Math.hypot(b.vx, b.vz); if (level < 0.05) return; const turn = angleDelta(b.h, Math.atan2(b.vx, b.vz)), ease = 1 - Math.exp(-dt * 5); b.h += turn * Math.min(1, dt * 12);
  b.bank += (clamp((-turn / dt) * 0.12, -0.75, 0.75) - b.bank) * ease; b.pitch += (-Math.atan2(b.vy, level) * 0.7 - b.pitch) * ease;
}
/** Flies around a point; `way` is 1 or -1. */
export function circle(b, x, y, z, r, way, speed, grip, dt) { const a = Math.atan2(b.x - x, b.z - z) + way * 0.7; steer(b, x + Math.sin(a) * r, y, z + Math.cos(a) * r, speed, grip, dt); }
/** Beats the wings `rate` times a second around the angle `rest`. */
export function beat(b, rate, reach, rest, dt) { b.beat += rate * 6.283 * dt; b.flap += (rest + Math.sin(b.beat) * reach - b.flap) * (1 - Math.exp(-dt * 30)); }
