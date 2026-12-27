import { SHEEP } from '../config.js';

/** Further than any vehicle is noticed from. */
const REACH = 5;

/** Ties the herd to the battle: vehicles and blasts reach the sheep, and whoever kills one is paid. */
export class HerdSystem {
  constructor(world) {
    this.world = world; const { herd, events } = world;
    this.near = (x, z, fn) => world.movement.hash.query(x, z, REACH, (u) => { if (u.alive && !u.def.fly) fn(u); });
    this.unseen = (x, z) => !world.players.some((p) => world.vision.isVisible(p.id, x, z));
    events.on('fire', ({ shooter: s }) => herd.bang(s.x, s.z, 0, 3.5));
    events.on('impact', ({ x, z, splash, shooter }) => herd.bang(x, z, splash > 0.6 ? splash * 0.7 : 0, 4, shooter));
    events.on('destroyed', ({ entity: e, attacker }) => herd.bang(e.x, e.z, e.def.fly ? 0 : e.radius * 1.2, 7, attacker));
    herd.events.on('killed', ({ by }) => { if (!by) return; by.player.earn('oil', SHEEP.oil); by.player.stats.sheep++; });
  }
  update(dt) { this.world.herd.update(dt, this.near, this.unseen); }
}
