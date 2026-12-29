/**
 * What the sky is up to. Both only change the picture. They follow from the map's seed and the
 * battle's clock, so everyone in an online battle fights under the same sky without a word being sent.
 */

/** Light by hour, as changes to a biome from biomes.js. The sun stays high enough for units to stand out. */
const HOURS = {
  day: () => ({}),
  dawn: (b) => ({ sunDir: [-0.55, 0.5, 0.62], sun: 0xffcfa8, sunPower: b.sunPower * 0.88, sky: 0xbcc4e4, fill: b.fill * 1.25, ambient: b.ambient * 0.86, haze: 0xd3b9b4, tint: [1.03, 0.985, 1.0], rays: b.rays * 0.75, lamps: 1.5 }),
  dusk: (b) => ({ sunDir: [0.72, 0.46, -0.1], sun: 0xffb680, sunPower: b.sunPower * 0.8, sky: 0x9fa9d6, fill: b.fill * 1.3, ambient: b.ambient * 0.74, haze: 0xbf9a94, tint: [1.0, 0.975, 1.02], rays: b.rays * 0.75, lamps: 2.1 }),
};
const ORDER = ['day', 'dawn', 'day', 'dusk'];

const chance = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

export const hourOf = (seed) => ORDER[Math.floor(chance(seed % 9973, 3) * ORDER.length)];
export const atHour = (biome, hour) => ({ ...biome, ...HOURS[hour](biome) });

/** Seconds a stretch of sky lasts, how often one brings bad weather, and how long it takes to blow in or out. */
const SPELL = 150, ODDS = 0.85, EASE = 40;
/** Earliest second of a battle at which the sky may turn. */
const CALM = 60;
const ramp = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** How hard it rains, snows or blows at a moment, from 0 to 1. The first minute of a battle is always clear. */
export function stormAt(seed, time) {
  const i = Math.floor(time / SPELL), s = seed % 9973, t = time - i * SPELL;
  if (chance(s, i + 11) > ODDS) return 0;
  const from = (i ? 0 : CALM) + chance(s, i + 57) * 20, to = SPELL - chance(s, i + 91) * 10, peak = 0.55 + 0.45 * chance(s, i + 23);
  return peak * ramp((t - from) / EASE) * ramp((to - t) / EASE);
}

/**
 * What comes down at a moment and how hard. `kinds` is the biome's list: stretches of sky take turns
 * through it, starting anywhere, so one battle sees all of them. Storms are over when a stretch ends,
 * so the kind only ever changes under a clear sky.
 */
export function weatherAt(seed, time, kinds) {
  const i = Math.floor(time / SPELL), start = Math.floor(chance(seed % 9973, 5) * kinds.length);
  return { kind: kinds[(start + i) % kinds.length], amount: stormAt(seed, time) };
}

/** How much falls from the sky in a storm of this strength. The light turns first and rain or snow follows; when it clears, they stop before the sun is back. */
export const fallAt = (storm) => storm * ramp(storm / 0.5);
