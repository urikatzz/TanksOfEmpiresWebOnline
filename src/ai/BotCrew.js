import { TICK } from '../core/config.js';
import { Bot } from './Bot.js';

const STAND_IN = 'normal';

/**
 * The computer commanders of one battle, moving in step with the world. Online, every player's
 * computer runs the same crew at the same ticks, so bots never need to send anything.
 */
export class BotCrew {
  /** `levels` has one entry per player: a difficulty for a bot, or nothing for a person. */
  constructor(world, levels) { this.world = world; this.bots = levels.flatMap((level, i) => (level ? [new Bot(world, i, level)] : [])); }
  step() { this.world.step(); for (const b of this.bots) b.update(TICK); }
  /** A person has gone; a bot carries on with their tanks and buildings. */
  takeOver(id) { const { players, victory } = this.world; this.bots.push(new Bot(this.world, id, STAND_IN)); victory.handOver(players[id]); }
}
