// Writes the game's own tanks, bikes and planes to one binary file that the film can read:
//   node export-models.mjs OUT.bin
// The layout is mirrored by `Library` in models.h.
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const ROOT = new URL('../../', import.meta.url);
// The import map of index.html, for Node.
registerHooks({ resolve: (name, context, next) => (name === 'three' ? next(new URL('vendor/three.module.js', ROOT).href, context) : name.startsWith('three/addons/') ? next(new URL(`vendor/addons/${name.slice(13)}`, ROOT).href, context) : next(name, context)) });

const { GeoKit } = await import('../../src/render/GeoKit.js');
const { tankModel } = await import('../../src/render/models/tanks.js');
const { bombModel, chuteModel, planeModel } = await import('../../src/render/models/planes.js');
const { rocketModel } = await import('../../src/render/models/bikes.js');
const { rockModel } = await import('../../src/render/models/nature.js');

const PARTS = ['body', 'crew', 'turret', 'barrel', 'round', 'rotor'], FLOATS = 18, MOST_ROTORS = 4;

/**
 * The game only scrolls the tread of its wheels, because nobody sees the spokes from above. The film gets close,
 * so every corner of a wheel also needs to know the axle it turns around: [y, z, radius].
 */
function rememberAxles() {
  const { wheel, tracks, build } = GeoKit.prototype;
  const middle = ({ geo }) => { geo.computeBoundingBox(); const { min, max } = geo.boundingBox; return { y: (min.y + max.y) / 2, z: (min.z + max.z) / 2, r: (max.y - min.y) / 2 }; };
  GeoKit.prototype.wheel = function (o) {
    const from = this.parts.length; wheel.call(this, o);
    for (const p of this.parts.slice(from)) p.axle = [(o.y ?? 0) + o.r, o.z ?? 0, o.r];
    return this;
  };
  GeoKit.prototype.tracks = function (o) {
    const from = this.parts.length; tracks.call(this, o); let disc = null;
    for (const p of this.parts.slice(from)) {
      if (p.dist) continue; // the belt itself scrolls
      const m = middle(p), bolted = disc && Math.hypot(m.y - disc.y, m.z - disc.z) < disc.r * 1.15 && m.r < disc.r * 0.9;
      if (!bolted) disc = m; p.axle = [disc.y, disc.z, disc.r];
    }
    return this;
  };
  GeoKit.prototype.build = function (o) {
    const inOrder = [...this.parts].sort((a, b) => a.fine - b.fine), axles = [];
    for (const { geo, axle } of inOrder) for (let i = 0; i < geo.attributes.position.count; i++) axles.push(axle ?? [0, 0, 0]);
    const g = build.call(this, o); g.userData.axles = axles; return g;
  };
}

/** Collects numbers and writes them as one block. */
class Block {
  constructor() { this.chunks = []; }
  u32(...v) { this.chunks.push(Buffer.from(new Uint32Array(v).buffer)); return this; }
  f32(v) { this.chunks.push(Buffer.from(Float32Array.from(v).buffer)); return this; }
  indices(v) { this.chunks.push(Buffer.from(Uint32Array.from(v).buffer)); return this; }
  name(s) { const b = Buffer.alloc(24); b.write(s); this.chunks.push(b); return this; }
  save(path) { writeFileSync(path, Buffer.concat(this.chunks)); }
}

function writePart(out, geo) {
  if (!geo) { out.u32(0, 0, 0); return; }
  const { position: P, normal: N, color: C, aFx: F, aMat: M } = geo.attributes, { all, coarse, axles } = geo.userData, v = new Float32Array(P.count * FLOATS);
  for (let i = 0; i < P.count; i++) v.set([P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), C.getX(i), C.getY(i), C.getZ(i), F.getX(i), F.getY(i), F.getZ(i), F.getW(i), M.getY(i), M.getX(i), ...(axles?.[i] ?? [0, 0, 0])], i * FLOATS);
  out.u32(P.count, all, coarse || all).f32(v).indices(geo.index.array);
}

function writeModel(out, name, m) {
  const rotors = m.rotors ?? m.props ?? [];
  out.name(name).f32([...(m.pivot ?? [0, 0, 0]), ...(m.muzzle ?? [0, 0, 0]), ...(m.exhaust ?? [0, 0, 0]), m.barrelGap ?? 0]).u32(rotors.length).f32(Array.from({ length: MOST_ROTORS }, (_, i) => rotors[i] ?? [0, 0, 0]).flat());
  for (const part of PARTS) writePart(out, part === 'rotor' ? m.rotor ?? m.prop : m[part]);
}

rememberAxles();
const LEGION = { 3: ['scout', 'battle', 'flame', 'hunter', 'flaktank', 'heavy', 'artillery', 'hornet', 'skybreaker'], 4: ['tesla', 'titan'] };
const REAPERS = { 3: ['dirtbike', 'sidecar', 'torch', 'trike', 'flakbike', 'quad', 'trooper'], 4: ['warrig'] };
const cast = [];
for (const [color, army] of [['blue', LEGION], ['red', REAPERS]]) for (const [age, types] of Object.entries(army)) for (const type of types) cast.push([type, tankModel(type, color, +age)]);
cast.push(['bomber', planeModel('airstrike', 'blue', 3)], ['transport', planeModel('paradrop', 'red', 3)], ['bomb', { body: bombModel() }], ['chute', { body: chuteModel('red') }], ['rocket', { body: rocketModel() }], ['rock', { body: rockModel() }]);

const out = new Block().u32(0x4d454f54, cast.length); for (const [name, model] of cast) writeModel(out, name, model);
out.save(process.argv[2]); console.log(`${cast.length} models written to ${process.argv[2]}`);
