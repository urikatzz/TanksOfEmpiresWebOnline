import { DIFFICULTY } from '../core/config.js';
import { Rng } from '../core/math.js';
import { ArmyManager } from './ArmyManager.js';
import { BasePlanner } from './BasePlanner.js';
import { EconomyManager } from './EconomyManager.js';

/**
 * The enemy commander. Thinks at a fixed rhythm set by difficulty and splits the job
 * between three managers. Acts only through world.commands, exactly like the human.
 */
export class Bot {
  constructor(world, playerId, difficulty = 'normal') {
    this.world = world; this.id = playerId; this.level = DIFFICULTY[difficulty];
    this.me = world.players[playerId]; this.foe = world.players[1 - playerId];
    this.rng = new Rng(world.map.seed * 31 + playerId + 7);
    this.home = world.map.bases[playerId]; this.enemyHome = world.map.bases[1 - playerId];
    this.timer = 0.5 + playerId * 0.1;
    this.economy = new EconomyManager(this);
    this.planner = new BasePlanner(this);
    this.army = new ArmyManager(this);
  }

  update(dt) {
    if ((this.timer -= dt) > 0 || this.world.victory.winner !== null) return;
    this.timer = this.level.think;
    this.look();
    this.economy.think();
    this.planner.think();
    this.army.think();
  }

  /** One pass over the world per thought, shared by all managers. */
  look() {
    const w = this.world;
    this.buildings = w.buildings.filter((b) => b.owner === this.id);
    this.done = this.buildings.filter((b) => b.complete);
    this.dozers = w.units.filter((u) => u.owner === this.id && u.def.worker);
    this.tanks = w.units.filter((u) => u.owner === this.id && !u.def.worker);
    this.seen = w.units.filter((u) => u.owner !== this.id && w.vision.canSee(this.id, u));
    this.targets = w.buildings.filter((b) => b.owner !== this.id && b.seenBy[this.id]);
    this.hq = this.done.find((b) => b.type === 'hq') ?? null;
  }

  count(type, onlyDone = false) { return (onlyDone ? this.done : this.buildings).reduce((n, b) => n + (b.type === type ? 1 : 0), 0); }
}
