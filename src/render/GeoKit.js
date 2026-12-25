import * as THREE from 'three';
import { STUFF } from './palette.js';
import { SURFACE } from './TextureLibrary.js';
import { weld } from './weld.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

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

/** Solids that have been made before, ready to be placed. Every wheel has a dozen of the same bolts, and every age the same wheels. */
const solids = new Map(), MOST_SOLIDS = 800;

/** Turns a geometry into what the kit works with: position, normal and, where they matter, edge and dist, each corner stored once. */
function prepare(geo, { flat, bevelled, dist }) {
  geo.deleteAttribute('uv'); if (geo.index) geo = geo.toNonIndexed();
  if (flat) geo.computeVertexNormals();
  // An extruded shape's bevels are the faces that look neither straight sideways nor straight along the outline.
  if (bevelled) { const N = geo.attributes.normal; geo.setAttribute('edge', new THREE.Float32BufferAttribute(Array.from({ length: N.count }, (_, i) => { const x = Math.abs(N.getX(i)); return x > 0.12 && x < 0.95 ? 1 : 0; }), 1)); }
  if (dist) geo.setAttribute('dist', new THREE.Float32BufferAttribute(dist, 1));
  return weld(geo);
}

/** A copy of a prepared geometry, moved by a matrix that does not distort perspective. */
function moved({ attributes: { position, normal }, index }, matrix) {
  const P = position.array, N = normal.array, p = new Float32Array(P.length), n = new Float32Array(P.length), e = matrix.elements, f = _n.getNormalMatrix(matrix).elements;
  for (let i = 0; i < P.length; i += 3) {
    let x = P[i], y = P[i + 1], z = P[i + 2]; p[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    x = N[i]; y = N[i + 1]; z = N[i + 2]; const a = f[0] * x + f[3] * y + f[6] * z, b = f[1] * x + f[4] * y + f[7] * z, c = f[2] * x + f[5] * y + f[8] * z, k = 1 / (Math.sqrt(a * a + b * b + c * c) || 1); n[i] = a * k; n[i + 1] = b * k; n[i + 2] = c * k;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(n, 3)); geo.setIndex(index); return geo;
}

/** How many corners to draw of a model: all of it, or without its small parts. */
export function showDetail(mesh, on) { const { all, coarse } = mesh.geometry.userData; if (all) mesh.geometry.setDrawRange(0, on ? all : coarse || all); }
/** Uploads only the first `n` entries of an attribute that is rewritten every frame. */
export function send(attribute, n) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, n * attribute.itemSize); attribute.needsUpdate = true; }
/** Shadows never need the small parts. */
export function lightShadow(mesh) { let was = Infinity; mesh.onBeforeShadow = () => { was = mesh.geometry.drawRange.count; showDetail(mesh, false); }; mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, was); }

/**
 * Builds one merged, vertex-coloured geometry out of simple solids.
 * Common options: rx, ry, rz, glow, metal, scale, surface (a SURFACE layer). `surfaces` maps colours
 * to surfaces for parts that do not name one; anything else is painted steel. For solids standing on the ground, y is the base.
 */
export class GeoKit {
  constructor(surfaces = STUFF) { this.parts = []; this.surfaces = surfaces; this.small = false; }

  /** Whatever `draw` adds is small: it comes last in the geometry, so shadows and distant views can stop before it. */
  fine(draw) { const was = this.small; this.small = true; draw(this); this.small = was; return this; }

  /** Adds a geometry made for this one place. */
  add(geo, color, x = 0, y = 0, z = 0, o = {}) { return this.place(prepare(geo, o), color, x, y, z, o); }
  /** Adds a solid that tanks and buildings are full of, such as a bolt or a wheel's disc. It is made once per `key`. */
  solid(key, make, color, x, y, z, o) {
    if (o.dist || o.bevelled) return this.add(make(), color, x, y, z, o);
    if (o.flat) key += 'f'; let geo = solids.get(key);
    if (!geo) { if (solids.size >= MOST_SOLIDS) solids.clear(); solids.set(key, geo = prepare(make(), o)); }
    return this.place(geo, color, x, y, z, o);
  }
  place(source, color, x, y, z, o) {
    _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); const s = o.scale ?? 1, { edge, dist } = source.attributes;
    const geo = moved(source, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s)));
    this.parts.push({ geo, edge: edge?.array ?? null, color: _c.set(color).clone(), glow: o.glow ?? 0, metal: o.metal ?? 0, side: o.side ?? 0, dist: dist?.array ?? null, ao: o.ao ?? 1, fine: this.small, surface: o.surface ?? this.surfaces.get(color) ?? SURFACE.paint });
    return this;
  }

  box(w, h, d, x, y, z, color, o = {}) { const b = o.b ?? Math.min(0.045, Math.min(w, h, d) * 0.22); return this.solid(`box${w},${h},${d},${b},${o.tx},${o.tz},${o.sz}`, () => chamferBox(w, h, d, b, o.tx, o.tz, o.sz), color, x, y + h / 2, z, o); }
  /** Cylinder; axis 'y' stands on y, axes 'x' and 'z' are centred on y. */
  cyl(rt, rb, h, x, y, z, color, o = {}) {
    const { seg = 12, open = false, axis = 'y' } = o;
    const make = () => { const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open); if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2); return g; };
    return this.solid(`cyl${rt},${rb},${h},${seg},${open},${axis}`, make, color, x, axis === 'y' ? y + h / 2 : y, z, o);
  }
  /** Round bar between two points. */
  rod(a, b, r, color, o = {}) {
    const d = _p.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.CylinderGeometry(o.r1 ?? r, r, l, o.seg ?? 7, 1);
    g.applyQuaternion(_q.setFromUnitVectors(_s.set(0, 1, 0), d.divideScalar(l || 1))); return this.add(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, o);
  }
  sphere(r, x, y, z, color, o = {}) { return this.solid(`ball${r},${o.seg},${o.seg2}`, () => new THREE.SphereGeometry(r, o.seg ?? 14, o.seg2 ?? 10), color, x, y, z, o); }
  dome(r, x, y, z, color, o = {}) { return this.solid(`dome${r},${o.seg}`, () => new THREE.SphereGeometry(r, o.seg ?? 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z, o); }
  torus(r, t, x, y, z, color, o = {}) { return this.solid(`ring${r},${t},${o.seg2},${o.seg},${!!o.upright}`, () => { const g = new THREE.TorusGeometry(r, t, o.seg2 ?? 7, o.seg ?? 20); if (!o.upright) g.rotateX(Math.PI / 2); return g; }, color, x, y, z, o); }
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
    // Cross-section from one bead over the tread to the other: [offset, radius, is tread].
    const n = 24, half = w / 2, t = Math.min(half, r * 0.34), rings = [[-half * 0.62, r - t * 1.25, 0], [-half, r - t * 0.7, 0], [-half * 0.92, r - t * 0.2, 0], [-half * 0.55, r, 1], [half * 0.55, r, 1], [half * 0.92, r - t * 0.2, 0], [half, r - t * 0.7, 0], [half * 0.62, r - t * 1.25, 0]];
    const pos = [], nor = [], dist = [], at = (a, [o, q]) => [o, r + Math.sin(a) * q, Math.cos(a) * q], face = (a, [o]) => { const f = o / half, m = Math.hypot(f * 1.1, 1 - Math.abs(f) * 0.6); return [(f * 1.1) / m, (Math.sin(a) * (1 - Math.abs(f) * 0.6)) / m, (Math.cos(a) * (1 - Math.abs(f) * 0.6)) / m]; };
    for (let i = 0; i < n; i++) for (let j = 1; j < rings.length; j++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, P = rings[j - 1], Q = rings[j], tread = P[2] && Q[2], da = tread ? 0.01 + a * r : 0, db = tread ? 0.01 + b * r : 0;
      for (const [q, g, d] of [[a, P, da], [a, Q, da], [b, P, db], [b, P, db], [a, Q, da], [b, Q, db]]) { pos.push(...at(q, g)); nor.push(...face(q, g)); dist.push(d); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); this.add(g, tyre, x, y, z, { side, dist, surface: SURFACE.rough });
    const cy = y + r, ri = r - t * 1.2;
    for (const d of [-1, 1]) this.torus(ri, r * 0.055, x + d * half * 0.5, cy, z, hub, { upright: true, ry: Math.PI / 2, seg: 20, seg2: 6, metal: 0.8 });
    this.cyl(r * 0.17, r * 0.17, w * 1.1, x, cy, z, hub, { axis: 'x', seg: 12, metal: 0.8 }).cyl(r * 0.42, r * 0.42, 0.012, x + half * 0.7, cy, z, 0x77746c, { axis: 'x', seg: 16, metal: 0.9 });
    const spokes = w > r * 0.7 ? 6 : 10, thick = w > r * 0.7 ? r * 0.07 : r * 0.028; // fat wheels have a few strong ones
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 6.283, d = i % 2 ? 1 : -1; this.rod([x + d * half * 0.4, cy + Math.sin(a) * r * 0.12, z + Math.cos(a) * r * 0.12], [x + d * half * 0.45, cy + Math.sin(a + 0.25) * ri, z + Math.cos(a + 0.25) * ri], thick, hub, { seg: 5, metal: 0.7 }); }
    return this;
  }

  /** A pair of tank tracks with road wheels, whose discs are painted `rim`. The belt distance drives the scrolling links. */
  tracks({ x, w, len, h, y = 0, z = 0, wheels = 5, belt = 0x24221f, hub = 0x6b6860, rim = 0x4a473f }) {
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
      const X = side * (x + w / 2), wr = Math.min(r * 0.78, ((half * 1.7) / (wheels - 1)) * 0.52);
      const disc = (wz, wy, q, teeth) => {
        this.cyl(q, q, 0.055, X, wy, wz, belt, { axis: 'x', seg: 18, surface: SURFACE.rough }).cyl(q * 0.5, q * 0.76, 0.02, X + side * 0.034, wy, wz, rim, { axis: 'x', seg: 16, rz: side > 0 ? 0 : Math.PI }).cyl(q * 0.24, q * 0.24, 0.05, X + side * 0.03, wy, wz, hub, { axis: 'x', seg: 10, metal: 0.6 });
        this.fine(() => { for (let k = 0; k < teeth; k++) { const a = (k / teeth) * 6.283; this.box(0.05, q * 0.2, q * 0.16, X, wy + Math.cos(a) * q - q * 0.1, wz + Math.sin(a) * q, hub, { rx: a, metal: 0.5, b: 0.004 }); } for (let k = 0; k < 6; k++) { const a = k * 1.047; this.cyl(q * 0.06, q * 0.06, 0.012, X + side * 0.047, wy + Math.cos(a) * q * 0.4, wz + Math.sin(a) * q * 0.4, hub, { axis: 'x', seg: 5, metal: 0.6 }); } });
      };
      for (let i = 0; i < wheels; i++) disc(z - half * 0.85 + (i / (wheels - 1)) * half * 1.7, y + wr + h * 0.09, wr, 0);
      // Drive sprocket behind, idler in front, and rollers carrying the upper run.
      disc(z + half * 1.02, y + r * 1.12, r * 0.62, 0); disc(z - half * 1.02, y + r * 1.12, r * 0.6, 11);
      this.fine(() => { for (let i = 0; i < 3; i++) this.cyl(r * 0.2, r * 0.2, 0.05, X, y + h * 0.84, z + (i - 1) * half * 0.6, hub, { axis: 'x', seg: 9, metal: 0.5 }); });
    }
    return this;
  }

  /** Merges everything. Below `ground`, vertices get darker as a cheap contact shadow, and muddier. */
  build({ ground = 0.35 } = {}) {
    this.parts.sort((a, b) => a.fine - b.fine); let n = 0, all = 0, coarse = 0;
    for (const { geo, fine } of this.parts) { n += geo.attributes.position.count; all += geo.index.count; if (!fine) coarse += geo.index.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), fx = new Float32Array(n * 4), mat = new Float32Array(n * 3), index = n < 65536 ? new Uint16Array(all) : new Uint32Array(all);
    let o = 0, at = 0;
    for (const { geo, edge, dist, color, glow, metal, side, surface } of this.parts) {
      const P = geo.attributes.position.array, I = geo.index.array, count = P.length / 3;
      for (let i = 0; i < I.length; i++) index[at++] = I[i] + o;
      pos.set(P, o * 3); nor.set(geo.attributes.normal.array, o * 3);
      for (let i = 0; i < count; i++, o++) {
        const y = Math.max(0, P[i * 3 + 1]), shade = glow ? 1 : 1 - 0.42 * Math.max(0, 1 - y / ground);
        col[o * 3] = color.r * shade; col[o * 3 + 1] = color.g * shade; col[o * 3 + 2] = color.b * shade;
        fx[o * 4] = glow; fx[o * 4 + 1] = metal; fx[o * 4 + 2] = dist ? dist[i] : 0; fx[o * 4 + 3] = side;
        mat[o * 3] = surface; mat[o * 3 + 1] = edge ? edge[i] : 0; mat[o * 3 + 2] = Math.max(0, 1 - y / (ground * 1.5));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData = { all, coarse }; // counted in corners, three to a triangle
    this.parts = [];
    return g;
  }
}
