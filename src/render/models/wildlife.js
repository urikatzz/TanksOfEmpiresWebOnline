import * as THREE from 'three';
import { GeoKit } from '../GeoKit.js';

/** Marked as metal, which the plant material only reads as "no snow stays on this". */
const DRY = { metal: 1 };
/** Where the neck and the four legs of a grazer are joined to its body. */
export const WITHERS = [0, 0.37, 0.17], HIPS = [[-0.05, 0.3, 0.15], [0.05, 0.3, 0.15], [-0.05, 0.3, -0.16], [0.05, 0.3, -0.16]];

/** Outline of a body from rump to chest, as [radius, z]. */
const TORSO = [[0.001, -0.225], [0.042, -0.212], [0.065, -0.175], [0.072, -0.12], [0.067, -0.05], [0.067, 0.02], [0.073, 0.09], [0.073, 0.14], [0.058, 0.19], [0.03, 0.216], [0.001, 0.222]];
/** `stout` is how wide the body is. Legs hang below their joint, where the kit darkens everything, so they are painted lighter than they look. */
const COATS = {
  deer: { back: 0x86684a, belly: 0xbda888, neck: 0x8c6f52, leg: 0xa98a68, rump: 0xe8dcc4, horn: 0xa08a68, stout: 1.14 },
  gazelle: { back: 0xc48a4c, belly: 0xf0e4cc, neck: 0xc99254, leg: 0xdcae74, rump: 0xf4ead6, horn: 0x2f2822, stout: 1, stripe: 0x4a3020 },
  reindeer: { back: 0x6a5a4c, belly: 0xa39686, neck: 0xcfc4b2, leg: 0x7d6e62, rump: 0xe6ded0, horn: 0x9a8468, stout: 1.34 },
};

/** Antlers that fork, or the slim curved horns of a gazelle. Built around the same point as the head. */
function horns(name, color) {
  const k = new GeoKit();
  for (const s of [-1, 1]) {
    if (name === 'gazelle') { k.rod([s * 0.018, 0.2, 0.13], [s * 0.035, 0.3, 0.09], 0.011, color, { r1: 0.009, seg: 5, ...DRY }).rod([s * 0.035, 0.3, 0.09], [s * 0.03, 0.38, 0.11], 0.009, color, { r1: 0.003, seg: 5, ...DRY }); continue; }
    const big = name === 'reindeer' ? 1.3 : 1, at = (x, y, z) => [s * (0.02 + x * big), 0.19 + y * big, 0.12 + z * big], bar = (a, b, r) => k.rod(at(...a), at(...b), r, color, { r1: r * 0.6, seg: 5, ...DRY });
    bar([0, 0, 0], [0.07, 0.07, -0.04], 0.012); bar([0.07, 0.07, -0.04], [0.1, 0.18, -0.01], 0.01); bar([0.1, 0.18, -0.01], [0.07, 0.25, 0.04], 0.007); bar([0.03, 0.03, -0.02], [0.05, 0.08, 0.06], 0.008); bar([0.09, 0.13, -0.02], [0.14, 0.2, -0.05], 0.007);
    if (big > 1) bar([0.02, 0.02, 0], [0.01, 0.05, 0.09], 0.01);
  }
  return k.build({ ground: 0.001 });
}

/** A deer, gazelle or reindeer in parts that move: body, head with neck, horns and one leg. Faces along z, feet at 0. */
export function grazerModel(name) {
  const c = COATS[name], w = c.stout, body = new GeoKit(), head = new GeoKit(), leg = new GeoKit(), ball = (k, x, y, z, color, scale, o) => k.sphere(1, x, y, z, color, { scale, seg: 12, seg2: 8, ...DRY, ...o });
  body.lathe(TORSO, 0, 0.35, 0, c.back, { rx: Math.PI / 2, scale: [w, 1, 1.16 * w], seg: 14, ...DRY });
  ball(body, 0, 0.315, 0.01, c.belly, [0.066 * w, 0.064 * w, 0.17]); ball(body, 0, 0.365, -0.2, c.rump, [0.045 * w, 0.055 * w, 0.035]); ball(body, 0, 0.4, -0.235, c.back, [0.014, 0.014, 0.035], { rx: 0.5 });
  if (c.stripe) for (const s of [-1, 1]) ball(body, s * 0.05, 0.325, 0.01, c.stripe, [0.014, 0.014, 0.13]);
  if (name === 'deer') for (const [x, z] of [[-0.035, 0.08], [0.03, 0.02], [-0.03, -0.05], [0.038, -0.1], [-0.045, 0.01], [0.045, 0.1]]) ball(body, x, 0.424, z, 0xdcc49c, [0.009, 0.006, 0.011]); // spots
  head.rod([0, -0.02, -0.02], [0, 0.15, 0.1], 0.05 * w, c.neck, { r1: 0.03, seg: 8, ...DRY }); ball(head, 0, 0.165, 0.135, c.back, [0.032, 0.034, 0.055]); ball(head, 0, 0.148, 0.19, c.back, [0.02, 0.021, 0.042]); ball(head, 0, 0.147, 0.228, 0x231d1a, [0.012, 0.011, 0.009]);
  for (const s of [-1, 1]) ball(head, s * 0.045, 0.195, 0.1, c.neck, [0.028, 0.012, 0.014], { rz: s * 0.5 });
  leg.rod([0, 0.02, 0], [0, -0.15, 0.008], 0.026 * w, c.leg, { r1: 0.014, seg: 6, ...DRY }).rod([0, -0.15, 0.008], [0, -0.3, 0], 0.013, c.leg, { r1: 0.01, seg: 6, ...DRY });
  return { body: body.build({ ground: 0.3 }), head: head.build({ ground: 0.001 }), horns: horns(name, c.horn), leg: leg.build({ ground: 0.001 }) };
}

/** A flat shape seen from above, outlined by [x, z] points. Its top lies just above y = 0, clear of the kit's contact shadow. */
function plate(k, points, color, y = 0) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))), { depth: 0.012, bevelEnabled: false }); g.rotateX(Math.PI / 2);
  return k.add(g, color, 0, y + 0.018, 0, { flat: true, ...DRY });
}

/** Wings reach along x from the shoulder: [x, z] of the front edge outwards and of the rear edge back. `dark` is the outer part. */
const BIRDS = {
  crows: { body: 0x1b1c22, wing: 0x202129, dark: 0x131419, head: 0x17181d, beak: 0x2a2a2c, long: 0.13, thick: 0.045, neck: 0.03, span: 0.3, chord: 0.12 },
  vultures: { body: 0x3b2c22, wing: 0x4b382a, dark: 0x1c1613, head: 0xb5604c, beak: 0xd8c9a4, long: 0.19, thick: 0.065, neck: 0.03, span: 0.6, chord: 0.2, fingers: true },
  geese: { body: 0x8b8071, wing: 0x8a8074, dark: 0x3a3430, head: 0x2a2624, beak: 0x4b4039, long: 0.19, thick: 0.06, neck: 0.17, span: 0.44, chord: 0.14 },
};

/** A bird's body and its two wings, each of which turns around its own shoulder. Faces along z. */
export function birdModel(name) {
  const c = BIRDS[name], k = new GeoKit(), ball = (x, y, z, color, scale) => k.sphere(1, x, y, z, color, { scale, seg: 10, seg2: 7, ...DRY }), tip = c.long + c.neck;
  ball(0, 0, 0, c.body, [c.thick, c.thick * 0.9, c.long]); k.rod([0, 0.005, c.long * 0.7], [0, 0.015, tip], c.thick * 0.55, c.head, { r1: c.thick * 0.42, seg: 7, ...DRY }); ball(0, 0.018, tip + 0.01, c.head, [c.thick * 0.55, c.thick * 0.52, c.thick * 0.75]);
  k.rod([0, 0.014, tip + 0.02 + c.thick * 0.4], [0, 0.004, tip + 0.03 + c.thick * 1.3], c.thick * 0.24, c.beak, { r1: 0.003, seg: 5, ...DRY });
  plate(k, [[-c.thick * 0.5, -c.long * 0.7], [c.thick * 0.5, -c.long * 0.7], [c.thick * 1.1, -c.long * 1.6], [-c.thick * 1.1, -c.long * 1.6]], c.dark);
  if (name === 'geese') ball(0, 0.004, -c.long * 0.85, 0xe9e5da, [c.thick * 0.75, c.thick * 0.75, c.long * 0.24]); // white rump
  const wing = (s) => {
    const w = new GeoKit(), { span: a, chord: b } = c, half = a * 0.55;
    plate(w, [[0, b * 0.5], [s * half, b * 0.62], [s * half, -b * 0.42], [0, -b * 0.55]], c.wing);
    if (c.fingers) { plate(w, [[s * half, b * 0.62], [s * a * 0.8, b * 0.5], [s * a * 0.8, -b * 0.3], [s * half, -b * 0.42]], c.dark); for (let i = 0; i < 4; i++) { const z = b * (0.42 - i * 0.2); plate(w, [[s * a * 0.79, z + b * 0.07], [s * a * (1.02 - i * 0.03), z - b * 0.02 - i * 0.012], [s * a * 0.79, z - b * 0.07]], c.dark); } }
    else plate(w, [[s * half, b * 0.62], [s * a * 0.85, b * 0.3], [s * a, -b * 0.3], [s * half, -b * 0.42]], c.dark);
    return w.build({ ground: 0.001 });
  };
  return { body: k.build({ ground: 0.001 }), left: wing(1), right: wing(-1), shoulder: [c.thick * 0.55, c.thick * 0.35, c.long * 0.2] };
}
