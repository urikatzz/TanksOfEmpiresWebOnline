import { AGES, BUILDINGS, TECHS } from '../core/config.js';
import { Rules } from '../core/systems/EconomySystem.js';
import { cos, hypot, sin } from '../core/dmath.js';

/** What each race researches, in this order. */
const TECH_ORDER = {
  legion: ['claws1', 'drills', 'shells1', 'hoppers', 'plating1', 'claws2', 'crews', 'shells2', 'engines', 'plating2', 'optics', 'claws3', 'shells3', 'plating3'],
  reapers: ['claws1', 'drills', 'throttle1', 'hoppers', 'riders1', 'claws2', 'strip1', 'trophies', 'nitro', 'throttle2', 'barbs', 'riders2', 'napalm', 'claws3', 'racks', 'strip2', 'throttle3', 'cages', 'workshop'],
};

/** Decides what to construct, where, when to age up and what to research. */
export class BasePlanner {
  constructor(bot) { this.bot = bot; this.savingForAge = false; this.failedUntil = {}; const { race } = bot.me; this.caller = race.buildMenu.find((t) => race.building(t).call); }

  think() {
    const { bot } = this;
    if (!bot.dozers.length) return;
    this.assist();
    this.age();
    const type = this.nextBuilding();
    if (type) this.tryBuild(type);
    if (bot.level.techs) this.research();
  }

  /** Sites whose builder died get a new one; damaged buildings get a mechanic. */
  assist() {
    const { bot } = this, busy = new Set(bot.dozers.filter((d) => d.order?.name === 'service').map((d) => d.order.id));
    for (const b of bot.buildings) {
      if (busy.has(b.id)) continue;
      const calm = bot.world.time - b.lastHit > 5;
      if ((!b.complete && calm) || (b.complete && calm && b.hp < b.maxHp * 0.7)) { const d = this.builder(b.x, b.z); if (d) bot.world.commands.service([d], b); return; }
    }
  }

  age() {
    const { bot } = this, { me, world, level } = bot, next = AGES[me.age + 1];
    this.savingForAge = false;
    if (!next || me.researching.has('age') || !bot.hq) return;
    if (!world.buildings.some((b) => b.owner === bot.id && b.type === next.requires && b.complete)) return;
    const ready = bot.dozers.length >= level.dozers[me.age] * 0.75 && world.time > [0, 110, 330, 620][me.age] * level.ageDelay;
    if (!ready) return;
    this.savingForAge = true;
    if (!bot.army.underAttack && me.canAfford(next.cost) && bot.hq.queue.length < 8) {
      // Let the age jump the Dozer queue so it starts right away.
      for (let i = bot.hq.queue.length - 1; i >= 0; i--) if (bot.hq.queue[i].type === 'unit') world.commands.cancel(bot.hq, i);
      world.commands.advanceAge(bot.hq);
    }
  }

  nextBuilding() {
    const { bot } = this, { me, world: w, level } = bot, c = (t) => bot.count(t);
    const pendingPop = bot.buildings.filter((b) => !b.complete).reduce((n, b) => n + (b.def.pop ?? 0), 0);
    const plan = [];
    if (!bot.hq) return 'hq';
    if (me.popCap + pendingPop < w.popLimit && me.popCap + pendingPop - me.pop < 4 + me.age * 2 + c('factory') * 2) plan.push('depot');
    if (w.time > 25) plan.push(this.wantYard() ? 'yard' : null);
    if (bot.dozers.length >= 8 && !c('factory')) plan.push('factory');
    if (bot.dozers.length >= 9) if (c('derrick') < level.wells[me.age]) plan.push('derrick');
    if (me.age >= 2) {
      if (!c('heavyworks')) plan.push('heavyworks');
      if (!c('armory')) plan.push('armory');
      if (c('tower') < me.age - 1) plan.push('tower');
    }
    if (c('flak') < this.wantFlak()) plan.push('flak');
    if (me.age >= 3 && c('arctower') < me.age - 2) plan.push('arctower');
    if (me.age >= 3 && level.airfields && !c('airfield')) plan.push('airfield');
    if (me.age >= 4 && !c('lab')) plan.push('lab');
    if (level.airfields && !c(this.caller)) plan.push(this.caller);
    const rich = me.res.timber > 350 && me.res.steel > 380;
    if (rich && !this.savingForAge) {
      if (c('factory') < level.factories) plan.push('factory');
      if (me.age >= 2 && c('heavyworks') < level.factories) plan.push('heavyworks');
      if (me.age >= 2 && c('airfield') < level.airfields) plan.push('airfield');
      if (me.age >= 4 && c('lab') < 2) plan.push('lab');
      if (me.age >= 2 && c('tower') < 4) plan.push('tower');
    }
    if (me.age >= 4 && !c('wonder') && me.canAfford(BUILDINGS.wonder.cost)) plan.push('wonder');
    for (const type of plan) {
      if (!type || (this.failedUntil[type] ?? 0) > w.time || Rules.building(me, type)) continue;
      const urgent = type === 'depot' || type === 'yard';
      const next = AGES[me.age + 1];
      // While saving for an age, only essentials may dip into the pot.
      if (this.savingForAge && !urgent && next && me.res.timber - BUILDINGS[type].cost.timber < next.cost.timber * 0.5) continue;
      return type;
    }
    return null;
  }

  /** None until the first enemy aircraft is seen or the first planes have come for us, then more the more there are. */
  wantFlak() { return Math.min(4, Math.max(Math.ceil(this.bot.army.memory.air / 5), Math.min(3, this.bot.support.raids.size))); }

  /** A new yard is worth it once Dozers are hauling from far away. */
  wantYard() {
    const { bot } = this;
    if (bot.count('yard') > bot.count('yard', true)) return false;
    // Convenience has a limit, but running out of ore must never leave the army without steel.
    if (bot.count('yard') > 3 + bot.me.age) return bot.count('yard') < 14 && this.expand();
    this.yardAt = null;
    for (const type of ['tree', 'ore']) {
      const crew = bot.dozers.filter((d) => d.order?.name === 'gather' && d.order.type === type);
      if (crew.length < 2) continue;
      const far = crew.filter((d) => bot.done.filter((b) => b.def.dropoff).every((b) => hypot(b.x - d.order.x, b.z - d.order.z) - b.radius > 5));
      if (far.length < Math.max(2, crew.length * 0.4)) continue;
      const mid = far[Math.floor(bot.rng.next() * far.length)].order;
      this.yardAt = { x: mid.x, z: mid.z };
      return true;
    }
    return this.expand();
  }

  /** When the ore near home runs dry, claim the nearest deposit that is still ours to take. */
  expand() {
    const { bot } = this, w = bot.world, drops = bot.done.filter((b) => b.def.dropoff);
    const near = w.nodes.filter((n) => n.type === 'ore' && !n.spent && drops.some((b) => hypot(b.x - n.x, b.z - n.z) < 13)).length;
    if (near > 3) return false;
    const far = (n) => hypot(n.x - bot.home.x, n.z - bot.home.z) + Math.max(0, 40 - hypot(n.x - bot.enemyHome.x, n.z - bot.enemyHome.z)) * 2;
    const free = w.nodes.filter((n) => n.type === 'ore' && !n.spent && bot.ours(n) && w.vision.isExplored(bot.id, n.x, n.z) && !drops.some((b) => hypot(b.x - n.x, b.z - n.z) < 13) && !bot.seen.some((e) => e.weapon && hypot(e.x - n.x, e.z - n.z) < 12));
    if (!free.length) return false;
    const best = free.reduce((a, b) => (far(a) < far(b) ? a : b));
    this.yardAt = { x: best.x, z: best.z };
    return true;
  }

  tryBuild(type) {
    const { bot } = this, { world: w, me } = bot;
    if (!me.canAfford(BUILDINGS[type].cost)) return;
    const spot = type === 'derrick' ? this.seep() : this.findSpot(type);
    if (!spot) { this.failedUntil[type] = w.time + 25; return; }
    const d = this.builder(spot.cx, spot.cz);
    if (!d) return;
    const crew = [d];
    if (BUILDINGS[type].time > 24) { const e = this.builder(spot.cx, spot.cz, d); if (e && bot.dozers.length > 9) crew.push(e); }
    if (!w.commands.build(crew, type, spot.cx, spot.cz).ok) this.failedUntil[type] = w.time + 8;
  }

  builder(x, z, except = null) {
    let best = null, bd = Infinity;
    for (const d of this.bot.dozers) {
      if (d === except || d.order?.name === 'service') continue;
      const s = hypot(d.x - x, d.z - z) + d.cargo.amount * 0.4;
      if (s < bd) { bd = s; best = d; }
    }
    return best;
  }

  seep() {
    const { bot } = this, w = bot.world;
    const free = w.nodes.filter((n) => n.type === 'vent' && !n.derrick && bot.ours(n) && w.vision.isExplored(bot.id, n.x, n.z)
      && hypot(n.x - bot.home.x, n.z - bot.home.z) < hypot(n.x - bot.enemyHome.x, n.z - bot.enemyHome.z)
      && !bot.seen.some((e) => e.weapon && hypot(e.x - n.x, e.z - n.z) < 10));
    free.sort((a, b) => hypot(a.x - bot.home.x, a.z - bot.home.z) - hypot(b.x - bot.home.x, b.z - bot.home.z));
    return free[0] ?? null;
  }

  /** Spirals out from a sensible anchor until a footprint with driving lanes around it fits. */
  findSpot(type) {
    const { bot } = this, size = BUILDINGS[type].size, c = bot.home, e = bot.enemyHome;
    const dx = e.x - c.x, dz = e.z - c.z, d = hypot(dx, dz);
    let ax = c.x, az = c.z, min = 6;
    if (type === 'yard') { if (!this.yardAt) return null; ax = this.yardAt.x; az = this.yardAt.z; min = 1; }
    else if (type === 'tower' || type === 'arctower') { const a = (bot.rng.next() - 0.5) * 1.6, k = 13; ax += (dx / d * cos(a) - dz / d * sin(a)) * k; az += (dz / d * cos(a) + dx / d * sin(a)) * k; min = 0; }
    else if (type === 'flak') { const a = bot.rng.next() * 6.28; ax += cos(a) * 7; az += sin(a) * 7; min = 0; } // aircraft come from any side
    else if (type === 'factory' || type === 'heavyworks' || type === 'airfield' || type === 'lab') { ax += (dx / d) * 7; az += (dz / d) * 7; min = 3; }
    else { ax -= (dx / d) * 5; az -= (dz / d) * 5; min = 3; }
    const lane = type === 'yard' ? 0 : 1;
    for (let r = min; r < 24; r += 1) {
      const n = Math.max(8, Math.floor(r * 5)), off = bot.rng.next() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * Math.PI * 2, cx = Math.round(ax + cos(a) * r - size / 2), cz = Math.round(az + sin(a) * r - size / 2);
        if (bot.world.commands.placementError(type, bot.id, cx, cz)) continue;
        if (this.laneClear(cx - lane, cz - lane, size + lane * 2)) return { cx, cz };
      }
    }
    return null;
  }

  laneClear(cx, cz, n) {
    const { nav } = this.bot.world;
    for (let i = 0; i < n; i++) if (!nav.free(cx + i, cz) || !nav.free(cx + i, cz + n - 1) || !nav.free(cx, cz + i) || !nav.free(cx + n - 1, cz + i)) return false;
    return true;
  }

  research() {
    const { bot } = this, { me, world } = bot;
    if (this.savingForAge && me.age < 3) return;
    for (const id of TECH_ORDER[me.race.id]) {
      if (Rules.tech(me, id)) continue;
      const at = bot.done.find((b) => b.def.techs?.includes(id) && b.queue.length === 0);
      if (!at) continue;
      const c = TECHS[id].cost;
      if (me.res.timber > c.timber * 1.3 && me.res.steel > c.steel * 1.3 + 60 && me.res.oil > c.oil * 1.2) world.commands.research(at, id);
      return;
    }
  }
}
