import * as THREE from 'three';
import { clamp, Rng } from '../core/math.js';
import { send } from './GeoKit.js';
import { natureMaterial } from './NatureView.js';
import { HIPS, WITHERS, birdModel, grazerModel } from './models/wildlife.js';
import { Crows } from './wildlife/Crows.js';
import { FAUNA } from './wildlife/fauna.js';
import { Geese } from './wildlife/Geese.js';
import { Grazers } from './wildlife/Grazers.js';
import { Vultures } from './wildlife/Vultures.js';

const FLOCKS = { crows: Crows, vultures: Vultures, geese: Geese };
/** High fliers stay below the camera: this share of its distance, within these heights. */
const CRUISE = 0.27, LOW = 4, HIGH = 8;
/** How far shots, impacts and wrecks are heard, and how fast an animal appears or is gone at the edge of sight. */
const SHOT = 6, IMPACT = 8, WRECK = 12, FADE = 4;
/** How near a tree has to be for a place to count as woods. */
const WOODS = 3;
/** When each leg swings, as a share of a stride: walking, and at a gallop. Front legs first. */
const WALK = [0, 0.5, 0.75, 0.25], GALLOP = [0, 0.12, 0.5, 0.62];

const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Several instanced parts that are filled anew every frame. */
class Parts {
  constructor(group, mat, geos, most) { this.list = geos.map(([geo, each]) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, most * each)); m.setColorAt(0, _c.set(0xffffff)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; group.add(m); return m; }); }
  clear() { for (const m of this.list) m.count = 0; }
  put(part, matrix, color) { const m = this.list[part]; m.setMatrixAt(m.count, matrix); m.setColorAt(m.count++, color); }
  send() { for (const m of this.list) { m.visible = m.count > 0; if (m.visible) { send(m.instanceMatrix, m.count); send(m.instanceColor, m.count); } } }
  dispose() { for (const m of this.list) { m.geometry.dispose(); m.dispose(); } }
}

/**
 * Wild animals as scenery. They live only in this view: it reads the world and never changes it, so
 * they cannot break an online battle. They are shown, and react, only to what the player can see,
 * or a flock taking off would give away where the enemy drives.
 */
export class WildlifeView {
  /** `nature` knows the trees, `rig` is the camera rig; `visible(x, z)` and `sees(entity)` ask about the player's sight. */
  constructor(world, biomeName, nature, rig, { visible, sees }) {
    Object.assign(this, { world, visible }); this.group = new THREE.Group(); this.mat = natureMaterial();
    const { map, herd } = world, { grazers, birds } = FAUNA[biomeName], rng = new Rng(map.seed + 311), trees = nature.treetops(), woods = new Set(trees.map((t) => `${t.x / WOODS | 0},${t.z / WOODS | 0}`));
    const near = (x, z, r, fn) => world.movement.hash.query(x, z, r, (u) => { if (u.alive && sees(u)) fn(u); });
    this.kind = grazers; this.grazers = new Grazers({ size: map.size, bases: map.bases, built: !!map.city, open: (x, z) => herd.open(x, z), wooded: (x, z) => woods.has(`${x / WOODS | 0},${z / WOODS | 0}`) }, grazers, rng, (x, z, r, fn) => near(x, z, r, (u) => { if (!u.def.fly) fn(u); }));
    this.flock = new FLOCKS[birds]({ size: map.size, bases: map.bases, trees, near, visible, height: (x, z) => map.heightAt(x, z), high: () => clamp(rig.d * CRUISE, LOW, HIGH), focus: () => rig }, rng);
    const g = grazerModel(grazers.model), b = birdModel(birds); this.shoulder = b.shoulder;
    this.beasts = new Parts(this.group, this.mat, [[g.body, 1], [g.head, 1], [g.horns, 1], [g.leg, 4]], this.grazers.all.length); this.fliers = new Parts(this.group, this.mat, [[b.body, 1], [b.left, 1], [b.right, 1]], Math.max(16, this.flock.birds.length));
    this.listen(world.events, sees);
  }

  listen(ev, sees) {
    const scare = (x, z, r) => { this.grazers.startle(x, z, r); this.flock.startle(x, z, r); };
    ev.on('fire', ({ shooter: s }) => { if (sees(s)) scare(s.x, s.z, SHOT); }); ev.on('impact', ({ x, z }) => { if (this.visible(x, z)) scare(x, z, IMPACT); });
    ev.on('destroyed', ({ entity: e }) => { if (!this.visible(e.x, e.z)) return; scare(e.x, e.z, WRECK); this.flock.carrion?.(e.x, e.z); });
  }

  update(dt, inView) {
    if (dt > 0) { this.grazers.update(dt); this.flock.update(dt); }
    this.beasts.clear(); this.fliers.clear();
    for (const m of this.grazers.all) if (this.shown(m, dt) && inView(m.x, 0.3, m.z, 1.5)) this.poseGrazer(m);
    for (const b of this.flock.birds) if (this.shown(b, dt) && inView(b.x, b.y, b.z, 2)) this.poseBird(b);
    this.beasts.send(); this.fliers.send();
  }
  /** Grows or shrinks an animal at the edge of what the player can see. */
  shown(a, dt) { const want = this.visible(a.x, a.z) ? 1 : 0; a.shown = a.shown === undefined ? want : clamp(a.shown + Math.sign(want - a.shown) * FADE * dt, 0, 1); return a.shown > 0.02; }

  poseGrazer(m) {
    const { map, time } = this.world, { run, hop } = this.kind, fast = clamp((m.speed - 1) / (run - 1), 0, 1), moving = Math.min(1, m.speed * 3), k = m.size * m.shown, sn = Math.sin(m.h) * 0.16 * k, cs = Math.cos(m.h) * 0.16 * k;
    const stride = fast > 0.3 ? 1.5 : 0.52, beat = m.gait / stride, leap = Math.abs(Math.sin(beat * Math.PI)), front = map.heightAt(m.x + sn, m.z + cs), rear = map.heightAt(m.x - sn, m.z - cs);
    _q.setFromEuler(_e.set(Math.atan2(rear - front, 0.32 * k) + Math.cos(beat * 2 * Math.PI) * 0.13 * fast, m.h, 0)); _m.compose(_p.set(m.x, (front + rear) / 2 + leap * hop * fast, m.z), _q, _s.setScalar(k)); _c.setScalar(m.tone); this.beasts.put(0, _m, _c);
    // Grazing: the whole neck goes down, and the head tugs at the grass.
    const down = m.head * (1.95 + 0.07 * Math.sin(time * 4 + m.seed * 7)) + fast * 0.35; _q.setFromEuler(_e.set(down, m.mood === 'watch' ? Math.sin(time * 0.9 + m.seed) * 0.35 : 0, 0)); _n.compose(_p.set(...WITHERS), _q, _s.setScalar(1)).premultiply(_m); this.beasts.put(1, _n, _c); if (m.horned) this.beasts.put(2, _n, _c);
    const order = fast > 0.3 ? GALLOP : WALK, reach = moving * (0.42 + 0.5 * fast);
    HIPS.forEach((hip, i) => { _q.setFromEuler(_e.set(Math.sin((beat + order[i]) * 2 * Math.PI) * reach, 0, 0)); this.beasts.put(3, _n.compose(_p.set(...hip), _q, _s.setScalar(1)).premultiply(_m), _c); });
  }

  poseBird(b) {
    const [x, y, z] = this.shoulder, k = b.size * b.shown; _c.setScalar(1); _q.setFromEuler(_e.set(b.pitch, b.h, b.bank)); _m.compose(_p.set(b.x, b.y, b.z), _q, _s.setScalar(k)); this.fliers.put(0, _m, _c);
    // Folded wings are short and lie along the back.
    for (const [part, side] of [[1, 1], [2, -1]]) { _q.setFromEuler(_e.set(0, side * b.fold * 1.48, side * (b.flap * (1 - b.fold) - 0.25 * b.fold))); this.fliers.put(part, _n.compose(_p.set(side * x * (1 - 0.3 * b.fold), y, z), _q, _s.set(1 - 0.35 * b.fold, 1, 1 - 0.55 * b.fold)).premultiply(_m), _c); }
  }
  dispose() { this.beasts.dispose(); this.fliers.dispose(); this.mat.dispose(); }
}
