import { BUILDINGS, CALLS } from '../core/config.js';
import { clamp } from '../core/math.js';
import { BattleView } from '../render/BattleView.js';
import { Briefing } from '../ui/Briefing.js';
import { closeDialog, HELP, openDialog, reportHtml } from '../ui/dialogs.js';
import { Hud } from '../ui/Hud.js';
import { icon } from '../ui/icons.js';
import { Minimap } from '../ui/Minimap.js';
import { graphicsHtml, wireGraphics } from '../ui/graphics.js';
import { volumeHtml, wireVolume } from '../ui/volume.js';
import { Input } from './Input.js';
import { Routes } from './Routes.js';
import { Selection, trainsArmy } from './Selection.js';

const SPEEDS = [1, 1.5, 2, 3];
/** Colours of a route by order, the same as the ring that answers the click. */
const GO = 0x8fdf7a, FIGHT = 0xff5a40, WORK = 0xe2ad45, ROUTE = { move: GO, attack: FIGHT, attackMove: FIGHT, patrol: FIGHT, hunt: FIGHT, gather: WORK, service: WORK };

/** One match on screen: the view, the HUD, input and sound around a BotMatch or an OnlineMatch. */
export class Game {
  /** `guided` adds the checklist for newcomers. */
  constructor({ stage, overlay, sound, graphics, portraits, canvas, onExit, guided = false }, match) {
    Object.assign(this, { stage, overlay, sound, graphics, portraits, onExit, match, me: match.me, world: match.world, commands: match.commands }); const { me } = this;
    this.player = this.world.players[me]; this.team = this.player.team;
    this.view = new BattleView(stage, this.world, me); this.selection = new Selection(this.world, me); this.routes = new Routes(this.world);
    this.speed = 1; this.paused = false; this.modal = false; this.alpha = 1; this.alertAt = null; this.lastAlert = -99; this.over = false;
    this.input = new Input(this, canvas); this.hud = new Hud(this); this.minimap = new Minimap(document.getElementById('minimap'), this); this.briefing = guided ? new Briefing(this) : null;
    sound.ear = (x, z) => { const r = this.view.rig, dx = x - r.x, dz = z - r.z; return { gain: clamp(1.15 - Math.hypot(dx, dz) / (r.d * 1.1), 0, 1) * clamp(1.25 - r.d / 90, 0.5, 1), pan: ((dx - dz) * 0.707) / (r.d * 0.8) }; };
    this.listen(this.world.events); sound.attach(this.world.events, me, this.view);
    const b = this.world.map.bases[me]; const tall = Math.max(1, 1.05 / stage.camera.aspect); // portrait screens start further out
    this.view.rig.jump(b.x, b.z, 44 * tall); this.view.rig.gd = 27 * tall; const { hunt } = this.world; this.hud.banner(hunt ? `Sheep hunt, ${hunt.minutes} minutes` : this.world.map.def.name, hunt ? `Most sheep wins. ${match.intro}` : match.intro);
    if (match.online) {
      match.onWait = (names) => this.hud.waiting(names && `Waiting for ${names}…`); match.onRefused = (r) => this.hud.refuse(r); match.onEnd = (why) => { if (!this.over) this.finish(why === 'left' ? this.team : null, why); };
      match.onStandIn = (name) => { this.hud.toast(`${name} is gone. A bot takes over`, true); this.hud.refresh(); };
    }
  }

  listen(ev) {
    const { hud, sound, me } = this, mine = (e) => e.owner === me, ours = (e) => e.team === this.team, ally = (p) => p.team === this.team && p.id !== me;
    ev.on('trained', ({ unit: u }) => { if (mine(u)) sound.ui('ready'); });
    ev.on('built', ({ building: b }) => { if (mine(b)) { sound.ui('built'); hud.toast(`${b.def.name} ready`); hud.refresh(); } if (b.type === 'wonder') { this.minimap.ping(b.x, b.z); hud.banner(ours(b) ? 'The Colossus stands' : 'Enemy Colossus built', ours(b) ? 'Hold it for four minutes' : 'Destroy it within four minutes or lose'); sound.ui('alarm'); this.alertAt = { x: b.x, z: b.z }; } });
    ev.on('placed', ({ building: b }) => { if (b.type === 'wonder' && !ours(b)) hud.banner('The enemy is raising a Colossus', 'Stop it before it is finished'); });
    ev.on('researched', ({ player, name }) => { if (player.id === me) { sound.ui('tech'); hud.toast(`${name} researched`); hud.refresh(); } });
    ev.on('aged', ({ player, age, name }) => { if (player.id === me) { sound.ui('age'); hud.banner(name, `Unlocked: ${player.race.unlocks[age]}`); hud.refresh(); } else hud.toast(`${ally(player) || this.world.players.length > 2 ? player.name : 'The enemy'} has reached the ${name}`, !ally(player)); });
    ev.on('surrendered', ({ player }) => { if (player.id === me) hud.banner('You offered to surrender', 'The battle ends if your ally does the same'); else if (ally(player)) hud.banner(`${player.name} wants to surrender`, 'Agree from the battle menu, or fight on'); });
    ev.on('charged', ({ building: b }) => { if (mine(b)) { sound.ui('tech'); hud.toast(`${CALLS[b.def.call].name} ready`); hud.refresh(); } });
    ev.on('called', ({ flight: f }) => this.incoming(f));
    ev.on('damaged', ({ target: t, attacker }) => { if (!ours(t) || !attacker || ours(attacker) || t.kind === 'plane') return; if (mine(t)) this.alarm(t); else if (t.kind === 'building') this.allyAlarm(t); });
    ev.on('destroyed', ({ entity: e }) => { if (e.kind === 'plane' && (mine(e) || !ours(e))) hud.toast(`${mine(e) ? 'Our' : 'Enemy'} ${e.def.name.toLowerCase()} shot down`, mine(e)); if (mine(e) && e.kind === 'building') { hud.toast(`${e.def.name} lost`, true); this.view.hurt = 1; } });
    ev.on('lastMinute', () => { hud.banner('One minute left', 'Most sheep wins'); sound.ui('alarm'); });
    ev.on('overtime', () => { hud.banner('It is a tie', 'The next sheep decides'); sound.ui('alarm'); });
    ev.on('gameOver', ({ winner, reason }) => this.finish(winner, reason));
  }
  alarm(t) {
    const { world } = this; if (world.time - this.lastAlert < 14) return; const r = this.view.rig, near = Math.hypot(t.x - r.x, t.z - r.z) < r.d * 0.42; this.alertAt = { x: t.x, z: t.z }; if (near && t.kind === 'unit') return;
    this.lastAlert = world.time; this.minimap.ping(t.x, t.z); this.hud.alert(); this.hud.toast(t.kind === 'building' ? 'Our base is under attack' : t.def.worker ? this.player.race.inOwnWords('Dozers under attack') : 'Our tanks are under attack', true); this.sound.ui('alarm');
  }

  /** Planes are on their way. The enemy's are only announced to those they are coming for. */
  incoming(f) {
    const { hud, world } = this, strike = !!f.def.weapon, near = (e) => e.team === this.team && Math.hypot(e.x - f.x, e.z - f.z) < f.def.length * 0.5 + 7;
    if (f.team === this.team) { this.alertAt = { x: f.x, z: f.z }; this.minimap.ping(f.x, f.z, '#f3c65a'); hud.toast(`${f.owner === this.me ? '' : `${f.player.name}: `}${strike ? 'Bombers' : 'Paratroopers'} on the way`); return; }
    if (![...world.units, ...world.buildings].some(near)) return;
    this.alertAt = { x: f.x, z: f.z }; this.lastAlert = world.time; this.minimap.ping(f.x, f.z); hud.alert(); this.sound.ui('alarm'); hud.banner(strike ? 'Air strike incoming' : 'Enemy paratroopers', strike ? 'Get everything out from under it' : 'They are landing next to us');
  }

  /** An ally's base is in trouble: say so, but less often than for our own. */
  allyAlarm(t) { const { world } = this; if (world.time - (this.lastAllyAlert ?? -99) < 25) return; this.lastAllyAlert = world.time; this.alertAt = { x: t.x, z: t.z }; this.minimap.ping(t.x, t.z, '#7fc8ff'); this.hud.alert(); this.hud.toast(`${t.player.name} is under attack`, true); }

  /* ---- actions shared by buttons and keys ---- */
  setSpeed(d) { if (this.match.online) return; let i = SPEEDS.indexOf(this.speed); i = d === 0 ? (i + 1) % SPEEDS.length : clamp(i + d, 0, SPEEDS.length - 1); this.speed = SPEEDS[i]; document.getElementById('t-speed').textContent = `${this.speed}×`; }
  togglePause() { if (this.match.online) { this.hud.toast('Online battles cannot be paused'); return; } this.paused = !this.paused; this.hud.pause(this.paused); }
  toggleMute() { this.sound.setMuted(!this.sound.muted); document.getElementById('t-mute').innerHTML = icon(this.sound.muted ? 'mute' : 'sound'); }
  goHome() { const b = this.world.buildings.find((x) => x.owner === this.me && x.type === 'hq') ?? this.world.buildings.find((x) => x.owner === this.me); if (b) { this.view.rig.glide(b.x, b.z); this.selection.set([b]); } }
  goAlert() { if (this.alertAt) this.view.rig.glide(this.alertAt.x, this.alertAt.z); else this.goHome(); }
  nextIdle() { const l = this.world.units.filter((u) => u.owner === this.me && u.def.worker && u.idle); if (!l.length) { this.hud.toast(this.player.race.inOwnWords('Every Dozer is busy')); return; } this.idleAt = ((this.idleAt ?? -1) + 1) % l.length; const u = l[this.idleAt]; this.selection.set([u]); this.view.rig.glide(u.x, u.z); }
  selectArmy() { const l = this.world.units.filter((u) => u.owner === this.me && u.weapon); if (l.length) { this.selection.set(l); this.sound.ui('select'); } else this.hud.toast(`No tanks yet. Build a ${this.player.race.building('factory').name}.`); }
  /** Every finished building that makes fighting units, oldest age first so the buttons keep their order. */
  selectMilitary() {
    const l = this.world.buildings.filter((b) => b.owner === this.me && trainsArmy(b)).sort((a, b) => a.def.age - b.def.age);
    if (l.length) { this.selection.set(l); this.sound.ui('select'); } else this.hud.toast(`No military buildings yet. Build a ${this.player.race.building('factory').name}.`);
  }

  confirmScrap(...list) {
    if (!list.length) return { ok: true }; const live = list.filter((e) => e.kind === 'building' && !e.complete); if (live.length === list.length) { for (const e of list) this.commands.scrap(e); return { ok: true }; }
    this.dialog(`<h2>Destroy ${list.length > 1 ? `${list.length} ${list.every((e) => e.kind === 'unit') ? 'tanks' : list.some((e) => e.kind === 'unit') ? 'tanks and towers' : 'buildings'}` : `this ${list[0].def.name}`}?</h2><p class="lead">There is no refund and no undo.</p>`, [['Keep', () => this.closeDialog()], ['Destroy', () => { for (const e of list) if (e.alive) this.commands.scrap(e); this.closeDialog(); }]]); return { ok: true };
  }
  dialog(html, buttons, cls) { this.modal = true; this.hud.hideTip(); openDialog(html, buttons, cls); }
  closeDialog() { if (this.over) return; this.modal = false; closeDialog(); }
  help() { this.dialog(HELP, [['Back to the war', () => this.closeDialog(), true]]); }
  graphicsMenu() { this.dialog(`<h2>Graphics</h2>${graphicsHtml(this.graphics)}`, [['Back', () => this.pauseMenu(), true]], 'menu'); wireGraphics(this.graphics); }
  pauseMenu() {
    // Small screens have no room for these two in the top bar.
    const again = (run) => () => { run(); this.pauseMenu(); }, sound = [`Sound: ${this.sound.muted ? 'off' : 'on'}`, again(() => this.toggleMute())], picture = ['Graphics', () => this.graphicsMenu()];
    const open = (head, buttons) => { this.dialog(head + volumeHtml(this.sound.volumes), buttons, 'menu'); wireVolume(this.sound, () => this.toggleMute(), () => this.pauseMenu()); };
    if (this.match.online) { open('<h2>Battle menu</h2><p class="lead">The battle goes on while this is open.</p>', [['Back to the war', () => this.closeDialog(), true], ['How to play', () => this.help()], sound, picture, ['Surrender', () => { this.closeDialog(); this.commands.surrender(); }], ...(this.match.team && !this.match.isHost ? [['Leave to a bot', () => this.onExit(false)]] : [])]); return; }
    open('<h2>War paused</h2><p class="lead">The front line will wait.</p>', [['Resume', () => this.closeDialog(), true], ['How to play', () => this.help()], sound, picture, [`Game speed: ${this.speed}×`, again(() => this.setSpeed(0))], ['Restart', () => this.onExit(true)], ['Quit to menu', () => this.onExit(false)]]);
  }
  /** winner is null when the connection, not the battle, decided. */
  finish(winner, reason) {
    this.over = true; this.hud.waiting(null); if (this.modal) { this.modal = false; closeDialog(); } if (winner === null) { this.hud.banner('Battle broken off'); this.overTimer = 1.5; this.result = [winner, reason]; return; }
    const won = winner === this.team; this.sound.ui(won ? 'win' : 'lose'); this.hud.banner(won ? 'Victory' : 'Defeat'); this.overTimer = 3.4; this.result = [winner, reason];
  }

  frame(dt) {
    const { online } = this.match, running = !this.over && (online || (!this.paused && !this.modal)); let sim = 0;
    if (running) ({ alpha: this.alpha, sim } = this.match.advance(dt * this.speed));
    if (this.over && !this.modal && (this.overTimer -= dt) < 0) this.dialog(reportHtml(this.world, this.me, ...this.result), [[online ? 'Back to the room' : 'Play again', () => this.onExit(true), true], ['Menu', () => this.onExit(false)]]);
    this.selection.prune(); this.input.update(dt); this.mark(); this.view.update(running ? this.alpha : 1, dt, this.over ? dt : sim); this.overlay.draw(this); this.hud.update(dt); this.minimap.update(dt); if (running) this.briefing?.update(dt);
  }
  /** Ground rings under the selection. */
  mark() {
    const { markers: m, buildings, units, city } = this.view, hue = (e) => (e.owner === this.me ? 0xc8f59a : e.team === this.team ? 0x7fc8ff : 0xff6a4a);
    for (const e of [...this.selection.items, ...(this.input.hovered && !this.selection.has(this.input.hovered) ? [this.input.hovered] : [])]) {
      if (e.kind === 'unit') { const s = units.view(e); m.ring(s.x, s.z, e.radius * 1.3, hue(e), e.def.fly ? s.y : undefined); } else if (e.kind === 'building') { m.square(e, buildings.views.get(e.id)?.y ?? 0, hue(e)); if (e.weapon && this.selection.has(e)) m.range(e.x, e.z, e.range + e.radius * 0.5, 0xf1e7c9); } else if (e.kind === 'house') m.square(e, city.ground(e), 0xf1e7c9); else if (e.kind === 'car') m.ring(e.x, e.z, e.radius * 2, 0xf1e7c9); else m.ring(e.x, e.z, e.size * 0.6, 0xe2ad45);
    }
    this.markRoutes();
    // What the selected towers were told to shoot, as long as it is in sight.
    for (const id of new Set(this.selection.guns.map((b) => b.weapon.forcedId))) {
      const t = id && this.world.get(id); if (!t || !this.view.sees(t)) continue;
      if (t.kind === 'building') m.square(t, buildings.views.get(t.id)?.y ?? 0, 0xff5a40); else if (t.kind === 'house') m.square(t, city.ground(t), 0xff5a40); else { const s = t.kind === 'unit' ? units.view(t) : t; m.ring(s.x, s.z, t.radius * 1.7, 0xff5a40, t.def.fly ? s.y : undefined); }
    }
    const { mode, caller, mouse } = this.input; if (mode === 'call' && mouse.inside) { const p = this.view.pickGround(...this.input.ndc(mouse.x, mouse.y)), ok = this.world.commands.checkCallIn(caller, p.x, p.z).ok; m.zone(CALLS[caller.def.call], p.x, p.z, Math.atan2(p.x - caller.x, p.z - caller.z), ok ? 0xffc04a : 0xff5a45); }
    const t = this.input.placing; if (t && BUILDINGS[t].weapon && this.view.ghost) { const p = this.view.ghost.g.position; m.range(p.x, p.z, BUILDINGS[t].weapon.range + 1, 0xf1e7c9); }
  }
  /** The way our selected units will take, through every order given with Shift. */
  markRoutes() {
    const { markers: m, units } = this.view;
    for (const { order, points, stop } of this.routes.of(this.selection.units, (u) => units.view(u))) { const color = ROUTE[order.name] ?? GO; m.route(points, color); m.stop(stop.x, stop.z, Math.max(0.4, stop.radius * 1.2), color); }
  }
  dispose() { this.match.dispose(); this.input.dispose(); this.hud.dispose(); this.view.dispose(); this.overlay.clear(); closeDialog(); document.getElementById('briefing').hidden = true; }
}
