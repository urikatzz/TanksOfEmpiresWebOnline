import * as THREE from 'three';

/** Flat instanced shapes drawn on the ground but under the tanks: selection, ranges, orders. */
class DecalPool {
  constructor(geo, cap) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, toneMapped: false }), cap);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.c = new THREE.Color(); this.n = 0; this.cap = cap;
  }
  put(x, y, z, scale, color, ry = 0, gain = 1, depth = scale) { if (this.n >= this.cap) return; const o = this.o; o.position.set(x, y, z); o.rotation.y = ry; o.scale.set(scale, 1, depth); o.updateMatrix(); this.mesh.setMatrixAt(this.n, o.matrix); this.mesh.setColorAt(this.n, this.c.set(color).multiplyScalar(gain)); this.n++; }
  flush() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.n = 0; }
}

function brackets() {
  // Four corner pieces of a unit square.
  const p = [], t = 0.045, l = 0.26, q = (x0, z0, x1, z1) => p.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const cx = sx * 0.5, cz = sz * 0.5; q(Math.min(cx, cx - sx * l), Math.min(cz, cz - sz * t), Math.max(cx, cx - sx * l), Math.max(cz, cz - sz * t)); q(Math.min(cx, cx - sx * t), Math.min(cz, cz - sz * l), Math.max(cx, cx - sx * t), Math.max(cz, cz - sz * l)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}
/** An arrow head pointing along +z. */
function chevron() {
  const p = []; for (const s of [-1, 1]) { const a = [0, 0, 0.5], b = [0, 0, 0.18], c = [s * 0.7, 0, -0.2], d = [s * 0.7, 0, -0.52]; for (const t of s > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]) p.push(...t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}
const flat = (g) => g.rotateX(-Math.PI / 2);

/** Routes: length of a dash, from one dash to the next, and its width. */
const DASH = 0.55, STEP = 1, WIDTH = 0.13;

export class Markers {
  constructor(map) {
    this.map = map; this.group = new THREE.Group();
    this.rings = new DecalPool(flat(new THREE.RingGeometry(0.9, 1, 32)), 260); this.squares = new DecalPool(brackets(), 60); this.ranges = new DecalPool(flat(new THREE.RingGeometry(0.985, 1, 72)), 12); this.arrows = new DecalPool(chevron(), 24);
    // Routes have pools of their own, so that long ones never use up the selection rings.
    this.dashes = new DecalPool(flat(new THREE.PlaneGeometry(1, 1)), 5000); this.stops = new DecalPool(flat(new THREE.RingGeometry(0.72, 1, 24)), 240);
    this.pools = [this.dashes, this.stops, this.rings, this.squares, this.ranges, this.arrows]; for (const p of this.pools) this.group.add(p.mesh);
    this.pings = [];
    /** Set by the view. Dashes outside the picture are skipped, so the pool only has to hold what can be seen. */
    this.inView = () => true;
  }
  ping(x, z, color) { this.pings.push({ x, z, color, t: 0 }); }
  ring(x, z, r, color, y = this.map.heightAt(x, z) + 0.06) { this.rings.put(x, y, z, r, color); }
  square(b, y, color, pad = 0.35) { this.squares.put(b.x, y + 0.1, b.z, b.size + pad, color); }
  /** The strip of ground that a call covers when the planes come in along `heading`, and the way they fly. */
  zone(def, x, z, heading, color, gain = 1) {
    const reach = def.weapon?.splash ?? 1.5, y = this.map.heightAt(x, z) + 0.12, sn = Math.sin(heading), cs = Math.cos(heading);
    this.squares.put(x, y, z, (def.planes - 1) * def.gap + reach * 2, color, heading, gain, def.length + reach * 2);
    for (let i = -1; i <= 1; i++) this.arrows.put(x + sn * i * def.length * 0.28, y, z + cs * i * def.length * 0.28, 1.1, color, heading, gain);
  }
  range(x, z, r, color) { this.ranges.put(x, this.map.heightAt(x, z) + 0.15, z, r, color); }
  /** A dashed line along `points`. Dashes are counted from the far end, so they lie still while the unit drives over them. */
  route(points, color) {
    let next = STEP;
    for (let i = points.length - 1; i > 0; i--) {
      const a = points[i], b = points[i - 1], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), turn = Math.atan2(dx, dz);
      for (; next < d; next += STEP) { const x = a.x + (dx * next) / d, z = a.z + (dz * next) / d, y = this.map.heightAt(x, z) + 0.08; if (this.inView(x, y, z)) this.dashes.put(x, y, z, WIDTH, color, turn, 1, DASH); }
      next -= d;
    }
  }
  /** Where a leg of a route ends. */
  stop(x, z, r, color) { this.stops.put(x, this.map.heightAt(x, z) + 0.08, z, r, color); }
  update(dt) {
    for (const p of this.pings) { p.t += dt; const k = p.t / 0.55; this.ring(p.x, p.z, 0.9 * (1 - k) + 0.12, p.color); if (k > 0.25) this.ring(p.x, p.z, 0.9 * (1.25 - k) + 0.1, p.color); }
    this.pings = this.pings.filter((p) => p.t < 0.55);
    for (const p of this.pools) p.flush();
  }
  dispose() { for (const d of this.pools) { d.mesh.geometry.dispose(); d.mesh.material.dispose(); } }
}
