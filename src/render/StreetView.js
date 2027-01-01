import * as THREE from 'three';
import { PAVING, STREET } from '../core/City.js';
import { Rng } from '../core/math.js';
import { CARS, carKind, carModel, furnitureModel } from './models/city.js';
import { Bucket } from './UnitViews.js';

/** Steps between street lamps, and how near a tank has to come to knock something over or to flatten a burnt-out car. */
const LAMP_EVERY = 6, BUMP = 0.15, CAR = 0.23;
/** How long it takes to fall over, how flat a tank leaves a car, how far one sinks when it burns out, and for how long it burns. */
const TOPPLE = 0.5, FLAT = 0.36, SUNK = 0.84, BURN = 7;
/** Room for props around a tile when looking for what a tank touches, and how far a blast does damage. */
const CELL = 4, BLAST = 1.3;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _axis = new THREE.Vector3();

/**
 * What stands along the streets. Cars are part of the battle, and this draws them and what is left of them. Lamps,
 * traffic lights, benches and hydrants live only in this view, like the wild animals, and tanks knock them over.
 * Whatever happens out of the player's sight shows only once they look again: it would give away a route.
 */
export class StreetView {
  constructor(world, fx, material, { visible, sees }) {
    Object.assign(this, { world, fx, visible, sees }); this.group = new THREE.Group(); this.detail = true; this.props = []; this.cells = new Map();
    this.models = [...Array.from({ length: CARS }, (_, i) => carModel(i)), ...['lamp', 'signal', 'bench', 'hydrant'].map(furnitureModel)]; this.buckets = this.models.map((g) => new Bucket(g, material, this.group));
    this.parked = new Map(world.traffic.cars.map((c) => [c.id, this.put(carKind(c.look), c.x, c.z, c.heading, c)])); this.furnish(world.map.city, new Rng(world.map.seed + 78));
    world.events.on('flattened', ({ car, unit }) => this.lose(car, { heading: unit.heading, flat: true }));
    world.events.on('impact', ({ x, z, splash }) => { if (splash > 0.6) this.blast(x, z, splash * BLAST); }); world.events.on('burst', ({ x, z, radius }) => this.blast(x, z, radius));
    world.events.on('destroyed', ({ entity: e }) => { if (e.kind === 'house') this.blast(e.x, e.z, e.size * 0.75); else if (e.kind === 'car') this.lose(e, { heading: e.heading, flat: false }); }); world.events.on('placed', ({ building: b }) => this.clear(b));
  }

  put(model, x, z, turn, car = null) {
    const p = { model, car, x, z, y: this.world.map.heightAt(x, z), turn, down: -1, heading: 0, burning: 0, burnt: false, hurt: 0, fate: null }, k = `${(x / CELL) | 0},${(z / CELL) | 0}`; this.props.push(p); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(p); return p;
  }
  furnish(city, rng) {
    const S = city.size, [LAMP, SIGNAL, BENCH, HYDRANT] = [CARS, CARS + 1, CARS + 2, CARS + 3], is = (x, z, kind) => x >= 0 && z >= 0 && x < S && z < S && city.paved(x | 0, z | 0) === kind;
    // Along a street that runs along z at `c`: `at` turns (across, along) into a place on the map.
    const line = (c, at, heading) => {
      for (const side of [-1, 1]) {
        const walk = c + side * (STREET + 0.3), free = (t, kind, across) => is(...at(across, t), kind);
        for (let t = 2 + (side > 0 ? LAMP_EVERY / 2 : 0), n = 0; t < S - 1; t += LAMP_EVERY, n++) { if (!free(t, PAVING.walk, walk)) continue; const facing = heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2); this.put(LAMP, ...at(walk, t), facing); if (rng.next() < 0.35 && free(t + 1.5, PAVING.walk, walk)) this.put(rng.next() < 0.6 ? BENCH : HYDRANT, ...at(walk + side * 0.35, t + 1.5), facing + Math.PI); }
      }
    };
    for (const c of city.x) line(c, (a, t) => [a, t], 0); for (const c of city.z) line(c, (a, t) => [t, a], Math.PI / 2);
    for (const x of city.x) for (const z of city.z) { const r = STREET + 0.28; if ([[x - r, z], [x + r, z], [x, z - r], [x, z + r]].every(([p, q]) => is(p, q, PAVING.road))) { this.put(SIGNAL, x + r, z + r, 0); this.put(SIGNAL, x - r, z - r, Math.PI); this.put(SIGNAL, x + r, z - r, Math.PI / 2); this.put(SIGNAL, x - r, z + r, -Math.PI / 2); } }
  }

  near(x, z, r, fn) { const a = ((x - r) / CELL) | 0, b = ((x + r) / CELL) | 0, c = ((z - r) / CELL) | 0, d = ((z + r) / CELL) | 0; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const p of this.cells.get(`${i},${j}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < r) fn(p); }
  /** A car is no longer part of the battle. What became of it is its `fate` until the player sees it. */
  lose(car, fate) { const p = this.parked.get(car.id); if (!p) return; this.parked.delete(car.id); if (!this.visible(p.x, p.z)) { p.fate = fate; return; } if (fate.flat) this.hit(p, fate.heading); else this.ignite(p); }
  /** Something the player finds as it is, with no sparks. */
  find(p) { if (p.fate.flat) p.down = TOPPLE; else p.burnt = true; p.fate = null; }
  ignite(p) { p.burnt = true; p.burning = BURN; this.fx.chunks(p.x, p.y + 0.3, p.z, 8, [0.3, 0.32, 0.34], 4); this.fx.sparks(p.x, p.y + 0.3, p.z, 10); }
  /** Falls over or is flattened. `heading` is the way it falls. */
  hit(p, heading) {
    if (p.down >= 0) return; p.down = 0; p.heading = heading; const y = p.y + 0.3; this.fx.sparks(p.x, y, p.z, p.car ? 10 : 4); this.fx.dust(p.x, p.z, 0.5, 0.3); if (p.car) this.fx.chunks(p.x, y, p.z, 6, [0.3, 0.32, 0.34], 3);
  }
  /** Cars are not in here: the battle decides which of them a blast destroys. */
  blast(x, z, r) { if (this.visible(x, z)) this.near(x, z, r, (p) => { if (!p.car) this.hit(p, Math.atan2(p.x - x, p.z - z)); }); }
  clear(b) { const gone = (p) => p.x > b.cx - 0.3 && p.z > b.cz - 0.3 && p.x < b.cx + b.size + 0.3 && p.z < b.cz + b.size + 0.3; this.props = this.props.filter((p) => !gone(p)); for (const [k, l] of this.cells) this.cells.set(k, l.filter((p) => !gone(p))); }

  update(dt, inView) {
    if (dt > 0) for (const u of this.world.units) if (!u.def.fly && this.sees(u)) this.near(u.x, u.z, u.radius + CAR, (p) => { if (p.down < 0 && (!p.car || p.burnt) && Math.hypot(p.x - u.x, p.z - u.z) < u.radius * 0.9 + (p.car ? CAR : BUMP)) this.hit(p, u.heading); });
    for (const p of this.props) {
      if (p.down >= 0) p.down += dt;
      if (p.burning > 0) { p.burning -= dt; if (dt > 0 && Math.random() < dt * 6 && this.visible(p.x, p.z)) this.fx.burning(p.x, p.y + 0.2, p.z, 0.6); }
      if (!inView(p.x, p.y + 0.6, p.z, 1.6)) continue;
      if (p.car && this.visible(p.x, p.z)) { if (p.fate) this.find(p); p.hurt = 1 - Math.max(0, p.car.hp) / p.car.maxHp; }
      const k = p.down < 0 ? 0 : Math.min(1, p.down / TOPPLE), q = k * k; _q.setFromEuler(_e.set(0, p.turn, 0)); _p.set(p.x, p.y, p.z); _s.set(1, 1, 1);
      if (p.car) _s.set(1 + 0.12 * q, (p.burnt ? SUNK : 1) * (1 - q) + FLAT * q, 1 + 0.05 * q); else if (q) { _axis.set(Math.cos(p.heading), 0, -Math.sin(p.heading)); _q.premultiply(_r.setFromAxisAngle(_axis, q * 1.5)); _p.y += 0.04 * q; }
      this.buckets[p.model].push(_m.compose(_p, _q, _s), 0, 0, p.burnt ? 0.85 : p.car ? Math.max(0.3 * q, 0.5 * p.hurt) : 0, 0);
    }
    for (const b of this.buckets) b.flush(this.detail);
  }
  dispose() { for (const b of this.buckets) { b.group.remove(b.mesh); b.release(b.mesh); } }
}
