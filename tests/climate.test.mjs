import assert from 'node:assert/strict';
import test from 'node:test';
import { BIOMES } from '../src/render/biomes.js';
import { atHour, hourOf, stormAt } from '../src/render/climate.js';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 13);

test('every hour turns up, and each biome can be lit at each of them', () => {
  const hours = new Set(SEEDS.map(hourOf));
  assert.deepEqual([...hours].sort(), ['dawn', 'day', 'dusk']);
  for (const b of Object.values(BIOMES)) for (const h of hours) { const lit = atHour(b, h); assert.ok(lit.sunPower > 0 && lit.sunDir[1] > 0); assert.equal(lit.weather, b.weather); }
});

test('storms stay between nothing and full strength, blow in gently and leave the first minute clear', () => {
  let stormy = 0;
  for (const s of SEEDS) {
    let last = 0;
    for (let t = 0; t < 1200; t++) { const k = stormAt(s, t); assert.ok(k >= 0 && k <= 1); assert.ok(Math.abs(k - last) < 0.12, `jump at ${t} for seed ${s}`); if (t < 60) assert.equal(k, 0); if (k > 0.3) stormy++; last = k; }
  }
  const share = stormy / (SEEDS.length * 1200); assert.ok(share > 0.1 && share < 0.4, `stormy ${share}`);
});

test('the same seed and moment always bring the same sky', () => { for (const s of SEEDS) { assert.equal(stormAt(s, 431.5), stormAt(s, 431.5)); assert.equal(hourOf(s), hourOf(s)); } });
