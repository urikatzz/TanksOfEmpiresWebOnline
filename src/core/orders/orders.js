import { HARVEST, REPAIR } from '../config.js';
import { edgeDistance, roams, round } from '../Entities.js';
import { atan2, hypot } from '../dmath.js';
import { tacticFor } from './tactics.js';

/**
 * Orders are small strategies: each knows how to carry out one instruction and returns
 * true from update() when finished. Units simply run whichever order they hold.
 */
class Order {
  start() {}
  update() { return true; }
  end() {}
  /** Where this order leads, next stop first, for showing it to its player. Must not change anything. */
  stops() { return []; }
}

const pointGoal = (x, z) => ({ x0: Math.floor(x), z0: Math.floor(z), x1: Math.floor(x), z1: Math.floor(z), px: x, pz: z });
const entityGoal = (e) => (round(e) ? pointGoal(e.x, e.z) : e.rect());

/** A stop is a place, the size of what stands there (0 for bare ground), and the goal a unit would be sent to. */
const stopAt = (x, z) => ({ x, z, radius: 0, goal: pointGoal(x, z) });
const stopBy = (e) => ({ x: e.x, z: e.z, radius: e.radius, goal: entityGoal(e) });
/** Targets out of sight are left out: showing them would give away where they went. */
const stopsByTarget = (u, w, id) => { const t = w.get(id); return t && w.vision.canSee(u.owner, t) ? [stopBy(t)] : []; };

/** Drives until within `range` of a target. Returns true once there. */
function approach(unit, target, range, world) {
  if (edgeDistance(unit.x, unit.z, target) <= range) { unit.mover.stop(); return true; }
  const m = unit.mover;
  const moved = roams(target) && m.goal && hypot(m.goal.px - target.x, m.goal.pz - target.z) > 1.4;
  if (moved || (!m.busy && world.time >= (unit.retryAt ?? 0))) {
    unit.retryAt = world.time + 0.6; // arriving short of the target should not mean a search every tick
    world.movement.go(unit, entityGoal(target));
  }
  return false;
}

export class MoveOrder extends Order {
  constructor(x, z) { super(); this.name = 'move'; this.x = x; this.z = z; }
  start(u, w) { w.movement.go(u, pointGoal(this.x, this.z)); }
  update(u) { return !u.mover.busy; }
  end(u) { u.mover.stop(); }
  stops() { return [stopAt(this.x, this.z)]; }
}

const PATIENCE = 4;

/** Kills one target, chasing it if needed. A leash {x,z,r} makes guards give up and go home. */
export class AttackOrder extends Order {
  constructor(id, leash = null) { super(); this.name = 'attack'; this.id = id; this.leash = leash; }
  update(u, w) {
    const t = w.get(this.id);
    if (!t || !u.weapon?.canHit(t) || !w.vision.canSee(u.owner, t)) return true;
    if (this.leash && hypot(u.x - this.leash.x, u.z - this.leash.z) > this.leash.r) return true;
    u.weapon.forcedId = t.id;
    this.tactic ??= tacticFor(u);
    if (this.tactic.holdsOff(u)) return false;
    const d = edgeDistance(u.x, u.z, t);
    // Aircraft can hover where no track can follow, so a guard does not wait below for ever.
    if (d <= u.range) this.lostAt = null; else if (this.leash && t.def.fly && w.time - (this.lostAt ??= w.time) > PATIENCE) return true;
    if (d < u.weapon.def.minRange) {
      // Too close for artillery: back off directly away from the target.
      if (!u.mover.busy) {
        const k = (u.weapon.def.minRange + 1.5) / Math.max(0.1, hypot(u.x - t.x, u.z - t.z));
        w.movement.go(u, pointGoal(t.x + (u.x - t.x) * k, t.z + (u.z - t.z) * k));
      }
      return false;
    }
    if (d <= u.range * 0.96) this.tactic.engage(u, t, w); else approach(u, t, u.range * 0.92, w);
    return false;
  }
  end(u) { u.mover.stop(); if (u.weapon) u.weapon.forcedId = 0; }
  stops(u, w) { return stopsByTarget(u, w, this.id); }
}

/** How far from the last sheep a hunter looks for the next, how often it checks for armed enemies, and how long it tries for one sheep. */
const FLOCK = 12, WATCH = 0.5, GIVE_UP = 15;

/**
 * Used in a sheep hunt: shoots one sheep after another until none is left nearby. Hunters of one team pick different
 * sheep. Armed enemies that come into range are dealt with first. With other orders queued, one sheep is enough.
 */
export class HuntOrder extends Order {
  constructor(sheep) { super(); this.name = 'hunt'; this.id = sheep.id; this.x = sheep.x; this.z = sheep.z; this.quarry = 0; this.foe = 0; this.task = null; this.watch = 0; }
  start(u, w) { const first = w.get(this.id); this.chase(u, w, first && !this.taken(first, u) ? first : this.nearby(u, w) ?? first); }
  update(u, w, dt) {
    if ((this.watch -= dt) <= 0) { this.watch = WATCH; if (!this.foe) this.answer(u, w); }
    if (!this.task) return true;
    const late = !this.foe && w.time > this.until;
    if (!this.task.update(u, w) && !late) return false;
    this.task.end(u);
    if (this.foe) { this.foe = 0; this.chase(u, w, w.get(this.quarry) ?? this.nearby(u, w)); } else {
      if (u.queue.length) return true;
      if (late) this.skipped = this.quarry;
      this.x = u.x; this.z = u.z; this.chase(u, w, this.nearby(u, w));
    }
    return !this.task;
  }
  end(u) { this.task?.end(u); }
  stops(u, w) { return stopsByTarget(u, w, this.quarry || this.id); }

  chase(u, w, sheep) {
    this.quarry = sheep?.id ?? 0; this.task = sheep ? new AttackOrder(sheep.id) : null; this.until = w.time + GIVE_UP;
    if (sheep) sheep.hunter = u;
  }
  answer(u, w) {
    const t = w.weapons.findTarget(u, u.range); if (t?.kind !== 'unit' || !t.weapon) return;
    this.task?.end(u); this.foe = t.id; this.task = new AttackOrder(t.id, { x: u.x, z: u.z, r: 9 });
  }
  /** Somebody else on our side is already after it. */
  taken(s, u) { const h = s.hunter; return !!h && h !== u && h.alive && h.team === u.team && h.order?.quarry === s.id; }
  /** The nearest sheep in sight that this unit can get to, or null. */
  nearby(u, w) {
    const region = u.def.fly ? 0 : w.nav.regionAt(u.x, u.z); let best = null, near = FLOCK;
    for (const s of w.herd.sheep) {
      const d = hypot(s.x - this.x, s.z - this.z);
      if (d >= near || !s.alive || s.id === this.skipped || this.taken(s, u) || !w.vision.canSee(u.owner, s) || (region && w.nav.regionAt(s.x, s.z) !== region)) continue;
      near = d; best = s;
    }
    return best;
  }
}

/** Advances to a point, stopping to destroy anything hostile on the way. */
export class AttackMoveOrder extends Order {
  constructor(x, z) { super(); this.name = 'attackMove'; this.x = x; this.z = z; this.fight = null; this.scan = 0; }
  start(u, w) { w.movement.go(u, pointGoal(this.x, this.z)); }
  update(u, w, dt) {
    if (this.fight) {
      if (!this.fight.update(u, w)) {
        // Re-evaluate now and then so nobody chases a scout across the map.
        if ((this.scan -= dt) > 0) return false;
        this.scan = 1;
        const better = w.weapons.findTarget(u, u.range + 2.5);
        if (better) { if (better.id !== this.fight.id) { this.fight.end(u); this.fight = new AttackOrder(better.id); } return false; }
      }
      this.fight.end(u); this.fight = null;
      this.start(u, w);
      return false;
    }
    if (u.weapon && (this.scan -= dt) <= 0) {
      this.scan = 0.35;
      const t = w.weapons.findTarget(u, u.range + 2.5);
      if (t) { this.fight = new AttackOrder(t.id); this.scan = 1; return false; }
    }
    return !u.mover.busy;
  }
  end(u) { this.fight?.end(u); u.mover.stop(); }
  stops() { return [stopAt(this.x, this.z)]; }
}

export class PatrolOrder extends Order {
  constructor(ax, az, bx, bz) { super(); this.name = 'patrol'; this.legs = [[bx, bz], [ax, az]]; this.i = 0; }
  update(u, w, dt) {
    if (!this.leg) { this.leg = new AttackMoveOrder(...this.legs[this.i]); this.leg.start(u, w); }
    if (this.leg.update(u, w, dt)) { this.leg.end(u); this.leg = null; this.i ^= 1; }
    return false;
  }
  end(u) { this.leg?.end(u); }
  stops() { return [this.legs[this.i], this.legs[this.i ^ 1]].map(([x, z]) => stopAt(x, z)); }
}

/** Stand fast: shoot what comes into range, never move. */
export class HoldOrder extends Order {
  constructor() { super(); this.name = 'hold'; }
  start(u) { u.mover.stop(); }
  update() { return false; }
}

/** Shuttle between a deposit and the nearest drop-off until the area is stripped. */
export class GatherOrder extends Order {
  constructor(node) { super(); this.name = 'gather'; this.type = node.type; this.id = node.id; this.x = node.x; this.z = node.z; this.phase = 'go'; }
  start(u, w) {
    const res = w.get(this.id)?.def.resource;
    if (res && u.cargo.resource !== res) u.cargo = { resource: res, amount: 0 };
    if (u.cargo.amount >= this.capacity(u)) this.phase = 'return';
    this.claim(u, w);
  }
  capacity(u) { return HARVEST.capacity * (u.def.haul ?? 1) * u.player.mods.capacity; }
  claim(u, w) {
    let n = w.get(this.id);
    if (n?.spent) n = null;
    const walledIn = n && !u.mover.busy && this.phase === 'go' && !w.nav.touches(w.nav.regionAt(u.x, u.z), n.rect());
    if (!n || walledIn || (n.workers.size >= n.def.workers && !n.workers.has(u.id))) n = w.economy.nearestNode(this.type, this.x, this.z, 16, u);
    if (!n) return null;
    if (n.id !== this.id) w.get(this.id)?.workers.delete(u.id);
    n.workers.add(u.id);
    this.id = n.id; this.x = n.x; this.z = n.z;
    u.lastNode = { type: this.type, x: n.x, z: n.z };
    return n;
  }
  update(u, w, dt) {
    if (this.phase === 'return') {
      const drop = w.economy.nearestDropoff(u);
      if (!drop) { u.mover.stop(); return false; }
      if (!approach(u, drop, HARVEST.reach, w)) return false;
      if (u.cargo.amount > 0) {
        u.player.earn(u.cargo.resource, u.cargo.amount);
        w.events.emit('deposit', { unit: u, resource: u.cargo.resource, amount: u.cargo.amount });
        u.cargo.amount = 0;
      }
      this.phase = 'go';
      return false;
    }
    const n = this.claim(u, w);
    if (!n) {
      if (u.cargo.amount > 0 && !this.last) { this.last = true; this.phase = 'return'; return false; }
      return true;
    }
    if (!approach(u, n, HARVEST.reach, w)) { this.phase = 'go'; return false; }
    this.phase = 'work';
    u.face = atan2(n.x - u.x, n.z - u.z);
    const take = Math.min(n.amount, HARVEST.rate * u.player.mods.harvest * dt);
    n.amount -= take; u.cargo.amount += take;
    if (n.amount <= 0) w.economy.exhaust(n);
    if (u.cargo.amount >= this.capacity(u)) this.phase = 'return';
    return false;
  }
  end(u, w) { w.get(this.id)?.workers.delete(u.id); u.mover.stop(); u.face = null; }
  stops(u, w) {
    const node = w.get(this.id), drop = this.phase === 'return' && w.economy.nearestDropoff(u);
    return [...(drop ? [stopBy(drop)] : []), node ? stopBy(node) : stopAt(this.x, this.z)];
  }
}

/** Finish a foundation, or repair something friendly that is damaged. */
export class ServiceOrder extends Order {
  constructor(id) { super(); this.name = 'service'; this.id = id; }
  start(u, w) { const t = w.get(this.id); this.building = !!t && t.kind === 'building' && !t.complete; }
  update(u, w, dt) {
    const t = w.get(this.id);
    this.working = false;
    if (!t) return true;
    if (this.building && t.complete) return true;
    if (!this.building && t.hp >= t.maxHp) return true;
    if (!approach(u, t, t.kind === 'unit' ? 1.1 : HARVEST.reach, w)) return false;
    this.working = true;
    u.face = atan2(t.x - u.x, t.z - u.z);
    if (this.building) { w.economy.construct(t, dt); return false; }
    const hp = Math.min(REPAIR.hpPerSecond * dt, t.maxHp - t.hp), steel = hp * REPAIR.steelPerHp;
    if (u.player.res.steel < steel) return false;
    u.player.res.steel -= steel; t.hp += hp;
    return false;
  }
  end(u, w) {
    u.mover.stop(); u.face = null;
    if (!this.building || u.queue.length) return;
    // Nobody likes an idle Dozer: work next to a new drop-off, otherwise resume the old job.
    const t = w.get(this.id);
    if (!t?.complete) return;
    let node = null;
    if (t.def.dropoff) node = w.economy.nearestNode(null, t.x, t.z, 9, u);
    if (!node && u.lastNode) node = w.economy.nearestNode(u.lastNode.type, u.lastNode.x, u.lastNode.z, 16, u);
    if (node) u.queue.push(new GatherOrder(node));
  }
  stops(u, w) { return stopsByTarget(u, w, this.id); }
}
