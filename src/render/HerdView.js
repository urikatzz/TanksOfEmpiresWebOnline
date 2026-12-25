import * as THREE from 'three';
import { natureMaterial } from './NatureView.js';
import { NECK, sheepModel } from './models/sheep.js';

const MAX = 260, SMEAR = 9;
const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const FLEECE = new THREE.Color(1, 1, 1), BLACK = new THREE.Color(0.13, 0.12, 0.12), BLOODY = new THREE.Color(0.24, 0.045, 0.04);

/**
 * Draws a Herd, and the mess when one is run over: a burst, a stain that stays, a flat carcass, and
 * blood carried on by the wheel that did it. Whatever happens out of the player's sight is only shown
 * once they look there, or a fresh stain would give away where the enemy drives.
 */
export class HerdView {
  constructor(world, herd, fx, marks, visible, rutsOf) {
    Object.assign(this, { world, herd, fx, marks, visible, rutsOf }); this.group = new THREE.Group(); this.stains = []; this.bloody = new Map();
    const model = sheepModel(), mat = natureMaterial(), part = (geo) => { const m = new THREE.InstancedMesh(geo, mat, MAX); m.setColorAt(0, FLEECE); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m; };
    this.body = part(model.body); this.head = part(model.head);
    herd.events.on('crushed', ({ sheep: s, unit: u, side }) => { this.die(s, u.heading, u.mover.speed, side); this.bloody.set(u.id, { u, side, left: SMEAR, x: u.x, z: u.z }); });
    herd.events.on('blasted', ({ sheep: s }) => this.die(s, Math.random() * 6.28, 2));
    const { events } = world;
    events.on('fire', ({ shooter: s }) => herd.bang(s.x, s.z, 0, 3.5));
    events.on('impact', ({ x, z, splash }) => herd.bang(x, z, splash > 0.6 ? splash * 0.7 : 0, 4));
    events.on('destroyed', ({ entity: e }) => herd.bang(e.x, e.z, e.def?.fly ? 0 : e.radius * 1.2, 7));
  }

  die(s, heading, speed, side = 0) { if (this.visible(s.x, s.z)) this.fx.gore(s.x, s.z, heading, speed, side, s.size); this.stains.push({ x: s.x, z: s.z, r: 0.68 * s.size, heading }); }

  update(dt, inView) {
    if (dt > 0) { this.herd.update(dt, this.world.units, (x, z) => !this.visible(x, z) || !inView(x, 0, z, 6)); this.stain(); this.smear(); }
    let n = 0; const add = (s) => { if (n < MAX && this.visible(s.x, s.z) && inView(s.x, 0, s.z, 1.5)) this.pose(n++, s); };
    this.herd.dead.forEach(add); this.herd.sheep.forEach(add);
    for (const m of [this.body, this.head]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  }

  pose(i, s) {
    const y = this.world.map.heightAt(s.x, s.z), k = s.size, run = Math.min(1, s.speed / 1.4), hop = Math.abs(Math.sin(s.stride * 7)), flat = s.dead;
    _p.set(s.x, y + (flat ? 0.012 : hop * 0.07 * run), s.z); _q.setFromEuler(_e.set(flat ? 0 : Math.cos(s.stride * 14) * 0.16 * run, s.h, flat ? 0 : Math.sin(s.stride * 16) * 0.05 * (1 - run) * Math.min(1, s.speed * 4))); if (flat) _s.set(1.5 * k, 0.17 * k, 1.25 * k); else _s.setScalar(k);
    this.body.setMatrixAt(i, _m.compose(_p, _q, _s));
    // Grazing: the head goes down to the grass and nods while it chews.
    const down = flat ? 0.3 : s.head; _q.setFromEuler(_e.set(down * (1.05 + 0.08 * Math.sin(this.world.time * 5 + s.x * 9)), flat ? s.x * 9 % 1.2 : 0, 0));
    this.head.setMatrixAt(i, _n.compose(_p.set(NECK[0], NECK[1] - down * 0.1, NECK[2] + down * 0.03), _q, _s.setScalar(1)).premultiply(_m));
    const c = flat ? BLOODY : s.black ? BLACK : FLEECE; this.body.setColorAt(i, c); this.head.setColorAt(i, c);
  }

  /** Stains soak in where the player can see. */
  stain() {
    if (!this.stains.length) return;
    this.stains = this.stains.filter((s) => {
      if (!this.visible(s.x, s.z)) return true; const { marks } = this, sn = Math.sin(s.heading), cs = Math.cos(s.heading);
      marks.blood(s.x, s.z, s.r); marks.blood(s.x + sn * s.r * 0.9, s.z + cs * s.r * 0.9, s.r * 0.6);
      for (let i = 0; i < 14; i++) { const a = s.heading + (Math.random() - 0.5) * 2.6, d = s.r * (1 + Math.random() * 2.2); marks.blood(s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, s.r * (0.1 + Math.random() * 0.17)); }
      return false;
    });
  }
  /** The track or wheel that went over a sheep prints blood until it has worn off. */
  smear() {
    for (const [id, b] of this.bloody) {
      const { u } = b, moved = Math.hypot(u.x - b.x, u.z - b.z); if (moved < 0.2) { if (!u.alive) this.bloody.delete(id); continue; }
      b.left -= moved; b.x = u.x; b.z = u.z; if (b.left <= 0 || !u.alive) { this.bloody.delete(id); continue; } if (!this.visible(u.x, u.z)) continue;
      const lane = (this.rutsOf(u) ?? [-0.8, 0.8]).map((d) => d * u.radius).reduce((p, d) => (Math.abs(d - b.side) < Math.abs(p - b.side) ? d : p)), sn = Math.sin(u.heading), cs = Math.cos(u.heading);
      this.marks.smear(u.x + cs * lane - sn * u.radius * 0.8, u.z - sn * lane - cs * u.radius * 0.8, u.radius * 0.2, moved * 0.75, u.heading, 0.85 * (b.left / SMEAR));
    }
  }
  dispose() { for (const m of [this.body, this.head]) { m.geometry.dispose(); m.dispose(); } this.body.material.dispose(); }
}
