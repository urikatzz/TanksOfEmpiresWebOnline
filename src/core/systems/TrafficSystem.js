import { hypot } from '../dmath.js';
import { SpatialHash } from './MovementSystem.js';

/** How much of a vehicle and of a car have to overlap before the car gives in: brushing past leaves it alone. */
const TREAD = 0.9, GIVE = 0.6;
/** Wider than any vehicle and a car together. */
const REACH = 3;

/** The parked cars of a city. They are in nobody's way: whatever drives into one flattens it. */
export class TrafficSystem {
  constructor(world) { this.world = world; this.cars = []; this.hash = new SpatialHash(world.map.size); }

  add(...cars) { this.cars.push(...cars); this.hash.rebuild(this.cars); }
  /** Not while going through near(). */
  remove(car) { this.cars = this.cars.filter((c) => c !== car); this.hash.rebuild(this.cars); }
  /** Calls `fn` for the cars around a point, and for some that are a little further away. */
  near(x, z, r, fn) { if (this.cars.length) this.hash.query(x, z, r, fn); }

  update() {
    if (!this.cars.length) return;
    const hits = new Map();
    for (const u of this.world.units) if (!u.def.fly) this.near(u.x, u.z, REACH, (c) => { if (!hits.has(c) && hypot(c.x - u.x, c.z - u.z) < u.radius * TREAD + c.radius * GIVE) hits.set(c, u); });
    for (const [car, unit] of hits) { this.world.remove(car); this.world.events.emit('flattened', { car, unit }); }
  }
}
