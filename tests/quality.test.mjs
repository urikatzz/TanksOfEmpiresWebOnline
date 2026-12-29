import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FramePacer } from '../src/app/FramePacer.js';
import { GraphicsSettings } from '../src/app/GraphicsSettings.js';
import { choicesFor, ladder, levelsFor, QualityGovernor } from '../src/app/QualityGovernor.js';

const RATIO = { high: 2, handheld: 2, medium: 1.25, low: 1 }, rungs = ladder(['high', 'medium', 'low'], (l) => RATIO[l]);
/** Plays `seconds` on a machine that needs `load(rung, t)` seconds a picture, on a 60 Hz screen. */
function play(governor, seconds, load, screen = 1 / 60) {
  let t = 0; const seen = []; while (t < seconds) { const dt = Math.max(1, Math.ceil(load(governor.rung, t) / screen - 1e-9)) * screen; governor.sample(dt); t += dt; seen.push(dt); } return seen;
}
const late = (gaps) => gaps.filter((g) => g > 0.02).length / gaps.length;

test('the ladder only gets cheaper, and starts at the full picture', () => {
  assert.deepEqual([rungs[0].level, rungs[0].scale], ['high', 1]); assert.equal(rungs.at(-1).level, 'low');
  for (let i = 1; i < rungs.length; i++) assert.ok(rungs[i].cost < rungs[i - 1].cost);
});

test('a fast machine keeps the best picture', () => {
  const g = new QualityGovernor(rungs, () => {}); play(g, 120, () => 0.008); assert.equal(g.i, 0);
});

test('a machine that is too slow ends up at 60 frames a second and stays there', () => {
  const g = new QualityGovernor(rungs, () => {}), load = (r) => r.cost * 0.006; play(g, 20, load);
  assert.ok(g.i > 0); assert.ok(late(play(g, 300, load)) < 0.03);
});

test('one late picture in ten is too many, one now and then is not', () => {
  const stutter = (every) => { let n = 0; const g = new QualityGovernor(rungs, () => {}); play(g, 15, (r) => (r === rungs[0] && ++n % every === 0 ? 0.03 : 0.01)); return g; };
  assert.ok(stutter(10).i > 0); assert.equal(stutter(100).i, 0);
});

test('a warm phone gets a cheaper picture, and the good one back when it has cooled down', () => {
  const g = new QualityGovernor(rungs, () => {}); let hot = false; const load = (r) => r.cost * (hot ? 0.008 : 0.002);
  play(g, 20, load); assert.equal(g.i, 0); hot = true; play(g, 20, load); assert.ok(g.i > 0); hot = false; play(g, 900, load); assert.equal(g.i, 0);
});

test('when a cheaper picture does not help, the good one comes back', () => {
  const g = new QualityGovernor(rungs, () => {}); play(g, 60, () => 1 / 30); assert.equal(g.i, 0);
});

test('nothing is measured while a change is under way', async () => {
  let done; const g = new QualityGovernor(rungs, () => new Promise((r) => { done = r; })); play(g, 3, () => 0.05); const { i } = g; assert.ok(i > 0); play(g, 10, () => 0.05); assert.equal(g.i, i);
  done(); await new Promise((r) => setTimeout(r)); play(g, 3, () => 0.05); assert.ok(g.i > i);
});

test('weak phones start lower than strong ones, and computers at the top', () => {
  assert.equal(levelsFor({ touch: false, memory: 4 })[0], 'high'); assert.equal(levelsFor({ touch: true })[0], 'handheld'); assert.equal(levelsFor({ touch: true, memory: 3 })[0], 'medium');
});

test('a fast phone screen gets at least 60 pictures a second, never fewer', () => {
  const rate = (hz) => { const p = new FramePacer(); let n = 0; for (let i = 1; i <= hz * 10; i++) if (p.due((i * 1000) / hz) && i > hz) n++; return n / 9; };
  for (const [hz, want] of [[60, 60], [90, 90], [120, 60], [144, 72]]) assert.ok(Math.abs(rate(hz) - want) < 1.5, `${hz} Hz gave ${rate(hz)}`);
});

test('without the automatic the chosen picture stays, however slow', () => {
  const g = new QualityGovernor(rungs, () => {}, false); play(g, 60, () => 0.05); assert.equal(g.i, 0);
  g.use(rungs, true); play(g, 20, (r) => r.cost * 0.006); assert.ok(g.i > 0); g.use(rungs, false); assert.equal(g.i, 0);
});

test('a choice made while the picture is still changing is applied last', async () => {
  const applied = [], ends = [], g = new QualityGovernor(rungs, (r) => { applied.push(r.level); return new Promise((end) => { ends.push(end); }); });
  const only = (l) => ladder([l], (x) => RATIO[x]); g.use(only('low'), false); g.use(only('medium'), false); g.use(only('high'), false); assert.deepEqual(applied, ['low']);
  ends[0](); await new Promise(setImmediate); assert.deepEqual(applied, ['low', 'high']); ends[1](); await new Promise(setImmediate); assert.equal(g.busy, false);
});

test('graphics choices are remembered, and anything damaged falls back to what suits the device', () => {
  const data = {}, shelf = () => ({ getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } }), all = choicesFor({ touch: true }), make = (storage = shelf) => new GraphicsSettings(all, 'handheld', storage);
  const s = make(); assert.deepEqual([s.level, s.auto, s.allowed], ['handheld', true, ['handheld', 'medium', 'low']]);
  let told = 0; s.onChange = () => told++; s.set({ level: 'high' }); s.set({ auto: false }); assert.equal(told, 2); assert.deepEqual([make().level, make().auto], ['high', false]);
  for (const text of ['{', 'null', '{"level":"best","auto":"no"}']) { const d = make(() => ({ getItem: () => text })); assert.deepEqual([d.level, d.auto], ['handheld', true]); }
  const p = make(() => { throw new Error('private window'); }); p.set({ level: 'low' }); assert.equal(p.level, 'low');
});
