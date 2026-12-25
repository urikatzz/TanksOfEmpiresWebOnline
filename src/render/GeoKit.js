import * as THREE from 'three';
import { STUFF } from './palette.js';
import { SURFACE } from './TextureLibrary.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** Vertices chamferBox makes for each half of a box: three sides, then the bevels and corners between them. */
const EDGE_STRIDE = 18 + 2 * (18 + 6);

/** A box with chamfered edges. Those thin bevels catch the light and sell the "machined" look. */
function chamferBox(w, h, d, b, tx = 1, tz = 1, sz = 0) {
  const X = w / 2, Y = h / 2, Z = d / 2;
  b = Math.min(b, X * 0.9, Y * 0.9, Z * 0.9);
  const pt = {};
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const k = `${x}${y}${z}`;
    pt[k] = [[x * X, y * (Y - b), z * (Z - b)], [x * (X - b), y * Y, z * (Z - b)], [x * (X - b), y * (Y - b), z * Z]];
  }
  const tris = [];
  const tri = (a, c, e) => {
    const n = [(c[1] - a[1]) * (e[2] - a[2]) - (c[2] - a[2]) * (e[1] - a[1]), (c[2] - a[2]) * (e[0] - a[0]) - (c[0] - a[0]) * (e[2] - a[2]), (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0])];
    const out = n[0] * (a[0] + c[0] + e[0]) + n[1] * (a[1] + c[1] + e[1]) + n[2] * (a[2] + c[2] + e[2]) > 0;
    tris.push(...a, ...(out ? c : e), ...(out ? e : c));
  };
  const quad = (a, c, e, f) => { tri(a, c, e); tri(a, e, f); };
  const g = (x, y, z, i) => pt[`${x}${y}${z}`][i];
  for (const s of [-1, 1]) {
    quad(g(s, -1, -1, 0), g(s, 1, -1, 0), g(s, 1, 1, 0), g(s, -1, 1, 0));
    quad(g(-1, s, -1, 1), g(1, s, -1, 1), g(1, s, 1, 1), g(-1, s, 1, 1));
    quad(g(-1, -1, s, 2), g(1, -1, s, 2), g(1, 1, s, 2), g(-1, 1, s, 2));
    for (const t of [-1, 1]) {
      quad(g(s, t, -1, 0), g(s, t, 1, 0), g(s, t, 1, 1), g(s, t, -1, 1));
      quad(g(s, -1, t, 0), g(s, 1, t, 0), g(s, 1, t, 2), g(s, -1, t, 2));
      quad(g(-1, s, t, 1), g(1, s, t, 1), g(1, s, t, 2), g(-1, s, t, 2));
      for (const u of [-1, 1]) tri(g(s, t, u, 0), g(s, t, u, 1), g(s, t, u, 2));
    }
  }
  // Taper and shear the top for sloped armour and tapered towers.
  for (let i = 0; i < tris.length; i += 3) {
    const k = (tris[i + 1] + Y) / h;
    tris[i] *= 1 + (tx - 1) * k; tris[i + 2] = tris[i + 2] * (1 + (tz - 1) * k) + sz * k;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  geo.computeVertexNormals();
  // Each side is two triangles; the rest are the bevels, where paint wears off.
  const edge = new Float32Array(tris.length / 3).fill(1);
  for (let s = 0; s < 2; s++) edge.fill(0, s * EDGE_STRIDE, s * EDGE_STRIDE + 18);
  geo.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
  return geo;
}

/**
 * Builds one merged, vertex-coloured geometry out of simple solids.
 * Common options: rx, ry, rz, glow, metal, scale, surface (a SURFACE layer). `surfaces` maps colours
 * to surfaces for parts that do not name one; anything else is painted steel. For solids standing on the ground, y is the base.
 */
export class GeoKit {
  constructor(surfaces = STUFF) { this.parts = []; this.surfaces = surfaces; }

  add(geo, color, x = 0, y = 0, z = 0, o = {}) {
    if (geo.index) geo = geo.toNonIndexed();
    if (o.flat) geo.computeVertexNormals();
    // An extruded shape's bevels are the faces that look neither straight sideways nor straight along the outline.
    if (o.bevelled) geo.setAttribute('edge', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.normal.count }, (_, i) => { const x = Math.abs(geo.attributes.normal.getX(i)); return x > 0.12 && x < 0.95 ? 1 : 0; }), 1));
    _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    const s = o.scale ?? 1;
    geo.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s)));
    this.parts.push({ geo, color: _c.set(color).clone(), glow: o.glow ?? 0, metal: o.metal ?? 0, side: o.side ?? 0, dist: o.dist ?? null, ao: o.ao ?? 1, surface: o.surface ?? this.surfaces.get(color) ?? SURFACE.paint });
    return this;
  }

  box(w, h, d, x, y, z, color, o = {}) { return this.add(chamferBox(w, h, d, o.b ?? Math.min(0.045, Math.min(w, h, d) * 0.22), o.tx, o.tz, o.sz), color, x, y + h / 2, z, o); }
  /** Cylinder; axis 'y' stands on y, axes 'x' and 'z' are centred on y. */
  cyl(rt, rb, h, x, y, z, color, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 12, 1, o.open ?? false);
    if (o.axis === 'x') g.rotateZ(Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2); else y += h / 2;
    return this.add(g, color, x, y, z, o);
  }
  sphere(r, x, y, z, color, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg ?? 14, o.seg2 ?? 10), color, x, y, z, o); }
  dome(r, x, y, z, color, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg ?? 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z, o); }
  torus(r, t, x, y, z, color, o = {}) { const g = new THREE.TorusGeometry(r, t, o.seg2 ?? 7, o.seg ?? 20); if (!o.upright) g.rotateX(Math.PI / 2); return this.add(g, color, x, y, z, o); }
  lathe(pts, x, y, z, color, o = {}) { return this.add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), o.seg ?? 18), color, x, y, z, o); }
  /** Extrudes a side profile [[z, y], ...] across x. The natural way to draw a tank hull. */
  prism(profile, w, x, y, z, color, o = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(profile.map(([a, b]) => new THREE.Vector2(-a, b))), { depth: w, bevelEnabled: true, bevelSize: o.b ?? 0.025, bevelThickness: o.b ?? 0.025, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
    return this.add(g, color, x, y, z, { ...o, flat: true, bevelled: true });
  }
  /** Half-pipe roof along z. */
  vault(r, len, x, y, z, color, o = {}) {
    const g = new THREE.CylinderGeometry(r, r, len, o.seg ?? 14, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2);
    return this.add(g, color, x, y, z, o);
  }

  /** A flag flying from a pole at (x, z), animated in the vertex shader. */
  flag(x, y, z, color, { h = 1, w = 0.7, t = 0.42 } = {}) {
    this.cyl(0.022, 0.03, h, x, y, z, 0x3a3632, { seg: 6, metal: 0.6 }); this.sphere(0.045, x, y + h + 0.02, z, 0xd9b45a, { metal: 1, seg: 8, seg2: 6 });
    for (const flip of [false, true]) {
      const g = new THREE.PlaneGeometry(w, t, 8, 1).toNonIndexed(); g.translate(w / 2, 0, 0);
      const p = g.attributes.position, dist = []; for (let i = 0; i < p.count; i++) dist.push(Math.max(0.0001, p.getX(i)));
      if (flip) { for (let i = 0; i < p.count; i += 3) { const a = [p.getX(i), p.getY(i), p.getZ(i)]; p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)); p.setXYZ(i + 1, ...a); [dist[i], dist[i + 1]] = [dist[i + 1], dist[i]]; } g.computeVertexNormals(); }
      this.add(g, color, x, y + h - t / 2 - 0.05, z, { side: 2, dist });
    }
    return this;
  }

  /** A spoked tyre standing on the ground. Its tread rolls with the same per-instance distance as tank tracks. */
  wheel({ x = 0, z = 0, r, w = 0.12, side = -1, y = 0, tyre = 0x1f1d1b, hub = 0x9a978c }) {
    const n = 18, half = w / 2, pos = [], dist = [];
    const at = (a, q, o) => [o, r + Math.sin(a) * q, Math.cos(a) * q];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, da = 0.01 + a * r, db = 0.01 + b * r;
      pos.push(...at(a, r, -half), ...at(a, r, half), ...at(b, r, -half), ...at(a, r, half), ...at(b, r, half), ...at(b, r, -half)); dist.push(da, da, db, da, db, db);
      for (const s of [-1, 1]) { const A = at(a, r, s * half), B = at(b, r, s * half), C = at(a, r * 0.66, s * half), D = at(b, r * 0.66, s * half); if (s > 0) pos.push(...A, ...C, ...B, ...B, ...C, ...D); else pos.push(...A, ...B, ...C, ...B, ...D, ...C); dist.push(0, 0, 0, 0, 0, 0); }
    }
    // Flip the tread if it came out facing inwards.
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const N = g.attributes.normal, P = g.attributes.position; for (let i = 0; i < P.count; i += 3) if (N.getX(i) * P.getX(i) + N.getY(i) * (P.getY(i) - r) + N.getZ(i) * P.getZ(i) < 0) { const t = [P.getX(i), P.getY(i), P.getZ(i)], d = dist[i]; P.setXYZ(i, P.getX(i + 1), P.getY(i + 1), P.getZ(i + 1)); P.setXYZ(i + 1, ...t); dist[i] = dist[i + 1]; dist[i + 1] = d; }
    g.computeVertexNormals(); this.add(g, tyre, x, y, z, { side, dist, surface: SURFACE.rough });
    this.cyl(r * 0.24, r * 0.24, w * 1.15, x, y + r, z, hub, { axis: 'x', seg: 8, metal: 0.8 });
    for (let i = 0; i < 3; i++) this.box(w * 0.3, r * 1.36, r * 0.1, x, y + r * 0.32, z, hub, { rx: 0, metal: 0.7, b: 0.004 }).parts.at(-1).geo.translate(0, -(y + r), -z).rotateX((i * Math.PI) / 3).translate(0, y + r, z);
    return this;
  }

  /** A pair of tank tracks with road wheels. The belt distance drives the scrolling links. */
  tracks({ x, w, len, h, y = 0, z = 0, wheels = 5, belt = 0x24221f, hub = 0x6b6860, wheel = 0x37352f }) {
    for (const side of [-1, 1]) {
      const r = h / 2, half = len / 2 - r, loop = [], n = 7;
      // Slightly raised ends give the classic wedge silhouette.
      for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI; loop.push([half + Math.cos(a) * r, r + Math.sin(a) * r * (a < 0 ? 0.92 : 1) + (a < 0 ? 0.06 * h : 0)]); }
      for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + (i / n) * Math.PI; loop.push([-half + Math.cos(a) * r, r + Math.sin(a) * r * (a > Math.PI ? 0.92 : 1) + (a > Math.PI ? 0.06 * h : 0)]); }
      const pos = [], dist = []; let acc = 0.01;
      for (let i = 0; i < loop.length; i++) {
        const [z0, y0] = loop[i], [z1, y1] = loop[(i + 1) % loop.length], seg = Math.hypot(z1 - z0, y1 - y0), steps = Math.max(1, Math.round(seg / 0.2));
        for (let k = 0; k < steps; k++) {
          const a = k / steps, b = (k + 1) / steps, za = z0 + (z1 - z0) * a, ya = y0 + (y1 - y0) * a, zb = z0 + (z1 - z0) * b, yb = y0 + (y1 - y0) * b, da = acc + seg * a, db = acc + seg * b;
          pos.push(-w / 2, ya, za, w / 2, ya, za, -w / 2, yb, zb, w / 2, ya, za, w / 2, yb, zb, -w / 2, yb, zb); dist.push(da, da, db, da, db, db);
          // Side walls: strips towards the track's centre line, wound to face outwards.
for (const s of [-1, 1]) { const o = (s * w) / 2, A = [o, ya, za], B = [o, yb, zb], C = [o, r, za * 0.7], D = [o, r, zb * 0.7]; if (s > 0) pos.push(...B, ...A, ...C, ...B, ...C, ...D); else pos.push(...A, ...B, ...C, ...B, ...D, ...C); dist.push(0, 0, 0, 0, 0, 0); }
        }
        acc += seg;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      this.add(g, belt, side * x, y, z, { side, dist, metal: 0.25, surface: SURFACE.rough });
      for (let i = 0; i < wheels; i++) {
        const wz = z - half * 0.92 + (i / (wheels - 1)) * half * 1.84, wr = Math.min(r * 0.74, (half * 1.84) / (wheels - 1) * 0.52);
        this.cyl(wr, wr, 0.05, side * (x + w / 2 + 0.01), y + r * 0.82, wz, wheel, { axis: 'x', seg: 12, surface: SURFACE.rough });
        this.cyl(wr * 0.45, wr * 0.45, 0.07, side * (x + w / 2 + 0.015), y + r * 0.82, wz, hub, { axis: 'x', seg: 8, metal: 0.6 });
      }
    }
    return this;
  }

  /** Merges everything. Below `ground`, vertices get darker as a cheap contact shadow, and muddier. */
  build({ ground = 0.35 } = {}) {
    let n = 0;
    for (const p of this.parts) n += p.geo.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), fx = new Float32Array(n * 4), mat = new Float32Array(n * 3);
    let o = 0;
    for (const p of this.parts) {
      const P = p.geo.attributes.position, N = p.geo.attributes.normal, E = p.geo.attributes.edge;
      for (let i = 0; i < P.count; i++, o++) {
        const y = P.getY(i), shade = p.glow ? 1 : 1 - 0.42 * Math.max(0, 1 - Math.max(0, y) / ground);
        pos[o * 3] = P.getX(i); pos[o * 3 + 1] = y; pos[o * 3 + 2] = P.getZ(i);
        nor[o * 3] = N.getX(i); nor[o * 3 + 1] = N.getY(i); nor[o * 3 + 2] = N.getZ(i);
        col[o * 3] = p.color.r * shade; col[o * 3 + 1] = p.color.g * shade; col[o * 3 + 2] = p.color.b * shade;
        fx[o * 4] = p.glow; fx[o * 4 + 1] = p.metal; fx[o * 4 + 2] = p.dist ? p.dist[i] : 0; fx[o * 4 + 3] = p.side;
        mat[o * 3] = p.surface; mat[o * 3 + 1] = E ? E.getX(i) : 0; mat[o * 3 + 2] = Math.max(0, 1 - Math.max(0, y) / (ground * 1.5));
      }
      p.geo.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    this.parts = [];
    return g;
  }
}
