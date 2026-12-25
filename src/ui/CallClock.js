import { CALLS } from '../core/config.js';
import { clock, h } from './dom.js';

/** Our own air support at the side of the screen: how long until it is full, and a button to use it from anywhere on the map. */
export class CallClock {
  constructor(game, box) { this.game = game; this.box = box; this.rows = new Map(); this.clear(); }
  clear() { this.rows.clear(); this.box.replaceChildren(); this.box.hidden = true; }

  add(b) {
    const time = h('b'), bar = h('span'), button = h('button', { class: 'plate', onclick: () => { this.use(b); button.blur(); } }, h('small', {}, CALLS[b.def.call].name), time, h('span', { class: 'bar' }, bar));
    const row = { button, time, bar }; this.rows.set(b.id, row); this.box.append(button); return row;
  }
  /** Full: pick a target. On its way: go and watch. Otherwise show the building. */
  use(b) {
    const { input, view, world } = this.game, flight = world.calls.flights.find((f) => f.by === b && f.next < f.drops.length);
    if (world.commands.checkCharge(b).ok) { const r = input.armCall(b); if (!r.ok) this.game.hud.refuse(r); return; }
    const at = flight ?? b; view.rig.glide(at.x, at.z);
  }

  update() {
    const { world, me, input } = this.game, own = world.buildings.filter((b) => b.owner === me && b.complete && b.def.call);
    for (const [id, r] of this.rows) if (!own.some((b) => b.id === id)) { r.button.remove(); this.rows.delete(id); }
    for (const b of own) {
      const r = this.rows.get(b.id) ?? this.add(b), { charge } = CALLS[b.def.call], full = b.charge >= charge, flying = world.calls.flights.some((f) => f.by === b && f.next < f.drops.length), text = full ? 'Ready' : flying ? 'Inbound' : clock(Math.ceil(charge - b.charge));
      r.button.classList.toggle('ready', full); r.button.classList.toggle('aiming', input.mode === 'call' && input.caller === b); if (r.time.textContent === text) continue;
      r.time.textContent = text; r.bar.style.width = `${(b.charge / charge) * 100}%`; r.button.title = full ? 'Pick a target' : flying ? 'Watch it' : 'Filling up';
    }
    this.box.hidden = !own.length;
  }
}
