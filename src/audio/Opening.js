/** Seconds until the music is at full strength. */
const LENGTH = 75;
/** How it begins: at this share of its volume, and with everything above this many hertz softened, as if heard from far away. */
const QUIET = 0.35, DULL = 900, CLEAR = 18000;

/** The gentle start of a match: whatever plays into `input` begins soft and distant, and slowly comes closer. */
export class Opening {
  constructor(ctx, out) {
    const f = this.input = ctx.createBiquadFilter(), g = this.level = ctx.createGain(), from = ctx.currentTime, until = from + LENGTH; f.type = 'lowpass'; f.connect(g).connect(out);
    f.frequency.setValueAtTime(DULL, from); f.frequency.exponentialRampToValueAtTime(CLEAR, until);
    g.gain.setValueAtTime(QUIET, from); g.gain.linearRampToValueAtTime(1, until);
  }
}
