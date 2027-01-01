import { CALLS, NODES, TECHS, UNITS } from '../core/config.js';
import { TEAMS } from '../render/palette.js';
import { trainsArmy } from '../app/Selection.js';
import { targets } from './CommandCard.js';
import { clock, escapeHtml, patch, TOUCH } from './dom.js';
import { icon } from './icons.js';

const THEN_CLICK = TOUCH ? ', then tap here' : ' and right-click here';
/** How many single tanks fit into the two rows below the types. */
const room = () => (innerWidth > 1240 ? 20 : 12);
const ARMOUR = { light: 'Light', medium: 'Medium', heavy: 'Heavy', air: 'Aircraft' };
const health = (e, cls = '') => { const f = e.hp / e.maxHp; return `<span class="bar hp ${f > 0.6 ? '' : f > 0.3 ? 'mid' : 'low'} ${cls}"><span style="width:${(f * 100).toFixed(1)}%"></span></span>`; };

/** What is selected: one thing in detail, or a group sorted by type. */
export class InfoPanel {
  constructor(hud) {
    this.hud = hud; const { game } = hud, el = this.el = document.getElementById('info'); this.game = game; el.oncontextmenu = (e) => e.preventDefault();
    el.onclick = (e) => {
      const d = e.target.closest('button')?.dataset, sel = game.selection; if (!d) return;
      if (d.q) { const b = game.world.get(+d.b); if (b) game.commands.cancel(b, +d.q); game.sound.ui('click'); hud.refresh(); }
      else if (d.type) { const same = (u) => u.type === d.type; sel.set(sel.items.filter((u) => (e.shiftKey ? !same(u) : same(u)))); game.sound.ui('select'); }
      else if (d.u) { const u = game.world.get(+d.u); if (u) sel.set(e.shiftKey ? sel.items.filter((x) => x !== u) : [u]); }
    };
  }
  update() {
    const sel = this.game.selection.items, html = !sel.length ? '' : sel.length > 1 ? this.group(sel) : sel[0].kind === 'node' ? this.node(sel[0]) : sel[0].kind === 'house' || sel[0].kind === 'car' ? this.bystander(sel[0]) : this.one(sel[0]);
    if (html === this.html) return; this.html = html; this.el.hidden = !html; patch(this.el, html);
  }

  group(sel) {
    const kinds = new Map(); for (const u of sel) kinds.set(u.type, [...(kinds.get(u.type) ?? []), u]); const fit = room(), cards = sel.slice(0, sel.length > fit ? fit - 1 : fit);
    const { jobs } = this.game.selection, title = `<h2>${sel.length} selected</h2>`, many = `<div class="many">${cards.map((u) => `<button class="well" data-u="${u.id}" aria-label="${u.def.name}"><img alt="" src="${this.hud.pic(u.kind, u.type, u.player)}">${health(u)}</button>`).join('')}${sel.length > fit ? `<span class="well more">+${sel.length - cards.length}</span>` : ''}</div>`;
    // While something is on order, the queue takes the place of the building types: there is no room for both on a phone.
    if (jobs.length) return `<div class="words">${title}${this.queue(jobs)}</div><p>${TOUCH ? 'Tap' : 'Click'} an order to cancel it and get a refund.</p>${many}`;
    return `${title}<div class="kinds">${[...kinds].map(([type, l]) => `<button class="key" data-type="${type}" title="Only ${l[0].def.name}. Shift-click leaves them out" aria-label="Select only ${l[0].def.name}"><img alt="" src="${this.hud.pic(l[0].kind, type, l[0].player)}">${l.length}</button>`).join('')}</div>
      ${many}${sel.every((e) => e.owner === this.game.me && trainsArmy(e)) ? `<p>${TOUCH ? 'Tap the flag, then where' : 'Right-click where'} all new tanks should gather.</p>` : ''}`;
  }
  node(e) {
    const d = NODES[e.type], { race } = this.game.player, text = e.type === 'vent' ? `Never runs dry. Select a Dozer${THEN_CLICK} to build an Oil Derrick.` : e.spent ? `Mined out. It grows back slowly and can be harvested again in about ${Math.ceil((d.regrow.ripe - e.amount) / d.regrow.rate)} seconds.` : `Holds ${d.resource}${d.regrow ? ', and slowly grows back' : ''}. Select Dozers${THEN_CLICK} to harvest.`;
    return `<h2>${d.name}</h2><p>${race.inOwnWords(text)}</p>${e.type === 'vent' ? '' : `<div class="facts"><span>Remaining<b>${Math.ceil(e.amount)}${d.regrow ? ` / ${e.full}` : ''}</b></span></div>`}`;
  }
  /** Something that stands in a city and belongs to nobody. */
  bystander(e) {
    const { portraits } = this.game, car = e.kind === 'car', pic = car ? portraits.car(e.look) : portraits.house(e.type, e.look);
    return `<div class="one"><div class="pic"><div class="face"><img alt="" src="${pic}"></div>${health(e)}<div class="hpn">${Math.ceil(e.hp)}<i> / ${e.maxHp}</i></div></div>
      <div class="words"><h2>${e.def.name}</h2><p class="role">${e.def.role}.</p><p>Select tanks${TOUCH ? ', then tap it' : ' and right-click it'} to ${car ? 'shoot it, or just drive over it' : 'knock it down'}.</p></div></div>`;
  }
  one(e) {
    const { game } = this, own = e.owner === game.me, side = own ? '' : `${e.team === game.team ? 'Ally' : 'Enemy'}${game.world.players.length > 2 ? `, ${escapeHtml(e.player.name)}` : ''}. `;
    const maxHp = Math.round(e.maxHp), hp = Math.min(Math.ceil(e.hp), maxHp);
    return `<div class="one" style="--team:${TEAMS[e.player.color].css}"><div class="pic"><div class="face"><img alt="" src="${this.hud.pic(e.kind, e.type, e.player)}">${e.rank ? `<span class="rankup" title="Veteran">${icon('rank').repeat(e.rank)}</span>` : ''}</div>${health(e)}<div class="hpn">${hp}<i> / ${maxHp}</i></div></div>
      <div class="words"><h2>${e.def.name}</h2><p class="role">${side}${e.def.role}</p><div class="facts">${this.facts(e, own).map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join('')}</div>${e.kind === 'building' && own ? this.work(e) : ''}</div></div>`;
  }
  /** The most useful numbers come first: phones show only four. */
  facts(e, own) {
    const out = [], fact = (k, v) => out.push([k, v]), worker = e.kind === 'unit' && e.def.worker && own;
    if (worker) { fact('Doing', { gather: e.order?.phase === 'return' ? 'Hauling' : 'Harvesting', service: e.order?.building ? 'Building' : 'Repairing', move: 'Driving' }[e.order?.name] ?? 'Idle'); if (e.cargo.amount >= 1) fact('Carrying', `${Math.floor(e.cargo.amount)} ${e.cargo.resource}`); }
    if (e.weapon) { fact('Damage', Math.round(e.weapon.def.damage * (e.weapon.def.barrels ?? 1) * e.damageScale)); fact('Range', e.range.toFixed(1)); }
    if (e.kind === 'unit') { if (e.weapon) { fact('Armour', ARMOUR[e.def.armor]); fact('Kills', e.kills); } fact('Speed', e.speed.toFixed(1)); }
    if (e.weapon) fact('Hits', targets(e.weapon.def));
    if (e.def.income && e.complete) for (const [r, v] of Object.entries(e.def.income)) fact('Makes', `${Math.round(v * 60 * (r === 'oil' ? e.player.mods.oil : 1))} ${r}/min`);
    if (e.def.pop && e.kind === 'building') fact('Tank limit', `+${e.def.pop}`); return out;
  }
  /** What our own building is busy with. */
  work(e) {
    if (!e.complete) return `<p>Under construction: ${Math.round(e.progress * 100)}%</p><span class="bar" style="margin-top:8px"><span style="width:${e.progress * 100}%"></span></span>`;
    if (e.def.call) { const { name, charge } = CALLS[e.def.call], f = e.charge / charge; return `<p>${f < 1 ? `Filling up: ${Math.floor(f * 100)}%, ${clock(Math.ceil(charge - e.charge))} left` : `${name} ready. Press the button and pick a target`}</p><span class="bar" style="margin-top:8px"><span style="width:${(f * 100).toFixed(1)}%"></span></span>`; }
    const target = e.weapon?.forcedId && this.game.world.get(e.weapon.forcedId);
    if (target && !e.queue.length) return `<p>${e.weapon.targetId === target.id ? 'Shooting at' : 'Waiting for'} ${target.def.name ?? 'a sheep'}</p>`;
    if (e.weapon && !e.def.trains) return `<p>${TOUCH ? 'Tap an enemy' : 'Right-click'} to focus fire.</p>`;
    if (!e.queue.length) return e.def.trains ? `<p>${TOUCH ? 'Tap the flag, then a rally point.' : 'Right-click to set a rally point.'}</p>` : '';
    return this.queue(this.game.selection.jobs);
  }
  /** Orders in production, of one building or several. Each can be cancelled. */
  queue(jobs) {
    const item = ({ building, job: q, index }) => {
      const name = q.type === 'unit' ? UNITS[q.id].name : q.type === 'age' ? 'age advancement' : TECHS[q.id].name;
      const picture = q.type === 'unit' ? `<img alt="" src="${this.hud.pic('unit', q.id)}">` : icon(q.type === 'age' ? 'age' : TECHS[q.id].icon);
      const progress = index ? '' : `<kbd>${Math.ceil(q.total - q.t)}</kbd><span class="bar"><span style="width:${((q.t / q.total) * 100).toFixed(1)}%"></span></span>`;
      return `<button class="key${index ? '' : ' now'}" data-b="${building.id}" data-q="${index}" title="Cancel ${name} and refund" aria-label="Cancel ${name}, ${building.def.name} queue position ${index + 1}">${picture}${progress}</button>`;
    };
    const limit = this.game.player.popCap >= this.game.world.popLimit ? 'Tank limit reached' : 'Tank limit · Build Depots';
    return `<div class="queue">${jobs.map(item).join('')}</div>${jobs.some((j) => j.building.stalled) ? `<strong class="stalled">${limit}</strong>` : ''}`;
  }
}
