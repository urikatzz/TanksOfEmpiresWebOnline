import * as THREE from 'three';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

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
  return geo;
}

/**
 * Builds one merged, vertex-coloured geometry out of simple solids.
 * Common options: rx, ry, rz, glow, metal, scale. For solids standing on the ground, y is the base.
 */
export class GeoKit {
  constructor() { this.parts = []; }

  add(geo, color, x = 0, y = 0, z = 0, o = {}) {
    if (geo.index) geo = geo.toNonIndexed();
    if (o.flat) geo.computeVertexNormals();
    _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    const s = o.scale ?? 1;
    geo.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s)));
    this.parts.push({ geo, color: _c.set(color).clone(), glow: o.glow ?? 0, metal: o.metal ?? 0, side: o.side ?? 0, dist: o.dist ?? null, ao: o.ao ?? 1 });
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
    return this.add(g, color, x, y, z, { ...o, flat: true });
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
      this.add(g, belt, side * x, y, z, { side, dist, metal: 0.25 });
      for (let i = 0; i < wheels; i++) {
        const wz = z - half * 0.92 + (i / (wheels - 1)) * half * 1.84, wr = Math.min(r * 0.74, (half * 1.84) / (wheels - 1) * 0.52);
        this.cyl(wr, wr, 0.05, side * (x + w / 2 + 0.01), y + r * 0.82, wz, wheel, { axis: 'x', seg: 12 });
        this.cyl(wr * 0.45, wr * 0.45, 0.07, side * (x + w / 2 + 0.015), y + r * 0.82, wz, hub, { axis: 'x', seg: 8, metal: 0.6 });
      }
    }
    return this;
  }

  /** Merges everything. `ground` darkens vertices near the base as a cheap contact shadow. */
  build({ ground = 0.35 } = {}) {
    let n = 0;
    for (const p of this.parts) n += p.geo.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), fx = new Float32Array(n * 4);
    let o = 0;
    for (const p of this.parts) {
      const P = p.geo.attributes.position, N = p.geo.attributes.normal;
      for (let i = 0; i < P.count; i++, o++) {
        const y = P.getY(i), shade = p.glow ? 1 : 1 - 0.42 * Math.max(0, 1 - Math.max(0, y) / ground);
        pos[o * 3] = P.getX(i); pos[o * 3 + 1] = y; pos[o * 3 + 2] = P.getZ(i);
        nor[o * 3] = N.getX(i); nor[o * 3 + 1] = N.getY(i); nor[o * 3 + 2] = N.getZ(i);
        col[o * 3] = p.color.r * shade; col[o * 3 + 1] = p.color.g * shade; col[o * 3 + 2] = p.color.b * shade;
        fx[o * 4] = p.glow; fx[o * 4 + 1] = p.metal; fx[o * 4 + 2] = p.dist ? p.dist[i] : 0; fx[o * 4 + 3] = p.side;
      }
      p.geo.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 4));
    g.computeBoundingSphere(); g.computeBoundingBox();
    this.parts = [];
    return g;
  }
}
