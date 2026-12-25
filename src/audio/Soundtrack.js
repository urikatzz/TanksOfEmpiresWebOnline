const BEAT = 120; // milliseconds between updates

/** In battle, follows how hot the fighting is and plays the recorded score, or the generated march while there is none. The title screen has a song of its own. */
export class Soundtrack {
  /** `score` is a promise of the recording. If it fails, the march simply plays on. `field` is the volume of both, `place` is 'menu' or 'battle'. */
  constructor(march, score, theme, field, place) {
    this.theme = theme; this.field = field; this.player = march; this.enter(place); this.timer = setInterval(() => this.update(), BEAT);
    this.ready = score.then((s) => { march.stop(); this.player = s; }, (e) => console.info('No recorded music, playing the generated march.', e.message));
  }
  /** Entering 'battle' again means a new match. */
  enter(place) { this.place = place; this.heat = 0; const menu = place === 'menu'; this.field(menu ? 0 : 1); if (menu) this.theme.play(); else { this.theme.stop(); this.player.begin(); } }
  /** A shot was fired. */
  stoke() { this.heat = Math.min(1, this.heat + 0.03); }
  update() { if (this.place === 'menu') return; this.heat *= 0.985; this.player.update(this.heat); }
}
