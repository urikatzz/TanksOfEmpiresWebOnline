import * as THREE from 'three';
import { lerp, lerpAngle } from '../core/math.js';
import { lightShadow, showDetail } from './GeoKit.js';
import { createArmyMaterial } from './materials.js';
import { buildingModel, debrisModel, rubbleModel, scaffoldModel } from './models/buildings.js';

/** Damage, as a share of a building's strength, at which its walls start to show it and at which pieces lie around it. */
const SCARRED = 0.15, CRUMBLING = 0.5;

/** Blasts and dust all over something that is coming down. `f.next` counts down to the next one. */
export function crumble(fx, f, { x, z, size }, dt) {
  if ((f.next -= dt) >= 0) return; f.next = 0.12; const px = x + (Math.random() - 0.5) * size, pz = z + (Math.random() - 0.5) * size;
  fx.explosion(px, pz, 0.5 + Math.random() * 0.6, 0.8); for (let i = 0; i < 4; i++) fx.dust(px, pz, 0.9, 0.5);
}

/** One building on the field: rises behind scaffolding, animates, smokes, burns, collapses. */
class BuildingView {
  constructor(b, y, material) {
    this.b = b; this.y = y; this.material = material; this.group = new THREE.Group(); this.group.position.set(b.x, y, b.z);
    this.timer = Math.random(); this.t = Math.random() * 9; this.recoil = 0; this.flash = 0;
    this.dress();
  }
  /** (Re)creates meshes for the owner's current age and construction state. */
  dress() {
    const { b, group } = this; group.clear(); this.siteMat?.dispose(); this.siteMat = null; this.hurtMat?.dispose(); this.hurtMat = this.debris = null;
    this.age = b.player.age; this.model = buildingModel(b.type, b.player.color, this.age, b.player.race.id); this.done = b.complete; this.moving = [];
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; lightShadow(o); group.add(o); return o; };
    if (b.complete) {
      mesh(this.model.body, this.material);
      for (const p of this.model.moving) { const o = mesh(p.geo, this.material); o.position.set(...p.pos); o.userData = p; this.moving.push(o); }
    } else {
      this.siteMat = createArmyMaterial({ clip: true });
      this.body = mesh(this.model.body, this.siteMat); this.frame = mesh(scaffoldModel(b.size, this.model.height), this.material);
    }
  }
  update(alpha, dt, simDt, fx) {
    const { b } = this; this.t += simDt; this.recoil *= Math.exp(-dt * 8);
    if (b.complete !== this.done || b.player.age !== this.age) this.dress();
    if (!b.complete) { const p = b.progress; this.siteMat.userData.uClip.value = lerp(0.14, this.model.height + 0.1, p); this.body.castShadow = p > 0.4; this.frame.visible = p < 0.985; }
    this.scar(1 - b.hp / b.maxHp);
    for (const o of this.moving) {
      const { anim, speed, pos } = o.userData, t = this.t * speed;
      if (anim === 'spin') o.rotation.y = t; else if (anim === 'gear') o.rotation.x = b.queue.length ? t : o.rotation.x;
      else if (anim === 'sway') o.rotation.y = Math.sin(t) * 1.3; else if (anim === 'pump') o.rotation.x = Math.sin(t * 1.6) * 0.24;
      else if (anim === 'bob') { o.position.x = pos[0] + Math.sin(t) * 0.55; } else if (anim === 'aim') { o.rotation.y = lerpAngle(b.weapon.prevAim, b.weapon.aim, alpha); o.position.x = pos[0] - Math.sin(o.rotation.y) * this.recoil * 0.12; o.position.z = pos[2] - Math.cos(o.rotation.y) * this.recoil * 0.12; }
    }
    if (simDt <= 0 || (this.timer -= simDt) > 0) return;
    this.timer = 0.16 + Math.random() * 0.1;
    if (b.complete) {
      const busy = b.queue.length > 0;
      for (const [x, y, z] of this.model.smoke) if (busy || Math.random() < 0.25) { if (b.type === 'derrick') fx.flameTongue(b.x + x, this.y + y, b.z + z, 0.8); else fx.chimney(b.x + x, this.y + y, b.z + z, b.type === 'heavyworks' ? 1.3 : 1); }
      for (const [x, y, z, size = 1.5] of this.model.fires) fx.flameTongue(b.x + x, this.y + y, b.z + z, size);
    }
    const hurt = 1 - b.hp / b.maxHp;
    if (b.complete && hurt > 0.35) for (let i = 0; i < 1 + hurt * 3; i++) { const a = (i * 2.4 + b.id) % 6.28, r = b.size * 0.3; fx.burning(b.x + Math.cos(a) * r, this.y + this.model.height * 0.4, b.z + Math.sin(a) * r, 0.6 + hurt * 1.1); }
  }
  /** Soot, holes and fallen pieces. Only a damaged building needs a material of its own; repairs take it all back. */
  scar(hurt) {
    if (!this.b.complete) return; const shows = hurt > SCARRED;
    if (shows !== !!this.hurtMat) { const old = this.hurtMat; this.hurtMat = shows ? createArmyMaterial({ hurt: true }) : null; for (const o of this.group.children) if (o !== this.debris) o.material = this.hurtMat ?? this.material; old?.dispose(); }
    if (shows) this.hurtMat.userData.uHurt.value = (hurt - SCARRED) / (1 - SCARRED);
    if (hurt > CRUMBLING && !this.debris) { this.debris = new THREE.Mesh(debrisModel(this.b.size), this.material); this.debris.castShadow = this.debris.receiveShadow = true; this.group.add(this.debris); }
    if (this.debris) this.debris.visible = hurt > CRUMBLING;
  }
  dispose() { this.siteMat?.dispose(); this.hurtMat?.dispose(); }
}

/** Where shots leave each kind of armed building, whoever built it: height above the slab, distance from the middle, offset along z. */
const GUNS = { hq: [2.9, 1.4, -0.35], tower: [2.3, 1.4, 0], arctower: [3.5, 0, 0], flak: [2.35, 0.8, 0] };

export class BuildingViews {
  constructor(world, fx, marks, material, nature) {
    Object.assign(this, { world, fx, marks, material, nature }); this.group = new THREE.Group(); this.views = new Map(); this.falling = []; this.detail = true;
    for (const b of world.buildings) this.add(b);
  }
  add(b) {
    const { map } = this.world; let y = -9;
    for (let z = 0; z <= b.size; z++) for (let x = 0; x <= b.size; x++) y = Math.max(y, map.vertex(b.cx + x, b.cz + z)); // stand on the highest corner, the slab hides the rest
    const v = new BuildingView(b, y - 0.04, this.material); this.views.set(b.id, v); this.group.add(v.group);
    this.marks.apron(b.x, b.z, b.size / 2 + 0.9); this.nature.flatten(b.cx, b.cz, b.size);
    return v;
  }
  muzzle(b, side = 0) { const v = this.views.get(b.id), a = b.weapon.aim, [h, r, dz] = GUNS[b.type]; return [b.x + Math.sin(a) * r + Math.cos(a) * side * 0.15, (v?.y ?? 0) + h, b.z + Math.cos(a) * r - Math.sin(a) * side * 0.15 + dz]; }
  kick(b) { const v = this.views.get(b.id); if (v) v.recoil = 1; }

  update(alpha, dt, simDt, sees) {
    for (const b of this.world.buildings) { const v = this.views.get(b.id) ?? this.add(b); v.group.visible = sees(b); if (v.group.visible) { v.update(alpha, dt, simDt, this.fx); for (const o of v.group.children) showDetail(o, this.detail); } }
    for (const f of this.falling) {
      f.t += dt; const g = f.v.group, k = Math.min(1, f.t / 1.5);
      if (f.t < 1.5) { g.position.y = f.v.y - k * k * (f.v.model.height + 0.6); g.position.x = f.v.b.x + Math.sin(f.t * 50) * 0.05; g.rotation.z = k * f.lean; crumble(this.fx, f, f.v.b, dt); }
      else { g.visible = false; if (!f.rubble) { f.rubble = new THREE.Mesh(rubbleModel(f.v.b.size), this.material); f.rubble.castShadow = f.rubble.receiveShadow = true; f.rubble.position.set(f.v.b.x, f.v.y, f.v.b.z); this.group.add(f.rubble); } f.rubble.position.y = f.v.y - Math.max(0, f.t - 40) * 0.08; if (f.t < 14 && Math.random() < dt * 7) this.fx.burning(f.v.b.x + (Math.random() - 0.5) * f.v.b.size * 0.7, f.v.y + 0.3, f.v.b.z + (Math.random() - 0.5) * f.v.b.size * 0.7, 1.1); }
    }
    for (const f of this.falling) if (f.t > 50) { this.group.remove(f.v.group); if (f.rubble) this.group.remove(f.rubble); f.v.dispose(); }
    this.falling = this.falling.filter((f) => f.t <= 50);
  }
  collapse(b) { const v = this.views.get(b.id); if (!v) return; this.views.delete(b.id); if (!v.group.visible) { this.group.remove(v.group); v.dispose(); return; } this.falling.push({ v, t: 0, next: 0, lean: (Math.random() - 0.5) * 0.25 }); }
  dispose() { for (const v of this.views.values()) v.dispose(); }
}
