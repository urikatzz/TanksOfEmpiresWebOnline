import * as THREE from 'three';
import { createArmyMaterial, shared } from './materials.js';
import { buildingModel } from './models/buildings.js';
import { carKind, carModel, cityModel } from './models/city.js';
import { tankModel } from './models/tanks.js';

/** Renders the real 3D models into small transparent pictures for buttons and panels. */
export class Portraits {
  constructor(size = 176) {
    this.cache = new Map();
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(size, size, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.setClearColor(0, 0);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 80);
    const key = new THREE.DirectionalLight(0xfff0d8, 3.6); key.position.set(3, 5, 2.5); const rim = new THREE.DirectionalLight(0x9cc4ff, 1.8); rim.position.set(-4, 2, -3);
    this.scene.add(key, rim, new THREE.HemisphereLight(0xe8f0ff, 0x6a5a44, 1.5)); this.mat = createArmyMaterial();
  }
  get(kind, type, color, age, race) {
    const key = `${kind}/${type}/${color}/${age}/${race}`;
    if (!this.cache.has(key)) this.cache.set(key, this.shoot(kind, type, color, age, race));
    return this.cache.get(key);
  }
  /** A house of a city, in the look it has on the map. */
  house(type, look) {
    const { key, geo } = cityModel(type, look); if (!this.cache.has(key)) this.cache.set(key, this.frame(new THREE.Group().add(new THREE.Mesh(geo, this.mat)), 'building'));
    return this.cache.get(key);
  }
  car(look) {
    const key = `car/${carKind(look)}`; if (!this.cache.has(key)) this.cache.set(key, this.frame(new THREE.Group().add(new THREE.Mesh(carModel(carKind(look)), this.mat)), 'building'));
    return this.cache.get(key);
  }
  shoot(kind, type, color, age, race) {
    const g = new THREE.Group(), add = (geo, p) => { const m = new THREE.Mesh(geo, this.mat); if (p) m.position.set(...p); g.add(m); };
    if (kind === 'unit') { const m = tankModel(type, color, age); add(m.body); if (m.crew) add(m.crew); if (m.turret) add(m.turret, m.pivot); if (m.barrel) add(m.barrel, m.pivot); if (m.round) add(m.round, m.pivot); for (const p of m.rotors ?? []) add(m.rotor, p); } else { const m = buildingModel(type, color, age, race); add(m.body); for (const p of m.moving) add(p.geo, p.pos); }
    return this.frame(g, kind);
  }
  /** Takes the picture, from further away the bigger the thing is. */
  frame(g, kind) {
    const box = new THREE.Box3().setFromObject(g); if (kind === 'building') box.min.y = Math.max(box.min.y, 0);
    const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    const a = kind === 'unit' ? 0.72 : 0.62, d = (r / Math.sin(0.209)) * (kind === 'unit' ? 0.86 : 0.88);
    this.camera.position.set(c.x + Math.sin(a) * d * 0.88, c.y + d * 0.46, c.z + Math.cos(a) * d * 0.88); this.camera.lookAt(c);
    this.scene.add(g); const fog = shared.uFogOn.value; shared.uFogOn.value = 0; this.renderer.render(this.scene, this.camera); shared.uFogOn.value = fog; this.scene.remove(g);
    return this.renderer.domElement.toDataURL('image/png');
  }
}
