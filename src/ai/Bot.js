import { DIFFICULTY } from '../core/config.js';
import { hypot } from '../core/dmath.js';
import { Rng } from '../core/math.js';
import { AirSupport } from './AirSupport.js';
import { ArmyManager } from './ArmyManager.js';
import { BasePlanner } from './BasePlanner.js';
import { EconomyManager } from './EconomyManager.js';
import { HuntParty } from './HuntParty.js';
import { RaidParty } from './RaidParty.js';
import { Throttle } from './Throttle.js';

/**
 * A computer commander, for either side. Thinks at a fixed rhythm set by difficulty and splits the job
 * between a few managers. Acts only through world.commands, exactly like the human.
 */
export class Bot {
  constructor(world, playerId, difficulty = 'normal') {
    this.world = world; this.id = playerId; this.level = DIFFICULTY[difficulty];
    this.me = world.players[playerId]; this.team = this.me.team;
    this.allies = world.players.filter((p) => p.team === this.team && p !== this.me); this.foes = world.players.filter((p) => p.team !== this.team);
    this.rng = new Rng(world.map.seed * 31 + playerId + 7);
    this.home = world.map.bases[playerId]; this.pickFoe();
    this.timer = 0.5 + playerId * 0.1;
    this.economy = new EconomyManager(this);
    this.planner = new BasePlanner(this);
    this.army = new ArmyManager(this);
    this.raid = this.me.race.raids && !this.level.probes ? new RaidParty(this) : null;
    this.hunt = world.hunt ? new HuntParty(this) : null;
    this.support = new AirSupport(this);
    this.throttle = new Throttle(this);
  }

  update(dt) {
    if ((this.timer -= dt) > 0 || this.world.victory.winner !== null) return;
    this.timer = this.level.think;
    this.look();
    this.economy.think();
    this.planner.think();
    this.raid?.think();
    this.hunt?.think();
    this.army.think();
    this.support.think();
    this.throttle.think();
  }

  /** Goes for the nearest enemy who still has a headquarters. */
  pickFoe() {
    const { bases } = this.world.map, alive = this.foes.filter((p) => this.world.buildings.some((b) => b.owner === p.id && b.type === 'hq'));
    const far = (p) => hypot(bases[p.id].x - this.home.x, bases[p.id].z - this.home.z);
    this.enemyHome = bases[(alive.length ? alive : this.foes).reduce((a, b) => (far(b) < far(a) ? b : a)).id];
  }
  /** Ground closer to an ally's base is theirs to harvest, as long as they still have one. */
  ours(n) { const { bases } = this.world.map, d = hypot(n.x - this.home.x, n.z - this.home.z); return this.allies.every((p) => !this.world.buildings.some((b) => b.owner === p.id && b.type === 'hq') || hypot(n.x - bases[p.id].x, n.z - bases[p.id].z) >= d); }

  /** One pass over the world per thought, shared by all managers. */
  look() {
    const w = this.world;
    this.pickFoe();
    this.buildings = w.buildings.filter((b) => b.owner === this.id);
    this.done = this.buildings.filter((b) => b.complete);
    this.dozers = w.units.filter((u) => u.owner === this.id && u.def.worker);
    this.tanks = w.units.filter((u) => u.owner === this.id && !u.def.worker && !this.raid?.has(u) && !this.hunt?.has(u) && !this.support.has(u)); // raiders, hunters and jumpers answer to their own leaders
    this.seen = w.units.filter((u) => u.team !== this.team && w.vision.canSee(this.id, u));
    this.targets = w.buildings.filter((b) => b.team !== this.team && b.seenBy[this.id]);
    this.hq = this.done.find((b) => b.type === 'hq') ?? null;
  }

  count(type, onlyDone = false) { return (onlyDone ? this.done : this.buildings).reduce((n, b) => n + (b.type === type ? 1 : 0), 0); }
}
