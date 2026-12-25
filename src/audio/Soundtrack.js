const BEAT = 120; // milliseconds between updates

/** Follows how hot the fighting is, and plays the recorded score, or the generated march while there is none. */
export class Soundtrack {
  /** `score` is a promise of the recording. If it fails, the march simply plays on. */
  constructor(march, score) {
    this.heat = 0; this.player = march; this.timer = setInterval(() => this.update(), BEAT);
    this.ready = score.then((s) => { march.stop(); this.player = s; }, (e) => console.info('No recorded music, playing the generated march.', e.message));
  }
  /** A shot was fired. */
  stoke() { this.heat = Math.min(1, this.heat + 0.03); }
  update() { this.heat *= 0.985; this.player.update(this.heat); }
}
