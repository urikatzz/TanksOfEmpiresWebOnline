import * as THREE from 'three';
import { BRIDGE, SHALLOW } from '../core/MapGenerator.js';
import { angleDelta, clamp, lerp, lerpAngle } from '../core/math.js';
import { lightShadow, send, showDetail } from './GeoKit.js';
import { tankModel } from './models/tanks.js';

const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _t = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);

/** How far ahead of a flying tank the ground counts: it has to be over a cliff before it gets there. */
const LOOKOUT = 3.5;
/** In a city they also watch the roofs: where along their way, how far above they stay, and how much faster they climb. */
const ROOFS = [-1, 0, 2, 4, 6], ABOVE_ROOF = 1, HURRY = 3.4;
/** How high flying tanks cruise above the ground or the water. Only looks: the rules have no heights. */
const ALTITUDE = 2.9, LEAN = 0.17, SEA = -0.24, ROTOR_SPEED = 26;
/** Tanks this far outside the picture are still drawn: a barrel or a shadow may reach into it. */
const DRAW_MARGIN = 3.5;
/** Frames after which a model nobody has seen leaves the graphics card. Every age brings new ones. */
const RETIRE = 1800;

/** What a shot does to whoever fires it: `rock` tips the whole vehicle, `slide` is how far the barrel jumps back. */
const RECOIL = { artillery: { rock: 0.09, slide: 0.22 }, titan: { rock: 0.09, slide: 0.4 }, trooper: { rock: 0.17, slide: 0.3 } }, MILD = { rock: 0.05, slide: 0.22 };
const recoilOf = (type) => RECOIL[type] ?? MILD;
/** Seconds before the next shot in which a new round slides into the barrel, and how far it comes. */
const LOADING = 0.6, ROUND_TRAVEL = 0.3;

/** One InstancedMesh for one part of one tank type, grown on demand. The model's own buffers are shared, never copied: growing happens in the middle of a fight. */
export class Bucket {
  constructor(geo, mat, group) { this.src = geo; this.mat = mat; this.group = group; this.cap = 0; this.n = 0; this.idle = 0; this.grow(16); }
  grow(cap) {
    const old = this.mesh, geo = new THREE.BufferGeometry(); geo.index = this.src.index; Object.assign(geo.attributes, this.src.attributes); geo.boundingSphere = this.src.boundingSphere; geo.userData = this.src.userData;
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.inst.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aInst', this.inst);
    const m = new THREE.InstancedMesh(geo, this.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); this.inst.array.set(old.geometry.attributes.aInst.array); this.group.remove(old); this.release(old); }
    lightShadow(m); this.mesh = m; this.cap = cap; this.group.add(m);
  }
  /** Frees what belongs to this mesh alone. */
  release(mesh) { const g = mesh.geometry; g.index = null; for (const k of Object.keys(this.src.attributes)) g.deleteAttribute(k); g.dispose(); mesh.dispose(); }
  push(matrix, a, b, burn, flash) { if (this.n >= this.cap) this.grow(this.cap * 2); this.mesh.setMatrixAt(this.n, matrix); this.inst.setXYZW(this.n, a, b, burn, flash); this.n++; }
  flush(detail) {
    const { mesh, n } = this; mesh.visible = n > 0; this.idle = n ? 0 : this.idle + 1; if (!n) return;
    showDetail(mesh, detail); mesh.count = n; send(mesh.instanceMatrix, n); send(this.inst, n); this.n = 0;
  }
  dispose() { this.group.remove(this.mesh); this.release(this.mesh); this.src.dispose(); }
}

/** Draws every tank: interpolation, suspension tilt, track scroll, recoil, wrecks. */
export class UnitViews {
  constructor(world, fx, marks, material, roof = () => -Infinity) {
    this.world = world; this.roof = roof; this.fx = fx; this.marks = marks; this.mat = material;
    this.group = new THREE.Group(); this.buckets = new Map(); this.state = new Map(); this.wrecks = []; this.round = 0;
    /** Set by BattleView: whether the camera is close enough for small parts to show. */
    this.detail = true;
  }

  /** Everything that is drawn with this shape. Each type, colour and age has shapes of its own. */
  bucket(geo) { let b = this.buckets.get(geo); if (!b) this.buckets.set(geo, b = new Bucket(geo, this.mat, this.group)); return b; }
  /** Looked up once per age, as every tank asks for it every frame. */
  model(u, s = this.view(u)) { const { age } = u.player; if (s.age !== age) { s.age = age; s.model = tankModel(u.type, u.player.color, age); } return s.model; }

  view(u) {
    let s = this.state.get(u.id);
    if (!s) this.state.set(u.id, s = { x: u.x, y: this.world.map.heightAt(u.x, u.z), z: u.z, h: u.heading, aim: u.heading, pitch: 0, roll: 0, l: 0, r: 0, recoil: 0, load: 1, flash: 0, rut: 0, puff: Math.random(), rock: 0, hidden: false, away: false, round: this.round, age: 0, model: null });
    return s;
  }

  /** World position of the gun tip, for muzzle flashes and tracers. */
  muzzle(u, side = 0) {
    const s = this.view(u), m = this.model(u, s), a = m.turret ? s.aim : s.h, sx = side * (m.barrelGap ?? 0), [mx, my, mz] = m.muzzle, [px, py, pz] = m.pivot;
    return [s.x + Math.sin(s.h) * pz + Math.cos(s.h) * px + Math.sin(a) * mz + Math.cos(a) * (mx + sx), s.y + py + my, s.z + Math.cos(s.h) * pz - Math.sin(s.h) * px + Math.cos(a) * mz - Math.sin(a) * (mx + sx)];
  }
  kick(u) { const s = this.view(u); s.recoil = 1; s.rock = recoilOf(u.type).rock; }
  hit(u) { this.view(u).flash = 1; }

  overRoofs({ x, z }, sn, cs) { let top = -Infinity; for (const d of ROOFS) top = Math.max(top, this.roof(x + sn * d, z + cs * d)); return top + ABOVE_ROOF; }

  update(alpha, dt, simDt, sees, inView = () => true) {
    const { map } = this.world; this.round++;
    for (const u of this.world.units) {
      const s = this.view(u), ox = s.x, oz = s.z, oh = s.h; s.round = this.round;
      s.x = lerp(u.px, u.x, alpha); s.z = lerp(u.pz, u.z, alpha); s.h = lerpAngle(u.ph, u.heading, alpha);
      s.aim = u.weapon ? lerpAngle(u.weapon.prevAim, u.weapon.aim, alpha) : s.h;
      s.load = u.weapon ? clamp(1 - u.weapon.cooldown / LOADING, 0, 1) : 1;
      const appeared = s.hidden || s.away; s.hidden = !sees(u);
      if (s.hidden) continue;
      s.recoil *= Math.exp(-dt * 8); s.flash *= Math.exp(-dt * 12);
      if (s.away = !inView(s.x, s.y, s.z, u.radius + DRAW_MARGIN)) { this.passUnseen(u, s, Math.hypot(s.x - ox, s.z - oz), simDt); continue; }
      const model = this.model(u, s), R = u.radius * 1.2, sn = Math.sin(s.h), cs = Math.cos(s.h);
      const hf = map.heightAt(s.x + sn * R, s.z + cs * R), hb = map.heightAt(s.x - sn * R, s.z - cs * R), hr = map.heightAt(s.x + cs * R * 0.7, s.z - sn * R * 0.7), hl = map.heightAt(s.x - cs * R * 0.7, s.z + sn * R * 0.7);
      const k = 1 - Math.exp(-dt * 9), hover = u.def.hover, ground = Math.max((hf + hb) / 2, SEA);
      if (u.def.fly) {
        // New ones climb away from the Airfield; one that comes out of the fog is already up there.
        const ahead = Math.max(ground, map.heightAt(s.x + sn * LOOKOUT, s.z + cs * LOOKOUT)), high = Math.max(ahead + ALTITUDE, this.overRoofs(s, sn, cs)), want = high + Math.sin(this.world.time * 1.7 + u.seed * 9) * 0.09; s.y += (want - s.y) * (appeared ? 1 : 1 - Math.exp(-dt * (high > ahead + ALTITUDE && want > s.y ? HURRY : 1.8)));
      } else s.y += ((hover ? ground + 0.16 + Math.sin(this.world.time * 2.4 + u.seed * 9) * 0.035 : (hf + hb + hr + hl) / 4) - s.y) * (appeared ? 1 : Math.min(1, k * 1.8));
      const fwd = (s.x - ox) * sn + (s.z - oz) * cs, turn = angleDelta(oh, s.h);
      s.rock *= Math.exp(-dt * 7);
      const accel = clamp((u.mover.speed - (s.v ?? 0)) * 0.05, -0.06, 0.06); s.v = lerp(s.v ?? 0, u.mover.speed, k);
      // Flying tanks lean into speed and turns, bikes into turns, the rest follow the slope.
      const tilt = u.def.fly ? u.mover.speed * 0.045 - accel : Math.atan2(hb - hf, R * 2) - accel, side = Math.atan2(hl - hr, R * 1.4) * -1, bank = u.def.momentum && dt > 0 ? side + clamp((-turn / dt) * LEAN * u.pace, -0.5, 0.5) : u.def.fly ? (dt > 0 ? clamp((-turn / dt) * 0.12, -0.32, 0.32) : s.roll) : side;
      s.pitch += (tilt - s.pitch) * k; s.roll += (bank - s.roll) * (u.def.fly ? k * 0.4 : k);
      s.spin = (s.spin ?? 0) + simDt * ROTOR_SPEED;
      if (!u.def.fly) { s.l += fwd + turn * u.radius; s.r += fwd - turn * u.radius; }

      const aimOff = angleDelta(s.h, s.aim);
      _b.compose(_p.set(s.x, s.y, s.z), _q.setFromEuler(_e.set(s.pitch - s.rock * Math.cos(aimOff), s.h, s.roll + s.rock * Math.sin(aimOff))), _one);
      this.emit(u.type, model, _b, aimOff, s, 0);
      if (u.def.worker && u.cargo.amount > 4) { const part = u.cargo.resource; if (model[part]) this.bucket(model[part]).push(_b, 0, 0, 0, 0); }
      this.trail(u, s, model, Math.abs(fwd), simDt);
    }
    for (const [id, s] of this.state) if (s.round !== this.round) this.state.delete(id);
    this.updateWrecks(dt);
    for (const [geo, b] of this.buckets) { b.flush(this.detail); if (b.idle > RETIRE) { b.dispose(); this.buckets.delete(geo); } }
  }

  /** Outside the picture: keep the height roughly right for tracers, and still leave ruts to be found later. */
  passUnseen(u, s, moved, dt) {
    const { map } = this.world, ground = map.heightAt(s.x, s.z);
    s.y = u.def.fly ? Math.max(ground, SEA) + ALTITUDE : ground;
    if (dt > 0 && !u.def.fly) this.ruts(u, s, moved, map.cell(s.x | 0, s.z | 0) === SHALLOW, this.model(u, s).ruts);
  }

  emit(type, model, base, aimOff, s, burn) {
    this.bucket(model.body).push(base, s.l, s.r, burn, s.flash);
    if (model.crew) this.bucket(model.crew).push(base, 0, 0, burn, s.flash);
    if (model.rotor) this.spinRotors(model, base, s.spin ?? 0, burn, s.flash);
    if (!model.turret && !model.barrel) return;
    _t.compose(_p.fromArray(model.pivot), _q.setFromEuler(_e.set(0, model.turret ? aimOff : 0, 0)), _one); _m.multiplyMatrices(base, _t);
    if (model.turret) this.bucket(model.turret).push(_m, 0, 0, burn, s.flash);
    if (model.barrel) { _m.multiply(_t.makeTranslation(0, 0, -s.recoil * recoilOf(type).slide)); this.bucket(model.barrel).push(_m, 0, 0, burn, s.flash); }
    if (model.round && s.load > 0) { _m.multiply(_t.makeTranslation(0, 0, (s.load - 1) * ROUND_TRAVEL)); this.bucket(model.round).push(_m, 0, 0, burn, s.flash); }
  }

  /** Neighbouring rotors turn in opposite directions. */
  spinRotors(model, base, angle, burn, flash) {
    model.rotors.forEach((p, i) => { _t.compose(_p.fromArray(p), _q.setFromEuler(_e.set(0, i % 2 ? angle : -angle, 0)), _one); this.bucket(model.rotor).push(_m.multiplyMatrices(base, _t), 0, 0, burn, flash); });
  }

  /** Dust, exhaust, wading splashes and ruts in the soil. */
  trail(u, s, model, moved, dt) {
    if (dt <= 0) return;
    const sn = Math.sin(s.h), cs = Math.cos(s.h), w = u.radius * 0.8, wet = this.world.map.cell(s.x | 0, s.z | 0) === SHALLOW;
    if (u.def.fly) { this.airTrail(u, s, model, moved, dt); return; }
    this.ruts(u, s, moved, wet, model.ruts);
    if (u.burning && Math.random() < dt * 45) { const [ex, ey, ez] = model.exhaust; this.fx.nitro(s.x + cs * ex + sn * ez, s.y + ey, s.z - sn * ex + cs * ez, s.h); }
    s.puff -= dt * (moved > 0.004 ? 9 : 1.2);
    if (s.puff > 0) return;
    s.puff = 1 + Math.random() * 0.6;
    if (moved > 0.004) for (const d of model.ruts ?? [-1, 1]) { const x = s.x - sn * u.radius + cs * w * d, z = s.z - cs * u.radius - sn * w * d; if (wet) this.fx.splash(x, z); else this.fx.dust(x, z, u.radius * 0.5); }
    if (model.exhaust && Math.random() < 0.7) { const [ex, ey, ez] = model.exhaust; this.fx.exhaust(s.x + cs * ex + sn * ez, s.y + ey, s.z - sn * ex + cs * ez, u.radius * 1.5); }
    if (u.hp < u.maxHp * 0.4) this.fx.burning(s.x, s.y + 0.6, s.z, u.radius * 0.8);
  }

  /** `at` lists where the wheels run, as shares of the radius. Tanks leave two tracks. */
  ruts(u, s, moved, wet, at = [-0.8, 0.8]) {
    s.rut += moved; if (s.rut <= 0.42 || u.def.hover || wet || this.world.map.cell(s.x | 0, s.z | 0) === BRIDGE) return; // planks take no tracks
    for (const d of at) this.marks.rut(s.x + Math.cos(s.h) * u.radius * d, s.z - Math.sin(s.h) * u.radius * d, u.radius * 0.2, 0.26, s.h); s.rut = 0;
  }

  airTrail(u, s, model, moved, dt) {
    if ((s.puff -= dt * (moved > 0.004 ? 7 : 1.5)) > 0) return;
    s.puff = 1 + Math.random() * 0.6;
    const [, ey, ez] = model.exhaust; this.fx.exhaust(s.x + Math.sin(s.h) * ez, s.y + ey, s.z + Math.cos(s.h) * ez, u.radius * 0.9);
    if (u.hp < u.maxHp * 0.4) this.fx.burning(s.x, s.y + 0.4, s.z, u.radius * 0.8);
  }

  /** The hull burns where it died; the turret may leave in a hurry. */
  wreck(u) {
    const s = this.state.get(u.id);
    if (!s || s.hidden) return;
    const { fly } = u.def, tipped = u.def.momentum ? (Math.random() < 0.5 ? -1.25 : 1.25) : 0, pop = !fly && (Math.random() < 0.6 || u.type === 'titan');
    this.wrecks.push({ falling: fly ? { vy: 1, vx: Math.sin(s.h) * u.mover.speed, vz: Math.cos(s.h) * u.mover.speed, spin: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2) } : null, r: u.radius, model: this.model(u, s), s: { ...s, roll: s.roll + tipped, flash: 0, recoil: 0 }, t: 0, pop, vy: 5 + Math.random() * 3, vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, ty: 0, tx: 0, tz: 0, rx: 0, rz: 0, wx: (Math.random() - 0.5) * 9, wz: (Math.random() - 0.5) * 9, next: 0 });
    if (this.wrecks.length > 40) this.wrecks.shift();
  }
  /** A flying tank that was shot down spins to the ground and blows up there, or sinks. */
  fall(w, dt) {
    const { falling: f, s } = w, { map } = this.world, S = map.size - 1; f.vy -= 11 * dt; s.y += f.vy * dt; s.x = clamp(s.x + f.vx * dt, 1, S); s.z = clamp(s.z + f.vz * dt, 1, S); s.h += f.spin * dt; s.aim += f.spin * dt; s.roll += f.spin * 0.25 * dt;
    const h = map.heightAt(s.x, s.z); w.t = 0;
    if (s.y > Math.max(h, SEA)) return;
    w.falling = null; s.y = h; s.roll = clamp(s.roll, -0.35, 0.35); s.pitch = 0.12;
    if (h < SEA) { w.t = 8.5; for (let i = 0; i < 8; i++) this.fx.splash(s.x, s.z); } else this.fx.explosion(s.x, s.z, 0.4 + w.r * 0.7);
  }

  updateWrecks(dt) {
    for (const w of this.wrecks) {
      w.t += dt; if (w.falling) this.fall(w, dt);
      const s = w.s, sink = Math.max(0, w.t - 9) * 0.35, burn = Math.min(1, 0.75 + w.t);
      _b.compose(_p.set(s.x, s.y - sink - 0.05, s.z), _q.setFromEuler(_e.set(s.pitch, s.h, s.roll + 0.05)), _one);
      this.bucket(w.model.body).push(_b, s.l, s.r, burn, 0);
      if ((w.next -= dt) < 0 && w.t < 7.5) { w.next = 0.07 + w.t * 0.02; this.fx.burning(s.x + (Math.random() - 0.5) * w.r, s.y + 0.4 * w.r + 0.2, s.z + (Math.random() - 0.5) * w.r, w.r * (1.5 - w.t * 0.12)); }
      const top = w.model.turret ?? w.model.barrel, py = w.model.pivot[1];
      if (w.pop) {
        if (w.ty > -py + 0.12 || w.vy > 0) { w.vy -= 15 * dt; w.ty += w.vy * dt; w.tx += w.vx * dt; w.tz += w.vz * dt; w.rx += w.wx * dt; w.rz += w.wz * dt; if (w.ty < -py + 0.12 && w.vy < 0) { w.ty = -py + 0.12; this.fx.dust(s.x + w.tx, s.z + w.tz, w.r, 0.5); } }
      }
      if (!top) continue;
      _m.compose(_p.set(s.x + w.tx + Math.sin(s.h) * w.model.pivot[2], s.y + py + w.ty - sink, s.z + w.tz + Math.cos(s.h) * w.model.pivot[2]), _q.setFromEuler(_e.set(w.rx + (w.pop ? 0 : 0.08), w.model.turret ? s.aim : s.h, w.rz)), _one);
      if (w.model.turret) this.bucket(w.model.turret).push(_m, 0, 0, burn, 0);
      if (w.model.barrel) this.bucket(w.model.barrel).push(_m, 0, 0, burn, 0);
      if (w.model.rotor) this.spinRotors(w.model, _b, s.spin ?? 0, burn, 0);
    }
    if (this.wrecks.some((w) => w.t >= 12.5)) this.wrecks = this.wrecks.filter((w) => w.t < 12.5);
  }
  dispose() { for (const b of this.buckets.values()) b.dispose(); }
}
