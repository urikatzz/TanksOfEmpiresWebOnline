import { hypot } from '../core/dmath.js';

/** How far hunters keep from known enemy guns, how far they ride to look around, and how much further they go for a flock nobody hunts yet. */
const DANGER = 11, ROAM = 26, CROWDED = 9;

/** In a sheep hunt: sends a share of the tanks after the sheep in sight, and has them look around when there are none. */
export class HuntParty {
  constructor(bot) { this.bot = bot; this.hunters = []; this.recalled = false; }
  has(u) { return this.hunters.includes(u); }

  think() {
    const { bot } = this;
    this.hunters = this.hunters.filter((u) => u.alive);
    if (this.recalled &&= bot.army.underAttack) return;
    if (bot.army.outgunned) { this.recalled = true; bot.tanks.push(...this.hunters); bot.world.commands.stop(this.hunters); this.hunters = []; return; }
    this.recruit(); this.send();
  }

  /** The fastest go first. Whoever is out on an attack stays with it. */
  recruit() {
    const { bot } = this, fit = (u) => u.weapon?.canHit({ kind: 'sheep', def: { armor: 'light' } });
    const free = bot.tanks.filter((u) => fit(u) && !bot.army.squad.includes(u)).sort((a, b) => b.def.speed - a.def.speed || a.id - b.id);
    const want = Math.max(1, Math.ceil((bot.tanks.length + this.hunters.length) * bot.level.hunters)) - this.hunters.length;
    if (want <= 0) return;
    this.hunters.push(...free.slice(0, want)); bot.tanks = bot.tanks.filter((u) => !this.has(u));
  }

  send() {
    const { bot } = this, w = bot.world, waiting = this.hunters.filter((u) => u.order?.name !== 'hunt' && !u.order?.fight);
    if (!waiting.length) return;
    const guns = bot.targets.filter((b) => b.weapon), prey = w.herd.sheep.filter((s) => w.vision.canSee(bot.id, s) && !guns.some((b) => hypot(b.x - s.x, b.z - s.z) < DANGER));
    const hunted = new Set(this.hunters.map((u) => w.get(u.order?.quarry ?? 0)?.flock));
    for (const u of waiting) {
      const s = this.pick(u, prey, hunted);
      if (s) { hunted.add(s.flock); w.commands.attack([u], s); } else if (u.idle) this.roam(u);
    }
  }

  /** The nearest sheep this one can drive to, rather from a flock that nobody is after. */
  pick(u, prey, hunted) {
    const { nav } = this.bot.world, region = u.def.fly ? 0 : nav.regionAt(u.x, u.z); let best = null, near = Infinity;
    for (const s of prey) {
      const d = hypot(s.x - u.x, s.z - u.z) + (hunted.has(s.flock) ? CROWDED : 0);
      if (d < near && (!region || nav.regionAt(s.x, s.z) === region)) { near = d; best = s; }
    }
    return best;
  }

  roam(u) {
    const { bot } = this, w = bot.world, S = w.map.size, at = (v) => Math.min(S - 4, Math.max(4, v + bot.rng.range(-ROAM, ROAM)));
    const p = w.nav.nearestFree(at(u.x), at(u.z), 10);
    if (p && hypot(p.x - bot.enemyHome.x, p.z - bot.enemyHome.z) > DANGER * 1.5) w.commands.attackMove([u], p.x, p.z);
  }
}
