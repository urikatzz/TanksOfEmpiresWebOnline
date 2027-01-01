import * as THREE from 'three';
import { lightShadow } from './GeoKit.js';
import { bridgeModel } from './models/bridges.js';

/** The bridges of a map. They never change, so this only puts them there. */
export class BridgeView {
  /** `material` is the army material, shared with everything else made of steel and planks. */
  constructor(bridges, material) {
    this.group = new THREE.Group();
    for (const b of bridges) {
      const mesh = new THREE.Mesh(bridgeModel(b), material); mesh.position.set(b.a.x, 0, b.a.z); mesh.rotation.y = Math.atan2(b.dx, b.dz); // +z runs along the deck
      mesh.castShadow = mesh.receiveShadow = true; lightShadow(mesh); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; this.group.add(mesh);
    }
  }
  /** The material belongs to BattleView. */
  dispose() { for (const m of this.group.children) m.geometry.dispose(); }
}
