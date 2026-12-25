import { RESOURCES } from '../core/config.js';
import { actionsFor, HOTKEYS } from '../app/Actions.js';
import { COMPACT, onHold, patch } from './dom.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
/** What a gun can shoot at. */
export const targets = ({ bonus }) => (bonus.air ? (bonus.light ? 'Ground, air' : 'Air only') : 'Ground');
/** What makes this unit special, with the player's research. */
const traits = (d, m) => [
  d.momentum && `<span>At speed, less damage taken<b>+${Math.round((d.momentum.damage + m.rush) * 100)}%, −${Math.round((d.momentum.dodge + m.dodge) * 100)}%</b></span>`,
  d.weapon?.snare && `<span>Slows for ${d.weapon.snare.time + m.hold}s<b>${Math.round((d.weapon.snare.slow + m.grip) * 100)}%</b></span>`,
  d.trail && `<span>Fire trail<b>${Math.round(d.trail.dps * (1 + m.burnHeat))}/s</b></span>`, d.mends && `<span>Repairs friends<b>${d.mends.hps * (1 + m.mend)}/s</b></span>`,
].filter(Boolean).join('');

/** Slots on the PC without the last column. */
const USUAL = 15;

/** The buttons for the current selection, and the card that explains one of them. */
export class CommandCard {
  constructor(hud) {
    this.hud = hud; this.game = hud.game; this.actions = []; const el = this.el = $('grid'), find = (t) => { const b = t.closest?.('button'); return b && [this.actions.find((a) => a.id === b.dataset.id), b]; };
    el.onclick = (e) => { const [a, b] = find(e.target) ?? []; if (a) { this.trigger(a, e); b.blur(); } };
    el.onpointerover = (e) => { const [a, b] = find(e.target) ?? []; if (a && e.pointerType !== 'touch') this.explain(a, b); }; el.onpointerleave = () => this.hideTip(); el.oncontextmenu = (e) => e.preventDefault();
    el.onwheel = (e) => { el.scrollLeft += e.deltaX || e.deltaY; }; // in a small window the buttons are a sideways tray
    if (!el.dataset.held) { el.dataset.held = 1; onHold(el, (t) => el.explainHeld(t), () => el.hideHeld()); } // the element outlives the match, its listeners must not pile up
    el.explainHeld = (t) => { const [a, b] = find(t) ?? []; if (a) { this.explain(a, b); navigator.vibrate?.(12); } }; el.hideHeld = () => this.hideTip();
  }

  /** Buttons mapped to hotkey slots; `slot` pins one to a fixed corner. */
  slots(list) { const s = Array(HOTKEYS.length).fill(null); for (const a of list) if (a.slot !== undefined) s[a.slot] = a; let i = 0; for (const a of list) if (a.slot === undefined) { while (s[i]) i++; if (i < s.length) s[i] = a; } return s; }
  hotkey(i, ev) { const a = this.slots(actionsFor(this.game))[i]; if (a) this.trigger(a, ev); }
  trigger(a, ev) {
    if (a.locked) { this.hud.refuse({ reason: a.locked }); return; }
    const r = a.run(ev); if (r && !r.ok) this.hud.refuse(r); else this.game.sound.ui('click'); this.hud.refresh();
  }

  update() {
    const { game, el } = this, p = game.player; this.actions = actionsFor(game); const slots = this.slots(this.actions), sig = `${slots.map((a) => (a ? `${a.id}${a.locked ? 'L' : a.cost ? RESOURCES.map((r) => +(p.res[r] < (a.cost[r] ?? 0))).join('') : ''}${a.on ? 'O' : ''}${a.badge ?? ''}` : '-')).join('|')}${p.age}`;
    if (sig === this.sig) return; this.sig = sig; el.hidden = !this.actions.length;
    const wide = slots.slice(USUAL).some(Boolean); el.classList.toggle('wide', wide);
    patch(el, (wide ? slots : slots.slice(0, USUAL)).map((a, i) => this.button(a, i, p)).join(''));
    const ids = this.actions.map((a) => a.id).join(); if (ids !== this.ids) { this.ids = ids; el.scrollLeft = 0; }
    if (this.tipFor) { const b = el.querySelector(`[data-id="${this.tipFor}"]`); if (b) this.explain(this.actions.find((a) => a.id === this.tipFor), b); else this.hideTip(); }
  }
  /** On the PC every slot keeps its place, so a button never moves under the mouse. */
  button(a, i, p) {
    const area = i < 12 ? `${Math.floor(i / 4) + 1}/${(i % 4) + 1}` : `${(i % 3) + 1}/${Math.floor(i / 3) + 1}`; if (!a) return `<i class="void" data-id="void${i}" style="--area:${area}"></i>`;
    const cls = ['key', a.locked ? 'locked' : a.cost && !p.canAfford(a.cost) ? 'poor' : '', a.on ? 'on' : '', a.cls ?? '', a.slot === undefined ? '' : 'pinned'].filter(Boolean).join(' ');
    return `<button data-id="${a.id}" aria-label="${a.title}" class="${cls}" style="--area:${area}">${a.img ? `<img alt="" src="${this.hud.pic(...a.img)}">` : icon(a.icon)}<span class="name">${a.short ?? a.title}</span><span class="cost">${a.cost ? this.price(a, p) : ''}</span><kbd>${HOTKEYS[i].toUpperCase()}</kbd>${a.badge ? `<sup>${a.badge}</sup>` : ''}</button>`;
  }
  price(a, p) { return RESOURCES.filter((r) => a.cost[r]).map((r) => `<span class="${p.res[r] < a.cost[r] ? 'lack' : ''}">${icon(r)}${a.cost[r]}</span>`).join(''); }

  explain(a, el) {
    if (!a) return; this.tipFor = a.id; const t = $('tip'), p = this.game.player, s = a.stats, w = s?.weapon, stat = (k, v) => `<span>${k}<b>${v}</b></span>`;
    t.innerHTML = `<h3>${a.title}</h3><p>${a.text}</p>${a.cost ? `<div class="cost">${this.price(a, p)}${s ? `<span>${icon('pop')}${s.pop}</span>` : ''}<span>${icon('time')}${a.time ?? s?.time}s</span></div>` : ''}${s ? `<div class="facts">${stat('Health', Math.round(s.hp * p.mods.hp))}${w ? stat('Damage/s', Math.round((w.damage * ((w.barrels ?? 1) + (w.kind === 'arc' ? p.mods.rockets : 0)) * p.mods.damage) / w.reload)) + stat('Range', w.range) + stat('Hits', targets(w)) : ''}${stat('Speed', s.speed)}${traits(s, p.mods)}</div>` : ''}${a.locked ? `<p class="why">${a.locked}</p>` : a.id.startsWith('train') && !COMPACT.matches ? '<p>Shift-click queues five.</p>' : ''}`;
    t.hidden = false; const r = el.getBoundingClientRect(); t.style.left = `${Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2))}px`; t.style.top = `${Math.max(8, this.el.getBoundingClientRect().top - t.offsetHeight - 10)}px`;
  }
  hideTip() { this.tipFor = null; $('tip').hidden = true; }
}
