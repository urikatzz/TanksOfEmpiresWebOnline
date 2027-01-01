import * as THREE from 'three';
import { createArmyMaterial } from './materials.js';
import { buildingModel } from './models/buildings.js';
import { tankModel } from './models/tanks.js';

/** Seconds between two models built ahead of time: each takes a few milliseconds. */
const PAUSE = 0.2;

let stand = null;
/** One object for each look of the army material. Kept for good, or the shaders would be thrown away between battles. */
function everyLook() {
  if (stand) return stand; stand = new THREE.Group(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const plain = createArmyMaterial(), add = (o) => { o.castShadow = o.receiveShadow = true; stand.add(o); };
  add(new THREE.Mesh(g, plain)); add(new THREE.InstancedMesh(g, plain, 1)); add(new THREE.Mesh(g, createArmyMaterial({ clip: true }))); add(new THREE.Mesh(g, createArmyMaterial({ hurt: true })));
  for (const hurt of [false, true]) { const o = new THREE.InstancedMesh(g, createArmyMaterial({ sheer: true, hurt }), 1); add(o); }
  return stand;
}

/**
 * Gets things ready before they are first seen, so that the first damaged wall or a new age does not
 * hold up the battle: shaders at the start, models one at a time while the battle runs.
 */
export class Warmup {
  constructor(world, stage, root) {
    this.world = world; this.jobs = []; this.known = new Set(); this.timer = 0;
    const looks = everyLook(); root.add(looks); stage.compile(stage.scene); root.remove(looks);
    this.plan(); for (const job of this.jobs.splice(0)) job(); // still loading, so nobody has to wait for these later
  }

  update(dt) {
    if ((this.timer -= dt) > 0) return; this.timer = PAUSE; if (!this.jobs.length) this.plan(); this.jobs.shift()?.();
  }
  /** What each side can field now, and what it has in the field once more in the style of the next age while it is being researched. */
  plan() {
    const { units, buildings, players } = this.world;
    for (const p of players) {
      const mine = buildings.filter((b) => b.owner === p.id), look = (type, age) => this.want(`${type}/${p.color}/${age}`, () => tankModel(type, p.color, age));
      for (const b of mine) for (const type of b.def.trains ?? []) look(type, p.age);
      if (!p.researching.has('age')) continue;
      for (const type of new Set(mine.map((b) => b.type))) this.want(`${type}/${p.color}/${p.age + 1}/${p.race.id}`, () => buildingModel(type, p.color, p.age + 1, p.race.id));
      for (const type of new Set(units.filter((u) => u.owner === p.id).map((u) => u.type))) look(type, p.age + 1);
    }
  }
  want(key, make) { if (!this.known.has(key)) { this.known.add(key); this.jobs.push(make); } }
}
