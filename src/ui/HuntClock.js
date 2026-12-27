import { HUNT } from '../core/config.js';
import { clock, h } from './dom.js';

/** The scoreboard of a sheep hunt: our sheep, the time left, theirs. Stays hidden in ordinary battles. */
export class HuntClock {
  constructor(game, box) {
    this.game = game; this.box = box; const { hunt, players } = game.world, many = players.length > 2; box.hidden = !hunt; if (!hunt) { box.replaceChildren(); return; }
    this.ours = h('b'); this.theirs = h('b'); this.time = h('time');
    box.replaceChildren(h('span', { class: 'ours' }, h('small', {}, many ? 'Your team' : 'You'), this.ours), this.time, h('span', { class: 'theirs' }, this.theirs, h('small', {}, many ? 'Enemies' : 'Enemy')));
  }
  update() {
    const { world: { hunt }, team } = this.game; if (!hunt) return;
    const show = (e, text) => { if (e.textContent !== text) e.textContent = text; };
    show(this.ours, String(hunt.score(team))); show(this.theirs, String(hunt.score(1 - team))); show(this.time, hunt.overtime ? 'Next sheep wins' : clock(Math.ceil(hunt.left)));
    this.box.classList.toggle('urgent', hunt.left <= HUNT.warning);
  }
  clear() { this.box.hidden = true; this.box.replaceChildren(); }
}
