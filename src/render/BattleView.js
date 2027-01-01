import * as THREE from 'three';
import { BUILDINGS } from '../core/config.js';
import { clamp } from '../core/math.js';
import { BIOMES } from './biomes.js';
import { BridgeView } from './BridgeView.js';
import { BuildingViews } from './BuildingViews.js';
import { CallView } from './CallView.js';
import { CityView } from './CityView.js';
import { Effects } from './Effects.js';
import { FogView } from './FogView.js';
import { GroundMarks } from './GroundMarks.js';
import { HerdView } from './HerdView.js';
import { Markers } from './Markers.js';
import { NatureView } from './NatureView.js';
import { Rockets } from './Rockets.js';
import { CameraRig } from './Stage.js';
import { StreetView } from './StreetView.js';
import { TerrainView } from './TerrainView.js';
import { UnitViews } from './UnitViews.js';
import { Warmup } from './Warmup.js';
import { Weather } from './Weather.js';
import { WildlifeView } from './WildlifeView.js';
import { atHour, hourOf, weatherAt } from './climate.js';
import { createArmyMaterial, shared } from './materials.js';
import { buildingModel } from './models/buildings.js';

/** Effects starting further than this outside the picture are skipped: most drift less than this while they last. */
const EFFECT_MARGIN = 5;
/** From how far along the line to the camera a house counts as being in its face. */
const CLOSE = 0.5;
/** How far pickGround looks ahead at a time: less than the width of a cliff. */
const SIGHT_STEP = 0.6;
/** Shadows follow the camera up a mountain in steps this high, as they shimmer whenever they move. */
const SHADOW_STEP = 4;

const DUST = { meadow: [0.42, 0.34, 0.22], desert: [0.72, 0.45, 0.27], snow: [0.86, 0.9, 0.95] };

/** Everything visible about one world. Listens to simulation events and turns them into light. */
export class BattleView {
  /** `hour`, `storm` (0 to 1) and `falling`, its kind, replace what the map's seed would bring, for tests and pictures. */
  constructor(stage, world, viewerId, { fog = true, hour, storm, falling } = {}) {
    this.stage = stage; this.world = world; this.viewer = viewerId; this.root = new THREE.Group(); stage.scene.add(this.root);
    const name = world.map.def.biome, biome = atHour(BIOMES[name], hour ?? hourOf(world.map.seed)); this.kinds = biome.weather; this.fixed = storm === undefined ? null : { kind: falling ?? this.kinds[0], amount: storm };
    stage.setMood(biome); shared.uFogTint.value.set(biome.fog); shared.uFogOn.value = fog ? 1 : 0; this.fogOn = fog;
    this.army = createArmyMaterial(); this.fog = new FogView(world.vision, viewerId);
    this.marks = new GroundMarks(stage.renderer, world.map.size); this.marks.tracks(world.map); this.terrain = new TerrainView(world.map, biome, this.marks, stage.renderer);
    this.bridges = new BridgeView(world.map.bridges.list, this.army); this.nature = new NatureView(world, name, biome); this.fx = new Effects(world.map, this.marks, DUST[name]);
    this.units = new UnitViews(world, this.fx, this.marks, this.army, (x, z) => this.roof(x, z)); this.buildings = new BuildingViews(world, this.fx, this.marks, this.army, this.nature); this.markers = new Markers(world.map);
    const sight = { visible: (x, z) => this.visibleAt(x, z), sees: (e) => this.sees(e) }; this.city = world.map.city ? new CityView(world, this.fx, this.marks, sight) : null; this.streets = world.map.city ? new StreetView(world, this.fx, this.army, sight) : null;
    this.herd = world.herd; this.sheep = new HerdView(world, this.herd, this.fx, this.marks, (x, z) => this.visibleAt(x, z), (u) => this.units.model(u).ruts);
    this.calls = new CallView(world, this.fx, this.markers, this.army, { visible: (x, z) => this.visibleAt(x, z), ours: (f) => !this.fogOn || f.team === world.players[viewerId].team, rattle: (x, z, k) => this.rattle(x, z, k), roof: (x, z) => this.roof(x, z) });
    this.rockets = new Rockets(world, this.fx, this.army, { visible: (x, z) => this.visibleAt(x, z), muzzle: (e) => this.muzzle(e), centre: (e) => this.centre(e) });
    this.weather = new Weather(biome.weather, this.fx, stage);
    this.fx.inView = (x, y, z) => this.rig.inView(x, y, z, EFFECT_MARGIN); this.markers.inView = (x, y, z) => this.rig.inView(x, y, z, 1);
    this.root.add(this.terrain.group, this.bridges.group, this.nature.group, this.units.group, this.buildings.group, this.sheep.group, this.calls.group, this.rockets.group, this.fx.group, this.weather.group, this.markers.group);
    for (const v of [this.city, this.streets]) if (v) this.root.add(v.group);
    this.rig = new CameraRig(stage.camera, world.map); this.wildlife = new WildlifeView(world, name, this.nature, this.rig, { visible: (x, z) => this.visibleAt(x, z), sees: (e) => this.sees(e) }); this.root.add(this.wildlife.group); this.ray = new THREE.Raycaster(); this.hurt = 0; this.workTimer = 0;
    this.listen(world.events); this.warmup = new Warmup(world, stage, this.root);
  }

  sees(e) { return !this.fogOn || (e.kind === 'building' ? e.seenBy[this.viewer] : this.world.vision.canSee(this.viewer, e)); }
  /** What aircraft have to fly over in a city, or -Infinity. */
  roof(x, z) { return this.city?.roof(x, z) ?? -Infinity; }
  visibleAt(x, z) { return !this.fogOn || this.world.vision.isVisible(this.viewer, x, z); }
  /** How much a blast at a point should rattle the camera. */
  rattle(x, z, k) { if (this.visibleAt(x, z)) this.rig.shake = Math.min(1, this.rig.shake + k * clamp(1 - Math.hypot(x - this.rig.x, z - this.rig.z) / 26, 0, 1)); }
  centre(e) { if (e.kind === 'plane') return this.calls.centre(e); if (e.kind === 'unit') { const s = this.units.view(e); return [s.x, s.y + 0.45 * e.radius + 0.2, s.z]; } if (e.kind === 'sheep' || e.kind === 'car') return [e.x, this.world.map.heightAt(e.x, e.z) + 0.2, e.z]; if (e.kind === 'house') return [e.x, this.city.ground(e) + this.city.height(e) * 0.45 + 0.2, e.z]; return [e.x, (this.buildings.views.get(e.id)?.y ?? 0) + 1, e.z]; }
  muzzle(e, side = 0) { return e.kind === 'unit' ? this.units.muzzle(e, side) : this.buildings.muzzle(e, side); }

  /** A car explodes, whether it was shot or driven over. StreetView keeps the wreck. */
  blowUp({ x, z }) { if (this.visibleAt(x, z)) { this.fx.explosion(x, z, 0.7); this.rattle(x, z, 0.12); } }

  listen(ev) {
    const fx = this.fx;
    ev.on('fire', ({ shooter: s, target: t, kind }) => {
      if (!this.sees(s)) return;
      (s.kind === 'unit' ? this.units : this.buildings).kick(s);
      if (kind === 'flame') { fx.flame(...this.muzzle(s), ...this.centre(t)); return; }
      if (kind === 'tesla') return;
      if (kind === 'rocket') { fx.launch(...this.muzzle(s), s.weapon.aim); this.rattle(s.x, s.z, 0.07); return; }
      const power = { scout: 0.55, titan: 2, artillery: 1.8, heavy: 1.4, hunter: 1.3, hornet: 0.6, skybreaker: 1.4, flak: 0.8, flaktank: 0.6, flakbike: 0.55, dirtbike: 0.4, sidecar: 0.55, trike: 0.9, quad: 0.8, warrig: 1.5 }[s.type] ?? 1;
      for (const side of s.weapon.def.barrels ? [-1, 1] : [0]) fx.muzzle(...this.muzzle(s, side), s.weapon.aim, power);
      if (power > 1.3) { if (!s.def.fly) fx.dust(s.x, s.z, 0.8, 0.4); this.rattle(s.x, s.z, power * 0.09); }
    });
    ev.on('lightning', ({ links }) => { for (const { from, to } of links) if (this.sees(from) || this.sees(to)) fx.bolt(from === links[0].from ? this.muzzle(from) : this.centre(from), this.centre(to)); });
    ev.on('impact', ({ x, z, kind, splash, target, shot }) => {
      if (!this.visibleAt(x, z) || kind === 'bomb') return; // bombs are up to CallView
      if (kind === 'arc') { const k = Math.min(1, splash / 1.7); fx.explosion(x, z, 0.95 * k); this.rattle(x, z, 0.25 * k * k); return; }
      if (kind === 'rocket') { fx.rocketBlast(...this.rockets.landing(shot)); this.rattle(x, z, 0.16); return; }
      const c = target ? this.centre(target) : [x, this.world.map.heightAt(x, z) + 0.2, z], j = target?.kind === 'building' || target?.kind === 'house' ? target.size * 0.3 : 0.15;
      if (target?.def.fly && splash) { fx.flak(c[0] + (Math.random() - 0.5) * 0.9, c[1] + (Math.random() - 0.5) * 0.6, c[2] + (Math.random() - 0.5) * 0.9); return; }
      fx.impact(c[0] + (Math.random() - 0.5) * j * 2, c[1], c[2] + (Math.random() - 0.5) * j * 2, splash > 0.6);
      // A shell that finds a tank only sometimes throws up earth, or a big fight would vanish behind it.
      if (!target || (target.kind === 'unit' && Math.random() < 0.3)) fx.dirt(c[0] + (Math.random() - 0.5) * 0.5, c[2] + (Math.random() - 0.5) * 0.5, splash > 0.6 ? 0.8 : 0.4);
    });
    ev.on('mended', ({ unit: u }) => { if (this.sees(u) && Math.random() < 0.6) fx.weld(...this.centre(u)); });
    ev.on('salvaged', ({ player, target: t }) => { if (player.id === this.viewer || !this.fogOn) for (let i = 0; i < 4; i++) fx.salvage(t.x, this.world.map.heightAt(t.x, t.z) + 0.5, t.z, false); });
    ev.on('damaged', ({ target }) => { if (target.kind === 'unit') this.units.hit(target); });
    ev.on('destroyed', ({ entity: e }) => {
      if (e.kind === 'plane') { this.calls.crash(e); return; }
      if (e.kind === 'building') { this.buildings.collapse(e); if (this.visibleAt(e.x, e.z) || e.owner === this.viewer) { fx.explosion(e.x, e.z, e.size * 0.62, 1); this.rattle(e.x, e.z, 0.7); } return; }
      if (e.kind === 'house') { this.city.collapse(e); if (this.visibleAt(e.x, e.z)) { fx.explosion(e.x, e.z, e.size * 0.5, 1); this.rattle(e.x, e.z, 0.2 + e.size * 0.08); } return; }
      if (e.kind === 'car') { this.blowUp(e); return; }
      this.units.wreck(e);
      if (this.visibleAt(e.x, e.z)) { if (e.def.fly) fx.airburst(...this.centre(e), 0.4 + e.radius * 0.8); else fx.explosion(e.x, e.z, 0.5 + e.radius); this.rattle(e.x, e.z, 0.16 + e.radius * 0.25); }
    });
    ev.on('flattened', ({ car }) => this.blowUp(car));
    ev.on('burst', ({ x, z, radius }) => { if (!this.visibleAt(x, z)) return; fx.bomb(x, z); fx.explosion(x, z, radius * 0.45, 1); this.marks.scorch(x, z, radius * 0.8); for (let i = 0; i < 12; i++) { const a = i * 0.524, q = radius * (0.3 + 0.6 * Math.random()); fx.burning(x + Math.cos(a) * q, this.world.map.heightAt(x, z) + 0.3, z + Math.sin(a) * q, 1.8); } this.rattle(x, z, 1); });
    ev.on('built', ({ building: b }) => { if (this.sees(b)) { fx.celebrate(b.x, b.z, b.size * 0.6, [3, 2.4, 1], 26); for (let i = 0; i < 10; i++) fx.dust(b.x + (Math.random() - 0.5) * b.size, b.z + (Math.random() - 0.5) * b.size, 0.8, 0.35); } });
    ev.on('promoted', ({ unit: u }) => { if (this.sees(u)) fx.celebrate(u.x, u.z, 0.6, [4, 3, 0.8]); });
    ev.on('aged', ({ player }) => { for (const e of [...this.world.buildings, ...this.world.units]) if (e.owner === player.id && this.sees(e)) fx.celebrate(e.x, e.z, e.radius, [2.4, 3, 4], e.kind === 'building' ? 24 : 5); });
    ev.on('deposit', ({ unit: u, resource }) => { if (this.sees(u)) fx.salvage(u.x + Math.sin(u.heading) * 0.7, this.world.map.heightAt(u.x, u.z) + 0.7, u.z + Math.cos(u.heading) * 0.7, resource === 'timber'); });
  }

  /** Dozers at work throw chips and sparks. */
  work(dt) {
    if ((this.workTimer -= dt) > 0) return; this.workTimer = 0.22;
    for (const u of this.world.units) {
      const o = u.order; if (!u.def.worker || !o || !this.sees(u)) continue;
      const x = u.x + Math.sin(u.heading) * 0.8, z = u.z + Math.cos(u.heading) * 0.8, y = this.world.map.heightAt(x, z) + 0.35;
      if (o.name === 'gather' && o.phase === 'work' && Math.random() < 0.7) this.fx.salvage(x, y, z, o.type === 'tree'); else if (o.name === 'service' && o.working) { this.fx.weld(x, y + Math.random() * 0.6, z); if (o.building && Math.random() < 0.3) this.fx.dust(x, z, 0.5, 0.3); }
    }
  }

  /** Everything in flight that is only a streak of light. Rockets have a view of their own. */
  projectiles(alpha) {
    for (const p of this.world.weapons.projectiles) {
      if (p.kind === 'rocket') continue;
      const t = clamp((p.t + alpha * 0.05) / p.time, 0, 1); if (p.t < 0) continue;
      if (!p.from) p.from = this.muzzle(p.shooter, p.side);
      const aim = p.kind === 'shell' ? this.world.get(p.targetId) : null; if (aim?.def.fly) p.high = this.centre(aim)[1]; // keep the height if it dies before the shell arrives
      const tx = p.tx, tz = p.tz, ty = p.high ?? this.world.map.heightAt(tx, tz) + 0.45, [fx, fy, fz] = p.from, x = fx + (tx - fx) * t, z = fz + (tz - fz) * t;
      if (!this.visibleAt(x, z)) continue;
      const arc = p.kind === 'arc' ? Math.hypot(tx - fx, tz - fz) * 0.34 : 0, h = (q) => fy + (ty - fy) * q + arc * 4 * q * (1 - q), b = Math.max(0, t - (p.kind === 'arc' ? 0.05 : 0.6 / Math.max(1, Math.hypot(tx - fx, tz - fz)) * 1.5));
      const w = Math.min(0.08, 0.022 + p.def.damage * 0.0007);
      this.fx.beams.draw(fx + (tx - fx) * b, h(b), fz + (tz - fz) * b, x, h(t), z, w, [5, 3, 1.1], 1);
      if (p.kind === 'arc' && Math.random() < 0.5) this.fx.puff(this.fx.smoke, x, h(t), z, { life: 0.8, s0: 0.08, s1: 0.3, c0: [0.5, 0.5, 0.5], a: 0.35 });
    }
  }

  /** Flames on burning ground. Few and random, so a long trail costs no more than a wreck. */
  fires(dt) {
    for (const p of this.world.fires.patches) {
      if (Math.random() > dt * 9 || !this.visibleAt(p.x, p.z)) continue;
      const a = Math.random() * 6.28, q = Math.random() * p.r, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q;
      this.fx.flameTongue(x, this.world.map.heightAt(x, z) + 0.12, z, 0.75 + 0.5 * (p.left / p.life));
      if (!p.scorched) { p.scorched = true; this.marks.scorch(p.x, p.z, p.r * 0.7); }
    }
  }

  /** The cable between a Trike and whatever its harpoon is stuck in. */
  cables() {
    for (const u of this.world.units) {
      const by = u.snare?.by; if (!by?.alive || !this.sees(u) || !this.sees(by) || Math.hypot(u.x - by.x, u.z - by.z) > by.range + 3) continue;
      this.fx.beams.draw(...this.muzzle(by), ...this.centre(u), 0.025, [0.9, 0.85, 0.7], 0.8);
    }
  }

  /** Houses, cars and lamps. Houses turn see-through where they hide a tank that the player can see. */
  town(dt, simDt, inView) {
    if (!this.city) return; const spots = []; for (const u of this.world.units) if (this.sees(u)) { const s = this.units.view(u); if (inView(s.x, s.y, s.z, u.radius)) spots.push({ x: s.x, y: s.y + 0.2, z: s.z }); }
    // A high-rise right in front of the camera would fill the picture, so that one goes too.
    spots.push({ x: this.rig.x, y: this.world.map.heightAt(this.rig.x, this.rig.z), z: this.rig.z, from: CLOSE });
    this.city.detail = this.streets.detail = this.units.detail; this.city.update(dt, simDt, inView, spots, this.stage.camera.position); this.streets.update(simDt, inView);
  }

  /** Ghost preview while placing a building. */
  setGhost(type, cx, cz, ok) {
    if (!type) { if (this.ghost) { this.root.remove(this.ghost.g); this.ghost = null; } this.terrain.uGrid.value.w = 0; return; }
    const p = this.world.players[this.viewer], key = `${type}${p.age}`;
    if (this.ghost?.key !== key) {
      if (this.ghost) this.root.remove(this.ghost.g);
      const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, color: 0x7dff9a, depthWrite: true }), model = buildingModel(type, p.color, p.age, p.race.id); g.add(new THREE.Mesh(model.body, m)); for (const q of model.moving) { const o = new THREE.Mesh(q.geo, m); o.position.set(...q.pos); g.add(o); }
      this.ghost = { g, m, key }; this.root.add(g);
    }
    const size = BUILDINGS[type].size, x = cx + size / 2, z = cz + size / 2, y = this.world.map.heightAt(x, z);
    this.ghost.g.position.set(x, y, z); this.ghost.m.color.set(ok ? 0x8dffab : 0xff6a55); this.markers.square({ x, z, size }, y, ok ? 0x8dffab : 0xff5a45); this.terrain.uGrid.value.set(x, z, 13, 1);
  }

  /** Ground point under a screen position: follows the line of sight down until it meets land, a bridge or water. */
  pickGround(nx, ny) {
    const { map } = this.world; this.ray.setFromCamera({ x: nx, y: ny }, this.stage.camera); const { origin: o, direction: d } = this.ray.ray, under = (t) => o.y + d.y * t <= Math.max(-0.28, map.heightAt(o.x + d.x * t, o.z + d.z * t));
    const last = (-0.28 - o.y) / d.y; let t = Math.max(0, (map.top + 0.5 - o.y) / d.y), before = t; while (t < last && !under(t)) { before = t; t += SIGHT_STEP; }
    t = Math.min(t, last); for (let i = 0; i < 8; i++) { const mid = (before + t) / 2; if (under(mid)) t = mid; else before = mid; }
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  project(x, y, z, out) { const v = (this._v ??= new THREE.Vector3()).set(x, y, z).project(this.stage.camera); out.x = (v.x * 0.5 + 0.5) * this.stage.w; out.y = (-v.y * 0.5 + 0.5) * this.stage.h; out.on = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.2; return out; }

  update(alpha, dt, simDt) {
    shared.uTime.value += dt; this.hurt = Math.max(0, this.hurt - dt * 0.8);
    this.rig.update(dt); this.fog.update(dt); const sees = (e) => this.sees(e), inView = (x, y, z, r) => this.rig.inView(x, y, z, r);
    this.units.detail = this.buildings.detail = this.rig.d < this.stage.detailRange; this.units.update(alpha, dt, simDt, sees, inView); this.buildings.update(alpha, dt, simDt, sees); this.town(dt, simDt, inView); if (simDt > 0) { this.work(simDt); this.fires(simDt); }
    this.fx.density = this.stage.effects; this.weather.update(this.fixed ?? weatherAt(this.world.map.seed, this.world.time, this.kinds), this.rig, simDt);
    this.projectiles(alpha); this.rockets.update(alpha, simDt); this.cables(); this.nature.update(simDt); this.sheep.update(alpha, simDt, inView); this.wildlife.update(simDt, inView); this.calls.update(alpha, simDt, this.rig.d); this.fx.update(simDt || 0.0001); this.marks.update(dt); this.markers.update(dt); this.warmup.update(simDt);
    const a = this.stage.camera.aspect, up = this.rig.d * 0.12; this.stage.aimSun(this.rig.x - up, this.rig.z - up, this.rig.d * (0.42 + 0.3 * Math.max(1, a * 0.75)), Math.round(this.rig.y / SHADOW_STEP) * SHADOW_STEP);
    this.stage.render(this.hurt);
  }
  dispose() { this.stage.scene.remove(this.root); for (const v of [this.terrain, this.bridges, ...(this.city ? [this.city, this.streets] : []), this.nature, this.sheep, this.wildlife, this.calls, this.rockets, this.units, this.buildings, this.weather, this.fx, this.markers, this.marks, this.fog]) v.dispose(); this.army.dispose(); }
}
