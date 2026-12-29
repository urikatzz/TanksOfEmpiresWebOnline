/** Routes shown at once: more would only be a tangle. Path searches per frame, so that selecting an army never causes a hitch. */
const SHOWN = 24, SEARCHES = 2;
/** A planned leg is searched again once either end has moved this far, or after this many seconds, as buildings may have come in the way. */
const DRIFT = 2, FRESH = 3;

const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Is a unit driving to `goal` on its way to this stop, and not, say, chasing somebody it met? */
const leadsTo = (goal, stop) => (goal.px === undefined ? goal.x0 === stop.goal.x0 && goal.z0 === stop.goal.z0 : Math.hypot(goal.px - stop.x, goal.pz - stop.z) < DRIFT);

/**
 * Works out the way units will take through the order they are carrying out and all that are queued.
 * The leg being driven is the unit's real path; later ones are searched ahead of time and remembered.
 * It only reads the world, so it is safe in online battles.
 */
export class Routes {
  constructor(world) { this.world = world; this.known = new WeakMap(); this.searches = 0; }

  /** Legs as {order, points, stop}, first to last for each unit. `where` gives the place a unit is drawn at. Call once per frame. */
  of(units, where = (u) => u) {
    this.searches = SEARCHES;
    return units.filter((u) => !u.idle).slice(0, SHOWN).flatMap((u) => this.legs(u, where(u)));
  }

  legs(u, start) {
    const legs = []; let from = { x: start.x, z: start.z };
    for (const order of [u.order, ...u.queue]) {
      if (!order) continue;
      order.stops(u, this.world).forEach((stop, i) => {
        const memory = this.memory(order, i), path = (order === u.order && i === 0 && this.driven(u, stop, memory)) || this.planned(u, from, stop, memory);
        legs.push({ order, stop, points: [from, ...path] }); from = path.at(-1) ?? from;
      });
    }
    return legs;
  }

  /** What is remembered about one leg. It goes when the order does. */
  memory(order, i) {
    let legs = this.known.get(order); if (!legs) this.known.set(order, legs = []);
    return (legs[i] ??= { path: null, from: null, to: null, at: 0 });
  }

  /** What is left of the path the unit is on, or null if it is not heading for this stop. */
  driven({ mover: m }, stop, memory) {
    if (!m.goal || !leadsTo(m.goal, stop)) return null;
    // While a new path is being searched, which happens often behind a moving target, the last one stays on screen.
    return m.path ? (memory.path = m.path.slice(m.i)) : memory.path ?? [];
  }

  planned(u, from, stop, memory) {
    if (u.def.fly) return [{ x: stop.x, z: stop.z }]; // nothing is in the way up there
    const { time } = this.world, stale = !memory.from || apart(memory.from, from) > DRIFT || apart(memory.to, stop) > DRIFT || time - memory.at > FRESH;
    if (stale && this.searches > 0) {
      this.searches--;
      Object.assign(memory, { path: this.world.movement.preview(from.x, from.z, stop.goal), from, to: { x: stop.x, z: stop.z }, at: time });
    }
    return memory.path ?? [{ x: stop.x, z: stop.z }]; // a straight line until its turn comes
  }
}
