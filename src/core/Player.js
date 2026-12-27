import { AGE_BONUS, RESOURCES, START, TECHS } from './config.js';
import { DEFAULT_RACE, raceOf } from './Race.js';

/** What research starts from. Damage, speed and the like are factors, the second row are the Reapers' extras. */
const BASE = {
  damage: 1, armor: 0, speed: 1, range: 0, sight: 0, regen: 0, harvest: 1, capacity: 1, oil: 1,
  rush: 0, dodge: 0, cage: 0, nitro: 0, trophy: 0, grip: 0, hold: 0, burnTime: 0, burnHeat: 0, rockets: 0, mend: 0, reach: 0,
};

/** One commander in the war: race, stockpile, age, researched upgrades and running totals. */
export class Player {
  constructor(id, { name, color, incomeScale = 1, team = id, bot = false, race = DEFAULT_RACE }) {
    this.id = id; this.name = name; this.color = color; this.incomeScale = incomeScale;
    this.team = team; this.race = raceOf(race); this.bot = bot; this.surrendered = false;
    this.res = { ...START.resources };
    this.age = 1;
    this.pop = 0; this.popCap = 0;
    this.techs = new Set();
    this.researching = new Set();
    this.defeated = false;
    this.stats = { killed: 0, lost: 0, razed: 0, trained: 0, built: 0, sheep: 0, gathered: { timber: 0, steel: 0, oil: 0 } };
    this.recomputeModifiers();
  }

  recomputeModifiers() {
    const m = { ...BASE, salvage: this.race.salvage };
    for (const id of this.techs) for (const [k, v] of Object.entries(TECHS[id].effect)) m[k] += v;
    m.damage *= 1 + AGE_BONUS.damage * (this.age - 1);
    m.hp = 1 + AGE_BONUS.hp * (this.age - 1);
    this.mods = m;
  }

  canAfford(cost) { return RESOURCES.every((r) => this.res[r] >= cost[r]); }
  /** First resource the player is short of, for UI feedback. */
  shortOf(cost) { return RESOURCES.find((r) => this.res[r] < cost[r]) ?? null; }
  pay(cost) { for (const r of RESOURCES) this.res[r] -= cost[r]; }
  refund(cost, part = 1) { for (const r of RESOURCES) this.res[r] += Math.round(cost[r] * part); }
  earn(resource, amount) {
    const a = amount * this.incomeScale;
    this.res[resource] += a;
    this.stats.gathered[resource] += a;
  }
}
