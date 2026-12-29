import { onHold, patch, TOUCH } from './dom.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);

/** One-press selections: the whole army, all military buildings, idle workers, saved groups and, for fingers, the drag box and deselect. */
export class QuickBar {
  constructor(hud) {
    this.hud = hud; const { game } = hud, own = (t) => game.player.race.inOwnWords(t), key = (id, pic, label, hot = '') => `<button class="key" id="${id}" title="${label}${hot}" aria-label="${label}">${icon(pic)}</button>`; this.game = game;
    $('quick').innerHTML = key('q-clear', 'cancel', 'Deselect') + key('q-box', 'box', 'Select with a box') + key('q-idle', 'idle', own('Next idle Dozer'), ' (.)') + key('q-army', 'army', 'Select all tanks', ' (U)') + key('q-military', 'works', 'Select all military buildings', ' (,)'); $('q-idle').insertAdjacentHTML('beforeend', '<em class="count" hidden></em>');
    hud.on('q-clear', () => { game.input.cancel(); game.selection.clear(); }); hud.on('q-box', () => game.input.toggleBoxing()); hud.on('q-idle', () => game.nextIdle()); hud.on('q-army', () => game.selectArmy()); hud.on('q-military', () => game.selectMilitary());
    const el = this.groups = $('groups'), save = (n) => { game.selection.save(n); hud.toast(`Group ${n} set`); this.update(); };
    el.innerHTML = ''; el.onclick = (e) => { const n = e.target.closest('button')?.dataset.id; if (!n) return; if (n === 'add') save(this.free()); else if (e.shiftKey) save(+n); else { game.input.recall(+n); game.sound.ui('select'); } };
    if (!el.dataset.held) { el.dataset.held = 1; onHold(el, (t) => el.saveHeld(t)); } el.saveHeld = (t) => { const n = t.closest('button')?.dataset.id; if (n > 0 && game.selection.units.length) save(+n); };
  }
  free() { const used = this.game.selection.saved().map(([n]) => n); return [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => !used.includes(n)) ?? 9; }
  update() {
    const { game, hud } = this, { selection: sel, me } = game, idle = game.world.units.filter((u) => u.owner === me && u.def.worker && u.idle).length, em = $('q-idle').querySelector('em'); em.hidden = !idle; em.textContent = idle;
    $('q-clear').hidden = !sel.items.length; $('q-box').classList.toggle('on', game.input.boxing); $('q-box').setAttribute('aria-pressed', game.input.boxing);
    const groups = sel.saved(), current = (l) => l.length === sel.items.length && l.every((e) => sel.has(e)), common = (l) => { const n = {}; for (const e of l) n[e.type] = (n[e.type] ?? 0) + 1; return l.reduce((a, b) => (n[b.type] > n[a.type] ? b : a)); };
    const tab = ([n, l]) => { const e = common(l); return `<button class="key ${current(l) ? 'on' : ''}" data-id="${n}" title="Group ${n}. Shift-click replaces it with your selection" aria-label="Group ${n}, ${l.length} selected"><b>${n}</b><img alt="" src="${hud.pic(e.kind, e.type)}">${l.length}</button>`; };
    const add = TOUCH && sel.units.length > 1 && groups.length < 9 && !groups.some(([, l]) => current(l)) ? `<button class="key add" data-id="add" aria-label="Save as a group">${icon('plus')}</button>` : '', html = groups.map(tab).join('') + add;
    if (html !== this.html) { this.html = html; patch(this.groups, html); }
  }
}
