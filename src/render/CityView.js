import * as THREE from 'three';
import { crumble } from './BuildingViews.js';
import { createArmyMaterial } from './materials.js';
import { rubbleModel } from './models/buildings.js';
import { cityModel } from './models/city.js';
import { Bucket } from './UnitViews.js';

/** Damage, as a share of a house's strength, at which it starts to show, and at which the house burns. */
const SCARRED = 0.12, BURNING = 0.4;
/** Seconds a house takes to come down, and how long its rubble smoulders. */
const FALL = 1.6, SMOULDER = 16;
/** How see-through a house gets when it hides a tank, how fast, and how far apart the line of sight is looked at. */
const SHEER = 0.68, FADE = 6, SIGHT_STEP = 0.25, TALLEST = 11.5;
/** Cosine and sine of a house's turn. */
const QUARTERS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Room around a house for its shadow, when it is only just outside the picture. */
const SHADOW = 4;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);

/** All houses of a city. They are drawn together by model, so a street costs little more than one house. */
export class CityView {
  /** `sees(entity)` and `visible(x, z)` ask about the player's sight. */
  constructor(world, fx, marks, { sees, visible }) {
    Object.assign(this, { world, fx, marks, sees, visible }); this.group = new THREE.Group(); this.size = world.map.size; this.detail = true; this.timer = 0;
    this.whole = createArmyMaterial({ sheer: true }); this.hurt = createArmyMaterial({ sheer: true, hurt: true }); this.buckets = new Map();
    this.views = new Map(); this.falling = []; this.rubble = []; this.tiles = new Array(this.size * this.size).fill(null);
    for (const h of world.houses) this.add(h);
    world.events.on('placed', ({ building: b }) => this.clear(b));
  }
  add(h) {
    const { map } = this.world; let y = -9; for (let z = 0; z <= h.size; z++) for (let x = 0; x <= h.size; x++) y = Math.max(y, map.vertex(h.cx + x, h.cz + z));
    const v = { h, y, model: cityModel(h.type, h.look), sheer: 0, hides: false }; this.views.set(h.id, v); this.cover(v, v);
  }
  cover({ h }, what) { for (let z = h.cz; z < h.cz + h.size; z++) this.tiles.fill(what, z * this.size + h.cx, z * this.size + h.cx + h.size); }
  /** Healthy and damaged houses look different enough to need a material each. */
  bucket(geo, mat) { const key = `${geo.uuid}${mat.uuid}`; let b = this.buckets.get(key); if (!b) this.buckets.set(key, b = new Bucket(geo, mat, this.group)); return b; }

  /** How high the walls of this house are, or 0. */
  height(h) { return this.views.get(h.id)?.model.height ?? 0; }
  /** How much of a house reacts to the pointer: only its foot while it is see-through, so the ground behind can be picked. */
  solid(h) { const v = this.views.get(h.id); return !v ? 0 : v.hides ? Math.min(1, v.model.height) : v.model.height; }
  ground(h) { return this.views.get(h.id)?.y ?? this.world.map.heightAt(h.x, h.z); }

  /** Comes down in a cloud of dust if somebody is watching. */
  collapse(h) {
    const v = this.views.get(h.id); if (!v) return; this.views.delete(h.id); this.cover(v, null);
    if (this.visible(h.x, h.z)) this.falling.push({ ...v, t: 0, next: 0, lean: (Math.random() - 0.5) * 0.3 }); else this.leave(v, SMOULDER);
  }
  /** Rubble stays until somebody builds on it. Tanks drive over it. */
  leave({ h, y }, age = 0) { this.rubble.push({ h, y, age, matrix: new THREE.Matrix4().compose(_p.set(h.x, y - 0.02, h.z), _q.setFromEuler(_e.set(0, h.turn * Math.PI / 2, 0)), _one).clone() }); this.marks.scorch(h.x, h.z, h.size * 0.72); }
  clear(b) { this.rubble = this.rubble.filter(({ h }) => h.cx >= b.cx + b.size || h.cz >= b.cz + b.size || h.cx + h.size <= b.cx || h.cz + h.size <= b.cz); }

  /** How high the roof at a point on the map is, or -Infinity where no house stands. */
  roof(x, z) { const v = x >= 0 && z >= 0 && x < this.size && z < this.size ? this.tiles[(z | 0) * this.size + (x | 0)] : null; return v ? v.y + v.model.height : -Infinity; }

  /** Marks the houses that stand between the camera and a tank. `spots` are the tanks, as {x, y, z}; `from` is the share of the way to the camera to leave out. */
  lookThrough(spots, camera) {
    for (const v of this.views.values()) v.hides = false; const { tiles, size } = this;
    for (const s of spots) {
      const dx = camera.x - s.x, dy = camera.y - s.y, dz = camera.z - s.z, flat = Math.hypot(dx, dz) || 1, step = SIGHT_STEP / flat;
      for (let k = Math.max(step, s.from ?? 0); ; k += step) { const up = dy * k, x = s.x + dx * k, z = s.z + dz * k; if (up > TALLEST || x < 0 || z < 0 || x >= size || z >= size) break; const v = tiles[(z | 0) * size + (x | 0)]; if (v && !v.hides && v.y + this.top(v, x, z) > s.y + up) v.hides = true; }
    }
  }

  /** How high this house is above its plot at a point on the map. */
  top({ h, model }, x, z) { const dx = x - h.x, dz = z - h.z, [cs, sn] = QUARTERS[h.turn]; return model.relief(dx * cs - dz * sn, dx * sn + dz * cs); }

  matrix({ h, y }, drop = 0, lean = 0, shake = 0) { return _m.compose(_p.set(h.x + shake, y - 0.02 - drop, h.z), _q.setFromEuler(_e.set(0, h.turn * Math.PI / 2, lean)), _one); }

  /** `spots` are the tanks that the player should never lose sight of. */
  update(dt, simDt, inView, spots, camera) {
    this.lookThrough(spots, camera); const burn = simDt > 0 && (this.timer -= simDt) <= 0; if (burn) this.timer = 0.16 + Math.random() * 0.1;
    for (const v of this.views.values()) {
      const { h, y, model } = v, to = v.hides ? SHEER : 0; v.sheer += (to - v.sheer) * Math.min(1, dt * FADE); if (v.sheer < 0.01) v.sheer = 0;
      if (!inView(h.x, y + model.height / 2, h.z, h.size * 0.75 + model.height / 2 + SHADOW)) continue;
      const lost = 1 - h.hp / h.maxHp, scar = Math.max(0, (lost - SCARRED) / (1 - SCARRED)); this.bucket(model.geo, scar ? this.hurt : this.whole).push(this.matrix(v), v.sheer, v.sheer, 0, scar);
      if (burn && lost > BURNING && this.visible(h.x, h.z)) for (let i = 0; i < 1 + lost * 3; i++) { const a = (i * 2.4 + h.id) % 6.28, r = h.size * 0.3; this.fx.burning(h.x + Math.cos(a) * r, y + model.height * (0.35 + 0.3 * (i % 2)), h.z + Math.sin(a) * r, 0.6 + lost); }
    }
    for (const f of this.falling) { f.t += simDt; const k = Math.min(1, f.t / FALL); this.bucket(f.model.geo, this.hurt).push(this.matrix(f, k * k * (f.model.height + 0.8), k * f.lean, Math.sin(f.t * 50) * 0.05), 0, 0, 0, 0.9); if (simDt > 0) crumble(this.fx, f, f.h, simDt); if (k === 1) this.leave(f); }
    this.falling = this.falling.filter((f) => f.t < FALL);
    for (const r of this.rubble) {
      const { h } = r; r.age += simDt; if (!inView(h.x, r.y, h.z, h.size)) continue; this.bucket(rubbleModel(h.size), this.whole).push(r.matrix, 0, 0, 0, 0);
      if (r.age < SMOULDER && this.visible(h.x, h.z) && Math.random() < simDt * 5) this.fx.burning(h.x + (Math.random() - 0.5) * h.size * 0.7, r.y + 0.3, h.z + (Math.random() - 0.5) * h.size * 0.7, 1);
    }
    for (const b of this.buckets.values()) b.flush(this.detail);
  }
  /** Models are kept for the next battle; only what belongs to this one goes. */
  dispose() { for (const b of this.buckets.values()) { b.group.remove(b.mesh); b.release(b.mesh); } this.whole.dispose(); this.hurt.dispose(); }
}
