import { AGES } from '../core/config.js';
import { hypot } from '../core/dmath.js';

/** Keeps Dozers in production and spread sensibly between timber and ore. */
export class EconomyManager {
  constructor(bot) { this.bot = bot; this.rebalanceAt = 0; }

  think() {
    const { bot } = this, w = bot.world;
    this.trainDozers();
    const idle = bot.dozers.filter((d) => d.idle);
    for (const d of idle) this.employ(d);
    if (w.time > this.rebalanceAt) { this.rebalanceAt = w.time + 9; this.rebalance(); }
  }

  trainDozers() {
    const { bot } = this, { worker } = bot.me.race;
    const want = bot.level.dozers[bot.me.age];
    const queued = bot.done.filter((b) => b.type === 'hq').reduce((n, b) => n + b.queue.filter((j) => j.id === worker).length, 0);
    if (bot.dozers.length + queued >= want) return;
    for (const hq of bot.done.filter((b) => b.type === 'hq')) if (hq.queue.length < 2) bot.world.commands.train(hq, worker);
  }

  /** Share of workers that should be on timber, from what we have and what is coming next. */
  timberShare() {
    const { me, planner } = this.bot;
    const next = AGES[me.age + 1];
    const wantTimber = (next && planner.savingForAge ? next.cost.timber : 0) + 220;
    const wantSteel = (next && planner.savingForAge ? next.cost.steel : 0) + 260 + this.bot.done.length * 12;
    const a = Math.max(0.12, (wantTimber - me.res.timber * 0.6) / wantTimber), b = Math.max(0.12, (wantSteel - me.res.steel * 0.6) / wantSteel);
    const base = [0, 0.5, 0.36, 0.29, 0.27][me.age];
    return Math.min(0.75, Math.max(0.12, (base * a) / (base * a + (1 - base) * b)));
  }

  split() {
    const on = { timber: [], steel: [] };
    for (const d of this.bot.dozers) if (d.order?.name === 'gather') on[d.order.type === 'tree' ? 'timber' : 'steel'].push(d);
    return on;
  }

  employ(d) {
    const { timber, steel } = this.split(), n = timber.length + steel.length + 1;
    const first = timber.length / n < this.timberShare() ? ['tree', 'ore'] : ['ore', 'tree'];
    for (const type of first) {
      const node = this.site(type, d);
      if (node) { this.bot.world.commands.gather([d], node); return; }
    }
  }

  /** Best node to work: near a drop-off first, near the Dozer second, and not under fire. */
  site(type, d) {
    const { world: w, done, id, seen } = this.bot, drops = done.filter((b) => b.def.dropoff);
    let best = null, bs = Infinity;
    for (const n of w.nodes) {
      if (n.type !== type || n.spent || n.workers.size >= n.def.workers || !w.vision.isExplored(id, n.x, n.z)) continue;
      let home = Infinity;
      for (const b of drops) home = Math.min(home, hypot(b.x - n.x, b.z - n.z) - b.radius);
      if (home > 26) continue;
      const s = home * 2 + hypot(n.x - d.x, n.z - d.z) * 0.6 + n.workers.size;
      if (s < bs && !seen.some((e) => e.weapon && hypot(e.x - n.x, e.z - n.z) < 8)) { bs = s; best = n; }
    }
    return best;
  }

  rebalance() {
    const on = this.split(), total = on.timber.length + on.steel.length;
    if (total < 5) return;
    const want = Math.round(this.timberShare() * total), diff = want - on.timber.length;
    if (Math.abs(diff) < 2) return;
    const from = diff > 0 ? on.steel : on.timber, type = diff > 0 ? 'tree' : 'ore';
    for (const d of from.filter((x) => x.cargo.amount < 3).slice(0, Math.min(3, Math.abs(diff)))) {
      const node = this.site(type, d);
      if (node) this.bot.world.commands.gather([d], node);
    }
  }
}
