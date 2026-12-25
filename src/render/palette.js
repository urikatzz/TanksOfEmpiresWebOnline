import * as THREE from 'three';
import { SURFACE } from './TextureLibrary.js';

/** `team` is the bright livery, `paint` the hull colour, `css` the UI colour. Players cannot pick an `enemy` colour. */
export const TEAMS = {
  blue: { name: 'Cobalt', team: 0x2559b4, paint: 0x506582, css: '#4d8df0' },
  green: { name: 'Fern', team: 0x2f8446, paint: 0x566149, css: '#4dbb68' },
  gold: { name: 'Brass', team: 0xc98d1e, paint: 0x857853, css: '#e9b540' },
  violet: { name: 'Orchid', team: 0x7a40ab, paint: 0x655c73, css: '#b377e6' },
  red: { name: 'Crimson', team: 0xb32c1c, paint: 0x74372b, css: '#ec5a44', enemy: true },
  ember: { name: 'Ember', team: 0xd46a18, paint: 0x866748, css: '#ff9a3d', enemy: true },
};

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

/** Hull colours for one side in one age: rusty, painted, primed, then dark composite. */
export function tankStyle(color, age) {
  const t = TEAMS[color], [to, k] = [null, [0x6a5238, 0.42], [0x000000, 0], [0x8d9086, 0.22], [0x23272e, 0.58]][age];
  const paint = mix(t.paint, to, k);
  return {
    team: t.team, paint, light: mix(paint, 0xffffff, 0.16), dark: mix(paint, 0x000000, 0.38), metal: 0x8a8880, gun: 0x3c3b38,
    rubber: 0x24221f, glass: 0x9fd6e8, canvas: 0x8d8059, rust: 0x7a4526, glow: mix(t.team, 0xffffff, 0.35), age,
  };
}

const { concrete, corrugated, paint, planks, rough } = SURFACE;
/** Things made of the same stuff wherever they are: crates and logs, sandbags, canvas, rubber, cloth and skin. */
export const STUFF = new Map([
  ...[0x8f6b3e, 0x9b7748, 0x5b452b, 0x7a5230, 0xc89a62, 0xa88453, 0xc4a06a].map((c) => [c, planks]),
  ...[0xa8976b, 0x9b8a60, 0x8d8059, 0x24221f, 0x2e2723, 0x3b4656, 0xc79a74, 0x1b1816].map((c) => [c, rough]),
  [0x6f6a5e, concrete], [0x7f7a4f, corrugated],
]);

/** What a building style's colours are made of. Colours not listed are painted steel. */
export const surfacesOf = (style) => new Map([...STUFF, [style.wall, style.walls[0]], [style.wall2, style.walls[1]], [style.roof, style.walls[2]], [style.tin, corrugated], [style.slab, concrete]]);

/** Building colours by age: timber, concrete, clean panels, dark composite. */
export function buildingStyle(color, age) {
  const t = TEAMS[color];
  const base = [null,
    { wall: 0xa08058, wall2: 0x7d6044, roof: 0x75604c, trim: 0x57442f, slab: 0x7d7566, window: 0x8a6a40, lit: 0.3, walls: [planks, planks, corrugated] },
    { wall: 0x9b9788, wall2: 0x7d796c, roof: 0x5c6158, trim: 0x47483f, slab: 0x8b887c, window: 0x86765a, lit: 0.35, walls: [concrete, concrete, corrugated] },
    { wall: 0xa9ada8, wall2: 0x868c8b, roof: 0x686b68, trim: 0x44494a, slab: 0x9b9f9c, window: 0x4a565a, lit: 0.3, walls: [concrete, concrete, corrugated] },
    { wall: 0x4a515b, wall2: 0x363c45, roof: 0x2b3038, trim: 0x868f99, slab: 0x6b7178, window: mix(t.team, 0xffffff, 0.25), lit: 0.6, walls: [paint, paint, paint] }][age];
  return { ...base, team: t.team, metal: 0x8d8b84, dark: 0x2c2b29, glow: mix(t.team, 0xffffff, 0.35), age };
}

/** The Reapers' camp by age: rusty tin, painted containers, bolted steel, then black with neon. `tin` is their livery, sun-bleached. */
export function campStyle(color, age) {
  const t = TEAMS[color];
  const base = [null,
    { wall: 0x8f6042, wall2: 0x6f5240, roof: 0x6e5f50, trim: 0x42342a, slab: 0x6d6252, window: 0xb07c3c, lit: 0.5, walls: [corrugated, planks, corrugated] },
    { wall: 0x857059, wall2: 0x5f6d70, roof: 0x575049, trim: 0x37332f, slab: 0x625d54, window: 0xb0844a, lit: 0.5, walls: [corrugated, corrugated, corrugated] },
    { wall: 0x737a7d, wall2: 0x8a5a3a, roof: 0x44494c, trim: 0x2d3032, slab: 0x5b5c5d, window: 0xb08e5c, lit: 0.5, walls: [paint, corrugated, corrugated] },
    { wall: 0x3c3f46, wall2: 0x54423a, roof: 0x26282d, trim: 0x7f776e, slab: 0x44464b, window: mix(t.team, 0xffffff, 0.25), lit: 0.8, walls: [paint, corrugated, paint] }][age];
  return { ...base, team: t.team, tin: mix(t.team, 0x6c6a62, 0.36), paint: t.paint, light: 0x9a958a, gun: 0x3c3b38, glass: 0x9fd6e8, metal: 0x8d8b84, dark: 0x2a2624, glow: mix(t.team, 0xffffff, 0.35), age };
}
