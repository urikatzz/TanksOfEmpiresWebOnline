import { CALLS } from '../core/config.js';
import { hypot } from '../core/dmath.js';

/** How much of its price a strike has to be worth, how far defenders scare jumpers off, and how far jumpers look for prey. */
const WORTH = 160, DEFENDED = 9, PREY = 16, COVER = 14;
/** What the bombs do to one thing, roughly, for guessing what it would cost the enemy. */
const DENT = { unit: 170, building: 450 };
const SOFT = { yard: 3, derrick: 2, depot: 1 };

/** Unit types that arrive by parachute. */
const JUMPERS = new Set(Object.values(CALLS).map((c) => c.unit).filter(Boolean));

/** Uses what the bot can call in from the air, and leads the riders who jumped: they come down behind the lines, far from the army. */
export class AirSupport {
  constructor(bot) { this.bot = bot; this.raids = new Set(); }
  has(u) { return JUMPERS.has(u.type); }

  think() {
    const { bot } = this, w = bot.world;
    this.lead();
    for (const f of w.calls.flights) if (f.team !== bot.team && bot.buildings.some((b) => hypot(b.x - f.x, b.z - f.z) < COVER)) this.raids.add(f.id);
    for (const b of bot.done) {
      if (!b.def.call || !w.commands.checkSend(b).ok) continue;
      const goal = CALLS[b.def.call].unit ? this.landing() : this.crowd();
      if (goal) w.commands.callIn(b, goal.x, goal.z);
    }
  }

  /** Known Flak Towers close enough to shoot at planes over a spot. */
  flak(x, z) { return this.bot.targets.filter((b) => b.type === 'flak' && hypot(b.x - x, b.z - z) < COVER).length; }

  /** The spot where bombs would cost the enemy most, if it is worth a strike at all. */
  crowd() {
    const { bot } = this, prey = [...bot.seen.filter((u) => !u.def.fly), ...bot.targets];
    const loss = (e) => { const { steel, oil, timber } = e.def.cost; return (steel + oil + timber * 0.5) * Math.min(1, DENT[e.kind] / e.maxHp); };
    let best = null, most = WORTH;
    for (const c of prey) {
      let sum = 0; for (const e of prey) if (hypot(e.x - c.x, e.z - c.z) < 5) sum += loss(e);
      sum /= 1 + 0.5 * this.flak(c.x, c.z);
      if (sum > most) { most = sum; best = c; }
    }
    return best;
  }

  /** Beside the army while it attacks, otherwise somewhere soft that nobody guards. */
  landing() {
    const { bot } = this, { state, goal } = bot.army, guards = [...bot.seen, ...bot.targets].filter((e) => e.weapon);
    if (state === 'attack' && goal?.id && this.flak(goal.x, goal.z) < 2) return goal;
    const open = bot.targets.filter((b) => SOFT[b.type] && !this.flak(b.x, b.z) && !guards.some((g) => hypot(g.x - b.x, g.z - b.z) < DEFENDED + b.radius));
    return open.length ? open.reduce((a, b) => (SOFT[b.type] > SOFT[a.type] ? b : a)) : null;
  }

  lead() {
    const { bot } = this, w = bot.world, idle = w.units.filter((u) => u.owner === bot.id && this.has(u) && u.idle);
    if (!idle.length) return;
    const c = idle[0], squad = idle.filter((u) => hypot(u.x - c.x, u.z - c.z) < PREY), far = (e) => hypot(e.x - c.x, e.z - c.z);
    const near = [...bot.seen.filter((e) => e.def.worker), ...bot.targets].filter((e) => far(e) < PREY);
    if (near.length) { w.commands.attack(squad, near.reduce((a, b) => (far(b) < far(a) ? b : a))); return; }
    const p = w.nav.nearestFree(bot.enemyHome.x, bot.enemyHome.z, 12); if (p) w.commands.attackMove(squad, p.x, p.z);
  }
}
