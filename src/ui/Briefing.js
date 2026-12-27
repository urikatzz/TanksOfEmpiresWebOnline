import { COMPACT, TOUCH } from './dom.js';
import { icon } from './icons.js';

const own = (g, type) => g.world.buildings.filter((b) => b.owner === g.me && b.type === type && b.complete).length;
const army = (g) => g.world.units.filter((u) => u.owner === g.me && u.weapon).length;

const title = (g, type) => g.player.race.building(type).name;

/** First-game guidance: a short checklist that ticks itself off. Texts may depend on the race. */
const STEPS = [
  ['Put 4 Dozers to work', 'Drag a box over them, right-click trees or ore', (g) => g.world.units.filter((u) => u.owner === g.me && u.order?.name === 'gather').length >= 4],
  ['Train more Dozers', 'Click the Command HQ, then press Q', (g) => g.world.units.filter((u) => u.owner === g.me && u.def.worker).length >= 8],
  ['Build a Supply Depot', 'Select a Dozer and press Q', (g) => own(g, 'depot') > 0],
  ['Tap an oil seep', 'Right-click the black pool with a Dozer', (g) => own(g, 'derrick') > 0],
  [(g) => `Build a ${title(g, 'factory')}`, (g) => g.player.race.building('factory').role.replace('Builds', 'It makes'), (g) => own(g, 'factory') > 0],
  ['Field 5 fighting tanks', 'The enemy will visit soon', (g) => army(g) >= 5],
  ['Reach the Blitz Age', 'Advance at the Command HQ', (g) => g.player.age >= 2],
  [(g) => `Build an Armory and ${title(g, 'heavyworks')}`, 'Better tanks, better guns', (g) => own(g, 'armory') > 0 && own(g, 'heavyworks') > 0],
  [(g) => (g.world.hunt ? 'Kill more sheep than the enemy' : 'Destroy the enemy Command HQ'), (g) => (g.world.hunt ? 'Right-click one with tanks selected. They go on to the next by themselves' : 'Attack-move with Q and bring friends'), () => false],
];

const wording = (t) => (TOUCH ? t.replace('Drag a box over them, right-click', 'Tap the box button, drag over them, then tap').replace('Right-click', 'Tap').replace(/, then press Q| and press Q| with Q/, ', then use the buttons') : t);

export class Briefing {
  constructor(game) {
    this.game = game; this.done = new Set(); this.timer = 0; const el = this.el = document.getElementById('briefing'); el.hidden = false; el.classList.toggle('open', !COMPACT.matches);
    el.onclick = (e) => { if (e.target.closest('button')) { el.classList.toggle('open'); this.draw(); } }; this.draw();
  }
  update(dt) {
    if ((this.timer -= dt) > 0) return;
    this.timer = 0.5;
    const before = this.done.size;
    STEPS.forEach(([, , test], i) => { if (!this.done.has(i) && test(this.game)) { this.done.add(i); this.latest = i; } });
    if (this.done.size > before) { this.game.sound.ui('ready'); this.draw(); }
  }
  text(t) { return typeof t === 'function' ? t(this.game) : this.game.player.race.inOwnWords(t); }
  /** Open: the latest success and the next few things to do. Closed: one line with the next step. */
  draw() {
    const todo = STEPS.map((_, i) => i).filter((i) => !this.done.has(i)).slice(0, 3), rows = this.latest === undefined ? todo : [this.latest, ...todo], open = this.el.classList.contains('open');
    this.el.innerHTML = `<button class="head" aria-expanded="${open}">${icon('rally', 'flag')}<b>${open ? 'Field orders' : this.text(STEPS[todo[0]][0])}</b><span>${this.done.size}/${STEPS.length}</span>${icon('chevron')}</button><ol>${rows.map((n) => `<li class="${this.done.has(n) ? 'done' : n === todo[0] ? 'now' : ''}">${this.text(STEPS[n][0])}${n === todo[0] ? `<small>${wording(this.text(STEPS[n][1]))}</small>` : ''}</li>`).join('')}</ol>`;
  }
}
