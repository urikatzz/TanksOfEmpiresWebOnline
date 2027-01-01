import { AGES, BUILDINGS, CALLS, NITRO, TECHS, UNITS } from './config.js';
import { AttackMoveOrder, AttackOrder, GatherOrder, HoldOrder, HuntOrder, MoveOrder, PatrolOrder, ServiceOrder } from './orders/orders.js';
import { Rules } from './systems/EconomySystem.js';
import { roams } from './Entities.js';
import { atan2, cos, sin } from './dmath.js';

const OK = { ok: true };
const no = (reason, short) => ({ ok: false, reason, short });
const QUEUE_LIMIT = 8;

/**
 * The only way to change the world from outside. The human's mouse and the bot both go
 * through here, so neither can do anything the other cannot.
 */
export class Commands {
  constructor(world) { this.world = world; }

  assign(units, make, append = false) {
    units.forEach((u, i) => {
      const order = make(u, i);
      if (!order) return;
      if (append && !u.idle) u.queue.push(order);
      else this.world.setOrder(u, order);
    });
    return OK;
  }

  /** Spreads a group into ranks around the destination, slowest and toughest in front. */
  formation(units, x, z) {
    if (units.length === 1) return [{ unit: units[0], x, z }];
    const cx = units.reduce((s, u) => s + u.x, 0) / units.length, cz = units.reduce((s, u) => s + u.z, 0) / units.length;
    const a = atan2(x - cx, z - cz), fx = sin(a), fz = cos(a), rx = cos(a), rz = -sin(a);
    const sorted = [...units].sort((p, q) => p.range - q.range || q.maxHp - p.maxHp);
    const gap = Math.max(...units.map((u) => u.radius)) * 2 + 0.35;
    const cols = Math.ceil(Math.sqrt(units.length * 1.7));
    const slots = [];
    for (let row = 0, i = 0; i < sorted.length; row++) {
      // Within a rank, keep left tanks on the left to avoid crossing paths.
      const rank = sorted.slice(i, i + cols).sort((p, q) => (p.x * rx + p.z * rz) - (q.x * rx + q.z * rz));
      rank.forEach((u, k) => {
        const side = (k - (rank.length - 1) / 2) * gap, back = -row * gap;
        slots.push({ unit: u, x: x + rx * side + fx * back, z: z + rz * side + fz * back });
      });
      i += cols;
    }
    return slots;
  }

  march(units, x, z, append, make) {
    const S = this.world.map.size - 1;
    const slots = new Map(this.formation(units, x, z).map((s) => [s.unit, s]));
    return this.assign(units, (u) => { const s = slots.get(u); return make(u, Math.min(S, Math.max(1, s.x)), Math.min(S, Math.max(1, s.z))); }, append);
  }
  move(units, x, z, append) { return this.march(units, x, z, append, (u, sx, sz) => new MoveOrder(sx, sz)); }
  attackMove(units, x, z, append) { return this.march(units, x, z, append, (u, sx, sz) => (u.weapon ? new AttackMoveOrder(sx, sz) : new MoveOrder(sx, sz))); }
  patrol(units, x, z) { return this.march(units, x, z, false, (u, sx, sz) => (u.weapon ? new PatrolOrder(u.x, u.z, sx, sz) : new MoveOrder(sx, sz))); }
  attack(units, target, append) {
    const check = this.checkAttack(units, target);
    const order = () => (target.kind === 'sheep' && this.world.hunt ? new HuntOrder(target) : new AttackOrder(target.id));
    return check.ok ? this.assign(units, (u) => (u.weapon?.canHit(target) ? order() : null), append) : check;
  }
  hold(units) { return this.assign(units, () => new HoldOrder()); }
  stop(units) { for (const u of units) { this.world.setOrder(u, null); u.weapon && (u.weapon.targetId = 0); } return OK; }
  /** Towers and HQs shoot this one first, whenever it is in reach, until it is gone or they are told to stand down. */
  aim(buildings, target) {
    const check = this.checkAim(buildings, target);
    if (check.ok) for (const b of buildings) if (this.canAim(b, target)) b.weapon.forcedId = target.id;
    return check;
  }
  /** Back to shooting whatever comes near. */
  standDown(buildings) { for (const b of buildings) if (b.weapon) b.weapon.forcedId = b.weapon.targetId = 0; return OK; }
  /** Whatever moves may still come closer, but another building never will. */
  canAim(b, target) { return !!b.weapon?.canHit(target) && b.complete && (roams(target) || !!this.world.weapons.usable(b, target.id)); }
  /** Whoever has a full bottle opens it. Orders carry on. */
  nitro(units) {
    const check = this.checkNitro(units);
    if (check.ok) for (const u of units) if (this.hasNitro(u) && u.nitro <= 0) { u.nitro = NITRO.reload; this.world.events.emit('nitro', { unit: u }); }
    return check;
  }
  hasNitro(u) { return !!u.def.momentum && u.player.mods.nitro > 0; }
  gather(units, node, append) {
    const check = this.checkGather(units, node, append);
    return check.ok ? this.assign(units, (u) => (u.def.worker && node.def.workers ? new GatherOrder(node) : null), append) : check;
  }
  service(units, target, append) { return this.assign(units, (u) => (u.def.worker && u !== target ? new ServiceOrder(target.id) : null), append); }

  /** Why a building cannot go here, or null if it can. */
  placementError(type, owner, cx, cz) {
    const w = this.world, def = BUILDINGS[type];
    if (def.onVent) {
      const vent = w.nodes.find((n) => n.type === 'vent' && n.cx === cx && n.cz === cz);
      if (!vent) return 'Derricks must stand on an oil seep';
      if (vent.derrick) return 'That seep is already tapped';
      if (!w.vision.isExplored(owner, vent.x, vent.z)) return 'Unexplored ground';
      return null;
    }
    let lo = Infinity, hi = -Infinity;
    for (let z = cz; z < cz + def.size; z++) {
      for (let x = cx; x < cx + def.size; x++) {
        if (x < 1 || z < 1 || x >= w.map.size - 1 || z >= w.map.size - 1) return 'Outside the battlefield';
        if (!w.vision.isExplored(owner, x, z)) return 'Unexplored ground';
        if (!w.nav.free(x, z) || w.map.cell(x, z) !== 0) return 'Something is in the way';
        const h = w.map.heightAt(x + 0.5, z + 0.5);
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
    }
    if (hi - lo > 1.1) return 'Ground is too steep';
    if (w.map.blocksWay(cx, cz, def.size)) return 'Keep roads, bridges and ramps clear';
    if (w.nodes.some((n) => n.type === 'vent' && n.cx < cx + def.size && n.cx + n.size > cx && n.cz < cz + def.size && n.cz + n.size > cz)) return 'Keep oil seeps clear for Derricks';
    return null;
  }

  /* The check* methods answer "would this work right now?" without doing anything. */
  checkAttack(units, target) { return !units.length || units.some((u) => u.weapon?.canHit(target)) ? OK : no(target.def.fly ? 'These tanks cannot hit aircraft' : 'These tanks cannot hit that'); }
  /** Workers sent to a mined-out deposit take one beside it. A queued order may find it grown back by then. */
  checkGather(units, node, append) { return append || !node.spent || units.some((u) => this.world.economy.nearestNode(node.type, node.x, node.z, 16, u)) ? OK : no('This deposit is still growing back'); }
  checkAim(buildings, target) {
    if (buildings.some((b) => this.canAim(b, target))) return OK;
    return no(buildings.some((b) => b.complete && b.weapon?.canHit(target)) ? 'Out of range' : target.def.fly ? 'These guns cannot hit aircraft' : 'These guns cannot hit that');
  }
  checkNitro(units) { const bikes = units.filter((u) => this.hasNitro(u)); return !bikes.length ? no('Nobody here has nitro') : bikes.some((u) => u.nitro <= 0) ? OK : no('The bottles are still filling up'); }
  /** Is the call of this building full, and would there be anybody to send? */
  checkCharge(building) {
    const call = CALLS[building.def.call];
    if (!call) return no('Nothing to call in from here');
    if (!building.complete) return no('Still under construction');
    if (building.charge < call.charge) return no(`${call.name} ready in ${Math.ceil(call.charge - building.charge)}s`);
    return call.unit && !this.world.calls.room(building.player, call) ? no('Tank limit reached: nobody can jump', 'pop') : OK;
  }
  /** Can it go right now? Only the target is still open. */
  checkSend(building) { const check = this.checkCharge(building); return check.ok ? this.checkCost(building.player, CALLS[building.def.call].cost) : check; }
  checkCallIn(building, x, z) {
    const check = this.checkSend(building), w = this.world, S = w.map.size;
    if (!check.ok) return check;
    if (x < 1 || z < 1 || x > S - 1 || z > S - 1) return no('Outside the battlefield');
    if (!w.vision.isExplored(building.owner, x, z)) return no('Unexplored ground');
    return CALLS[building.def.call].unit && !w.nav.nearestFree(x, z, 5) ? no('Nobody can land there') : OK;
  }
  checkCost(p, cost) { return p.canAfford(cost) ? OK : no(`Not enough ${p.shortOf(cost)}`, p.shortOf(cost)); }
  checkQueue(building, cost) {
    if (!building.complete) return no('Still under construction');
    if (building.queue.length >= QUEUE_LIMIT) return no('Queue is full');
    return this.checkCost(building.player, cost);
  }
  checkBuild(dozers, type, cx, cz) {
    const worker = dozers.find((u) => u.def.worker);
    if (!worker) return no('Select a worker first');
    const locked = Rules.building(worker.player, type) ?? Rules.limit(this.world, worker.player, type) ?? this.placementError(type, worker.owner, cx, cz);
    return locked ? no(locked) : this.checkCost(worker.player, BUILDINGS[type].cost);
  }
  checkTrain(building, type) {
    const locked = building.def.trains?.includes(type) ? Rules.unit(building.player, type) : 'Cannot be built here';
    return locked ? no(locked) : this.checkQueue(building, UNITS[type].cost);
  }
  checkResearch(building, id) {
    const locked = building.def.techs?.includes(id) ? Rules.tech(building.player, id) : 'Cannot be researched here';
    return locked ? no(locked) : this.checkQueue(building, TECHS[id].cost);
  }
  checkAdvanceAge(building) {
    const p = building.player, locked = building.type !== 'hq' ? 'Only at a Command HQ' : Rules.age(this.world, p);
    return locked ? no(locked) : this.checkQueue(building, AGES[p.age + 1].cost);
  }

  build(dozers, type, cx, cz, append) {
    const check = this.checkBuild(dozers, type, cx, cz);
    if (!check.ok) return check;
    const w = this.world, workers = dozers.filter((u) => u.def.worker), p = workers[0].player;
    p.pay(BUILDINGS[type].cost);
    const b = w.addBuilding(type, p.id, cx, cz, false);
    this.service(workers, b, append);
    w.events.emit('placed', { building: b });
    return { ok: true, building: b };
  }

  /** Sends the planes of a full building to a spot. */
  callIn(building, x, z) { const check = this.checkCallIn(building, x, z); if (check.ok) { building.player.pay(CALLS[building.def.call].cost); this.world.calls.launch(building, x, z); } return check; }

  /** Jobs waiting at a building, for spreading work between twins. */
  queued(building) { return building.queue.length; }
  enqueue(building, job, cost) {
    building.player.pay(cost);
    building.queue.push({ ...job, cost, t: 0 });
    return OK;
  }
  train(building, type) {
    const check = this.checkTrain(building, type);
    return check.ok ? this.enqueue(building, { type: 'unit', id: type, total: UNITS[type].time }, UNITS[type].cost) : check;
  }
  research(building, id) {
    const check = this.checkResearch(building, id);
    if (!check.ok) return check;
    building.player.researching.add(id);
    return this.enqueue(building, { type: 'tech', id, total: TECHS[id].time }, TECHS[id].cost);
  }
  advanceAge(building) {
    const check = this.checkAdvanceAge(building);
    if (!check.ok) return check;
    const p = building.player, age = AGES[p.age + 1];
    p.researching.add('age');
    return this.enqueue(building, { type: 'age', id: `age${p.age + 1}`, total: age.time }, age.cost);
  }
  cancel(building, index) {
    const [job] = building.queue.splice(index, 1);
    if (!job) return no('Nothing to cancel');
    building.player.refund(job.cost);
    if (job.type === 'tech') building.player.researching.delete(job.id);
    if (job.type === 'age') building.player.researching.delete('age');
    return OK;
  }

  setRally(building, x, z, target) { building.rally = { x, z, node: target?.kind === 'node' ? target.type : null }; return OK; }
  rallyUnit(u, r) {
    const node = r.node && u.def.worker ? this.world.economy.nearestNode(r.node, r.x, r.z, 8, u) : null;
    this.world.setOrder(u, node ? new GatherOrder(node) : new MoveOrder(r.x + (u.seed - 0.5) * 2.4, r.z + (((u.seed * 7.3) % 1) - 0.5) * 2.4));
  }

  /** A fresh Dozer without a rally point joins whichever crew is smaller. */
  employ(u) {
    const crew = (type) => this.world.units.filter((q) => q.owner === u.owner && q.order?.name === 'gather' && q.order.type === type).length;
    for (const type of crew('tree') <= crew('ore') ? ['tree', 'ore'] : ['ore', 'tree']) {
      const node = this.world.economy.nearestNode(type, u.x, u.z, 20, u);
      if (node) { this.gather([u], node); return; }
    }
  }

  /** Unfinished work refunds in full, finished buildings give nothing back. */
  scrap(entity) {
    if (entity.kind === 'building') {
      for (let i = entity.queue.length - 1; i >= 0; i--) this.cancel(entity, i);
      if (!entity.complete) entity.player.refund(entity.def.cost, 1 - entity.progress * 0.5);
    }
    this.world.destroy(entity, null);
    return OK;
  }

  surrender(player) { this.world.victory.surrender(player); return OK; }
}
