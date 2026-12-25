import { hypot } from '../core/dmath.js';

const SIZE = 5, FIRST = 150, REST = 70, LOOK = 10, PRIZES = ['derrick', 'yard', 'depot'];

/** Hit and run: a handful of scouts goes after Dozers and Derricks, and leaves as soon as somebody answers. */
export class RaidParty {
  constructor(bot) { this.bot = bot; this.riders = []; this.next = FIRST; }
  has(u) { return this.riders.includes(u); }

  think() {
    const { bot } = this, w = bot.world;
    this.riders = this.riders.filter((u) => u.alive);
    if (!this.riders.length) { if (w.time > this.next && !bot.army.underAttack && bot.army.state === 'muster') this.ride(); return; }
    const c = this.riders[0], near = bot.seen.filter((e) => hypot(e.x - c.x, e.z - c.z) < LOOK), guards = near.filter((e) => e.weapon);
    if (bot.army.underAttack || guards.reduce((s, e) => s + e.def.pop, 0) > this.riders.length || this.riders.length < 2) { this.leave(); return; }
    const prey = near.find((e) => e.def.worker);
    if (prey) { if (!this.riders.some((u) => u.order?.id === prey.id)) w.commands.attack(this.riders, prey); } else if (this.riders.every((u) => u.idle)) this.leave();
  }

  ride() {
    const { bot } = this, w = bot.world, free = bot.tanks.filter((u) => u.type === bot.me.race.scout && u !== bot.army.scoutUnit).slice(0, SIZE);
    if (free.length < SIZE) return;
    const prizes = bot.targets.filter((b) => PRIZES.includes(b.type)), goal = prizes.length ? bot.rng.pick(prizes) : bot.enemyHome, p = w.nav.nearestFree(goal.x, goal.z, 12);
    if (!p) return;
    this.riders = free; w.commands.attackMove(free, p.x, p.z);
  }

  leave() {
    const { bot } = this, r = bot.army.rallyPoint();
    if (this.riders.length) bot.world.commands.move(this.riders, r.x, r.z);
    this.riders = []; this.next = bot.world.time + REST;
  }
}
