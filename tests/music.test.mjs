import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Score } from '../src/audio/Score.js';
import { Soundtrack } from '../src/audio/Soundtrack.js';
import { Theme } from '../src/audio/Theme.js';

/** Just enough of an AudioContext: gains remember the level they were last sent to. */
const context = () => ({
  currentTime: 0, sources: [],
  createGain: () => ({ gain: { value: 0, setTargetAtTime(v) { this.value = v; } }, connect: (n) => n }),
  createMediaElementSource: () => ({ connect: (n) => n }),
  createBufferSource() { const s = { connect: (n) => n, start() { this.started = true; } }; this.sources.push(s); return s; },
  decodeAudioData: async (data) => data
});
const player = () => ({ heard: [], stopped: false, update(h) { this.heard.push(h); }, stop() { this.stopped = true; } });
const silent = { play() {}, stop() {} };
const listen = async (march, score, run, theme = silent, field = () => {}, place = 'battle') => { const s = new Soundtrack(march, score, theme, field, place); try { await s.ready; run(s); } finally { clearInterval(s.timer); } };

test('both recordings loop, and only the calm one is heard at first', async () => {
  const c = context(), s = await Score.load(c, {}, async (name) => name);
  assert.deepEqual(c.sources.map((x) => [x.buffer, x.loop, x.started]), [['calm', true, true], ['battle', true, true]]);
  assert.ok(s.calm.gain.value > 0); assert.equal(s.battle.gain.value, 0);
});

test('battle music needs a real fight to start, and lasts until it has died down', async () => {
  const s = await Score.load(context(), {}, async (name) => name), fighting = (heat) => { s.update(heat); return s.battle.gain.value > 0 && s.calm.gain.value === 0; };
  assert.deepEqual([0.2, 0.5, 0.2, 0.05, 0.2].map(fighting), [false, true, true, false, false]);
});

test('the recording takes over from the march', async () => {
  const march = player(), score = player();
  await listen(march, Promise.resolve(score), (s) => { s.stoke(); s.update(); });
  assert.ok(march.stopped); assert.equal(march.heard.length, 0); assert.ok(score.heard[0] > 0);
});

test('the march plays on when a recording is missing', async () => {
  const march = player(), missing = Score.load(context(), {}, async (name) => { if (name === 'battle') throw new Error('404'); return name; });
  await listen(march, missing, (s) => s.update());
  assert.ok(!march.stopped); assert.equal(march.heard.length, 1);
});

/** Just enough of an audio element. */
const song = (allowed = true) => ({ paused: true, currentTime: 0, async play() { if (!allowed) throw new Error('NotAllowedError'); this.paused = false; }, pause() { this.paused = true; } });

test('the title screen has its own song, and the battle music waits', async () => {
  const march = player(), score = player(), s = song(), theme = new Theme(context(), {}, s); let field = null;
  await listen(march, Promise.resolve(score), (music) => {
    music.update(); assert.ok(!s.paused && s.loop); assert.ok(theme.gain.gain.value > 0); assert.deepEqual([field, score.heard.length], [0, 0]);
    s.currentTime = 80; music.enter('battle'); music.update(); assert.deepEqual([field, theme.gain.gain.value, score.heard.length], [1, 0, 1]);
    music.enter('menu'); assert.equal(s.currentTime, 0); assert.equal(field, 0); assert.ok(theme.gain.gain.value > 0);
  }, theme, (v) => { field = v; }, 'menu');
});

test('the song pauses while the page is hidden, and only comes back on the title screen', () => {
  const s = song(), theme = new Theme(context(), {}, s); theme.play(); theme.hush(true); assert.ok(s.paused); theme.hush(false); assert.ok(!s.paused);
  theme.stop(); clearTimeout(theme.rest); theme.hush(true); theme.hush(false); assert.ok(s.paused);
  const late = song(), tab = new Theme(context(), {}, late); tab.hush(true); tab.play(); assert.ok(late.paused); tab.hush(false); assert.ok(!late.paused); // opened in a background tab
});

test('a browser that refuses to play does no harm', async () => { const s = song(false); new Theme(context(), {}, s).play(); await new Promise((r) => setTimeout(r)); assert.ok(s.paused); });
