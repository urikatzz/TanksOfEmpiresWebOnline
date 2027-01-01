import { clamp, lerp, smooth } from './math.js';
import { hypot } from './dmath.js';

/**
 * Where things are on the way up, as shares of the distance from the middle to the foot: 1 is the foot, 0 the summit.
 * Two ledges run all the way round, with a cliff below each, and a crown of rock stands on the upper one.
 */
const LOWER = { cliff: [1, 0.9], ramp: [1.12, 0.85], height: 5 }, UPPER = { cliff: [0.6, 0.5], ramp: [0.67, 0.43], height: 10.5 }, CROWN = 0.24;
const SUMMIT = 22;
/** Half the width of a ramp, and of the slope beside it. */
const RAMP = 3, SHOULDER = 1.6;
/** Up to this much higher on one side than on the other, a tile can still be driven on. */
export const STEEPEST = 1.05;

/** A mountain that can be climbed: ramps lead from the ground to the lower ledge, and others from there to the upper one. */
export class Mountain {
  /**
   * `foot` is its radius. `lower` and `upper` are the directions of the ramps to each ledge, as [s, t] of length 1;
   * every one also stands for its opposite. `sym(x, z, scale, octaves, patch)` is noise that is the same on both sides.
   */
  constructor({ foot, lower, upper }, sym) { Object.assign(this, { foot, lower, upper, sym }); }

  /** Share of the way from the middle to the foot. The outline wanders, so this is not quite a circle. */
  share(x, z, s, t) { return hypot(s, t) / (this.foot * (1 + (this.sym(x, z, 15, 2) - 0.5) * 0.34)); }

  /**
   * What is at a point, given on the map as x, z and along and across the front line as s, t. `ground` is the height the land would have.
   * `rock` is 1 on cliffs, `ledge` 1 on the lower and 2 on the upper ledge, and `ramp` tells whether to keep the place clear.
   */
  at(x, z, s, t, ground) {
    const q = this.share(x, z, s, t), step = ({ cliff: [from, to] }) => smooth(from, to, q), cliff = ({ cliff: [from, to] }) => q < lerp(from, to, 0.12) && q > lerp(from, to, 0.88);
    let h = lerp(lerp(ground, LOWER.height, step(LOWER)), UPPER.height, step(UPPER)), ramp = false, slope = 0;
    for (const [ledge, ways, below] of [[LOWER, this.lower, ground], [UPPER, this.upper, LOWER.height]]) for (const [a, b] of ways) {
      const aside = Math.abs(s * b - t * a), [from, to] = ledge.ramp; if (aside > RAMP + SHOULDER || q > from + 0.06 || q < to - 0.06) continue;
      const w = smooth(RAMP + SHOULDER, RAMP, aside); h = lerp(h, lerp(below, ledge.height, clamp((from - q) / (from - to), 0, 1)), w); slope = Math.max(slope, w); ramp = true;
    }
    const top = clamp(1 - q / CROWN, 0, 1), rock = top > 0 || (slope < 0.5 && (cliff(LOWER) || cliff(UPPER))) ? 1 : 0;
    // The crown rises in sharp ridges; ledges are nearly level, cliffs rough.
    if (top > 0) h += top * (0.55 + 0.45 * top) * (SUMMIT - UPPER.height) + top * (1 - top * 0.8) * 7 * Math.max(-1, 1 - Math.abs(this.sym(x, z, 9, 4, 23) - 0.5) * 9);
    else h += (this.sym(x, z, 6, 2, 31) - 0.5) * (rock ? 2.2 : 0.7) * (1 - slope) * smooth(1, 0.9, q);
    return { h, rock, ramp, q, ledge: rock || q > LOWER.cliff[1] ? 0 : q > UPPER.cliff[0] ? 1 : q < UPPER.cliff[1] ? 2 : 0 };
  }

  /** Half way up every ramp, as [s, t] and only roughly, as the outline wanders. */
  get landings() { const along = (ways, [from, to]) => ways.flatMap(([a, b]) => [1, -1].map((k) => [a * k * this.foot * (from + to) / 2, b * k * this.foot * (from + to) / 2])); return [...along(this.lower, LOWER.ramp), ...along(this.upper, UPPER.ramp)]; }
}
