import { CALLS } from '../config.js';
import { atan2, cos, sin } from '../dmath.js';
import { Plane } from '../Entities.js';

/** How far from its target a plane comes into being and leaves again: outside any picture. */
const OUTSIDE = 55;
/** How far to look for ground when somebody comes down on a rock, in a lake or on a roof. */
const LANDING = 12;

/**
 * Planes called in from off the map. A building with a `call` fills up over time; once full, it can
 * send its planes to a spot. They fly in from the building's side in a straight line and let go of
 * one thing after another: bombs that go off, or riders on their bikes who become units when they touch the ground.
 * What falls where is settled at the moment of the call. A plane that is shot down takes with it
 * whatever it has not let go of yet.
 */
export class CallSystem {
  constructor(world) { this.world = world; this.flights = []; }

  update(dt) {
    for (const b of this.world.buildings) if (b.complete && b.def.call) this.fill(b, dt);
    for (const f of this.flights) {
      f.t += dt; for (const p of f.planes) this.track(f, p.lane, f.t, p);
      while (f.next < f.drops.length && f.drops[f.next].at <= f.t) this.land(f, f.drops[f.next++]);
    }
    const over = (f) => f.t >= f.life || (f.next >= f.drops.length && !f.planes.some((p) => p.alive));
    for (const f of this.flights) if (over(f)) for (const p of f.planes) if (p.alive) this.world.remove(p);
    this.flights = this.flights.filter((f) => !over(f));
  }

  /** Where the plane of a lane is at time t of its flight: far enough ahead of its marks for things to fall there. */
  track({ def, x, z, heading }, lane, t, out = {}) {
    const along = def.speed * (t - def.delay - def.lag * Math.abs(lane)) - def.length / 2 - def.carry, side = lane * def.gap, sn = sin(heading), cs = cos(heading);
    out.x = x + sn * along + cs * side; out.z = z + cs * along - sn * side; out.along = along; return out;
  }
  /** A plane has been shot down. What already falls comes down as planned. */
  lost(plane) {
    const f = this.flights.find((q) => q.planes.includes(plane)); if (!f) return;
    f.drops = f.drops.filter((d, i) => i < f.next || d.lane !== plane.lane || f.t >= d.at - f.def.fall);
  }

  fill(b, dt) {
    const { charge } = CALLS[b.def.call]; if (b.charge >= charge) return;
    b.charge = Math.min(charge, b.charge + dt);
    if (b.charge >= charge) this.world.events.emit('charged', { building: b });
  }

  /** How many riders the player's tank limit still has room for. */
  room(player, call) { return Math.min(call.planes * call.each, Math.max(0, player.popCap - player.pop)); }
  /** Riders in the air already count towards the limit, or it could be passed while they fall. */
  airborne(player) { return this.flights.reduce((n, f) => n + (f.player === player && f.def.unit ? f.drops.length - f.next : 0), 0); }

  launch(b, x, z) {
    const def = CALLS[b.def.call], heading = atan2(x - b.x, z - b.z), drops = this.plan(b.player, def, x, z, heading);
    const last = def.lag * (def.planes - 1) / 2, leaves = def.delay + last + (def.length / 2 + def.carry + OUTSIDE) / def.speed;
    const planes = Array.from({ length: def.planes }, (_, i) => new Plane(this.world.nextId++, def, b.player, i - (def.planes - 1) / 2)); for (const p of planes) this.world.byId.set(p.id, p);
    const f = { id: this.world.nextId++, type: b.def.call, def, by: b, player: b.player, owner: b.owner, team: b.team, x, z, heading, t: 0, life: Math.max(leaves, drops.at(-1).at + 0.1), planes, drops, next: 0 };
    b.charge = 0; this.flights.push(f); if (def.unit) b.player.pop += drops.length;
    this.world.events.emit('called', { flight: f });
    return f;
  }

  /** Where and when everything comes down, earliest first. The outer planes trail behind the leader. */
  plan(player, def, x, z, heading) {
    const { rng } = this.world, sn = sin(heading), cs = cos(heading), drops = [];
    for (let row = 0; row < def.each; row++) for (let i = 0; i < def.planes; i++) {
      const lane = i - (def.planes - 1) / 2, along = def.each > 1 ? row / (def.each - 1) : 0.5;
      const d = (along - 0.5) * def.length + (rng.next() - 0.5) * def.scatter, side = lane * def.gap + (rng.next() - 0.5) * def.scatter;
      drops.push({ lane, x: x + sn * d + cs * side, z: z + cs * d - sn * side, at: def.delay + def.lag * Math.abs(lane) + (along * def.length) / def.speed + def.fall });
    }
    drops.sort((a, b) => a.at - b.at); // stable, so equal everywhere
    return def.unit ? drops.slice(0, this.room(player, def)) : drops;
  }

  land(f, d) {
    const w = this.world, { weapon, unit } = f.def;
    if (weapon) { w.events.emit('impact', { x: d.x, z: d.z, kind: weapon.kind, splash: weapon.splash, target: null, shooter: f.by }); w.weapons.splash(d.x, d.z, weapon.splash, weapon, f.by, null); return; }
    const p = w.nav.nearestFree(d.x, d.z, LANDING); if (!p) return;
    const u = w.addUnit(unit, f.owner, w.nav.freeAt(d.x, d.z) ? d.x : p.x, w.nav.freeAt(d.x, d.z) ? d.z : p.z, f.heading);
    f.player.stats.trained++; w.events.emit('landed', { unit: u, flight: f });
  }
}
