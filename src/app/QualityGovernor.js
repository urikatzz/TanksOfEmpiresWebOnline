/** Relative cost of a picture: a share that comes with every frame, and a share for every pixel. Rough, but only the order matters. */
const FIXED = 1.5, WEIGHT = { high: 1, handheld: 0.85, medium: 0.75, low: 0.4 };
/** Finer pictures than this per CSS pixel can be thinned out before anything else has to go. */
const SHARP = 1, LEAST = 0.7;
const TARGET = 1 / 60, SLOW = TARGET * 1.09, FINE = TARGET * 1.04;
/** A picture this much too late is seen as a stutter; more than this share of them, twice running, is too many. */
const LATE = TARGET * 1.4, MANY = 0.06, FEW = 0.02;
/** A better level takes this many times the patience of a better resolution: changing it is no small thing. */
const LEVEL_PATIENCE = 4;
/** A measurement is this many pictures, or this many seconds when they come slowly. */
const WINDOW = 50, SPAN = 1;
const SETTLE = 0.6, PATIENCE = 8, LONGEST = 240, REGRET = 6, HICCUP = 0.25;

/**
 * Every setting from best to cheapest, as { level, scale, cost }. Within a level only the resolution
 * falls, which nobody notices much and which costs nothing to change; then the next level follows.
 */
export function ladder(levels, ratioOf) {
  return levels.flatMap((level, i) => {
    const ratio = ratioOf(level), least = i === levels.length - 1 ? LEAST : SHARP;
    return [1, 0.85, 0.72, 0.6, 0.5].filter((s) => s === 1 || ratio * s >= least - 0.01).map((scale) => ({ level, scale, cost: WEIGHT[level] * (FIXED + (ratio * scale) ** 2) }));
  }).filter((r, i, all) => all.slice(0, i).every((q) => q.cost > r.cost));
}

/**
 * Holds 60 frames a second by choosing a rung of the ladder. Steps down as far as the measured time
 * asks for, and tries the next sharper picture after a quiet spell; each time that turns out too much
 * it waits twice as long, so a warm phone settles instead of swinging back and forth. When stepping
 * down does not help at all, the graphics card is not what is slow (a browser saving battery draws 30
 * frames whatever we do), and the good picture comes back.
 *
 * `apply(rung)` may return a promise; measuring goes on once it has settled.
 */
export class QualityGovernor {
  constructor(rungs, apply, auto = true) { this.apply = apply; this.busy = this.stale = false; this.begin(rungs, auto); }
  /** What was learned about other rungs says nothing about these. */
  begin(rungs, auto) { this.rungs = rungs; this.auto = auto; this.i = 0; this.patience = PATIENCE; this.calm = 0; this.sinceRise = Infinity; this.before = null; this.futile = 0; this.reset(); }
  /** The player chose: start again from the best of `rungs`, and stay there unless `auto`. */
  use(rungs, auto) { this.begin(rungs, auto); this.go(0); }
  get rung() { return this.rungs[this.i]; }
  /** Forget what was measured, as after loading or a change. */
  reset() { this.times = []; this.span = 0; this.wait = SETTLE; this.rough = 0; }

  /** `dt` is the time since the last frame in seconds. */
  sample(dt) {
    if (!this.auto || this.busy || dt > HICCUP) return; this.sinceRise += dt; this.futile -= dt; if ((this.wait -= dt) > 0) return;
    this.times.push(dt); this.span += dt; const n = this.times.length; if (n < WINDOW && this.span < SPAN) return;
    // The slowest tenth say little about the usual picture, but too many of them are a stutter of their own.
    const late = this.times.filter((t) => t > LATE).length / n, kept = this.times.sort((a, b) => a - b).slice(0, Math.ceil(n * 0.9)), typical = kept.reduce((a, b) => a + b, 0) / kept.length, { span } = this; this.times = []; this.span = 0;
    this.rough = late > MANY ? this.rough + 1 : 0;
    if (typical > SLOW || this.rough > 1) this.lower(typical); else if (typical <= FINE && late <= FEW) this.calmed(span); else this.calm = 0;
  }

  lower(typical) {
    this.calm = 0; if (this.futile > 0) return;
    if (this.sinceRise < REGRET) { this.patience = Math.min(LONGEST, this.patience * 2); this.sinceRise = Infinity; }
    this.before ??= { i: this.i, typical };
    if (this.i === this.rungs.length - 1) { if (typical > this.before.typical * 0.93 && this.before.i < this.i) { this.futile = LONGEST; this.go(this.before.i); } this.before = null; return; }
    const goal = this.rung.cost * (TARGET / typical); let next = this.i + 1; while (next < this.rungs.length - 1 && this.rungs[next].cost > goal) next++;
    this.go(next);
  }
  calmed(span) {
    this.before = null; const above = this.rungs[this.i - 1]; this.calm += span; if (!above || this.calm < this.patience * (above.level === this.rung.level ? 1 : LEVEL_PATIENCE)) return;
    this.calm = 0; this.sinceRise = 0; this.go(this.i - 1);
  }
  go(i) {
    this.i = i; this.reset(); if (this.busy) { this.stale = true; return; } // one change at a time, or an older one could finish last
    const done = this.apply(this.rung); if (!done?.then) return;
    this.busy = true; done.finally(() => { this.busy = false; this.reset(); if (this.stale) { this.stale = false; this.go(this.i); } });
  }
}

/** Every level the player can choose, best first. */
export const choicesFor = ({ touch }) => (touch ? ['high', 'handheld', 'medium', 'low'] : ['high', 'medium', 'low']);
/** Which levels suit this machine, best first. Phones and tablets have a setting of their own; the weakest start lower. */
export function levelsFor({ touch, memory = 8, cores = 8 }) { return !touch ? ['high', 'medium', 'low'] : memory <= 4 || cores <= 4 ? ['medium', 'low'] : ['handheld', 'medium', 'low']; }
