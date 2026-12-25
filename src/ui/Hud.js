import { AGES, NODES, RESOURCES, TECHS } from '../core/config.js';
import { actionsFor, HOTKEYS } from '../app/Actions.js';
import { icon } from './icons.js';
import { TEAMS } from '../render/palette.js';
import { escapeHtml, h, TOUCH } from './dom.js';
import { WonderClock } from './WonderClock.js';

const $ = (id) => document.getElementById(id);
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** What makes this unit special, with the player's research, for tooltips. */
const traits = (d, m) => [d.momentum && `At full speed <b>+${Math.round((d.momentum.damage + m.rush) * 100)}% damage, takes ${Math.round((d.momentum.dodge + m.dodge) * 100)}% less</b>`, d.weapon?.snare && `Slows by <b>${Math.round((d.weapon.snare.slow + m.grip) * 100)}% for ${d.weapon.snare.time + m.hold}s</b>`, d.trail && `Fire trail <b>${Math.round(d.trail.dps * (1 + m.burnHeat))}/s</b>`, d.mends && `Repairs friends <b>${d.mends.hps * (1 + m.mend)}/s</b>`].filter(Boolean).map((t) => `<span>${t}</span>`).join('');
/** What a gun can shoot at, for tooltips and the info panel. */
const targets = ({ bonus }) => (bonus.air ? (bonus.light ? 'Ground, air' : 'Air only') : 'Ground');
const IDLE_HELP = TOUCH
  ? '<p>Tap a tank or building, or use the box button and drag over a group. Then tap where they should go.</p><div class="facts"><span><b>Drag</b>: move</span><span><b>Pinch</b>: zoom</span></div>'
  : '<p>Click a tank or building. Drag a box to select a group, then right-click to send it somewhere.</p><div class="facts"><span><b>WASD</b> or screen edge: move</span><span><b>Wheel</b>: zoom</span><span><b>Shift+1–9</b>: save a group</span><span><b>F1</b>: all controls</span></div>';
const THEN_CLICK = TOUCH ? ', then tap here' : ' and right-click here';
const NICE = { timber: 'timber', steel: 'steel', oil: 'oil' };

/** Everything in HTML around the battlefield. Reads the world, never changes it directly. */
export class Hud {
  constructor(game) {
    const own = (t) => game.player.race.inOwnWords(t);
    this.game = game; this.timer = 0; this.sig = ''; this.rates = []; this.actions = [];
    $('stock').innerHTML = RESOURCES.map((r) => `<div id="res-${r}" title="${r[0].toUpperCase() + r.slice(1)}">${icon(r)}<b></b><small></small></div>`).join('') + `<div id="res-pop" title="Tanks and tank limit">${icon('pop')}<b></b><small></small></div>`;
    $('agebox').innerHTML = '<b></b><small></small><i hidden><span></span></i>';
    $('tools').innerHTML = `<time>0:00</time><button class="txt" id="t-speed" aria-label="Game speed" title="Game speed (+ and -)">1×</button><button id="t-pause" aria-label="Pause" title="Pause (P)">${icon('pause')}</button><button id="t-mute" aria-label="Sound" title="Sound (M)">${icon(game.sound.muted ? 'mute' : 'sound')}</button><button class="txt" id="t-menu">Menu</button>`;
    $('mapbox').querySelectorAll('button').forEach((b) => b.remove());
    $('mapbox').insertAdjacentHTML('beforeend', `<button id="m-idle" title="${own('Next idle Dozer')} (.)" aria-label="${own('Next idle Dozer')}">${icon('idle')}<em hidden></em></button><button id="m-army" title="Select all tanks (U)" aria-label="Select all tanks">${icon('army')}</button><button id="m-home" title="Go to HQ (H)" aria-label="Go to HQ">${icon('home')}</button><button id="m-alert" title="Go to last alert (Space)" aria-label="Go to last alert">${icon('bell')}</button>`);
    const on = (id, f) => { $(id).onclick = () => { game.sound.ui('click'); f(); $(id).blur(); }; };
    on('t-speed', () => game.setSpeed(0)); on('t-pause', () => game.togglePause()); on('t-mute', () => game.toggleMute()); on('t-menu', () => game.pauseMenu()); on('m-idle', () => game.nextIdle()); on('m-army', () => game.selectArmy()); on('m-home', () => game.goHome()); on('m-alert', () => game.goAlert()); $('box-select').innerHTML = icon('box'); on('box-select', () => game.input.toggleBoxing());
    const grid = $('grid'), info = $('info'), btn = (e) => e.target.closest('button');
    grid.onclick = (e) => { const b = btn(e); if (b) { const a = this.actions.find((x) => x.id === b.dataset.id); if (a) this.trigger(a, e); b.blur(); } };
    grid.onpointerover = (e) => { const b = btn(e); if (b && e.pointerType !== 'touch') this.showTip(this.actions.find((x) => x.id === b.dataset.id), b); }; grid.onpointerleave = () => this.hideTip(); grid.oncontextmenu = info.oncontextmenu = (e) => e.preventDefault();
    info.onclick = (e) => { const b = btn(e); if (!b) return; if (b.dataset.q) { game.commands.cancel(game.selection.building, +b.dataset.q); game.sound.ui('click'); this.refresh(); } else if (b.dataset.u) { const u = game.world.get(+b.dataset.u); if (u) game.selection.set(e.shiftKey ? game.selection.items.filter((x) => x !== u) : [u]); } };
    if (game.match.online) $('t-speed').hidden = $('t-pause').hidden = true;
    this.wonders = new WonderClock(game, $('wonders')); $('hud').hidden = false; this.refresh();
  }
  dispose() { $('hud').hidden = true; $('banner').className = ''; $('toasts').innerHTML = ''; this.waiting(null); this.hideTip(); this.wonders.clear(); }
  refresh() { this.sig = ''; this.timer = 0; }

  /** Buttons mapped to hotkey slots; `slot` pins one to a fixed corner. */
  slots(list) { const s = Array(HOTKEYS.length).fill(null); for (const a of list) if (a.slot !== undefined) s[a.slot] = a; let i = 0; for (const a of list) if (a.slot === undefined) { while (s[i]) i++; if (i < s.length) s[i] = a; } return s; }
  trigger(a, ev) {
    if (a.locked) { this.refuse({ reason: a.locked }); return; }
    const r = a.run(ev); if (r && !r.ok) this.refuse(r); else this.game.sound.ui('click'); this.refresh();
  }
  refuse({ reason, short }) { this.toast(reason, true); this.game.sound.ui('error'); if (short) { const e = $(`res-${short}`); e.classList.remove('short'); void e.offsetWidth; e.classList.add('short'); } }

  toast(text, bad = false) { const box = $('toasts'); if ([...box.children].some((p) => p.textContent === text)) return; const p = document.createElement('p'); p.textContent = text; if (bad) p.className = 'bad'; box.append(p); while (box.children.length > 4) box.firstChild.remove(); setTimeout(() => p.remove(), 2600); }
  waiting(text) { const w = $('waiting'); w.hidden = !text; w.textContent = text ?? ''; }
  banner(title, sub = '') { const b = $('banner'); b.innerHTML = '<b></b><span></span>'; b.children[0].textContent = title; b.children[1].textContent = sub; b.className = 'show'; clearTimeout(this.bt); this.bt = setTimeout(() => { b.className = ''; }, 3800); }
  pic(kind, type, p = this.game.player) { return this.game.portraits.get(kind, type, p.color, p.age, p.race.id); }

  update(dt) {
    if ((this.timer -= dt) > 0) return; this.timer = 0.12; const { game } = this, { world, me } = game, p = game.player;
    this.stock(p, world); this.age(p, world); this.roster(world); this.wonders.update(); $('tools').firstChild.textContent = clock(world.time);
    const idle = world.units.filter((u) => u.owner === me && u.def.worker && u.idle).length, em = $('m-idle').querySelector('em'); em.hidden = !idle; em.textContent = idle;
    $('box-select').classList.toggle('on', game.input.boxing); $('box-select').setAttribute('aria-pressed', game.input.boxing);
    this.grid(); this.info();
  }
  stock(p, world) {
    this.rates.push({ t: world.time, ...p.stats.gathered }); while (this.rates.length > 2 && world.time - this.rates[0].t > 20) this.rates.shift(); const a = this.rates[0], span = Math.max(1, world.time - a.t);
    for (const r of RESOURCES) { const e = $(`res-${r}`); e.children[1].textContent = Math.floor(p.res[r]); e.children[2].textContent = `+${Math.round(((p.stats.gathered[r] - a[r]) / span) * 60)}/min`; }
    const e = $('res-pop'); e.children[1].textContent = `${p.pop}/${p.popCap}`; e.children[2].textContent = p.popCap >= world.popLimit ? 'limit' : p.pop >= p.popCap - 1 ? 'build Depots' : 'tanks'; e.classList.toggle('full', p.pop >= p.popCap - 1 && p.popCap < world.popLimit);
  }
  age(p, world) {
    const box = $('agebox'), job = world.buildings.flatMap((b) => (b.owner === p.id ? b.queue : [])).find((j) => j.type === 'age'), foe = world.players.filter((x) => x.team !== p.team).reduce((a, b) => (b.age > a.age ? b : a)); box.children[0].textContent = AGES[p.age].name; box.children[1].textContent = job ? `Advancing to ${AGES[p.age + 1].name}` : `Enemy: ${AGES[foe.age].name}`; box.children[2].hidden = !job; if (job) box.children[2].firstChild.style.width = `${(job.t / job.total) * 100}%`;
  }

  /** Who is who in a team battle: colour, name and age. */
  roster(world) {
    const box = $('roster'), { game } = this; box.hidden = world.players.length < 3; if (box.hidden) return;
    const sig = world.players.map((p) => `${p.name}${p.age}${p.bot}`).join('|'); if (sig === this.rosterSig) return; this.rosterSig = sig;
    const row = (p) => h('li', { class: p.team === game.team ? 'friend' : '' }, h('i', { style: `background:${TEAMS[p.color].css}` }), h('b', {}, p.id === game.me ? 'You' : p.name), h('span', { title: AGES[p.age].name }, AGES[p.age].numeral));
    box.replaceChildren(...[...world.players].sort((a, b) => (b.team === game.team) - (a.team === game.team) || a.id - b.id).map(row));
  }

  grid() {
    const { game } = this, p = game.player; this.actions = actionsFor(game); const slots = this.slots(this.actions), sig = slots.map((a) => (a ? `${a.id}${a.locked ? 'L' : a.cost && !p.canAfford(a.cost) ? 'P' : ''}${a.on ? 'O' : ''}${a.badge ?? ''}` : '-')).join('|') + p.age;
    if (sig === this.gridSig) return; this.gridSig = sig;
    $('grid').hidden = !this.actions.length; $('grid').classList.toggle('wide', slots.slice(12).some(Boolean));
    const area = (i) => (i < 12 ? `${Math.floor(i / 4) + 1}/${(i % 4) + 1}` : `${i - 11}/5`);
    $('grid').innerHTML = slots.map((a, i) => (a ? `<button data-id="${a.id}" aria-label="${a.title}" class="${a.locked ? 'locked' : a.cost && !p.canAfford(a.cost) ? 'poor' : ''} ${a.on ? 'on' : ''} ${a.cls ?? ''} ${a.slot === undefined ? '' : 'pinned'}" style="--area:${area(i)}">${a.img ? `<img alt="" src="${this.pic(...a.img)}">` : icon(a.icon)}<kbd>${HOTKEYS[i].toUpperCase()}</kbd>${a.badge ? `<sup>${a.badge}</sup>` : ''}</button>` : '')).join('');
    if (this.tipFor) { const b = $('grid').querySelector(`[data-id="${this.tipFor}"]`); if (b) this.showTip(this.actions.find((a) => a.id === this.tipFor), b); else this.hideTip(); }
  }
  showTip(a, el) {
    if (!a) return; this.tipFor = a.id; const t = $('tip'), p = this.game.player, s = a.stats, w = s?.weapon;
    t.innerHTML = `<h3>${a.title}</h3><p>${a.text}</p>${a.cost ? `<div class="cost">${RESOURCES.filter((r) => a.cost[r]).map((r) => `<span class="${p.res[r] < a.cost[r] ? 'lack' : ''}">${icon(r)}${a.cost[r]}</span>`).join('')}${s ? `<span>${icon('pop')}${s.pop}</span>` : ''}<span>${icon('time')}${a.time ?? s?.time}s</span></div>` : ''}${s ? `<div class="facts"><span>Health <b>${Math.round(s.hp * p.mods.hp)}</b></span>${w ? `<span>Damage/s <b>${Math.round((w.damage * ((w.barrels ?? 1) + (w.kind === 'arc' ? p.mods.rockets : 0)) * p.mods.damage) / w.reload)}</b></span><span>Range <b>${w.range}</b></span><span>Hits <b>${targets(w)}</b></span>` : ''}<span>Speed <b>${s.speed}</b></span>${traits(s, p.mods)}</div>` : ''}${a.locked ? `<p class="why">${a.locked}</p>` : a.id.startsWith('train') ? '<p>Shift-click queues five.</p>' : ''}`;
    t.hidden = false; const r = el.getBoundingClientRect(); t.style.left = `${Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2))}px`; t.style.top = `${Math.max(8, $('grid').getBoundingClientRect().top - t.offsetHeight - 10)}px`;
  }
  hideTip() { this.tipFor = null; $('tip').hidden = true; }

  info() {
    const { game } = this, sel = game.selection.items, box = $('info'), e = sel[0];
    const sig = `${game.selection.version}|${sel.length > 1 ? sel.slice(0, 40).map((u) => Math.round((u.hp / u.maxHp) * 10)).join('') : e ? `${Math.ceil(e.hp ?? e.amount)}|${e.queue?.map((q) => q.id).join()}|${e.queue?.[0]?.t?.toFixed(1)}|${e.stalled}|${e.order?.name}${e.order?.phase}|${Math.floor(e.cargo?.amount ?? 0)}|${Math.round((e.progress ?? 1) * 100)}|${e.kills}|${e.player?.age}` : ''}`;
    if (sig === this.infoSig) return; this.infoSig = sig;
    box.classList.toggle('empty', !e); if (!e) { box.innerHTML = `<h2>Nothing selected</h2>${IDLE_HELP}`; return; }
    if (sel.length > 1) {
      const names = {}; for (const u of sel) names[u.def.name] = (names[u.def.name] ?? 0) + 1;
      box.innerHTML = `<h2>${sel.length} selected</h2><p>${Object.entries(names).map(([n, k]) => `${k} ${n}`).join(', ')}</p><div class="many">${sel.slice(0, 27).map((u) => `<button data-u="${u.id}" aria-label="${u.def.name}"><img alt="" src="${this.pic(u.kind, u.type, u.player)}"><i style="width:${(u.hp / u.maxHp) * 100}%"></i></button>`).join('')}</div>`; return;
    }
    if (e.kind === 'node') { const d = NODES[e.type]; box.innerHTML = `<h2>${d.name}</h2><p>${e.type === 'vent' ? this.game.player.race.inOwnWords(`Never runs dry. Select a Dozer${THEN_CLICK} to build an Oil Derrick.`) : this.game.player.race.inOwnWords(`Holds ${NICE[d.resource]}. Select Dozers${THEN_CLICK} to harvest.`)}</p>${e.type === 'vent' ? '' : `<div class="facts"><span>Remaining <b>${Math.ceil(e.amount)}</b></span></div>`}`; return; }
    const f = e.hp / e.maxHp, own = e.owner === game.me, facts = []; const fact = (k, v) => facts.push(`<span>${k} <b>${v}</b></span>`);
    if (e.weapon) { fact('Damage', Math.round(e.weapon.def.damage * (e.weapon.def.barrels ?? 1) * e.damageScale)); fact('Range', e.range.toFixed(1)); fact('Hits', targets(e.weapon.def)); }
    if (e.kind === 'unit') { fact('Speed', e.speed.toFixed(1)); if (e.weapon) { fact('Armour', { light: 'Light', medium: 'Medium', heavy: 'Heavy', air: 'Aircraft' }[e.def.armor]); fact('Kills', e.kills); } if (e.def.worker && own) { fact('Doing', { gather: e.order?.phase === 'return' ? 'Hauling' : 'Harvesting', service: e.order?.building ? 'Building' : 'Repairing', move: 'Driving' }[e.order?.name] ?? 'Idle'); if (e.cargo.amount >= 1) fact('Carrying', `${Math.floor(e.cargo.amount)} ${e.cargo.resource}`); } }
    if (e.def.income && e.complete) for (const [r, v] of Object.entries(e.def.income)) fact('Makes', `${Math.round(v * 60 * (r === 'oil' ? e.player.mods.oil : 1))} ${r}/min`); if (e.def.pop && e.kind === 'building') fact('Tank limit', `+${e.def.pop}`);
    let extra = '';
    if (e.kind === 'building' && own) { if (!e.complete) extra = `<p>Under construction: ${Math.round(e.progress * 100)}%</p>`; else if (e.queue.length) extra = `<div class="queue">${e.queue.map((q, i) => `<button data-q="${i}" title="Cancel and refund" aria-label="Cancel">${q.type === 'unit' ? `<img alt="" src="${this.pic('unit', q.id)}">` : icon(q.type === 'age' ? 'age' : TECHS[q.id].icon)}${i ? '' : `<i style="width:${(q.t / q.total) * 100}%"></i>`}</button>`).join('')}${e.stalled ? '<p class="why" style="color:#ff9a80">Tank limit: build Depots</p>' : ''}</div>`; else if (e.def.trains) extra = `<p>${TOUCH ? 'Tap the flag button, then the ground,' : 'Right-click the ground'} to set where new tanks gather.</p>`; }
    box.innerHTML = `<div class="one"><div><img class="face" alt="" src="${this.pic(e.kind, e.type, e.player)}"><div class="hp ${f > 0.6 ? '' : f > 0.3 ? 'mid' : 'low'}"><span style="width:${f * 100}%"></span></div><div class="hpn">${Math.ceil(e.hp)}/${Math.round(e.maxHp)}</div></div><div><h2>${e.def.name}</h2><p class="role">${own ? e.def.role : `${e.team === game.team ? 'Ally' : 'Enemy'}${game.world.players.length > 2 ? `, ${escapeHtml(e.player.name)}` : ''}. ${e.def.role}`}</p><div class="facts">${facts.join('')}</div>${extra}</div></div>`;
  }
}
