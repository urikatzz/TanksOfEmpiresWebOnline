import { AGES, BUILDINGS, CALLS, NODES, RESOURCES } from '../core/config.js';
import { TEAMS } from '../render/palette.js';
import { CallClock } from './CallClock.js';
import { CommandCard } from './CommandCard.js';
import { clock, h, TOUCH } from './dom.js';
import { HuntClock } from './HuntClock.js';
import { icon } from './icons.js';
import { InfoPanel } from './InfoPanel.js';
import { QuickBar } from './QuickBar.js';
import { WonderClock } from './WonderClock.js';

const $ = (id) => document.getElementById(id);
const title = (t) => t[0].toUpperCase() + t.slice(1);
const TOASTS = 3;

/** Everything in HTML around the battlefield. Reads the world, never changes it directly. */
export class Hud {
  constructor(game) {
    this.game = game; this.timer = 0; this.rates = [];
    $('stock').innerHTML = [...RESOURCES, 'pop'].map((r) => `<div id="res-${r}" title="${r === 'pop' ? 'Tanks and tank limit' : `${title(r)}, income per minute and ${r === 'oil' ? 'Derricks' : game.player.race.inOwnWords('Dozers')} at work`}">${icon(r)}<b></b><small></small><em hidden></em></div>`).join('');
    $('agebox').innerHTML = '<i><span></span></i><div><b></b><small></small></div>';
    $('tools').innerHTML = `<time>0:00</time><button class="key txt" id="t-speed" aria-label="Game speed" title="Game speed (+ and -)">1×</button><button class="key" id="t-pause" aria-label="Pause" title="Pause (P)">${icon('pause')}</button><button class="key" id="t-mute" aria-label="Sound" title="Sound (M)">${icon(game.sound.muted ? 'mute' : 'sound')}</button><button class="key" id="t-menu" aria-label="Menu" title="Menu (Esc)">${icon('menu')}</button>`;
    $('mapbox').querySelectorAll('button').forEach((b) => b.remove());
    $('mapbox').insertAdjacentHTML('beforeend', `<button class="key" id="m-home" title="Go to HQ (H)" aria-label="Go to HQ">${icon('home')}</button><button class="key" id="m-alert" title="Go to last alert (Space)" aria-label="Go to last alert">${icon('bell')}</button>`);
    this.on('t-speed', () => game.setSpeed(0)); this.on('t-pause', () => game.togglePause()); this.on('t-mute', () => game.toggleMute()); this.on('t-menu', () => game.pauseMenu()); this.on('m-home', () => game.goHome()); this.on('m-alert', () => game.goAlert());
    $('hint').innerHTML = `<span></span><button class="key" id="h-cancel" aria-label="Cancel">${icon('cancel')}</button>`; this.on('h-cancel', () => game.input.cancel());
    if (game.match.online) $('t-speed').hidden = $('t-pause').hidden = true;
    this.card = new CommandCard(this); this.info = new InfoPanel(this); this.quick = new QuickBar(this); this.wonders = new WonderClock(game, $('wonders')); this.calls = new CallClock(game, $('calls')); this.hunt = new HuntClock(game, $('hunt')); $('hud').hidden = false; this.refresh();
  }
  on(id, run) { $(id).onclick = () => { this.game.sound.ui('click'); run(); $(id).blur(); }; }
  dispose() { clearTimeout(this.bt); $('hud').hidden = true; $('banner').className = ''; $('toasts').innerHTML = ''; $('grid').innerHTML = $('info').innerHTML = $('groups').innerHTML = ''; this.waiting(null); this.hideTip(); this.wonders.clear(); this.calls.clear(); this.hunt.clear(); }
  /** Redraws on the next frame instead of the next tenth of a second. */
  refresh() { this.timer = 0; }
  hotkey(i, ev) { this.card.hotkey(i, ev); }
  hideTip() { this.card.hideTip(); }
  pic(kind, type, p = this.game.player) { return this.game.portraits.get(kind, type, p.color, p.age, p.race.id); }

  /* ---- messages ---- */
  refuse({ reason, short }) { this.toast(reason, true); this.game.sound.ui('error'); if (short) { const e = $(`res-${short}`); e.classList.remove('short'); void e.offsetWidth; e.classList.add('short'); } }
  toast(text, bad = false) { const box = $('toasts'); if ([...box.children].some((p) => p.textContent === text)) return; const p = h('p', { class: bad ? 'bad' : '' }, text); box.append(p); while (box.children.length > TOASTS) box.firstChild.remove(); setTimeout(() => p.remove(), 2600); }
  waiting(text) { const w = $('waiting'); w.hidden = !text; w.textContent = text ?? ''; }
  banner(head, sub = '') { const b = $('banner'); b.replaceChildren(h('b', {}, head), h('span', {}, sub)); b.className = 'show'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 3800); }
  pause(paused) {
    const button = $('t-pause'), action = paused ? 'Resume' : 'Pause';
    button.classList.toggle('on', paused); button.setAttribute('aria-label', action); button.title = `${action} (P)`;
    button.innerHTML = icon(paused ? 'resume' : 'pause');
    if (paused) this.banner('Paused', `${TOUCH ? 'Tap Resume' : 'Press P'} to continue. You can still give orders.`);
    else $('banner').className = '';
  }
  alert() { const b = $('m-alert'); b.classList.remove('live'); void b.offsetWidth; b.classList.add('live'); b.onanimationend = () => b.classList.remove('live'); }
  /** While an order waits for its target, says what the next click or tap will do. */
  hint() {
    const { placing, mode, boxing, caller } = this.game.input, click = TOUCH ? 'Tap' : 'Click', name = placing && this.game.player.race.building(placing).name;
    const text = placing ? (BUILDINGS[placing].onVent ? `${click} an oil seep to build the ${name}` : `${click} where to build the ${name}${TOUCH ? '' : '. Shift builds several'}`) : boxing ? 'Drag a box over your tanks' : { attackMove: `${click} a target, or where to advance to`, patrol: `${click} where to patrol to`, rally: `${click} where new tanks should gather`, call: mode === 'call' && `${click} ${CALLS[caller.def.call].aim}` }[mode];
    $('hint').hidden = !text; if (text && this.hinted !== text) $('hint').firstChild.textContent = this.hinted = text;
  }

  /* ---- top bar ---- */
  update(dt) {
    if ((this.timer -= dt) > 0) return; this.timer = 0.12; const { world, player: p } = this.game;
    this.stock(p, world); this.age(p, world); this.roster(world); this.wonders.update(); this.calls.update(); this.hunt.update(); $('tools').firstChild.textContent = clock(world.time); this.hint(); this.quick.update(); this.card.update(); this.info.update();
  }
  stock(p, world) {
    this.rates.push({ t: world.time, ...p.stats.gathered }); while (this.rates.length > 2 && world.time - this.rates[0].t > 20) this.rates.shift(); const a = this.rates[0], span = Math.max(1, world.time - a.t), crew = { timber: 0, steel: 0, oil: 0 };
    for (const u of world.units) if (u.owner === p.id && u.order?.name === 'gather') crew[NODES[u.order.type].resource]++; for (const b of world.buildings) if (b.owner === p.id && b.type === 'derrick' && b.complete) crew.oil++;
    for (const r of RESOURCES) { const [, n, rate, em] = $(`res-${r}`).children; n.textContent = Math.floor(p.res[r]); rate.textContent = `+${Math.round(((p.stats.gathered[r] - a[r]) / span) * 60)}/min`; em.hidden = !crew[r]; em.textContent = crew[r]; }
    const e = $('res-pop'); e.children[1].textContent = `${p.pop}/${p.popCap}`; e.children[2].textContent = p.popCap >= world.popLimit ? 'limit' : p.pop >= p.popCap - 1 ? 'build Depots' : 'tanks'; e.classList.toggle('full', p.pop >= p.popCap - 1 && p.popCap < world.popLimit);
  }
  age(p, world) {
    const [ring, words] = $('agebox').children, job = world.buildings.flatMap((b) => (b.owner === p.id ? b.queue : [])).find((j) => j.type === 'age'), foe = world.players.filter((x) => x.team !== p.team).reduce((a, b) => (b.age > a.age ? b : a));
    ring.style.setProperty('--p', job ? (job.t / job.total) * 100 : 0); ring.firstChild.textContent = AGES[p.age].numeral; words.children[0].textContent = AGES[p.age].name; words.children[1].textContent = job ? `Advancing to ${AGES[p.age + 1].name}` : `Enemy: ${AGES[foe.age].name}`;
  }
  /** Who is who in a team battle: colour, name and age. */
  roster(world) {
    const box = $('roster'), { game } = this; box.hidden = world.players.length < 3; if (box.hidden) return;
    const sig = world.players.map((p) => `${p.name}${p.age}${p.bot}`).join('|'); if (sig === this.rosterSig) return; this.rosterSig = sig;
    const row = (p) => h('li', { class: p.team === game.team ? 'friend' : '', style: `--team:${TEAMS[p.color].css}` }, h('b', {}, p.id === game.me ? 'You' : p.name), h('span', { title: AGES[p.age].name }, AGES[p.age].numeral));
    box.replaceChildren(...[...world.players].sort((a, b) => (b.team === game.team) - (a.team === game.team) || a.id - b.id).map(row));
  }
}
