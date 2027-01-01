import { armorClass, edgeDistance } from '../Entities.js';
import { hypot } from '../dmath.js';

const PULSE = 0.5;

/** Burning ground. Torch Bikes lay it behind them while they fight; it hurts enemies and never friends. */
export class FireSystem {
  constructor(world) { this.world = world; this.patches = []; this.timer = PULSE; }

  update(dt) {
    for (const u of this.world.units) if (u.def.trail) this.lay(u);
    for (const p of this.patches) p.left -= dt;
    if (this.patches.some((p) => p.left <= 0)) this.patches = this.patches.filter((p) => p.left > 0);
    if ((this.timer -= dt) > 0) return;
    this.timer += PULSE;
    if (this.patches.length) this.burn();
  }

  lay(u) {
    if (!u.weapon.targetId) { u.lastFire = null; return; }
    const { every, radius } = u.def.trail, life = u.def.trail.life * (1 + u.player.mods.burnTime), last = u.lastFire;
    if (last && hypot(u.x - last.x, u.z - last.z) < every) return;
    u.lastFire = { x: u.x, z: u.z };
    this.patches.push({ x: u.x, z: u.z, r: radius, left: life, life, by: u });
  }

  /** However many flames overlap, each victim burns once per pulse. That keeps a whole pack from stacking. */
  burn() {
    const w = this.world, burning = new Map();
    for (const p of this.patches) {
      const catches = (t) => { if (t.alive && t.team !== p.by.team && !burning.has(t) && p.by.def.trail.bonus[armorClass(t)] > 0 && edgeDistance(p.x, p.z, t) < p.r) burning.set(t, p.by); };
      w.movement.hash.query(p.x, p.z, p.r + 1.2, catches);
      for (const b of w.buildings) catches(b); for (const h of w.houses) catches(h); w.traffic.near(p.x, p.z, p.r + 1, catches);
    }
    for (const [t, by] of burning) { const { dps, bonus } = by.def.trail, { damage, burnHeat } = by.player.mods; w.damage(t, dps * PULSE * damage * (1 + burnHeat) * bonus[armorClass(t)], by); }
  }
}
