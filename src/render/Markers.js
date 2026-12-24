import * as THREE from 'three';

/** Flat instanced shapes drawn on the ground but under the tanks: selection, ranges, orders. */
class DecalPool {
  constructor(geo, cap) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, toneMapped: false }), cap);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.c = new THREE.Color(); this.n = 0; this.cap = cap;
  }
  put(x, y, z, scale, color, ry = 0, gain = 1) { if (this.n >= this.cap) return; const o = this.o; o.position.set(x, y, z); o.rotation.y = ry; o.scale.set(scale, 1, scale); o.updateMatrix(); this.mesh.setMatrixAt(this.n, o.matrix); this.mesh.setColorAt(this.n, this.c.set(color).multiplyScalar(gain)); this.n++; }
  flush() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.n = 0; }
}

function brackets() {
  // Four corner pieces of a unit square.
  const p = [], t = 0.045, l = 0.26, q = (x0, z0, x1, z1) => p.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const cx = sx * 0.5, cz = sz * 0.5; q(Math.min(cx, cx - sx * l), Math.min(cz, cz - sz * t), Math.max(cx, cx - sx * l), Math.max(cz, cz - sz * t)); q(Math.min(cx, cx - sx * t), Math.min(cz, cz - sz * l), Math.max(cx, cx - sx * t), Math.max(cz, cz - sz * l)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}
const flat = (g) => g.rotateX(-Math.PI / 2);

export class Markers {
  constructor(map) {
    this.map = map; this.group = new THREE.Group();
    this.rings = new DecalPool(flat(new THREE.RingGeometry(0.9, 1, 32)), 260); this.squares = new DecalPool(brackets(), 60); this.ranges = new DecalPool(flat(new THREE.RingGeometry(0.985, 1, 72)), 12);
    this.group.add(this.rings.mesh, this.squares.mesh, this.ranges.mesh);
    this.pings = [];
  }
  ping(x, z, color) { this.pings.push({ x, z, color, t: 0 }); }
  ring(x, z, r, color, y = this.map.heightAt(x, z) + 0.06) { this.rings.put(x, y, z, r, color); }
  square(b, y, color, pad = 0.35) { this.squares.put(b.x, y + 0.1, b.z, b.size + pad, color); }
  range(x, z, r, color) { this.ranges.put(x, this.map.heightAt(x, z) + 0.15, z, r, color); }
  update(dt) {
    for (const p of this.pings) { p.t += dt; const k = p.t / 0.55; this.ring(p.x, p.z, 0.9 * (1 - k) + 0.12, p.color); if (k > 0.25) this.ring(p.x, p.z, 0.9 * (1.25 - k) + 0.1, p.color); }
    this.pings = this.pings.filter((p) => p.t < 0.55);
    this.rings.flush(); this.squares.flush(); this.ranges.flush();
  }
  dispose() { for (const d of [this.rings, this.squares, this.ranges]) { d.mesh.geometry.dispose(); d.mesh.material.dispose(); } }
}
