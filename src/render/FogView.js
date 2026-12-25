import * as THREE from 'three';
import { shared } from './materials.js';

/** Turns the simulation's visibility grid into a softly fading texture. */
export class FogView {
  constructor(vision, playerId) {
    this.vision = vision; this.id = playerId; this.n = vision.size;
    this.now = new Float32Array(this.n ** 2); this.data = new Uint8Array(this.n ** 2);
    this.tex = new THREE.DataTexture(this.data, this.n, this.n, THREE.RedFormat);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
    shared.uFog.value = this.tex; shared.uMap.value = this.n;
    this.update(99);
  }
  update(dt) {
    if (this.settled && this.version === this.vision.version) return; this.version = this.vision.version; const vis = this.vision.visible[this.id], exp = this.vision.explored[this.id], k = Math.min(1, dt * 5);
    let changed = false;
    for (let i = 0; i < this.now.length; i++) {
      const goal = vis[i] ? 1 : exp[i] ? 0.5 : 0, d = goal - this.now[i];
      if (d === 0) continue;
      this.now[i] = Math.abs(d) < 0.01 ? goal : this.now[i] + d * k; this.data[i] = this.now[i] * 255; changed = true;
    }
    this.settled = !changed; if (changed) this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}
