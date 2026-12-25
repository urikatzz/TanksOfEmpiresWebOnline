import * as THREE from 'three';
import { GeoKit } from '../GeoKit.js';
import { weld } from '../weld.js';
import { Rng } from '../../core/math.js';

const CELL = 256;
/** Cells of the leaf picture: a leafy twig, a needle branch, fine leaves of dry country, and solid white for wood. */
const TWIG = [0, 0], NEEDLES = [1, 0], FINE = [0, 1], SOLID = [1, 1];

/** Draws the leaf picture. Grey, because the colour comes from the model; the clear parts are cut out. */
function drawLeaves() {
  const c = document.createElement('canvas'); c.width = c.height = CELL * 2; const g = c.getContext('2d'), rng = new Rng(4711);
  const shade = (lo, hi) => { const v = Math.round(rng.range(lo, hi)); return `rgb(${v},${v},${v})`; };
  const cell = ([x, y], draw) => { g.save(); g.beginPath(); g.rect(x * CELL, y * CELL, CELL, CELL); g.clip(); g.translate(x * CELL, y * CELL); draw(); g.restore(); };
  const leaf = (x, y, a, l, w, tone) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = tone; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.restore(); };
  const spray = (n, l, w, lo) => { for (let i = 0; i < n; i++) { const k = i / n, a = rng.range(0, 6.283), r = Math.sqrt(rng.next()) * CELL * 0.36; leaf(CELL / 2 + Math.cos(a) * r, CELL / 2 + Math.sin(a) * r, a + rng.range(-1, 1), rng.range(0.7, 1.2) * l, w, shade(lo + 70 * k, lo + 70 + 55 * k)); } }; // later leaves lie on top and catch more light
  cell(TWIG, () => spray(150, 38, 13, 95)); cell(FINE, () => spray(330, 17, 5, 110));
  cell(NEEDLES, () => {
    // The branch grows from the left edge; twigs lean forward and carry needles on both sides.
    const twig = (x, y, a, l) => { for (let d = 0; d < l; d += 2.6) { const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, n = 17 * (1 - (d / l) * 0.55); for (const s of [-1, 1]) leaf(px, py, a + s * rng.range(0.6, 1), n, 1.9, shade(110 + 60 * (d / l), 190 + 55 * (d / l))); } };
    for (let x = 6; x < 226; x += 12) { const l = 96 * Math.min(1, x / 60) * (1 - x / 262) + 14; twig(x, 128, 0.72, l); twig(x, 128, -0.72, l); } twig(0, 128, 0, 246);
  });
  cell(SOLID, () => { g.fillStyle = '#fff'; g.fillRect(0, 0, CELL, CELL); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let picture = null; export const leafTexture = () => (picture ??= drawLeaves());

const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _c = new THREE.Color();

/** A plant: solid wood from a GeoKit, and leaves as small cut-out cards that are lit like the round crown they form. */
class Plant {
  constructor(seed) { this.wood = new GeoKit(); this.rng = new Rng(seed); this.pos = []; this.nor = []; this.col = []; this.uv = []; }
  /** One card. `along` and `across` are its edges as vectors, `n` the direction it is lit from. */
  card(cell, origin, along, across, n, color) {
    const at = (u, v) => [origin.x + along.x * u + across.x * v, origin.y + along.y * u + across.y * v, origin.z + along.z * u + across.z * v];
    _c.set(color); const e = 0.012;
    for (const [u, v] of [[0, -0.5], [1, -0.5], [1, 0.5], [0, -0.5], [1, 0.5], [0, 0.5]]) {
      this.pos.push(...at(u, v)); this.nor.push(n.x, n.y, n.z); this.col.push(_c.r, _c.g, _c.b);
      this.uv.push((cell[0] + e + u * (1 - 2 * e)) / 2, 1 - (cell[1] + e + (v + 0.5) * (1 - 2 * e)) / 2);
    }
  }
  /** A leafy ball at (x, y, z). Cards lie roughly along its skin, darker and denser towards the bottom. */
  crown(cell, x, y, z, r, n, size, low, high, squash = 0.8) {
    const { rng } = this, a = new THREE.Color(low), b = new THREE.Color(high);
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, t = i * 2.39996, s = Math.sqrt(1 - h * h); _z.set(Math.cos(t) * s, h, Math.sin(t) * s);
      const k = r * rng.range(0.62, 1), o = new THREE.Vector3(x + _z.x * k, y + _z.y * k * squash, z + _z.z * k), light = _z.clone().add(_y.set(0, 0.55, 0)).normalize();
      _z.add(_y.set(rng.range(-0.5, 0.5), rng.range(-0.2, 0.7), rng.range(-0.5, 0.5))).normalize(); _q.setFromUnitVectors(_y.set(0, 0, 1), _z); _m.makeRotationFromQuaternion(_q); _m.extractBasis(_x, _y, _z);
      const spin = rng.range(0, 6.28), w = size * rng.range(0.8, 1.25), along = _x.clone().multiplyScalar(Math.cos(spin) * w).addScaledVector(_y, Math.sin(spin) * w), across = _x.clone().multiplyScalar(-Math.sin(spin) * w).addScaledVector(_y, Math.cos(spin) * w);
      this.card(cell, o.addScaledVector(along, -0.5), along, across, light, _c.copy(a).lerp(b, (h * 0.5 + 0.5) * 0.8 + rng.range(0, 0.25)).getHex());
    }
    return this;
  }
  /** Rings of drooping branches, long at the bottom and short at the top. `snow` whitens some of them. */
  conifer(height, radius, rings, low, high, snow = 0) {
    const { rng } = this, a = new THREE.Color(low), b = new THREE.Color(high), white = new THREE.Color(0xe9eff4);
    for (let i = 0; i < rings; i++) {
      const k = i / (rings - 1), y = height * (0.14 + 0.8 * k), r = radius * (1 - k * 0.86) * rng.range(0.88, 1.1), n = Math.round(8 - 3 * k), droop = 0.42 - 0.75 * k;
      for (let j = 0; j < n; j++) {
        const t = (j / n) * 6.283 + i * 1.1 + rng.range(-0.2, 0.2), dx = Math.cos(t), dz = Math.sin(t), l = r * rng.range(0.85, 1.12), along = new THREE.Vector3(dx * l, -droop * l, dz * l), roll = rng.range(-0.35, 0.35);
        const across = new THREE.Vector3(-dz * Math.cos(roll), Math.sin(roll), dx * Math.cos(roll)).multiplyScalar(l * 0.92), light = new THREE.Vector3(dx * 0.75, 0.75, dz * 0.75).normalize();
        this.card(NEEDLES, new THREE.Vector3(0, y, 0), along, across, light, _c.copy(a).lerp(b, k * 0.6 + rng.range(0, 0.4)).lerp(white, rng.next() < snow ? rng.range(0.55, 0.95) : 0).getHex());
      }
    }
    // An upright tip, crossed so it shows from every side.
    for (const t of [0, 1.05, 2.1]) this.card(NEEDLES, new THREE.Vector3(0, height * 0.82, 0), new THREE.Vector3(0, height * 0.24, 0), new THREE.Vector3(Math.cos(t), 0, Math.sin(t)).multiplyScalar(radius * 0.34), new THREE.Vector3(0, 1, 0), snow ? white.getHex() : high);
    return this;
  }
  build() {
    const g = this.wood.build({ ground: 0.7 }).toNonIndexed(), n = g.attributes.position.count, m = this.pos.length / 3, out = new THREE.BufferGeometry(), e = [(SOLID[0] + 0.5) / 2, 1 - (SOLID[1] + 0.5) / 2];
    const join = (name, size, leaves) => { const a = new Float32Array((n + m) * size); a.set(g.attributes[name].array); if (leaves) a.set(leaves, n * size); out.setAttribute(name, new THREE.BufferAttribute(a, size)); };
    join('position', 3, this.pos); join('normal', 3, this.nor); join('color', 3, this.col); join('aFx', 4, null);
    const uv = new Float32Array((n + m) * 2); for (let i = 0; i < n; i++) uv.set(e, i * 2); uv.set(this.uv, n * 2); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return weld(out);
  }
}

const plant = (seed, fn) => { const p = new Plant(seed); fn(p, p.wood); return p.build(); };
/** Bare branches spiralling up a trunk. */
const branches = (k, color, n, y0, y1, l) => { for (let i = 0; i < n; i++) { const a = i * 2.4, y = y0 + ((y1 - y0) * i) / n, q = l * (1 - (i / n) * 0.45); k.cyl(0.008, 0.026, q, Math.cos(a) * q * 0.33, y, Math.sin(a) * q * 0.33, color, { seg: 5, rx: Math.sin(a) * 0.85, rz: -Math.cos(a) * 0.85 }); } };

const TREES = {
  meadow: () => [
    plant(1, (p, k) => { k.cyl(0.03, 0.08, 1.5, 0, 0, 0, 0x4a3a2a, { seg: 7 }); p.conifer(2.05, 0.74, 10, 0x2a3d22, 0x4a5f30); }),
    plant(2, (p, k) => { k.cyl(0.05, 0.1, 0.95, 0, 0, 0, 0x55432f, { seg: 7 }); p.crown(TWIG, 0, 1.22, 0, 0.5, 46, 0.42, 0x2c3c1c, 0x66793a).crown(TWIG, 0.3, 0.95, 0.16, 0.32, 20, 0.36, 0x2c3c1c, 0x5d7236).crown(TWIG, -0.28, 1, -0.16, 0.32, 20, 0.36, 0x26361a, 0x586d33); }),
    plant(3, (p, k) => { k.cyl(0.03, 0.055, 1.1, 0, 0, 0, 0xb5b0a2, { seg: 7 }); p.crown(TWIG, 0, 1.3, 0, 0.36, 34, 0.33, 0x47552a, 0x8a9148, 1.35).crown(TWIG, 0.12, 0.9, 0.06, 0.24, 12, 0.28, 0x3f4d26, 0x7c8543); }),
  ],
  desert: () => [
    plant(4, (p, k) => { k.cyl(0.11, 0.13, 1.15, 0, 0, 0, 0x55683f, { seg: 11 }).dome(0.11, 0, 1.15, 0, 0x5f7247, { seg: 11 }); for (const [d, y, h] of [[1, 0.5, 0.42], [-1, 0.36, 0.55]]) k.cyl(0.06, 0.06, 0.24, d * 0.2, y, 0, 0x4f623b, { axis: 'x', seg: 9 }).cyl(0.065, 0.07, h, d * 0.31, y - 0.04, 0, 0x586c42, { seg: 9 }).dome(0.065, d * 0.31, y - 0.04 + h, 0, 0x5f7247, { seg: 9 }); }),
    plant(5, (p, k) => { k.cyl(0.045, 0.085, 0.95, 0.02, 0, 0, 0x5f4a35, { seg: 7, rz: 0.12 }).cyl(0.025, 0.045, 0.6, 0.12, 0.7, 0.05, 0x5f4a35, { seg: 6, rz: -0.6 }); p.crown(FINE, -0.08, 1.16, 0, 0.6, 40, 0.42, 0x434a26, 0x7e8148, 0.3).crown(FINE, 0.42, 1.26, 0.08, 0.38, 22, 0.36, 0x434a26, 0x868850, 0.3); }),
    plant(6, (p, k) => { k.cyl(0.03, 0.08, 0.9, 0, 0, 0, 0x7a6a58, { seg: 7 }); branches(k, 0x7a6a58, 7, 0.4, 0.95, 0.62); p.crown(FINE, 0, 0.16, 0, 0.3, 14, 0.3, 0x6a6038, 0x94875a, 0.5); }),
  ],
  snow: () => [
    plant(7, (p, k) => { k.cyl(0.03, 0.08, 1.4, 0, 0, 0, 0x41352b, { seg: 7 }); p.conifer(1.98, 0.72, 10, 0x253630, 0x3c5145, 0.5); }),
    plant(8, (p, k) => { k.cyl(0.025, 0.07, 1.3, 0, 0, 0, 0x41352b, { seg: 7 }); p.conifer(1.85, 0.54, 10, 0x22332c, 0x384c41, 0.38); }),
    plant(9, (p, k) => { k.cyl(0.022, 0.075, 1.2, 0, 0, 0, 0x51463c, { seg: 7 }); branches(k, 0x51463c, 10, 0.35, 1.15, 0.6); }),
  ],
};
/** Three kinds of tree per biome, most common first. */
export const treeModels = (biome) => TREES[biome]();
