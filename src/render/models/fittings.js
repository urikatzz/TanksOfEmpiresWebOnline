/**
 * Things bolted onto machines and buildings: guns, hatches, lamps, tools, stowage, rails and pipes.
 * Every function adds to a GeoKit `k`; `s` is a style from palette.js. Small parts go through
 * k.fine(), which leaves them out of shadows and of distant views.
 */
const WOOD = 0x7a5230, CANVAS = 0x8d8059, CABLE = 0x2f2d2a, RUST = 0x6b4630, LENS = 0xfff0c0, BORE = 0x060606;

/** A gun tube along +z from z0 to z1: sleeve, tapering barrel, optional fume extractor, muzzle brake and a black bore. */
export function gun(k, s, { x = 0, y, z0, z1, r, brake = true, evac = 0.55, sleeve = true, color = s.gun }) {
  const l = z1 - z0, o = { axis: 'z', seg: 16, metal: 0.6 };
  k.cyl(r * 0.8, r, l, x, y, (z0 + z1) / 2, color, o);
  if (sleeve) k.cyl(r * 1.12, r * 1.3, l * 0.26, x, y, z0 + l * 0.13, color, o);
  if (evac) k.lathe([[r * 0.9, 0], [r * 1.35, l * 0.03], [r * 1.35, l * 0.13], [r * 0.85, l * 0.17]], x, y, z0 + l * evac, s.dark, { rx: Math.PI / 2, seg: 16 });
  if (brake) {
    const b = r * 3.2; k.cyl(r * 1.05, r * 1.05, b, x, y, z1 - b / 2, color, o);
    for (const q of [0.12, 0.5, 0.88]) k.cyl(r * 1.42, r * 1.42, b * 0.2, x, y, z1 - b * q, color, { ...o, metal: 0.5 });
  }
  k.fine((f) => f.cyl(r * 0.6, r * 0.6, 0.006, x, y, z1 + 0.003, BORE, { axis: 'z', seg: 12, surface: 4 }));
  return k;
}

/** Commander's cupola: a ring of vision blocks under a lid in the side's colour, which is what tells armies apart from above. */
export function cupola(k, s, x, y, z, r) {
  k.cyl(r, r * 1.08, 0.05, x, y, z, s.dark, { seg: 18 }).lathe([[r * 0.94, 0], [r * 0.9, r * 0.22], [r * 0.5, r * 0.36], [0, r * 0.4]], x, y + 0.045, z, s.team, { seg: 18 });
  return k.fine((f) => { for (let i = 0; i < 7; i++) { const a = i * 0.898; f.box(r * 0.42, 0.035, r * 0.2, x + Math.sin(a) * r * 0.98, y + 0.018, z + Math.cos(a) * r * 0.98, s.glass, { ry: a, metal: 0.7, b: 0.006 }); } f.rod([x - r * 0.3, y + 0.05 + r * 0.4, z], [x + r * 0.3, y + 0.05 + r * 0.4, z], 0.008, s.gun, { metal: 0.7 }); });
}
export const hatch = (k, s, x, y, z, r) => k.fine((f) => f.cyl(r * 1.12, r * 1.12, 0.014, x, y, z, s.dark, { seg: 16 }).cyl(r * 0.94, r, 0.028, x, y + 0.008, z, s.paint, { seg: 16 }).box(r * 0.8, 0.02, 0.03, x, y + 0.02, z - r * 0.98, s.gun, { b: 0.005 }).rod([x - r * 0.35, y + 0.05, z + r * 0.4], [x + r * 0.35, y + 0.05, z + r * 0.4], 0.008, s.gun));
export const antenna = (k, s, x, y, z, h, lean = 0.05) => k.cyl(0.02, 0.026, 0.06, x, y, z, s.dark, { seg: 8 }).rod([x, y + 0.05, z], [x + h * lean * 0.4, y + h, z - h * lean], 0.0075, s.gun);
/** A machine gun on a post, with its ammunition box. */
export const mg = (k, s, x, y, z, a = 0) => k.fine((f) => {
  const c = Math.cos(a), q = Math.sin(a), at = (d, u, side = 0) => [x + q * d + c * side, y + u, z + c * d - q * side];
  f.cyl(0.012, 0.018, 0.09, x, y, z, s.gun, { seg: 7, metal: 0.6 }).box(0.04, 0.05, 0.17, ...at(0, 0.085), s.gun, { ry: a, metal: 0.5, b: 0.008 }).rod(at(0.08, 0.115), at(0.36, 0.115), 0.011, s.gun, { metal: 0.6 }).rod(at(0.08, 0.115), at(0.2, 0.115), 0.018, s.gun, { metal: 0.4 }).box(0.05, 0.06, 0.08, ...at(0.01, 0.07, 0.05), 0x5a5f3c, { ry: a, b: 0.006 });
});
/** Three smoke grenade tubes fanned outwards on one side (-1 or 1). */
export const smokers = (k, s, x, y, z, side) => k.fine((f) => { for (let i = 0; i < 3; i++) f.rod([x, y, z - i * 0.055], [x + side * (0.05 + i * 0.012), y + 0.065, z - i * 0.055 + 0.07 - i * 0.02], 0.02, s.gun, { seg: 9, metal: 0.4 }); f.box(0.03, 0.03, 0.17, x - side * 0.005, y - 0.03, z - 0.055, s.dark, { b: 0.005 }); });
/** Headlamp in a housing with a wire guard. */
export const lamp = (k, s, x, y, z, r) => { k.cyl(r, r * 0.75, r * 1.1, x, y, z, s.dark, { axis: 'z', seg: 12 }).cyl(r * 0.82, r * 0.82, 0.012, x, y, z + r * 0.56, LENS, { axis: 'z', glow: 0.7, seg: 12 }); return k.fine((f) => { for (const d of [-0.45, 0.45]) f.rod([x + d * r, y - r, z + r * 0.75], [x + d * r, y + r, z + r * 0.75], 0.005, s.gun); }); };
export const hook = (k, s, x, y, z) => k.fine((f) => f.torus(0.032, 0.01, x, y, z, s.gun, { upright: true, ry: Math.PI / 2, seg: 10, seg2: 5, metal: 0.5 }).box(0.03, 0.05, 0.03, x, y, z - 0.03, s.gun, { b: 0.005 }));
/** Steel tow rope through a list of points. */
export const cable = (k, points, r = 0.011, color = CABLE) => k.fine((f) => { for (let i = 1; i < points.length; i++) f.rod(points[i - 1], points[i], r, color, { seg: 6, metal: 0.4 }); });
/** Shovel and pickaxe strapped to a fender, lying along z. */
export const tools = (k, s, x, y, z, l = 0.42) => k.fine((f) => f.rod([x, y, z - l / 2], [x, y, z + l * 0.25], 0.01, WOOD).box(0.07, 0.012, 0.1, x, y - 0.006, z + l * 0.36, s.metal, { metal: 0.6, b: 0.004 }).rod([x + 0.06, y, z - l * 0.45], [x + 0.06, y, z + l * 0.4], 0.01, WOOD).box(0.13, 0.018, 0.02, x + 0.06, y - 0.006, z + l * 0.4, s.metal, { metal: 0.6, b: 0.004 }).box(0.11, 0.014, 0.02, x + 0.03, y + 0.004, z - l * 0.1, s.dark, { b: 0.003 }));
export const jerry = (k, x, y, z, ry = 0, color = 0x5a5f3c) => k.fine((f) => f.box(0.1, 0.14, 0.05, x, y, z, color, { ry, b: 0.014 }).box(0.06, 0.018, 0.016, x, y + 0.14, z, color, { ry, b: 0.004 }));
/** A rolled tarpaulin with two straps, along x or z. */
export const roll = (k, x, y, z, l, r, axis = 'x', color = CANVAS) => { k.cyl(r, r, l, x, y, z, color, { axis, seg: 12, surface: 4 }); return k.fine((f) => { for (const d of [-0.28, 0.28]) f.cyl(r * 1.06, r * 1.06, 0.022, axis === 'x' ? x + d * l : x, y, axis === 'x' ? z : z + d * l, 0x3a3226, { axis, seg: 12, surface: 4 }); }); };
/** A rack of thin rails around (x, y, z), filled with baggage. */
export const basket = (k, s, x, y, z, w, h, d) => { roll(k, x, y + h * 0.42, z, w * 0.84, h * 0.4); return k.fine((f) => {
  for (const u of [0.02, 0.55, 1]) { const Y = y + h * u; f.rod([x - w / 2, Y, z - d / 2], [x + w / 2, Y, z - d / 2], 0.009, s.gun).rod([x - w / 2, Y, z - d / 2], [x - w / 2, Y, z + d / 2], 0.009, s.gun).rod([x + w / 2, Y, z - d / 2], [x + w / 2, Y, z + d / 2], 0.009, s.gun); }
  for (let i = 0; i <= 4; i++) f.rod([x + w * (i / 4 - 0.5), y, z - d / 2], [x + w * (i / 4 - 0.5), y + h, z - d / 2], 0.007, s.gun); }); };
/** Spare track links leaning on armour, `n` in a row along x (or z). */
export const links = (k, x, y, z, n, { rx = 0, along = 'x' } = {}) => k.fine((f) => { for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * 0.095; f.box(along === 'x' ? 0.08 : 0.03, along === 'x' ? 0.03 : 0.1, along === 'x' ? 0.12 : 0.08, along === 'x' ? x + d : x, y, along === 'x' ? z : z + d, 0x3b3833, { rx, metal: 0.4, b: 0.008 }); } });
/** Exhaust box along z with a pipe that leaves upwards at the back. */
export const muffler = (k, s, x, y, z, l = 0.3) => { k.cyl(0.055, 0.055, l, x, y, z, RUST, { axis: 'z', seg: 12, metal: 0.3 }); return k.fine((f) => { f.rod([x, y, z - l / 2], [x, y + 0.03, z - l / 2 - 0.07], 0.026, s.gun, { metal: 0.4 }).rod([x, y + 0.03, z - l / 2 - 0.07], [x, y + 0.13, z - l / 2 - 0.1], 0.026, s.gun, { metal: 0.4 }); for (const d of [-0.3, 0.3]) f.cyl(0.06, 0.06, 0.02, x, y, z + d * l, s.dark, { axis: 'z', seg: 12 }); }); };
/** Cooling slats over a dark opening. */
export const grille = (k, s, x, y, z, w, d, n) => { k.box(w, 0.03, d, x, y, z, 0x171614, { b: 0.008, surface: 4 }); return k.fine((f) => { for (let i = 0; i < n; i++) f.box(w * 0.92, 0.012, (d / n) * 0.42, x, y + 0.03, z + d * ((i + 0.5) / n - 0.5), s.gun, { rx: 0.5, b: 0.003 }); f.box(0.02, 0.045, d, x - w / 2, y, z, s.dark, { b: 0.005 }).box(0.02, 0.045, d, x + w / 2, y, z, s.dark, { b: 0.005 }); }); };
export const grab = (k, s, a, b, out) => k.fine((f) => { const A = a.map((v, i) => v + out[i]), B = b.map((v, i) => v + out[i]); f.rod(a, A, 0.007, s.gun).rod(A, B, 0.007, s.gun).rod(B, b, 0.007, s.gun); });

// ---- Buildings ----

/** Handrail through a list of [x, z] corners at height y. */
export const railing = (k, s, y, corners, h = 0.24, color = s.trim) => k.fine((f) => {
  for (let i = 1; i < corners.length; i++) {
    const [ax, az] = corners[i - 1], [bx, bz] = corners[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 0.4));
    for (const u of [0.5, 1]) f.rod([ax, y + h * u, az], [bx, y + h * u, bz], 0.012, color, { seg: 5, metal: 0.4 });
    for (let j = 0; j <= n; j++) f.rod([ax + (bx - ax) * (j / n), y, az + (bz - az) * (j / n)], [ax + (bx - ax) * (j / n), y + h, az + (bz - az) * (j / n)], 0.013, color, { seg: 5, metal: 0.4 });
  }
});
/** Rungs up a wall. (nx, nz) is the way the wall faces. */
export const ladder = (k, s, x, y0, y1, z, nx, nz) => k.fine((f) => {
  const px = nz * 0.1, pz = -nx * 0.1, X = x + nx * 0.06, Z = z + nz * 0.06; for (const d of [-1, 1]) f.rod([X + px * d, y0, Z + pz * d], [X + px * d, y1 + 0.18, Z + pz * d], 0.012, s.trim, { seg: 5, metal: 0.4 });
  for (let y = y0 + 0.1; y < y1; y += 0.13) f.rod([X - px, y, Z - pz], [X + px, y, Z + pz], 0.009, s.trim, { seg: 5, metal: 0.4 });
});
/** A pipe through a list of points, with collars at the joints. */
export const pipe = (k, points, r, color, o = {}) => { for (let i = 1; i < points.length; i++) k.rod(points[i - 1], points[i], r, color, { seg: 10, metal: 0.4, ...o }); return k.fine((f) => { for (const [x, y, z] of points) f.sphere(r * 1.35, x, y, z, color, { seg: 9, seg2: 7, metal: 0.4 }); }); };
/** Air conditioner or extractor on a roof. */
export const cooler = (k, s, x, y, z, w = 0.4, ry = 0) => { k.box(w, w * 0.62, w * 0.8, x, y, z, 0x8b8f8c, { ry, b: 0.02 }); return k.fine((f) => { f.cyl(w * 0.27, w * 0.27, 0.02, x, y + w * 0.62, z, 0x1b1b1a, { seg: 14, surface: 4 }).torus(w * 0.28, 0.012, x, y + w * 0.63, z, s.trim, { seg: 14, seg2: 5 }); for (let i = 0; i < 2; i++) f.box(w * 0.54, 0.012, 0.02, x, y + w * 0.64, z, s.trim, { ry: ry + i * 1.571, b: 0.003 }); }); };
/** A mushroom vent. */
export const vent = (k, s, x, y, z, r = 0.09) => k.cyl(r * 0.7, r * 0.7, r * 1.8, x, y, z, s.metal, { seg: 10, metal: 0.4 }).lathe([[r * 1.35, 0], [r * 1.2, r * 0.4], [0, r * 0.8]], x, y + r * 1.6, z, s.metal, { seg: 12, metal: 0.4 });
/** A lamp on a bracket or, given a height, on a post. */
export const light = (k, s, x, y, z, post = 0) => { if (post) k.rod([x, y, z], [x, y + post, z], 0.022, s.trim, { seg: 7, metal: 0.4 }).rod([x, y + post, z], [x, y + post + 0.04, z + 0.16], 0.014, s.trim, { seg: 6 }); const Y = y + post + (post ? 0.02 : 0), Z = z + (post ? 0.17 : 0.05); return k.cyl(0.05, 0.075, 0.05, x, Y, Z, s.dark, { seg: 10 }).sphere(0.045, x, Y, Z, 0xffdca0, { glow: 0.9, seg: 8, seg2: 6, scale: [1, 0.6, 1] }); };
export const drainpipe = (k, s, x, y0, y1, z) => k.fine((f) => { f.rod([x, y0, z], [x, y1, z], 0.022, s.trim, { seg: 7, metal: 0.3 }); for (const q of [0.25, 0.75]) f.box(0.07, 0.02, 0.06, x, y0 + (y1 - y0) * q, z, s.dark, { b: 0.004 }); });
/** A steel drum with ribs. */
export const drum = (k, x, y, z, color, r = 0.12) => { k.cyl(r, r, r * 2.7, x, y, z, color, { seg: 14, metal: 0.3 }); return k.fine((f) => { for (const q of [0.35, 0.68]) f.torus(r, 0.01, x, y + r * 2.7 * q, z, color, { seg: 16, seg2: 5 }); f.torus(r * 0.95, 0.01, x, y + r * 2.7, z, color, { seg: 16, seg2: 5 }); }); };
