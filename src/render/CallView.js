import * as THREE from 'three';
import { TICK } from '../core/config.js';
import { clamp, EventBus } from '../core/math.js';
import { lightShadow } from './GeoKit.js';
import { bombModel, chuteModel, planeModel } from './models/planes.js';
import { tankModel } from './models/tanks.js';

/** How far ahead of a plane, and behind it, the ground counts, and how much room it keeps above that. */
const LOOKOUT = [-3, 0, 4, 8, 12], CLEARANCE = 2.5, ROOF_MARGIN = 1.3;
/** Planes cruise this high, but lower when the camera is close, or they would fly through it. */
const LOW = 4.6, HIGH = 8.5, ALTITUDE = 0.29;
const PROP_SPEED = 31, OPENING = 0.16, EMBERS = 7, SETTLE = 2.6, GRAVITY = 5.5;
const RED = [0.75, 0.09, 0.05], GREEN = [0.2, 0.6, 0.16];
const R = (a, b) => a + Math.random() * (b - a);

/** One group of planes on its way over the field, with everything it lets go of. */
class FlightView {
  constructor(flight, mesh) {
    const { player: p, type, def, drops } = flight; this.f = flight; this.group = new THREE.Group(); this.heard = false; this.model = planeModel(type, p.color, p.age);
    this.planes = Array.from({ length: def.planes }, (_, i) => {
      const g = new THREE.Group(), props = this.model.props.map((at) => { const m = mesh(this.model.prop); m.position.set(...at); return m; }); g.add(mesh(this.model.body), ...props); g.rotation.order = 'YXZ'; this.group.add(g);
      return { g, props, plane: flight.planes[i], lane: flight.planes[i].lane, wobble: Math.random() * 9 };
    });
    this.things = drops.map((d) => { const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.visible = false; if (def.unit) { const bike = tankModel(def.unit, p.color, p.age), chute = mesh(chuteModel(p.color)); g.add(...rider(bike, mesh), chute); g.chute = chute; } else g.add(mesh(bombModel())); this.group.add(g); return { g, d, out: false }; });
  }
}
/** A rider in the saddle, hanging from the canopy together with the bike. */
const rider = (m, mesh) => [mesh(m.body), mesh(m.crew), ...[m.turret, m.barrel, m.round].filter(Boolean).map((g) => { const t = mesh(g); t.position.set(...m.pivot); return t; })];

/** Draws what CallSystem has in the air: planes, falling bombs, parachutes, the marked ground, and the fires left behind. */
export class CallView {
  constructor(world, fx, markers, material, { visible, ours, rattle, roof = () => -Infinity }) {
    Object.assign(this, { world, fx, markers, visible, ours, rattle, roof }); this.group = new THREE.Group(); this.flights = new Map(); this.embers = []; this.canopies = []; this.wrecks = [];
    /** 'approach' as planes near their target, 'release' whenever something is let go, 'crash' when a shot plane hits the ground, for sound. */
    this.events = new EventBus(); this.mesh = (geo) => { const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true; lightShadow(m); return m; };
    world.events.on('impact', ({ x, z, kind }) => { if (kind === 'bomb') this.blast(x, z); });
    world.events.on('landed', ({ unit: u }) => this.touchdown(u));
  }

  update(alpha, dt, cameraDistance) {
    const { flights } = this.world.calls;
    for (const f of flights) this.fly(this.flights.get(f.id) ?? this.add(f), f.t + (alpha - 1) * TICK, dt, clamp(cameraDistance * ALTITUDE, LOW, HIGH));
    for (const [id, v] of this.flights) if (!flights.includes(v.f)) { this.group.remove(v.group); this.flights.delete(id); }
    if (dt > 0) { this.smoulder(dt); this.settle(dt); this.tumble(dt); }
  }
  add(f) { const v = new FlightView(f, this.mesh); this.flights.set(f.id, v); this.group.add(v.group); return v; }
  /** Ours can be followed all the way; what others drop shows only where we can see. */
  shows(f, x, z) { return this.ours(f) || this.visible(x, z); }
  /** Nobody misses the planes themselves, once they are over the battlefield. */
  flies(f, x, z) { const { size } = this.world.map; return this.shows(f, x, z) || (x > 0 && z > 0 && x < size && z < size); }
  /** Where the picture of a plane is, for the shells aimed at it. */
  centre(plane) { for (const v of this.flights.values()) for (const p of v.planes) if (p.plane === plane && p.y !== undefined) return [p.x, p.y, p.z]; return [plane.x, HIGH, plane.z]; }

  fly(v, t, dt, high) {
    const { f, planes } = v, { def } = f, { map } = this.world, sn = Math.sin(f.heading), cs = Math.cos(f.heading), base = Math.max(0, map.heightAt(clamp(f.x, 1, map.size - 1), clamp(f.z, 1, map.size - 1))) + high;
    for (const p of planes) {
      if (p.down) continue; const { x, z, along } = this.world.calls.track(f, p.lane, t), y = base + this.climb(p, x, z, sn, cs, base, dt) + Math.abs(p.lane) * 0.35 + Math.sin(t * 1.3 + p.wobble) * 0.08;
      p.x = x; p.y = y; p.z = z; p.g.visible = this.flies(f, x, z); if (!p.g.visible) continue;
      p.g.position.set(x, y, z); p.g.rotation.set(0.02, f.heading, Math.sin(t * 0.9 + p.wobble) * 0.035); p.props.forEach((m, i) => { m.rotation.z = t * PROP_SPEED * (i % 2 ? 1 : -1); });
      if (dt > 0) this.engines(v.model, p, f.heading, dt); if (Math.abs(along) < 11) this.rattle(x, z, dt * 0.75);
    }
    if (!v.heard && t > def.delay - 2.6) { v.heard = true; if (this.shows(f, f.x, f.z)) this.events.emit('approach', { x: f.x, z: f.z, flight: f }); }
    for (const q of v.things) this.drop(v, q, t, base, sn, cs);
    this.mark(f, t, dt);
  }

  /** How much higher a plane flies for now, to pass over a mountain or a high-rise on its way. Looks ahead, so it is up there in time. */
  climb(p, x, z, sn, cs, base, dt) {
    const { map } = this.world, inside = (v) => clamp(v, 0, map.size); let top = -Infinity; for (const d of LOOKOUT) top = Math.max(top, map.heightAt(inside(x + sn * d), inside(z + cs * d)), this.roof(x + sn * d, z + cs * d) - ROOF_MARGIN);
    const want = Math.max(0, top + CLEARANCE - base); return p.lift = p.lift === undefined ? want : p.lift + (want - p.lift) * (1 - Math.exp(-dt * 1.6));
  }

  engines(model, p, h, dt) {
    const hurt = 1 - p.plane.hp / p.plane.maxHp; if (hurt > 0.3 && Math.random() < dt * 30 * hurt) this.fx.burning(p.x + Math.cos(h) * model.exhausts[0][0], p.y, p.z - Math.sin(h) * model.exhausts[0][0], 0.5 + hurt * 0.5);
    if (Math.random() > dt * 26) return; const [ex, ey, ez] = model.exhausts[(Math.random() * model.exhausts.length) | 0], sn = Math.sin(h), cs = Math.cos(h);
    this.fx.puff(this.fx.smoke, p.x + cs * ex + sn * ez, p.y + ey, p.z - sn * ex + cs * ez, { life: R(0.8, 1.5), s0: 0.09, s1: 0.4, c0: [0.13, 0.13, 0.13], a: 0.28, vx: sn * 3, vz: cs * 3, drag: 1.5, fadeIn: 0.1 });
  }

  drop(v, q, t, high, sn, cs) {
    const { d, g } = q, { def, heading, drops } = v.f, k = 1 - (d.at - t) / def.fall, on = k > 0 && k < 1 && drops.includes(d) && this.shows(v.f, d.x, d.z); g.visible = on; if (!on) return;
    if (!q.out) { q.out = true; this.events.emit('release', { x: d.x, z: d.z, flight: v.f }); }
    const ground = this.world.map.heightAt(d.x, d.z), back = def.carry * (1 - k);
    if (!def.unit) { g.position.set(d.x - sn * back, ground + (high - 0.5 - ground) * (1 - k * k), d.z - cs * back); g.rotation.set(0.15 + k * 1.15, heading, 0); return; }
    // A short free fall, then the canopy snaps open and the rest is slow and swinging.
    const open = clamp((k - OPENING) / 0.09, 0, 1), left = k < OPENING ? 1 - 0.3 * (k / OPENING) ** 2 : 0.7 * (1 - (k - OPENING) / (1 - OPENING)), swing = Math.sin(t * 2.1 + d.x * 3) * 0.16 * open * (1 - k * 0.6);
    g.position.set(d.x - sn * back + swing * 1.6, ground + (high - 0.4 - ground) * left, d.z - cs * back); g.rotation.set(swing * 0.5, heading + (1 - k) * 0.8, -swing); g.chute.scale.set(0.15 + open * 0.85, 0.4 + open * 0.6 + Math.sin(open * Math.PI) * 0.25, 0.15 + open * 0.85);
  }

  /** Coloured smoke and a pulsing outline, until the last thing is down. */
  mark(f, t, dt) {
    if (f.next >= f.drops.length || !this.shows(f, f.x, f.z)) return; const mine = this.ours(f), tone = f.def.unit && mine ? GREEN : RED;
    this.markers.zone(f.def, f.x, f.z, f.heading, mine ? 0xffc04a : 0xff4a36, 0.6 + 0.4 * Math.sin(t * 7));
    if (dt > 0 && t < f.def.delay + 0.5 && Math.random() < dt * 24) this.fx.puff(this.fx.smoke, f.x + R(-0.1, 0.1), this.world.map.heightAt(f.x, f.z) + 0.1, f.z + R(-0.1, 0.1), { life: R(1.4, 2.4), s0: 0.14, s1: 0.85, c0: tone, a: 0.7, vx: R(0.1, 0.5), vy: R(1, 1.7), vz: R(-0.2, 0.2), drag: 0.4, fadeIn: 0.08 });
  }

  /** Shot down: it bursts into flames, rolls over and ploughs into the ground further on. Only for show, nothing is hurt below. */
  crash(plane) {
    const v = [...this.flights.values()].find((q) => q.f.planes.includes(plane)), p = v?.planes.find((q) => q.plane === plane); if (!p || p.y === undefined) return;
    p.down = true; if (!p.g.visible) return; v.group.remove(p.g); this.group.add(p.g); this.fx.airburst(p.x, p.y, p.z, 1.1); this.rattle(p.x, p.z, 0.3);
    this.wrecks.push({ g: p.g, props: p.props, vx: Math.sin(v.f.heading) * v.f.def.speed * 0.8, vz: Math.cos(v.f.heading) * v.f.def.speed * 0.8, vy: 0.6, roll: (p.lane || (Math.random() < 0.5 ? -1 : 1)) > 0 ? -1 : 1 });
  }
  tumble(dt) {
    const { map } = this.world, inside = (v) => clamp(v, 1, map.size - 1);
    for (const w of this.wrecks) {
      const { position: o, rotation: r } = w.g; w.vy -= GRAVITY * dt; o.x += w.vx * dt; o.y += w.vy * dt; o.z += w.vz * dt; r.x = Math.min(0.9, r.x + dt * 0.55); r.z += w.roll * dt * 1.5; w.props.forEach((m) => { m.rotation.z += dt * 9; });
      for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) this.fx.burning(o.x + R(-0.6, 0.6), o.y, o.z + R(-0.6, 0.6), R(0.8, 1.4));
      if (o.y > Math.max(0, map.heightAt(inside(o.x), inside(o.z))) + 0.2) continue;
      w.over = true; this.group.remove(w.g); if (inside(o.x) !== o.x || inside(o.z) !== o.z) continue;
      this.blast(o.x, o.z); if (this.visible(o.x, o.z)) { this.fx.fragments(o.x, o.y + 0.4, o.z, 1.6); this.events.emit('crash', { x: o.x, z: o.z }); }
    }
    this.wrecks = this.wrecks.filter((w) => !w.over);
  }

  blast(x, z) { if (!this.visible(x, z)) return; this.fx.bomb(x, z); this.rattle(x, z, 0.4); if (!this.fx.wet(x, z)) this.embers.push({ x: x + R(-0.7, 0.7), z: z + R(-0.7, 0.7), left: R(0.5, 1) * EMBERS }); }
  /** Craters go on burning for a while. */
  smoulder(dt) { for (const e of this.embers) { e.left -= dt; if (Math.random() < dt * 7 && this.visible(e.x, e.z)) this.fx.burning(e.x, this.world.map.heightAt(e.x, e.z) + 0.1, e.z, 0.35 + 0.8 * (e.left / EMBERS)); } this.embers = this.embers.filter((e) => e.left > 0); }

  touchdown(u) {
    if (!this.visible(u.x, u.z)) return; for (let i = 0; i < 4; i++) this.fx.dust(u.x, u.z, 0.45, 0.4);
    const m = this.mesh(chuteModel(u.player.color)); m.rotation.order = 'YXZ'; m.position.set(u.x, this.world.map.heightAt(u.x, u.z), u.z); this.group.add(m); this.canopies.push({ m, y: m.position.y, t: 0, h: Math.random() * 6.28 });
  }
  /** An empty canopy tips over, goes flat and sinks away. */
  settle(dt) {
    for (const c of this.canopies) { c.t += dt; const k = Math.min(1, c.t / 0.9), e = k * k * (3 - 2 * k); c.m.rotation.set(e * 1.45, c.h, 0); c.m.scale.set(1 + e * 0.15, 1 - e * 0.35, 1 - e * 0.8); c.m.position.y = c.y + e * 0.1 - Math.max(0, c.t - SETTLE + 0.8) * 0.4; if (c.t > SETTLE) this.group.remove(c.m); }
    this.canopies = this.canopies.filter((c) => c.t <= SETTLE);
  }
  /** Models are shared with later battles. */
  dispose() { this.group.clear(); this.flights.clear(); }
}
