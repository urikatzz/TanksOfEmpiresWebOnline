import { CAR, CITY, NITRO, NODES, RANKS, UNITS } from './config.js';
import { hypot } from './dmath.js';
import { clamp } from './math.js';

/** Units, planes and sheep are round and move about, everything else stays put. */
export const roams = (e) => e.kind === 'unit' || e.kind === 'plane' || e.kind === 'sheep';
/** Takes up a circle, rather than a square of tiles. */
export const round = (e) => roams(e) || e.kind === 'car';

/** Sheep, houses and cars are on no side, so nobody shoots at them unasked. */
export const neutral = (e) => e.team < 0;

/** Which entry of a weapon's `bonus` table applies to this target. */
export const armorClass = (e) => (round(e) ? e.def.armor : 'structure');

/** A gun: tracks aim, reload and who it is shooting at. Owned by units and buildings alike. */
export class Weapon {
  constructor(def, heading, turreted) {
    this.def = def; this.turreted = turreted;
    this.aim = this.prevAim = heading;
    this.cooldown = 0; this.scan = 0; this.barrel = 0;
    this.targetId = 0;  // what it is currently firing at
    this.forcedId = 0;  // what an order told it to fire at
  }
  /** Most guns cannot be raised far enough to hit a flying tank, and flak cannot be lowered. */
  canHit(target) { return this.def.bonus[armorClass(target)] > 0; }
}

/** Follows a path. Kept apart from Unit so orders never deal with waypoints. */
export class Mover {
  constructor() { this.reset(); this.speed = 0; }
  reset() { this.path = null; this.i = 0; this.goal = null; this.request = null; this.state = 'idle'; this.stuck = 0; this.checkAt = 0; this.checkX = 0; this.checkZ = 0; }
  stop() { if (this.request) this.request.cancelled = true; this.reset(); }
  get busy() { return this.state === 'pending' || this.state === 'moving'; }
}

export class Unit {
  constructor(id, type, player, x, z, heading) {
    const def = UNITS[type];
    this.kind = 'unit';
    this.id = id; this.type = type; this.def = def; this.player = player; this.owner = player.id; this.team = player.team;
    this.x = this.px = x; this.z = this.pz = z; this.heading = this.ph = heading;
    this.radius = def.radius;
    this.maxHp = def.hp * player.mods.hp; this.hp = this.maxHp;
    this.mover = new Mover();
    this.weapon = def.weapon ? new Weapon(def.weapon, heading, def.turreted) : null;
    this.order = null; this.queue = [];
    this.cargo = { resource: null, amount: 0 };
    this.lastNode = null; // remembered so Dozers go back to work after building
    this.kills = 0; this.rank = 0;
    this.snare = null; // {slow, left, by}: caught on a harpoon
    this.nitro = 0; // seconds until the next bottle is ready
    this.lastHit = -99; this.alive = true;
    this.seed = (id * 0.6180339) % 1;
  }
  get damageScale() { return this.player.mods.damage * (1 + RANKS.damage * this.rank) * (this.def.momentum ? 1 + (this.def.momentum.damage + this.player.mods.rush) * this.pace : 1); }
  /** Share of a hit that gets through: fast riders are hard to hit squarely. */
  get exposure() { const { momentum } = this.def, { armor, dodge, cage } = this.player.mods; return (1 - armor) * (1 - (momentum ? (momentum.dodge + dodge) * this.pace : cage)); }
  /** 0 standing still, 1 at the top speed it would have without a harpoon in it. Nitro does not count for more. */
  get pace() { return clamp(this.mover.speed / this.topSpeed, 0, 1); }
  get range() { return this.weapon ? this.weapon.def.range + this.player.mods.range : 0; }
  get sight() { return this.def.sight + this.player.mods.sight; }
  get topSpeed() { return this.def.speed * this.player.mods.speed; }
  /** The bottle is open. */
  get burning() { return this.nitro > NITRO.reload - NITRO.time; }
  get speed() { return this.topSpeed * (this.snare ? 1 - this.snare.slow : 1) * (this.burning ? 1 + NITRO.boost : 1); }
  get idle() { return !this.order && !this.queue.length; }
}

export class Building {
  constructor(id, type, player, cx, cz, complete) {
    const def = player.race.building(type);
    this.kind = 'building';
    this.id = id; this.type = type; this.def = def; this.player = player; this.owner = player.id; this.team = player.team;
    this.cx = cx; this.cz = cz; this.size = def.size;
    this.x = this.px = cx + def.size / 2; this.z = this.pz = cz + def.size / 2;
    this.radius = def.size / 2;
    this.maxHp = def.hp;
    this.progress = complete ? 1 : 0; this.complete = complete;
    this.hp = complete ? def.hp : def.hp * 0.08;
    this.queue = []; this.rally = null; this.stalled = false;
    this.helpers = 0; // Dozers that worked on it this tick
    this.weapon = def.weapon ? new Weapon(def.weapon, 0, true) : null;
    this.wonderLeft = null;
    this.charge = 0; // seconds its call has been filling up, see CallSystem
    this.lastHit = -99; this.alive = true;
    this.seenBy = []; // per player: has their team ever seen it?
  }
  get damageScale() { return this.player.mods.damage; }
  get range() { return this.weapon ? this.weapon.def.range + this.player.mods.range : 0; }
  get sight() { return this.complete ? this.def.sight : 3; }
  rect() { return { x0: this.cx, z0: this.cz, x1: this.cx + this.size - 1, z1: this.cz + this.size - 1 }; }
}

/** One of the planes of a call, see CallSystem. It cannot be given orders, only be shot down. */
export class Plane {
  constructor(id, call, player, lane) {
    this.kind = 'plane'; this.id = id; this.player = player; this.owner = player.id; this.team = player.team; this.lane = lane;
    const share = Object.fromEntries(Object.entries(call.cost).map(([r, n]) => [r, n / call.planes]));
    this.def = { name: call.plane, armor: 'air', fly: true, cost: share };
    this.x = this.z = -99; this.radius = 1.2; this.hp = this.maxHp = call.hp; this.lastHit = -99; this.alive = true;
  }
}

/** Trees, ore and oil seeps. */
export class ResourceNode {
  constructor(id, { kind, cx, cz, size, amount }) {
    this.kind = 'node';
    this.id = id; this.type = kind; this.def = NODES[kind];
    this.cx = cx; this.cz = cz; this.size = size;
    this.x = cx + size / 2; this.z = cz + size / 2; this.radius = size / 2;
    this.amount = this.full = amount;
    this.workers = new Set();
    this.derrick = 0;
    this.spent = false; // mined out, and not grown back far enough yet
    this.alive = true;
  }
  rect() { return { x0: this.cx, z0: this.cz, x1: this.cx + this.size - 1, z1: this.cz + this.size - 1 }; }
}

/** A house or whatever else stands in a city. It is on no side. `turn` is where it looks, in quarter turns, and `look` (0 to 1) picks its appearance. */
export class Structure {
  constructor(id, { type, cx, cz, turn, look }) {
    this.kind = 'house'; this.id = id; this.type = type; this.def = CITY[type]; this.owner = this.team = -1; this.turn = turn; this.look = look;
    this.cx = cx; this.cz = cz; this.size = this.def.size; this.x = this.px = cx + this.size / 2; this.z = this.pz = cz + this.size / 2; this.radius = this.size / 2;
    this.hp = this.maxHp = this.def.hp; this.lastHit = -99; this.alive = true;
  }
  rect() { return { x0: this.cx, z0: this.cz, x1: this.cx + this.size - 1, z1: this.cz + this.size - 1 }; }
}

/** A parked car, on no side. `look` (0 to 1) picks its model and colour. */
export class Car {
  constructor(id, { x, z, heading, look }) {
    this.kind = this.type = 'car'; this.id = id; this.def = CAR; this.owner = this.team = -1; this.heading = heading; this.look = look;
    this.x = this.px = x; this.z = this.pz = z; this.radius = CAR.radius; this.hp = this.maxHp = CAR.hp; this.lastHit = -99; this.alive = true;
  }
}

/** Distance from a point to the nearest edge of an entity. */
export function edgeDistance(x, z, e) {
  if (round(e)) return Math.max(0, hypot(e.x - x, e.z - z) - e.radius);
  const dx = Math.max(e.cx - x, 0, x - e.cx - e.size), dz = Math.max(e.cz - z, 0, z - e.cz - e.size);
  return hypot(dx, dz);
}
