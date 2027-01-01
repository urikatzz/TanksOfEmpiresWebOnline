import { HUNT, POP_LIMIT, START, TICK } from './config.js';
import { Commands } from './Commands.js';
import { Building, Car, ResourceNode, Structure, Unit, neutral } from './Entities.js';
import { Herd } from './Herd.js';
import { generateMap, hasSheep, ROCK, WATER } from './MapGenerator.js';
import { EventBus, Rng } from './math.js';
import { NavGrid } from './NavGrid.js';
import { AttackMoveOrder, AttackOrder } from './orders/orders.js';
import { Player } from './Player.js';
import { BlastSystem } from './systems/BlastSystem.js';
import { CallSystem } from './systems/CallSystem.js';
import { EconomySystem, VictorySystem } from './systems/EconomySystem.js';
import { FireSystem } from './systems/FireSystem.js';
import { HerdSystem } from './systems/HerdSystem.js';
import { SheepHunt } from './systems/SheepHunt.js';
import { MovementSystem } from './systems/MovementSystem.js';
import { TrafficSystem } from './systems/TrafficSystem.js';
import { VisionSystem } from './systems/VisionSystem.js';
import { WeaponSystem } from './systems/WeaponSystem.js';
import { atan2, cos, sin } from './dmath.js';

/**
 * The whole battle, with no knowledge of screens or sound. Advance it with step();
 * listen to `events` to find out what happened.
 */
export class World {
  /** `hunt` is how many minutes a sheep hunt lasts, or 0 for an ordinary battle. */
  constructor({ seed = 1, mapId = 'valley', players, hunt = 0 }) {
    this.map = generateMap({ seed, mapId, teamSize: players.length / 2 });
    this.popLimit = POP_LIMIT;
    this.rng = new Rng(seed ^ 0x5bd1e995);
    this.events = new EventBus();
    const S = this.map.size, blocked = new Uint8Array(S * S);
    this.map.cells.forEach((c, i) => { blocked[i] = c === WATER || c === ROCK ? 1 : 0; });
    this.nav = new NavGrid(S, blocked);
    this.players = players.map((p, i) => new Player(i, p));
    this.units = []; this.buildings = []; this.nodes = []; this.houses = [];
    this.byId = new Map(); this.nextId = 1;
    this.time = 0;

    this.commands = new Commands(this);
    this.movement = new MovementSystem(this);
    this.traffic = new TrafficSystem(this);
    this.weapons = new WeaponSystem(this);
    this.fires = new FireSystem(this);
    this.calls = new CallSystem(this);
    this.blasts = new BlastSystem(this);
    this.economy = new EconomySystem(this);
    this.vision = new VisionSystem(this);
    this.victory = new VictorySystem(this);
    this.hunt = hunt && hasSheep(mapId) ? new SheepHunt(this, hunt) : null;

    for (const r of this.map.resources) this.addNode(r);
    for (const s of this.map.structures) this.addHouse(s);
    this.addCars(this.map.cars);
    this.map.bases.forEach((b, i) => this.settle(this.players[i], b));
    this.herd = new Herd(this.map, (x, z) => this.nav.freeAt(x, z), this.map.seed, hunt ? HUNT.restock : undefined); // after the bases, so no sheep stands inside one
    this.herding = new HerdSystem(this);
    this.economy.update(0);
    this.vision.refresh();
  }

  settle(player, base) {
    const hq = this.addBuilding('hq', player.id, Math.round(base.x - 2.5), Math.round(base.z - 2.5), true);
    const inward = atan2(this.map.size / 2 - base.x, this.map.size / 2 - base.z);
    const spawn = (type, i, n) => {
      const a = inward + (i - (n - 1) / 2) * 0.42;
      const p = this.nav.nearestFree(hq.x + sin(a) * 4.2, hq.z + cos(a) * 4.2);
      return this.addUnit(type, player.id, p.x, p.z, a);
    };
    for (let i = 0; i < START.workers; i++) spawn(player.race.worker, i, START.workers + START.scouts);
    for (let i = 0; i < START.scouts; i++) spawn(player.race.scout, START.workers + i, START.workers + START.scouts);
  }

  get(id) { const e = id < 0 ? this.herd.get(id) : this.byId.get(id); return e?.alive ? e : null; }

  addNode(r) {
    const n = new ResourceNode(this.nextId++, r);
    this.nodes.push(n); this.byId.set(n.id, n);
    if (n.def.workers) this.nav.fill(n.cx, n.cz, n.size, n.id);
    return n;
  }
  addHouse(s) {
    const h = new Structure(this.nextId++, s);
    this.houses.push(h); this.byId.set(h.id, h); this.nav.fill(h.cx, h.cz, h.size, h.id);
    return h;
  }
  addCars(list) {
    const cars = list.map((c) => new Car(this.nextId++, c));
    for (const c of cars) this.byId.set(c.id, c); this.traffic.add(...cars);
    return cars;
  }
  addUnit(type, owner, x, z, heading = 0) {
    const u = new Unit(this.nextId++, type, this.players[owner], x, z, heading);
    this.units.push(u); this.byId.set(u.id, u);
    return u;
  }
  addBuilding(type, owner, cx, cz, complete) {
    const b = new Building(this.nextId++, type, this.players[owner], cx, cz, complete);
    this.buildings.push(b); this.byId.set(b.id, b);
    this.nav.fill(cx, cz, b.size, b.id);
    b.seenBy = this.players.map((p) => p.team === b.team);
    const vent = b.def.onVent && this.nodes.find((n) => n.type === 'vent' && n.cx === cx && n.cz === cz);
    if (vent) vent.derrick = b.id;
    return b;
  }

  setOrder(u, order) {
    u.order?.end(u, this);
    u.queue.length = 0;
    u.order = order;
    order?.start(u, this);
  }

  damage(t, amount, attacker) {
    if (!t.alive) return;
    if (t.kind === 'sheep') { this.herd.shoot(t, attacker); return; }
    if (t.kind === 'unit') amount *= t.exposure;
    t.hp -= amount; t.lastHit = this.time;
    this.events.emit('damaged', { target: t, amount, attacker });
    if (t.hp <= 0) { if (attacker && !neutral(t)) this.weapons.credit(attacker, t); this.destroy(t, attacker); return; }
    // Idle tanks answer fire even when the shooter outranges them.
    if (t.kind === 'unit' && t.weapon && t.idle && attacker?.alive && attacker.kind === 'unit' && t.weapon.canHit(attacker) && this.vision.canSee(t.owner, attacker)) this.retaliate(t, attacker);
  }

  destroy(e, attacker) {
    if (e.kind === 'unit' || e.kind === 'plane') e.player.stats.lost++;
    this.events.emit('destroyed', { entity: e, attacker });
    this.remove(e);
  }

  remove(e) {
    e.alive = false;
    this.byId.delete(e.id);
    if (e.kind === 'plane') { this.calls.lost(e); return; }
    if (e.kind === 'unit') { e.order?.end(e, this); this.units = this.units.filter((u) => u !== e); return; }
    if (e.kind === 'node') { this.nav.fill(e.cx, e.cz, e.size, 0); this.nodes = this.nodes.filter((n) => n !== e); this.events.emit('depleted', { node: e }); return; }
    if (e.kind === 'car') { this.traffic.remove(e); return; }
    this.nav.fill(e.cx, e.cz, e.size, 0);
    if (e.kind === 'house') { this.houses = this.houses.filter((h) => h !== e); return; }
    this.buildings = this.buildings.filter((b) => b !== e);
    for (const j of e.queue) { if (j.type === 'tech') e.player.researching.delete(j.id); if (j.type === 'age') e.player.researching.delete('age'); }
    const vent = this.nodes.find((n) => n.derrick === e.id);
    if (vent) vent.derrick = 0;
  }

  step() {
    if (this.victory.winner !== null) return;
    this.time += TICK;
    for (const u of this.units) this.runOrders(u, TICK);
    this.movement.update(TICK);
    this.traffic.update();
    this.herding.update(TICK);
    this.weapons.update(TICK);
    this.fires.update(TICK);
    this.calls.update(TICK);
    this.blasts.update();
    this.economy.update(TICK);
    this.vision.update(TICK);
    this.hunt?.update(TICK);
    this.victory.update(TICK);
  }

  runOrders(u, dt) {
    if (!u.alive) return;
    if (u.order) {
      if (!u.order.update(u, this, dt)) return;
      const done = u.order;
      u.order = null;
      done.end(u, this);
    }
    if (u.queue.length) { u.order = u.queue.shift(); u.order.start(u, this); return; }
    this.guard(u, dt);
  }

  /** Idle tanks engage intruders near their post, then drive back to it. */
  guard(u, dt) {
    if (!u.weapon || (u.weapon.scan > 0 && u.weapon.scan < 0.35)) return;
    const t = this.weapons.findTarget(u, u.range + 2);
    if (t && (t.kind === 'unit' || t.weapon)) this.retaliate(u, t);
  }

  retaliate(u, target) {
    const post = { x: u.x, z: u.z };
    this.setOrder(u, new AttackOrder(target.id, { ...post, r: 9 }));
    u.queue.push(new AttackMoveOrder(post.x, post.z));
  }
}
