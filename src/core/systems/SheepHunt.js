import { HUNT } from '../config.js';

/** Zero stands for an ordinary battle. */
export const isHunt = (minutes) => minutes === 0 || HUNT.minutes.includes(minutes);

/**
 * The clock and the score of a sheep hunt: when time is up, the team that killed the most sheep wins.
 * With a tie the hunt goes on until one team is ahead. All other ways to win or lose still count.
 *
 * World events: `lastMinute` {}, `overtime` {}.
 */
export class SheepHunt {
  constructor(world, minutes) { this.world = world; this.minutes = minutes; this.left = minutes * 60; this.overtime = false; }

  score(team) { return this.world.players.reduce((n, p) => n + (p.team === team ? p.stats.sheep : 0), 0); }

  update(dt) {
    const { events, victory } = this.world, before = this.left;
    this.left = Math.max(0, this.left - dt);
    if (before > HUNT.warning && this.left <= HUNT.warning) events.emit('lastMinute', {});
    if (this.left > 0) return;
    const lead = this.score(0) - this.score(1);
    if (lead) victory.end(lead > 0 ? 0 : 1, 'hunt');
    else if (!this.overtime) { this.overtime = true; events.emit('overtime', {}); }
  }
}
