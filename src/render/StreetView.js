import * as THREE from 'three';
import { PAVING, STREET } from '../core/City.js';
import { Rng } from '../core/math.js';
import { CARS, carModel, furnitureModel } from './models/city.js';
import { Bucket } from './UnitViews.js';

/** Steps between parked cars, and how many of the places are taken. */
const BAY = 1.7, PARKED = 0.42;
/** Steps between street lamps, and how near a tank has to come to knock something over or to flatten a car. */
const LAMP_EVERY = 6, BUMP = 0.25, CAR = 0.38;
/** How long it takes to fall over, and how flat a tank leaves a car. */
const TOPPLE = 0.5, FLAT = 0.36;
/** Room for props around a tile when looking for what a tank touches, and how far a blast does damage. */
const CELL = 4, BLAST = 1.3;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _axis = new THREE.Vector3();

/**
 * Parked cars, lamps, traffic lights, benches and hydrants. Like the wild animals they live only in this
 * view and never get in anybody's way, so they cannot break an online battle. Tanks flatten cars and knock
 * over the rest, but only where the player can see it: otherwise the damage would give away a route.
 */
export class StreetView {
  constructor(world, fx, material, { visible, sees }) {
    Object.assign(this, { world, fx, visible, sees }); this.group = new THREE.Group(); this.detail = true; this.props = []; this.cells = new Map();
    this.models = [...Array.from({ length: CARS }, (_, i) => carModel(i)), ...['lamp', 'signal', 'bench', 'hydrant'].map(furnitureModel)]; this.buckets = this.models.map((g) => new Bucket(g, material, this.group));
    this.furnish(world.map.city, new Rng(world.map.seed + 77));
    world.events.on('impact', ({ x, z, splash }) => { if (splash > 0.6) this.blast(x, z, splash * BLAST); }); world.events.on('burst', ({ x, z, radius }) => this.blast(x, z, radius));
    world.events.on('destroyed', ({ entity: e }) => { if (e.kind === 'house') this.blast(e.x, e.z, e.size * 0.75); }); world.events.on('placed', ({ building: b }) => this.clear(b));
  }

  put(model, x, z, turn) {
    const p = { model, car: model < CARS, x, z, y: this.world.map.heightAt(x, z), turn, down: -1, heading: 0, burning: 0 }, k = `${(x / CELL) | 0},${(z / CELL) | 0}`; this.props.push(p); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(p);
  }
  furnish(city, rng) {
    const S = city.size, [LAMP, SIGNAL, BENCH, HYDRANT] = [CARS, CARS + 1, CARS + 2, CARS + 3], is = (x, z, kind) => x >= 0 && z >= 0 && x < S && z < S && city.paved(x | 0, z | 0) === kind;
    // Along a street that runs along z at `c`: `at` turns (across, along) into a place on the map.
    const line = (c, at, heading) => {
      for (const side of [-1, 1]) {
        const kerb = c + side * (STREET - 0.38), walk = c + side * (STREET + 0.3), free = (t, kind, across) => is(...at(across, t), kind);
        for (let t = rng.range(0.8, 2); t < S - 1; t += BAY) { const clear = [-1.6, 0, 1.6].every((d) => free(t + d, PAVING.walk, walk)); if (clear && free(t, PAVING.road, kerb) && rng.next() < PARKED) this.put(rng.int(0, CARS - 1), ...at(kerb + rng.range(-0.04, 0.04), t), heading + (side > 0 ? 0 : Math.PI) + rng.range(-0.05, 0.05)); }
        for (let t = 2 + (side > 0 ? LAMP_EVERY / 2 : 0), n = 0; t < S - 1; t += LAMP_EVERY, n++) { if (!free(t, PAVING.walk, walk)) continue; const facing = heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2); this.put(LAMP, ...at(walk, t), facing); if (rng.next() < 0.35 && free(t + 1.5, PAVING.walk, walk)) this.put(rng.next() < 0.6 ? BENCH : HYDRANT, ...at(walk + side * 0.35, t + 1.5), facing + Math.PI); }
      }
    };
    for (const c of city.x) line(c, (a, t) => [a, t], 0); for (const c of city.z) line(c, (a, t) => [t, a], Math.PI / 2);
    for (const x of city.x) for (const z of city.z) { const r = STREET + 0.28; if ([[x - r, z], [x + r, z], [x, z - r], [x, z + r]].every(([p, q]) => is(p, q, PAVING.road))) { this.put(SIGNAL, x + r, z + r, 0); this.put(SIGNAL, x - r, z - r, Math.PI); this.put(SIGNAL, x + r, z - r, Math.PI / 2); this.put(SIGNAL, x - r, z + r, -Math.PI / 2); } }
  }

  near(x, z, r, fn) { const a = ((x - r) / CELL) | 0, b = ((x + r) / CELL) | 0, c = ((z - r) / CELL) | 0, d = ((z + r) / CELL) | 0; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const p of this.cells.get(`${i},${j}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < r) fn(p); }
  /** `heading` is the way something falls. */
  hit(p, heading, burning = 0) {
    if (p.down >= 0) return; p.down = 0; p.heading = heading; p.burning = burning; const y = p.y + 0.3; this.fx.sparks(p.x, y, p.z, p.car ? 10 : 4); this.fx.dust(p.x, p.z, 0.5, 0.3); if (p.car) this.fx.chunks(p.x, y, p.z, 6, [0.3, 0.32, 0.34], 3);
  }
  blast(x, z, r) { if (this.visible(x, z)) this.near(x, z, r, (p) => this.hit(p, Math.atan2(p.x - x, p.z - z), p.car ? 7 : 0)); }
  clear(b) { const gone = (p) => p.x > b.cx - 0.3 && p.z > b.cz - 0.3 && p.x < b.cx + b.size + 0.3 && p.z < b.cz + b.size + 0.3; this.props = this.props.filter((p) => !gone(p)); for (const [k, l] of this.cells) this.cells.set(k, l.filter((p) => !gone(p))); }

  update(dt, inView) {
    if (dt > 0) for (const u of this.world.units) if (!u.def.fly && this.sees(u)) this.near(u.x, u.z, u.radius + CAR, (p) => { if (p.down < 0 && Math.hypot(p.x - u.x, p.z - u.z) < u.radius * 0.9 + (p.car ? CAR : BUMP) * 0.6) this.hit(p, u.heading); });
    for (const p of this.props) {
      if (p.down >= 0) { p.down += dt; if (p.burning > 0) { p.burning -= dt; if (dt > 0 && Math.random() < dt * 6 && this.visible(p.x, p.z)) this.fx.burning(p.x, p.y + 0.2, p.z, 0.6); } }
      if (!inView(p.x, p.y + 0.6, p.z, 1.6)) continue; const k = p.down < 0 ? 0 : Math.min(1, p.down / TOPPLE), q = k * k; _q.setFromEuler(_e.set(0, p.turn, 0)); _p.set(p.x, p.y, p.z); _s.set(1, 1, 1);
      if (p.car) _s.set(1 + 0.12 * q, 1 - (1 - FLAT) * q, 1 + 0.05 * q); else if (q) { _axis.set(Math.cos(p.heading), 0, -Math.sin(p.heading)); _q.premultiply(_r.setFromAxisAngle(_axis, q * 1.5)); _p.y += 0.04 * q; }
      this.buckets[p.model].push(_m.compose(_p, _q, _s), 0, 0, p.car && p.down >= 0 ? (p.burning || p.charred ? 0.85 : 0.3) * q : 0, 0); if (p.burning > 0) p.charred = true;
    }
    for (const b of this.buckets) b.flush(this.detail);
  }
  dispose() { for (const b of this.buckets) { b.group.remove(b.mesh); b.release(b.mesh); } }
}
