import { AGES, BUILDINGS } from '../core/config.js';
import { clamp } from '../core/math.js';
import { BattleView } from '../render/BattleView.js';
import { Briefing } from '../ui/Briefing.js';
import { closeDialog, HELP, openDialog, reportHtml } from '../ui/dialogs.js';
import { Hud } from '../ui/Hud.js';
import { icon } from '../ui/icons.js';
import { Minimap } from '../ui/Minimap.js';
import { Input } from './Input.js';
import { Selection } from './Selection.js';

const SPEEDS = [1, 1.5, 2, 3];

/** One match on screen: the view, the HUD, input and sound around a BotMatch or an OnlineMatch. */
export class Game {
  constructor({ stage, overlay, sound, portraits, canvas, onExit }, match) {
    Object.assign(this, { stage, overlay, sound, portraits, onExit, match, me: match.me, world: match.world, commands: match.commands }); const { me } = this;
    this.player = this.world.players[me];
    this.view = new BattleView(stage, this.world, me); this.selection = new Selection(this.world, me);
    this.speed = 1; this.paused = false; this.modal = false; this.alpha = 1; this.alertAt = null; this.lastAlert = -99; this.over = false;
    this.input = new Input(this, canvas); this.hud = new Hud(this); this.minimap = new Minimap(document.getElementById('minimap'), this); this.briefing = new Briefing(this);
    sound.ear = (x, z) => { const r = this.view.rig, dx = x - r.x, dz = z - r.z; return { gain: clamp(1.15 - Math.hypot(dx, dz) / (r.d * 1.1), 0, 1) * clamp(1.25 - r.d / 90, 0.5, 1), pan: ((dx - dz) * 0.707) / (r.d * 0.8) }; };
    this.listen(this.world.events); sound.attach(this.world.events, me, this.view);
    const b = this.world.map.bases[me]; const tall = Math.max(1, 1.05 / stage.camera.aspect); // portrait screens start further out
    this.view.rig.jump(b.x, b.z, 44 * tall); this.view.rig.gd = 27 * tall; this.hud.banner(this.world.map.def.name, match.intro);
    if (match.online) { match.onWait = (on) => this.hud.waiting(on ? `Waiting for ${match.foe}…` : null); match.onRefused = (r) => this.hud.refuse(r); match.onEnd = (why) => { if (!this.over) this.finish(why === 'left' ? me : null, why); }; }
  }

  listen(ev) {
    const { hud, sound, me } = this, mine = (e) => e.owner === me;
    ev.on('trained', ({ unit: u }) => { if (mine(u)) sound.ui('ready'); });
    ev.on('built', ({ building: b }) => { if (mine(b)) { sound.ui('built'); hud.toast(`${b.def.name} ready`); hud.refresh(); } if (b.type === 'wonder') { this.minimap.ping(b.x, b.z); hud.banner(mine(b) ? 'The Colossus stands' : 'Enemy Colossus built', mine(b) ? 'Hold it for four minutes' : 'Destroy it within four minutes or lose'); sound.ui('alarm'); this.alertAt = { x: b.x, z: b.z }; } });
    ev.on('placed', ({ building: b }) => { if (b.type === 'wonder' && !mine(b)) hud.banner('The enemy is raising a Colossus', 'Stop it before it is finished'); });
    ev.on('researched', ({ player, name }) => { if (player.id === me) { sound.ui('tech'); hud.toast(`${name} researched`); hud.refresh(); } });
    ev.on('aged', ({ player, age, name }) => { if (player.id === me) { sound.ui('age'); hud.banner(name, `Unlocked: ${AGES[age].unlocks}`); hud.refresh(); } else hud.toast(`The enemy has reached the ${name}`, true); });
    ev.on('damaged', ({ target: t, attacker }) => { if (mine(t) && attacker && attacker.owner !== me) this.alarm(t); });
    ev.on('destroyed', ({ entity: e }) => { if (mine(e) && e.kind === 'building') { hud.toast(`${e.def.name} lost`, true); this.view.hurt = 1; } });
    ev.on('gameOver', ({ winner, reason }) => this.finish(winner, reason));
  }
  alarm(t) {
    const { world } = this; if (world.time - this.lastAlert < 14) return; const r = this.view.rig, near = Math.hypot(t.x - r.x, t.z - r.z) < r.d * 0.42; this.alertAt = { x: t.x, z: t.z }; if (near && t.kind === 'unit') return;
    this.lastAlert = world.time; this.minimap.ping(t.x, t.z); this.hud.toast(t.kind === 'building' ? 'Our base is under attack' : t.def.worker ? 'Dozers under attack' : 'Our tanks are under attack', true); this.sound.ui('alarm');
  }

  /* ---- actions shared by buttons and keys ---- */
  setSpeed(d) { if (this.match.online) return; let i = SPEEDS.indexOf(this.speed); i = d === 0 ? (i + 1) % SPEEDS.length : clamp(i + d, 0, SPEEDS.length - 1); this.speed = SPEEDS[i]; document.getElementById('t-speed').textContent = `${this.speed}×`; }
  togglePause() { if (this.match.online) { this.hud.toast('Online battles cannot be paused'); return; } this.paused = !this.paused; if (this.paused) this.hud.banner('Paused', 'Press P to carry on. You can still give orders.'); else document.getElementById('banner').className = ''; }
  toggleMute() { this.sound.setMuted(!this.sound.muted); document.getElementById('t-mute').innerHTML = icon(this.sound.muted ? 'mute' : 'sound'); }
  goHome() { const b = this.world.buildings.find((x) => x.owner === this.me && x.type === 'hq') ?? this.world.buildings.find((x) => x.owner === this.me); if (b) { this.view.rig.glide(b.x, b.z); this.selection.set([b]); } }
  goAlert() { if (this.alertAt) this.view.rig.glide(this.alertAt.x, this.alertAt.z); else this.goHome(); }
  nextIdle() { const l = this.world.units.filter((u) => u.owner === this.me && u.def.worker && u.idle); if (!l.length) { this.hud.toast('Every Dozer is busy'); return; } this.idleAt = ((this.idleAt ?? -1) + 1) % l.length; const u = l[this.idleAt]; this.selection.set([u]); this.view.rig.glide(u.x, u.z); }
  selectArmy() { const l = this.world.units.filter((u) => u.owner === this.me && u.weapon); if (l.length) { this.selection.set(l); this.sound.ui('select'); } else this.hud.toast('No tanks yet. Build a Tank Factory.'); }

  confirmScrap(...list) {
    if (!list.length) return { ok: true }; const live = list.filter((e) => e.kind === 'building' && !e.complete); if (live.length === list.length) { for (const e of list) this.commands.scrap(e); return { ok: true }; }
    this.dialog(`<h2>Destroy ${list.length > 1 ? `${list.length} tanks` : `this ${list[0].def.name}`}?</h2><p class="lead">There is no refund and no undo.</p>`, [['Keep', () => this.closeDialog()], ['Destroy', () => { for (const e of list) if (e.alive) this.commands.scrap(e); this.closeDialog(); }]]); return { ok: true };
  }
  dialog(html, buttons) { this.modal = true; this.hud.hideTip(); openDialog(html, buttons); }
  closeDialog() { if (this.over) return; this.modal = false; closeDialog(); }
  help() { this.dialog(HELP, [['Back to the war', () => this.closeDialog(), true]]); }
  pauseMenu() {
    if (this.match.online) { this.dialog('<h2>Battle menu</h2><p class="lead">The battle goes on while this is open.</p>', [['Back to the war', () => this.closeDialog(), true], ['How to play', () => this.help()], ['Surrender', () => { this.closeDialog(); this.commands.surrender(); }]]); return; }
    this.dialog('<h2>War paused</h2><p class="lead">The front line will wait.</p>', [['Resume', () => this.closeDialog(), true], ['How to play', () => this.help()], ['Restart', () => this.onExit(true)], ['Quit to menu', () => this.onExit(false)]]);
  }
  /** winner is null when the connection, not the battle, decided. */
  finish(winner, reason) {
    this.over = true; this.hud.waiting(null); if (this.modal) { this.modal = false; closeDialog(); } if (winner === null) { this.hud.banner('Battle broken off'); this.overTimer = 1.5; this.result = [winner, reason]; return; }
    const won = winner === this.me; this.sound.ui(won ? 'win' : 'lose'); this.hud.banner(won ? 'Victory' : 'Defeat'); this.overTimer = 3.4; this.result = [winner, reason];
  }

  frame(dt) {
    const { online } = this.match, running = !this.over && (online || (!this.paused && !this.modal)); let sim = 0;
    if (running) ({ alpha: this.alpha, sim } = this.match.advance(dt * this.speed));
    if (this.over && !this.modal && (this.overTimer -= dt) < 0) this.dialog(reportHtml(this.world, this.me, ...this.result), [[online ? 'Back to the room' : 'Play again', () => this.onExit(true), true], ['Menu', () => this.onExit(false)]]);
    this.selection.prune(); this.input.update(dt); this.mark(); this.view.update(running ? this.alpha : 1, dt, this.over ? dt : sim); this.overlay.draw(this); this.hud.update(dt); this.minimap.update(dt); if (running) this.briefing.update(dt);
  }
  /** Ground rings under the selection. */
  mark() {
    const { markers: m, buildings, units } = this.view, hue = (e) => (e.owner === this.me ? 0xc8f59a : 0xff6a4a);
    for (const e of [...this.selection.items, ...(this.input.hovered && !this.selection.has(this.input.hovered) ? [this.input.hovered] : [])]) {
      if (e.kind === 'unit') { const s = units.view(e); m.ring(s.x, s.z, e.radius * 1.3, hue(e)); } else if (e.kind === 'building') { m.square(e, buildings.views.get(e.id)?.y ?? 0, hue(e)); if (e.weapon && this.selection.has(e)) m.range(e.x, e.z, e.range + e.radius * 0.5, 0xf1e7c9); } else m.ring(e.x, e.z, e.size * 0.6, 0xe2ad45);
    }
    const t = this.input.placing; if (t && BUILDINGS[t].weapon && this.view.ghost) { const p = this.view.ghost.g.position; m.range(p.x, p.z, BUILDINGS[t].weapon.range + 1, 0xf1e7c9); }
  }
  dispose() { this.match.dispose(); this.input.dispose(); this.hud.dispose(); this.view.dispose(); this.overlay.clear(); closeDialog(); document.getElementById('briefing').hidden = true; }
}
