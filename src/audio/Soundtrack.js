const BEAT = 120; // milliseconds between updates
/** What one shot adds to the heat, and how much of it is left after each update. */
const SHOT = 0.03, COOLING = 0.98;
/** The least heat once the player attacks: enough for battle music right away, and for about 8 seconds after the last shot, longer than any gun reloads. */
const ENGAGED = 0.5;

/** In battle, follows how hot the fighting is and plays the recorded score, or the generated march while there is none. The title screen has a song of its own. */
export class Soundtrack {
  /** `score` is a promise of the recording. If it fails, the march simply plays on. `field` is the volume of both, `place` is 'menu' or 'battle'. */
  constructor(march, score, theme, field, place) {
    this.theme = theme; this.field = field; this.player = march; this.enter(place); this.timer = setInterval(() => this.update(), BEAT);
    this.ready = score.then((s) => { march.stop(); this.player = s; }, (e) => console.info('No recorded music, playing the generated march.', e.message));
  }
  /** Entering 'battle' again means a new match. */
  enter(place) { this.place = place; this.heat = 0; const menu = place === 'menu'; this.field(menu ? 0 : 1); if (menu) this.theme.play(); else { this.theme.stop(); this.player.begin(); } }
  /** Someone fired a shot. */
  stoke() { this.heat = Math.min(1, this.heat + SHOT); }
  /** The player fired at an enemy: no waiting for a bigger fight. */
  engage() { this.stoke(); this.heat = Math.max(ENGAGED, this.heat); }
  update() { if (this.place === 'menu') return; this.heat *= COOLING; this.player.update(this.heat); }
}
