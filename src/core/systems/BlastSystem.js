import { edgeDistance } from '../Entities.js';

/** Things that blow up when they are destroyed, such as petrol stations. The blast spares nobody, and may set off the next one. */
export class BlastSystem {
  constructor(world) { this.world = world; world.events.on('destroyed', ({ entity: e, attacker }) => { if (e.def.blast) this.pending.push({ e, attacker }); }); this.pending = []; }

  /** One tick later, so that a chain of them goes off one after another. */
  update() { for (const { e, attacker } of this.pending.splice(0)) this.burst(e, attacker); }

  burst(e, attacker) {
    const w = this.world, { radius, damage } = e.def.blast, hits = [], reach = e.radius + radius, near = (t) => { if (t.alive && !t.def.fly && edgeDistance(e.x, e.z, t) < reach) hits.push(t); };
    w.events.emit('burst', { x: e.x, z: e.z, radius: reach }); w.movement.hash.query(e.x, e.z, reach + 1.2, near);
    for (const b of w.buildings) near(b); for (const h of w.houses) near(h); w.traffic.near(e.x, e.z, reach + 1, near);
    for (const t of hits) w.damage(t, damage * (1 - 0.6 * (edgeDistance(e.x, e.z, t) / reach)), attacker);
  }
}
