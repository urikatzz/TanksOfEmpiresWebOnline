import { GeoKit } from '../GeoKit.js';

/** Pieces that buildings of every race are put together from. */

/** Starts an animated sub-part, see buildings.js. */
export const part = (moving, anim, pos, speed = 1) => { const kit = new GeoKit(moving.surfaces); moving.push({ kit, pos, anim, speed }); return kit; };

/** Rows of lit windows on one or two faces of a block. */
export function windows(k, s, { x = 0, y, z = 0, w, d, n, size = 0.2, h = 0.22, faces = 'fb' }) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1) - 0.5);
    if (faces.includes('f')) k.box(size, h, 0.05, x + t * w * 0.74, y, z + d / 2, s.window, { glow: s.lit, b: 0.008 });
    if (faces.includes('b')) k.box(size, h, 0.05, x + t * w * 0.74, y, z - d / 2, s.window, { glow: s.lit, b: 0.008 });
    if (faces.includes('r')) k.box(0.05, h, size, x + w / 2, y, z + t * d * 0.74, s.window, { glow: s.lit, b: 0.008 });
    if (faces.includes('l')) k.box(0.05, h, size, x - w / 2, y, z + t * d * 0.74, s.window, { glow: s.lit, b: 0.008 });
  }
}
/** A roller door with hazard chevrons, framed in team colour. */
export function door(k, s, x, z, w, h, y = 0.12) {
  k.box(w + 0.22, h + 0.14, 0.12, x, y, z, s.team).box(w, h, 0.14, x, y, z + 0.02, s.dark);
  for (let i = 0; i < 5; i++) k.box(w - 0.06, 0.03, 0.03, x, y + 0.1 + i * (h - 0.14) / 5, z + 0.095, 0x55534c, { metal: 0.6, b: 0.005 });
  for (let i = 0; i < 7; i++) k.box(w / 7 - 0.02, 0.1, 0.05, x - w / 2 + (i + 0.5) * w / 7, y + h - 0.1, z + 0.08, i % 2 ? 0xe0ac25 : s.dark, { b: 0.004 });
}
export function chimney(k, s, x, z, y, h, r = 0.2) {
  const c = s.age === 1 ? 0x8a4d36 : s.wall2;
  k.cyl(r * 0.78, r, h, x, y, z, c, { seg: 12 }).torus(r * 0.82, 0.04, x, y + h, z, s.trim).torus(r * 0.92, 0.03, x, y + h * 0.45, z, s.team);
  return [x, y + h + 0.1, z];
}
export function sandbags(k, x, z, n, ry = 0) {
  for (let row = 0; row < 2; row++) for (let i = 0; i < n - row; i++) {
    const t = (i - (n - row - 1) / 2) * 0.27;
    k.box(0.28, 0.13, 0.17, x + Math.cos(ry) * t, 0.1 + row * 0.12, z - Math.sin(ry) * t, i % 2 ? 0xa8976b : 0x9b8a60, { ry, b: 0.05 });
  }
}
export function crates(k, x, z, s) {
  k.box(0.36, 0.34, 0.36, x, 0.12, z, 0x8f6b3e, { ry: 0.2 }).box(0.38, 0.05, 0.38, x, 0.26, z, 0x5b452b, { ry: 0.2, b: 0.01 }).box(0.28, 0.26, 0.28, x + 0.05, 0.46, z, 0x9b7748, { ry: 0.7 }).box(0.32, 0.28, 0.3, x + 0.38, 0.12, z + 0.08, s.team, { ry: -0.15 });
}
