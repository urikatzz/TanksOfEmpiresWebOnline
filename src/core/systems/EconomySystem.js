import { AGES, BUILDINGS, TECHS, UNITS, WONDER_SECONDS } from '../config.js';
import { edgeDistance } from '../Entities.js';
import { atan2, cos, hypot, sin } from '../dmath.js';

const MEND_EVERY = 0.5;

/** Resources and their regrowth, construction, production queues, research and passive repair. */
export class EconomySystem {
  constructor(world) { this.world = world; this.mendIn = MEND_EVERY; }

  update(dt) {
    const w = this.world;
    for (const p of w.players) { p.pop = w.calls.airborne(p); p.popCap = 0; }
    for (const u of w.units) u.player.pop += u.def.pop;
    for (const b of w.buildings) {
      b.helpers = 0;
      if (!b.complete) continue;
      b.player.popCap = Math.min(w.popLimit, b.player.popCap + (b.def.pop ?? 0));
    }
    for (const b of w.buildings) {
      if (!b.complete) continue;
      if (b.def.income) for (const [r, v] of Object.entries(b.def.income)) b.player.earn(r, v * (r === 'oil' ? b.player.mods.oil : 1) * dt);
      if (b.queue.length) this.produce(b, dt); else b.stalled = false;
    }
    for (const u of w.units) {
      if (u.hp >= u.maxHp || w.time - u.lastHit < 6) continue;
      const rate = u.player.mods.regen + u.rank * 0.8;
      if (rate) u.hp = Math.min(u.maxHp, u.hp + rate * dt);
    }
    this.regrow(dt);
    if ((this.mendIn -= dt) <= 0) { this.mendIn += MEND_EVERY; this.mend(MEND_EVERY); }
  }

  /** Whoever took the last of it calls this. What grows back keeps its place, so nothing can be built on it meanwhile. */
  exhaust(n) {
    if (!n.def.regrow) { this.world.remove(n); return; }
    n.amount = 0; n.spent = true;
  }

  regrow(dt) {
    for (const n of this.world.nodes) {
      const { regrow } = n.def;
      if (!regrow || n.amount >= n.full) continue;
      n.amount = Math.min(n.full, n.amount + regrow.rate * dt);
      if (n.amount >= regrow.ripe) n.spent = false;
    }
  }

  /** War Rigs patch up friends on the ground around them, even under fire. Two rigs are no faster than one. */
  mend(dt) {
    const w = this.world, done = new Set();
    for (const rig of w.units) {
      if (!rig.def.mends) continue;
      const { mods } = rig.player, radius = rig.def.mends.radius + mods.reach, hps = rig.def.mends.hps * (1 + mods.mend);
      w.movement.hash.query(rig.x, rig.z, radius, (u) => {
        if (u === rig || !u.alive || u.team !== rig.team || u.def.fly || u.hp >= u.maxHp || done.has(u) || hypot(u.x - rig.x, u.z - rig.z) > radius) return;
        done.add(u); u.hp = Math.min(u.maxHp, u.hp + hps * dt);
        w.events.emit('mended', { unit: u, by: rig });
      });
    }
  }

  /** Called by each Dozer working on a site; extra hands help, with diminishing returns. */
  construct(b, dt) {
    const gain = (dt / b.def.time) * (b.helpers++ ? 0.55 : 1);
    b.progress = Math.min(1, b.progress + gain);
    b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.92 * gain);
    if (b.progress >= 1) this.finish(b);
  }

  finish(b) {
    b.complete = true; b.progress = 1;
    b.player.stats.built++;
    if (b.type === 'wonder') { b.wonderLeft = WONDER_SECONDS; b.seenBy.fill(true); } // everyone gets to see it coming
    this.world.events.emit('built', { building: b });
  }

  produce(b, dt) {
    const p = b.player, job = b.queue[0];
    if (job.type === 'unit' && !job.started) {
      const room = p.pop + UNITS[job.id].pop <= p.popCap;
      b.stalled = !room;
      if (!room) return;
      job.started = true;
    }
    job.t += dt;
    if (job.t < job.total) return;
    if (job.type === 'unit' && p.pop + UNITS[job.id].pop > p.popCap) { b.stalled = true; return; }
    b.queue.shift();
    if (job.type === 'unit') { this.release(b, job.id); p.pop += UNITS[job.id].pop; }
    else if (job.type === 'tech') this.applyTech(p, job.id);
    else this.applyAge(p);
  }

  release(b, type) {
    const w = this.world, r = b.rally, aim = r ?? { x: b.x + 0.4, z: b.z + b.size };
    const a = atan2(aim.x - b.x, aim.z - b.z), d = b.radius + 0.9;
    const s = w.nav.nearestFree(b.x + sin(a) * d * 1.15, b.z + cos(a) * d * 1.15) ?? { x: b.x, z: b.z };
    const u = w.addUnit(type, b.owner, s.x, s.z, a);
    b.player.stats.trained++;
    w.events.emit('trained', { unit: u, building: b });
    if (r) w.commands.rallyUnit(u, r); else if (u.def.worker) w.commands.employ(u);
  }

  applyTech(p, id) {
    p.techs.add(id); p.researching.delete(id); p.recomputeModifiers();
    this.world.events.emit('researched', { player: p, id, name: TECHS[id].name });
  }

  applyAge(p) {
    const before = p.mods.hp;
    p.age++; p.researching.delete('age'); p.recomputeModifiers();
    const k = p.mods.hp / before;
    for (const u of this.world.units) if (u.owner === p.id) { u.maxHp *= k; u.hp *= k; }
    this.world.events.emit('aged', { player: p, age: p.age, name: AGES[p.age].name });
  }

  nearestDropoff(u) {
    let best = null, bd = Infinity;
    for (const b of this.world.buildings) {
      if (b.owner !== u.owner || !b.complete || !b.def.dropoff) continue;
      const d = edgeDistance(u.x, u.z, b);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  /** Nearest node of a type (or any harvestable one) with a free working slot. */
  nearestNode(type, x, z, radius, u) {
    let best = null, bs = Infinity;
    const { nav } = this.world, region = u ? nav.regionAt(u.x, u.z) : 0;
    for (const n of this.world.nodes) {
      if (type ? n.type !== type : n.type === 'vent') continue;
      if (!n.def.workers || n.spent) continue;
      const d = hypot(n.x - x, n.z - z);
      if (d > radius || (n.workers.size >= n.def.workers && !n.workers.has(u?.id))) continue;
      if (u && !this.world.vision.isExplored(u.owner, n.x, n.z)) continue;
      const s = d + (u ? hypot(n.x - u.x, n.z - u.z) * 0.35 : 0) + n.workers.size * 0.8;
      if (s < bs && (!u || nav.touches(region, n.rect()))) { bs = s; best = n; }
    }
    return best;
  }
}

/** Decides when the war is over: a team without any headquarters, or a Colossus held long enough. `winner` is a team. */
export class VictorySystem {
  constructor(world) { this.world = world; this.winner = null; this.timer = 1; }
  update(dt) {
    const w = this.world;
    if (this.winner !== null) return;
    for (const b of w.buildings) {
      if (b.wonderLeft === null) continue;
      b.wonderLeft -= dt;
      if (b.wonderLeft <= 0) { this.end(b.team, 'wonder'); return; }
    }
    if ((this.timer -= dt) > 0) return;
    this.timer = 0.5;
    for (const team of [0, 1]) {
      if (w.buildings.some((b) => b.team === team && b.type === 'hq' && b.complete)) continue;
      for (const p of w.players) if (p.team === team) p.defeated = true;
      this.end(1 - team, 'conquest');
      return;
    }
  }
  /** A team gives up once every person on it has; bots go along with their humans. */
  surrender(player) {
    if (this.winner !== null || player.surrendered) return;
    player.surrendered = true;
    if (!this.givenUp(player.team)) this.world.events.emit('surrendered', { player });
  }
  /** A bot plays on for somebody who has left. Their teammate may have been waiting only for them to give up. */
  handOver(player) { player.bot = true; if (this.winner === null) this.givenUp(player.team); }
  givenUp(id) {
    const team = this.world.players.filter((p) => p.team === id);
    if (!team.some((p) => p.surrendered) || !team.every((p) => p.bot || p.surrendered)) return false;
    for (const p of team) p.defeated = true;
    this.end(1 - id, 'surrender');
    return true;
  }
  end(winner, reason) { this.winner = winner; this.world.events.emit('gameOver', { winner, reason }); }
}

/** Shared rule checks, used by the command API, the UI and the bot alike. */
export const Rules = {
  building(player, type) { return !player.race.has(type) ? `The ${player.race.name} cannot build this` : player.age < BUILDINGS[type].age ? `Needs ${AGES[BUILDINGS[type].age].name}` : null; },
  /** Some buildings may only stand once per player. */
  limit(world, player, type) { const { limit, name } = player.race.building(type); return limit && world.buildings.filter((b) => b.owner === player.id && b.type === type).length >= limit ? `You already have a ${name}` : null; },
  unit(player, type) { return player.age < UNITS[type].age ? `Needs ${AGES[UNITS[type].age].name}` : null; },
  tech(player, id) {
    const t = TECHS[id];
    if (player.techs.has(id)) return 'Already researched';
    if (player.researching.has(id)) return 'Being researched';
    if (player.age < t.age) return `Needs ${AGES[t.age].name}`;
    if (t.needs && !player.techs.has(t.needs)) return `Needs ${TECHS[t.needs].name}`;
    return null;
  },
  age(world, player) {
    const next = AGES[player.age + 1];
    if (!next) return 'Final age reached';
    if (player.researching.has('age')) return 'Already advancing';
    if (!world.buildings.some((b) => b.owner === player.id && b.type === next.requires && b.complete)) return `Needs a ${player.race.building(next.requires).name}`;
    return null;
  },
};
