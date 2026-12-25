import { WONDER_SECONDS } from '../core/config.js';
import { TEAMS } from '../render/palette.js';
import { clock as minutes, h } from './dom.js';

const URGENT = 30; // seconds
const clock = (t) => minutes(Math.ceil(t));

/** Countdown of every standing Colossus at the side of the screen, so it can be followed from anywhere on the map. */
export class WonderClock {
  constructor(game, box) { this.game = game; this.box = box; this.rows = new Map(); this.clear(); }
  clear() { this.rows.clear(); this.box.replaceChildren(); this.box.hidden = true; }

  owner(b) { const { me, team, world } = this.game; return b.owner === me ? 'Your' : b.team !== team && world.players.length < 3 ? 'Enemy' : `${b.player.name}'s`; }
  add(b) {
    const time = h('b'), bar = h('span'), button = h('button', { class: `plate${b.team === this.game.team ? '' : ' foe'}`, title: 'Show the Colossus', style: `--team:${TEAMS[b.player.color].css}`, onclick: () => { this.game.view.rig.glide(b.x, b.z); button.blur(); } }, h('small', {}, `${this.owner(b)} Colossus`), time, h('span', { class: 'bar' }, bar));
    const row = { button, time, bar }; this.rows.set(b.id, row); this.box.append(button); return row;
  }

  update() {
    const standing = this.game.world.buildings.filter((b) => b.wonderLeft !== null);
    for (const [id, r] of this.rows) if (!standing.some((b) => b.id === id)) { r.button.remove(); this.rows.delete(id); }
    for (const b of standing) {
      const r = this.rows.get(b.id) ?? this.add(b), text = clock(b.wonderLeft); if (r.time.textContent === text) continue;
      r.time.textContent = text; r.bar.style.width = `${Math.max(0, b.wonderLeft / WONDER_SECONDS) * 100}%`; r.button.classList.toggle('urgent', b.wonderLeft <= URGENT);
    }
    this.box.hidden = !standing.length;
  }
}
