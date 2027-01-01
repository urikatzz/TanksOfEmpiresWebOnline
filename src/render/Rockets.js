import * as THREE from 'three';
import { TICK } from '../core/config.js';
import { clamp } from '../core/math.js';
import { Bucket } from './UnitViews.js';
import { rocketModel } from './models/bikes.js';

/** Tiles between two puffs of the trail, before thinning for busy fields and slow machines. */
const SPACING = 0.16;
/** How much of its average speed a rocket has as it leaves the tube; it ends as much above the average. */
const KICKOFF = 0.45;
/** Height of the flight's bow, as a share of its length. */
const BOW = 0.05;
/** Where a wall is hit: height, and how far out from the middle, as a share of the building's size. */
const WALL_HEIGHT = 0.9, WALL_FACE = 0.47;
/** The same for armour, as shares of the tank's radius, the height above its middle. A blast further in would be hidden by the hull. */
const HULL_HEIGHT = 0.4, HULL_FACE = 0.85;
/** From the middle of the model back to where the flame comes out. */
const NOZZLE = 0.24;
const FLARE = [5, 2.6, 0.8];

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1), _ahead = new THREE.Vector3(0, 0, 1);

/**
 * Draws guided rockets: the body, its flame, and the smoke it leaves. WeaponSystem only knows when one
 * arrives, so the speeding up, the bow and the exact spot it hits are decided here.
 */
export class Rockets {
  /** `visible(x, z)`, `muzzle(entity)` and `centre(entity)` answer for the battle the way BattleView sees it. */
  constructor(world, fx, material, { visible, muzzle, centre }) {
    Object.assign(this, { world, fx, visible, muzzle, centre }); this.group = new THREE.Group(); this.bodies = new Bucket(rocketModel(), material, this.group);
    /** projectile -> {from, end, last, gap}. Goes away together with the projectile. */
    this.flights = new WeakMap();
  }

  flight(p) {
    let f = this.flights.get(p);
    if (!f) { const from = this.muzzle(p.shooter); this.flights.set(p, f = { from, end: null, last: from, gap: 0 }); }
    return f;
  }

  /** The spot a rocket is heading for. If the target is gone, where it was last. */
  landing(p) {
    const f = this.flight(p), t = this.world.get(p.targetId);
    if (t) f.end = t.kind === 'building' || t.kind === 'house' ? this.wall(t, p) : this.hull(t, p);
    return f.end ?? [p.tx, this.world.map.heightAt(p.tx, p.tz) + 0.3, p.tz];
  }
  /** The side of a tank that faces where the rocket came from. */
  hull(u, { sx, sz }) {
    const [x, y, z] = this.centre(u), dx = sx - x, dz = sz - z, k = (u.radius * HULL_FACE) / Math.max(Math.hypot(dx, dz), u.radius);
    return [x + dx * k, y + u.radius * HULL_HEIGHT, z + dz * k];
  }
  /** Buildings are hit on that side too; their middle is indoors. */
  wall(b, { sx, sz }) {
    const dx = sx - b.x, dz = sz - b.z, k = Math.min(1, (b.size * WALL_FACE) / Math.max(Math.abs(dx), Math.abs(dz), 0.01)), x = b.x + dx * k, z = b.z + dz * k;
    return [x, this.world.map.heightAt(x, z) + WALL_HEIGHT, z];
  }

  update(alpha, dt) {
    for (const p of this.world.weapons.projectiles) if (p.kind === 'rocket' && p.t >= 0) this.draw(p, clamp((p.t + alpha * TICK) / p.time, 0, 1), dt);
    this.bodies.flush(true);
  }

  draw(p, t, dt) {
    const f = this.flight(p), end = this.landing(p), at = this.point(f.from, end, t), before = this.point(f.from, end, Math.max(0, t - 0.04)), after = this.point(f.from, end, Math.min(1, t + 0.04));
    _d.set(after[0] - before[0], after[1] - before[1], after[2] - before[2]); if (_d.lengthSq() < 1e-8) return; _d.normalize();
    const tail = (k) => [at[0] - _d.x * k, at[1] - _d.y * k, at[2] - _d.z * k], last = f.last, nozzle = f.last = tail(NOZZLE);
    if (!this.visible(at[0], at[2])) return;
    this.bodies.push(_m.compose(_p.set(...at), _q.setFromUnitVectors(_ahead, _d), _one), 0, 0, 0, 0);
    this.fx.beams.draw(...nozzle, ...tail(NOZZLE + 0.4), 0.07, FLARE, 1);
    if (dt <= 0) return;
    this.trail(f, last, nozzle); if (Math.random() < dt * 14) this.fx.light(...nozzle, 3, 0.14);
  }

  /** Puffs at even distances, however long a frame took. */
  trail(f, a, b) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), step = SPACING / Math.max(0.3, this.fx.share);
    for (f.gap += length; f.gap >= step; f.gap -= step) { const k = clamp(1 - f.gap / (length || 1), 0, 1); this.fx.rocketPuff(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); }
  }

  /** Slow off the launcher, then faster and faster. */
  point(from, to, t) {
    const s = t * (KICKOFF + (1 - KICKOFF) * t), bow = Math.hypot(to[0] - from[0], to[2] - from[2]) * BOW * 4 * s * (1 - s);
    return [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s + bow, from[2] + (to[2] - from[2]) * s];
  }

  dispose() { this.bodies.dispose(); }
}
