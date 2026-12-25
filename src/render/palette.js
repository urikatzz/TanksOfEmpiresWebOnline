import * as THREE from 'three';

/** `team` is the bright livery, `paint` the hull colour, `css` the UI colour. Players cannot pick an `enemy` colour. */
export const TEAMS = {
  blue: { name: 'Cobalt', team: 0x2668d8, paint: 0x4c6a92, css: '#4d8df0' },
  green: { name: 'Fern', team: 0x2c9a48, paint: 0x567048, css: '#4dbb68' },
  gold: { name: 'Brass', team: 0xe0a01c, paint: 0x8f7c48, css: '#e9b540' },
  violet: { name: 'Orchid', team: 0x8f43cc, paint: 0x6d5688, css: '#b377e6' },
  red: { name: 'Crimson', team: 0xcf2f1c, paint: 0x8a4a39, css: '#ec5a44', enemy: true },
  ember: { name: 'Ember', team: 0xf07818, paint: 0x96603a, css: '#ff9a3d', enemy: true },
};

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

/** Hull colours for one side in one age: rusty, painted, primed, then dark composite. */
export function tankStyle(color, age) {
  const t = TEAMS[color], [to, k] = [null, [0x6a5238, 0.42], [0x000000, 0], [0xb9bdb0, 0.26], [0x23272e, 0.58]][age];
  const paint = mix(t.paint, to, k);
  return {
    team: t.team, paint, light: mix(paint, 0xffffff, 0.16), dark: mix(paint, 0x000000, 0.38), metal: 0x8a8880, gun: 0x3c3b38,
    rubber: 0x24221f, glass: 0x9fd6e8, canvas: 0x8d8059, rust: 0x7a4526, glow: mix(t.team, 0xffffff, 0.35), age,
  };
}

/** Building colours by age: timber, concrete, clean panels, dark composite. */
export function buildingStyle(color, age) {
  const t = TEAMS[color];
  const base = [null,
    { wall: 0xa08058, wall2: 0x7d6044, roof: 0x75604c, trim: 0x57442f, slab: 0x7d7566, window: 0xffc36b, lit: 0.35 },
    { wall: 0x9b9788, wall2: 0x7d796c, roof: 0x5c6158, trim: 0x47483f, slab: 0x8b887c, window: 0xffcf86, lit: 0.5 },
    { wall: 0xc4c8c4, wall2: 0x979e9e, roof: 0x5a6b70, trim: 0x3d4a50, slab: 0x9b9f9c, window: 0xbfe6f2, lit: 0.55 },
    { wall: 0x4a515b, wall2: 0x363c45, roof: 0x2b3038, trim: 0x868f99, slab: 0x6b7178, window: mix(t.team, 0xffffff, 0.45), lit: 0.75 }][age];
  return { ...base, team: t.team, metal: 0x8d8b84, dark: 0x2c2b29, glow: mix(t.team, 0xffffff, 0.35), age };
}

/** The Reapers' camp by age: rusty tin, painted containers, bolted steel, then black with neon. `tin` is their livery, sun-bleached. */
export function campStyle(color, age) {
  const t = TEAMS[color];
  const base = [null,
    { wall: 0x8f6042, wall2: 0x6f5240, roof: 0x6e5f50, trim: 0x42342a, slab: 0x6d6252, window: 0xffb454, lit: 0.55 },
    { wall: 0x857059, wall2: 0x5f6d70, roof: 0x575049, trim: 0x37332f, slab: 0x625d54, window: 0xffc06a, lit: 0.65 },
    { wall: 0x737a7d, wall2: 0x8a5a3a, roof: 0x44494c, trim: 0x2d3032, slab: 0x5b5c5d, window: 0xffd08a, lit: 0.75 },
    { wall: 0x3c3f46, wall2: 0x54423a, roof: 0x26282d, trim: 0x7f776e, slab: 0x44464b, window: mix(t.team, 0xffffff, 0.45), lit: 0.95 }][age];
  return { ...base, team: t.team, tin: mix(t.team, 0x6c6a62, 0.36), paint: t.paint, light: 0x9a958a, gun: 0x3c3b38, glass: 0x9fd6e8, metal: 0x8d8b84, dark: 0x2a2624, glow: mix(t.team, 0xffffff, 0.35), age };
}
