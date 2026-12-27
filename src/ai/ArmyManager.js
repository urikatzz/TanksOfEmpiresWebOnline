import { AGES, UNITS } from '../core/config.js';
import { cos, hypot, sin } from '../core/dmath.js';

const strength = (list) => list.reduce((s, u) => s + (u.weapon ? u.def.pop * (0.4 + 0.6 * (u.hp / u.maxHp)) * (1 + u.def.age * 0.15) : 0), 0);

/** Trains tanks that answer what the enemy fields, and commits them in growing waves. */
export class ArmyManager {
  constructor(bot) {
    this.bot = bot;
    this.wave = 0; this.nextWave = bot.level.firstWave;
    this.state = 'muster'; this.squad = []; this.goal = null;
    this.underAttack = this.outgunned = false; this.scoutLeg = 0;
    this.memory = { light: 0, medium: 0, heavy: 0, air: 0 }; // fading impression of the enemy's tanks
  }

  think() {
    this.remember();
    this.train();
    this.squad = this.squad.filter((u) => u.alive);
    this.scout();
    if (this.defend()) return;
    if (this.state === 'attack') this.press(); else this.muster();
  }

  remember() {
    for (const k in this.memory) this.memory[k] *= 0.985;
    for (const u of this.bot.seen) if (u.weapon) this.memory[u.def.armor] = Math.min(30, this.memory[u.def.armor] + 0.12 * u.def.pop);
  }

  train() {
    const { bot } = this, { me, world, planner } = bot;
    const next = AGES[me.age + 1], enough = strength(bot.tanks) > 6 + me.age * 5;
    const saving = planner.savingForAge && enough && !this.underAttack;
    // Without Dozers there is no next tank: the first steel goes to them.
    if (bot.hq && bot.dozers.length < 4 && me.res.steel < 130) return;
    for (const b of bot.done) {
      if (!b.def.trains || b.type === 'hq' || b.queue.length >= 2) continue;
      const pick = this.choose(b.def.trains.filter((t) => UNITS[t].age <= me.age));
      if (!pick) continue;
      const c = UNITS[pick].cost;
      if (saving && (me.res.steel - c.steel < next.cost.steel || me.res.oil - c.oil < next.cost.oil)) continue;
      world.commands.train(b, pick);
      if (!b.rally) { const r = this.rallyPoint(); world.commands.setRally(b, r.x, r.z); }
    }
  }

  /** Weighted choice: base taste per tank, shifted towards counters for what we have seen. */
  choose(types) {
    const { bot } = this, m = this.memory, have = (t) => bot.tanks.filter((u) => u.type === t).length;
    const total = m.light + m.medium + m.heavy + m.air + 4;
    const weight = {
      scout: 0.7 + (m.light / total) * 1.2 + (m.air / total) * 5, battle: 1.7 + (m.light / total),
      flame: 0.8 + (m.light / total) * 1.5, hunter: 0.8 + (m.heavy / total) * 4 + (m.medium / total) * 1.2,
      // Next to useless on the ground: only trained once aircraft have been seen, and a few are enough.
      flaktank: (have('flaktank') < 3 ? 6 : 0.2) * (m.air / total), flakbike: (have('flakbike') < 3 ? 6 : 0.2) * (m.air / total),
      heavy: 1.6 + (m.medium / total) * 1.5, artillery: have('artillery') < 4 ? 1 : 0.05,
      tesla: 1.4 + (m.light + m.medium) / total + (m.air / total) * 3, titan: have('titan') < 4 ? 1.7 : 0.4,
      hornet: have('hornet') < 8 ? 0.8 + m.light / total : 0.1, skybreaker: have('skybreaker') < 5 ? 1.4 : 0.1,
      dirtbike: have('dirtbike') < 7 ? 1.1 + (m.light / total) : 0.25, sidecar: 1.8 + (m.light / total) * 0.6 + (m.air / total) * 5,
      torch: 0.9 + (m.light / total) * 1.5, trike: 0.9 + (m.heavy / total) * 4 + (m.medium / total) * 1.2,
      quad: have('quad') < 6 ? 1.2 : 0.05, warrig: 1,
    };
    // Steel piling up with the oil tank empty: field what the oil allows.
    if (bot.me.res.oil < 90 && bot.me.res.steel > 280) for (const t of types) weight[t] *= 40 / (UNITS[t].cost.oil + 8);
    let sum = 0;
    for (const t of types) sum += weight[t];
    let r = bot.rng.next() * sum;
    for (const t of types) if ((r -= weight[t]) <= 0) return t;
    return types[0];
  }

  rallyPoint() {
    const { home, enemyHome, world } = this.bot, d = hypot(enemyHome.x - home.x, enemyHome.z - home.z);
    const x = home.x + ((enemyHome.x - home.x) / d) * 14, z = home.z + ((enemyHome.z - home.z) / d) * 14;
    return world.nav.nearestFree(x, z, 20) ?? home;
  }

  /** The first Scout tours the map so the bot learns where ore, oil and the enemy are. */
  scout() {
    const { bot } = this, w = bot.world;
    if (!this.scoutUnit?.alive) { if (this.scoutUnit) { this.scoutUnit = bot.tanks.find((u) => u.type === bot.me.race.scout && w.time - (this.lostScout ?? -99) > 60) ?? this.scoutUnit; if (!this.scoutUnit.alive) { this.lostScout ??= w.time; return; } this.lostScout = null; } else this.scoutUnit = bot.tanks.find((u) => u.type === bot.me.race.scout); }
    const s = this.scoutUnit;
    if (!s?.alive || this.squad.includes(s)) return;
    const threat = bot.seen.find((e) => e.weapon && hypot(e.x - s.x, e.z - s.z) < 7);
    if (threat && s.order?.name !== 'move') { w.commands.move([s], bot.home.x, bot.home.z); return; }
    if (!s.idle) return;
    const S = w.map.size, ring = this.scoutLeg < 7 ? 15 : 34, a = this.scoutLeg++ * 0.95 + 1;
    const cx = this.scoutLeg < 16 ? bot.home.x : S / 2, cz = this.scoutLeg < 16 ? bot.home.z : S / 2;
    const p = w.nav.nearestFree(Math.min(S - 4, Math.max(4, cx + cos(a) * ring)), Math.min(S - 4, Math.max(4, cz + sin(a) * ring)), 10);
    if (p) w.commands.move([s], p.x, p.z);
  }

  /** Raiders near these buildings that somebody here can shoot at. The rest is left to towers: chasing them would only pin the army down. */
  raiders(buildings, margin) {
    const { bot } = this;
    return bot.seen.filter((e) => e.weapon && buildings.some((b) => hypot(b.x - e.x, b.z - e.z) < b.radius + margin) && bot.tanks.some((u) => u.weapon?.canHit(e)));
  }

  /** Anything hostile near our buildings brings everybody home who can do something about it. */
  defend() {
    const { bot } = this, w = bot.world;
    const threats = this.raiders(bot.buildings, 11), useful = (u) => u.weapon && threats.some((e) => u.weapon.canHit(e));
    this.underAttack = threats.length > 0; this.outgunned = strength(threats) > strength(bot.tanks);
    if (!threats.length) return this.helpAlly();
    const big = strength(threats), t = threats[0];
    // A lone raider does not recall an army that is already fighting far away.
    const pool = this.state === 'attack' && big < strength(this.squad) * 0.6 ? bot.tanks.filter((u) => !this.squad.includes(u)) : bot.tanks;
    const free = pool.filter((u) => useful(u) && (!u.order || u.order.name === 'move' || u.idle));
    if (free.length) w.commands.attackMove(free, t.x, t.z);
    if (pool === bot.tanks && this.state === 'attack') { this.state = 'muster'; w.commands.attackMove(bot.tanks, t.x, t.z); this.squad = []; }
    return this.state !== 'attack';
  }

  /** With nothing better to do, the army drives over when a teammate's base is in real trouble. */
  helpAlly() {
    const { bot } = this, w = bot.world;
    if (!bot.allies.length || this.state === 'attack') return false;
    const bases = w.buildings.filter((b) => b.team === bot.team && b.owner !== bot.id), raiders = this.raiders(bases, 9);
    if (strength(raiders) < 7) return false;
    const free = bot.tanks.filter((u) => u.weapon && raiders.some((e) => u.weapon.canHit(e)) && u !== this.scoutUnit && (u.idle || u.order?.name === 'move'));
    if (free.length) w.commands.attackMove(free, raiders[0].x, raiders[0].z);
    return true;
  }

  /** An ally is storming the enemy right now, and we have enough to make a difference. */
  canJoin(ready, need) {
    const { bot } = this, { enemyHome } = bot; if (!bot.allies.length || bot.level.probes || strength(ready) < Math.min(need, 40) * 0.5) return false;
    return strength(bot.world.units.filter((u) => u.team === bot.team && u.owner !== bot.id && u.weapon && hypot(u.x - enemyHome.x, u.z - enemyHome.z) < 34)) > 10 + bot.me.age * 3;
  }

  muster() {
    const { bot } = this, w = bot.world, r = this.rallyPoint();
    const ready = bot.tanks.filter((u) => u.weapon && u !== this.scoutUnit);
    const stray = ready.filter((u) => u.idle && hypot(u.x - r.x, u.z - r.z) > 11);
    if (stray.length) w.commands.attackMove(stray, r.x, r.z);
    const need = bot.level.waveSize + this.wave * bot.level.waveGrowth;
    const maxed = bot.me.pop > w.popLimit * 0.83 || (bot.me.pop >= bot.me.popCap - 2 && bot.me.popCap >= w.popLimit - 10);
    const wonder = bot.targets.find((b) => b.type === 'wonder') ?? w.buildings.find((b) => b.team !== bot.team && b.type === 'wonder' && b.complete);
    if (!(w.time > this.nextWave && strength(ready) >= Math.min(need, w.popLimit * 0.58)) && !maxed && !(wonder && ready.length > 3) && !this.canJoin(ready, need)) return;
    this.squad = bot.level.probes ? this.raid(ready, need * 1.3) : ready; this.wave++; this.state = 'attack'; this.goal = null;
    this.startStrength = strength(this.squad);
    this.nextWave = w.time + Math.max(55, 110 - this.wave * 6);
    this.stage = bot.level.staging ? this.stagingPoint() : null;
    if (this.stage) w.commands.attackMove(this.squad, this.stage.x, this.stage.z); else this.press();
  }

  /** Part of the army, up to a given strength. Gentler bots leave the rest at home. */
  raid(ready, limit) { const out = []; for (const u of ready) { if (strength(out) >= limit) break; out.push(u); } return out; }

  /** A spot short of the enemy base where fast tanks wait for slow ones. */
  stagingPoint() {
    const { home, enemyHome, world } = this.bot, dx = home.x - enemyHome.x, dz = home.z - enemyHome.z, d = hypot(dx, dz);
    const p = world.nav.nearestFree(enemyHome.x + (dx / d) * 31, enemyHome.z + (dz / d) * 31, 12);
    return p && { ...p, until: world.time + 48 };
  }

  /** True while the squad is still forming up. */
  gathering() {
    if (!this.stage) return false;
    const near = this.squad.filter((u) => hypot(u.x - this.stage.x, u.z - this.stage.z) < 9).length;
    if (near < this.squad.length * 0.8 && this.bot.world.time < this.stage.until) return true;
    this.stage = null; this.goal = null;
    return false;
  }

  /** Drives the squad from target to target; breaks off when it is clearly losing. */
  press() {
    const { bot } = this, w = bot.world;
    const now = strength(this.squad);
    const foes = strength(bot.seen.filter((e) => this.squad.some((u) => hypot(u.x - e.x, u.z - e.z) < 12)));
    if (!this.squad.length || (now < this.startStrength * 0.35 && foes > now * 0.8)) {
      this.state = 'muster';
      const r = this.rallyPoint();
      if (this.squad.length) w.commands.move(this.squad, r.x, r.z);
      this.squad = [];
      return;
    }
    if (this.gathering()) return;
    // Reinforcements join once there are enough of them to travel safely.
    const spare = bot.tanks.filter((u) => u.weapon && u !== this.scoutUnit && !this.squad.includes(u));
    if (!bot.level.probes && strength(spare) > 6 + bot.me.age * 2) { this.squad.push(...spare); this.goal = null; }

    const goalAlive = this.goal && (this.goal.id ? w.get(this.goal.id) : true);
    const waiting = this.squad.filter((u) => u.idle);
    if (goalAlive && waiting.length < this.squad.length * 0.5) return;
    const c = { x: this.squad.reduce((s, u) => s + u.x, 0) / this.squad.length, z: this.squad.reduce((s, u) => s + u.z, 0) / this.squad.length };
    const spread = this.squad.reduce((s, u) => s + hypot(u.x - c.x, u.z - c.z), 0) / this.squad.length;
    if (goalAlive && spread > 14 && !this.regrouped) { this.regrouped = true; w.commands.attackMove(this.squad, c.x, c.z); return; }
    this.regrouped = false;
    this.goal = this.pickTarget(c);
    const p = w.nav.nearestFree(this.goal.x, this.goal.z, 12) ?? this.goal;
    w.commands.attackMove(this.squad, p.x, p.z);
    if (this.goal.id && waiting.length && hypot(c.x - this.goal.x, c.z - this.goal.z) < 14) w.commands.attack(this.squad, w.get(this.goal.id));
  }

  pickTarget(c) {
    const { bot } = this, value = { wonder: -60, hq: -4, derrick: -5, yard: -3, tower: 4, arctower: 5 };
    let best = null, bs = Infinity;
    for (const b of bot.targets) {
      const s = hypot(b.x - c.x, b.z - c.z) + (value[b.type] ?? 0) + bot.rng.next() * 6;
      if (s < bs) { bs = s; best = b; }
    }
    if (best) return { id: best.id, x: best.x, z: best.z };
    return { id: 0, x: bot.enemyHome.x, z: bot.enemyHome.z };
  }
}
