import assert from 'node:assert/strict';
import test from 'node:test';
import { BIOMES } from '../src/render/biomes.js';
import { atHour, fallAt, hourOf, stormAt, weatherAt } from '../src/render/climate.js';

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
    for (let t = 0; t < 1200; t++) { const k = stormAt(s, t); assert.ok(k >= 0 && k <= 1); assert.ok(Math.abs(k - last) < 0.045, `jump at ${t} for seed ${s}`); if (t < 60) assert.equal(k, 0); if (k > 0.3) stormy++; last = k; }
  }
  const share = stormy / (SEEDS.length * 1200); assert.ok(share > 0.4 && share < 0.75, `stormy ${share}`);
});

test('a battle sees every kind of weather its biome has, and it never snows in the desert', () => {
  for (const b of Object.values(BIOMES)) {
    let all = 0;
    for (const s of SEEDS) { const seen = new Set(); for (let t = 0; t < 900; t += 5) { const w = weatherAt(s, t, b.weather); assert.ok(b.weather.includes(w.kind)); assert.equal(w.amount, stormAt(s, t)); if (w.amount > 0.3) seen.add(w.kind); } if (seen.size === b.weather.length) all++; }
    assert.ok(all / SEEDS.length > 0.95, `all kinds in ${all} of ${SEEDS.length} battles`);
  }
  assert.ok(!BIOMES.desert.weather.includes('snow')); for (const name of ['meadow', 'snow']) assert.deepEqual([...BIOMES[name].weather].sort(), ['rain', 'snow']);
});

test('the kind of weather only changes under a clear sky', () => {
  for (const s of SEEDS) for (let t = 1, last = weatherAt(s, 0, ['rain', 'snow']); t < 1200; t++) { const w = weatherAt(s, t, ['rain', 'snow']); if (w.kind !== last.kind) assert.ok(w.amount < 0.01 && last.amount < 0.01, `switch at ${t} for seed ${s}`); last = w; }
});

test('the same seed and moment always bring the same sky', () => { for (const s of SEEDS) { assert.equal(stormAt(s, 431.5), stormAt(s, 431.5)); assert.equal(hourOf(s), hourOf(s)); } });

test('rain and snow come in after the light has turned, and reach the full strength of the storm', () => {
  assert.equal(fallAt(0), 0); assert.ok(fallAt(0.2) < 0.1); assert.equal(fallAt(0.55), 0.55); assert.equal(fallAt(1), 1);
  for (let s = 0, last = 0; s <= 1; s += 0.01) { const f = fallAt(s); assert.ok(f >= last && f <= s); last = f; }
});
