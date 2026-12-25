import { atan2, cos, hypot, sin } from '../dmath.js';

/**
 * What a unit does once its target is in range. AttackOrder brings it there, then hands over with
 * engage(); while holdsOff() is true it stays away on purpose and the order does not close in again.
 */
class Tactic {
  engage() {}
  holdsOff() { return false; }
}

/** Tanks: plant the tracks and shoot. */
class Stand extends Tactic { engage(u) { u.mover.stop(); } }

const STEP = 0.9, RENEW = 1.7, CROWD = 1.5;
/** Ring sizes as shares of the gun's range, best first. */
const RINGS = [0.68, 0.85, 0.5];

/** Bikes: ride rings around the target, turning back where the way is blocked or full of enemies. */
class Circle extends Tactic {
  constructor() { super(); this.side = 1; this.leg = null; }
  engage(u, t, w) {
    const m = u.mover, next = m.path?.[m.i];
    // Pick the next leg before this one ends: slowing down at every corner would cost the bonus for speed.
    if (this.leg && m.path === this.leg && next && hypot(next.x - u.x, next.z - u.z) > RENEW) return;
    const a = atan2(u.x - t.x, u.z - t.z);
    for (const side of [this.side, -this.side]) for (const ring of RINGS) {
      const r = t.radius + Math.max(1.2, u.range * ring);
      const x = t.x + sin(a + side * STEP) * r, z = t.z + cos(a + side * STEP) * r;
      if (!this.open(u, t, x, z, w)) continue;
      this.side = side; w.movement.ride(u, x, z); this.leg = m.path;
      return;
    }
    this.leg = null; m.stop(); // boxed in: fight from here
  }
  open(u, t, x, z, w) {
    if (!w.nav.clear(u.x, u.z, x, z)) return false;
    let crowded = false;
    w.movement.hash.query(x, z, CROWD, (n) => { if (n !== t && n.alive && n.weapon && n.team !== u.team && hypot(n.x - x, n.z - z) < CROWD) crowded = true; });
    return !crowded;
  }
}

/** `ESCAPE` must stay within what a Quad can see, or it would lose its target on the way out. */
const READY = 0.3, ESCAPE = 1.6;

/** Rocket Quads: empty the rack, get out of reach, come back loaded. */
class Raid extends Tactic {
  loaded(u) { return u.weapon.cooldown < u.weapon.def.reload * READY; }
  engage(u, t, w) {
    if (this.loaded(u)) { u.mover.stop(); return; }
    this.leaving = true;
    const k = (t.radius + u.range + ESCAPE) / Math.max(0.1, hypot(u.x - t.x, u.z - t.z)), S = w.map.size - 1, inside = (v) => Math.min(S, Math.max(1, v));
    const p = w.nav.nearestFree(inside(t.x + (u.x - t.x) * k), inside(t.z + (u.z - t.z) * k), 5);
    if (p) w.movement.go(u, { x0: Math.floor(p.x), z0: Math.floor(p.z), x1: Math.floor(p.x), z1: Math.floor(p.z), px: p.x, pz: p.z });
  }
  holdsOff(u) {
    if (this.leaving && this.loaded(u)) { this.leaving = false; u.mover.stop(); }
    return !!this.leaving;
  }
}

const TACTICS = { stand: Stand, circle: Circle, raid: Raid };
export const tacticFor = (u) => new TACTICS[u.def.tactic ?? 'stand']();
