import { hypot } from '../core/dmath.js';

const HIT_LATELY = 1.5, CHASE = 9;

/** Decides when a bot's bikes burn their nitro: to get away while being shot at, or to close in on something out of range. */
export class Throttle {
  constructor(bot) { this.bot = bot; }

  think() {
    const { bot } = this, w = bot.world;
    if (!bot.me.mods.nitro) return;
    const bikes = w.units.filter((u) => u.owner === bot.id && u.def.momentum && u.nitro <= 0 && u.mover.busy && (this.fleeing(u) || this.chasing(u)));
    if (bikes.length) w.commands.nitro(bikes);
  }

  fleeing(u) { return u.order?.name === 'move' && this.bot.world.time - u.lastHit < HIT_LATELY; }
  chasing(u) {
    if (u.weapon.targetId || (u.order?.name !== 'attack' && u.order?.name !== 'attackMove')) return false;
    return this.bot.seen.some((e) => u.weapon.canHit(e) && hypot(e.x - u.x, e.z - u.z) < u.range + CHASE);
  }
}
