import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Opening } from '../src/audio/Opening.js';
import { Score } from '../src/audio/Score.js';
import { Sound } from '../src/audio/Sound.js';
import { Soundtrack } from '../src/audio/Soundtrack.js';
import { Theme } from '../src/audio/Theme.js';

const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v, at) { this.ramp = [v, at]; }, exponentialRampToValueAtTime(v, at) { this.ramp = [v, at]; } });
/** Just enough of an AudioContext: gains remember the level they were last sent to. */
const context = () => ({
  currentTime: 0, sources: [], filters: [],
  createGain: () => ({ gain: param(), connect: (n) => n }),
  createBiquadFilter() { const f = { frequency: param(), connect: (n) => n }; this.filters.push(f); return f; },
  createMediaElementSource: () => ({ connect: (n) => n }),
  createBufferSource() { const s = { connect: (n) => n, start() { this.started = true; }, stop(at) { this.ends = at; } }; this.sources.push(s); return s; },
  decodeAudioData: async (data) => data
});
const player = () => ({ heard: [], begun: 0, stopped: false, begin() { this.begun++; }, update(h) { this.heard.push(h); }, stop() { this.stopped = true; } });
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

test('a match opens quiet and muffled, and reaches full strength later', () => {
  const c = context(); c.currentTime = 10; const { input, level } = new Opening(c, {});
  assert.ok(level.gain.value < 0.5); assert.equal(level.gain.ramp[0], 1); assert.ok(level.gain.ramp[1] > 40);
  assert.ok(input.frequency.value < 2000); assert.ok(input.frequency.ramp[0] > 15000); assert.equal(input.frequency.ramp[1], level.gain.ramp[1]);
});

test('a new match starts the calm music over, even in the middle of a fight', async () => {
  const c = context(), s = await Score.load(c, {}, async (name) => name), old = s.calm; s.update(1); s.begin();
  assert.deepEqual(c.sources.map((x) => x.buffer), ['calm', 'battle', 'calm']); assert.ok(c.sources[0].ends > 0); assert.equal(c.filters.length, 2);
  assert.notEqual(s.calm, old); assert.deepEqual([old.gain.value, s.battle.gain.value], [0, 0]); assert.ok(s.calm.gain.value > 0);
});

test('a rematch starts the music over, coming back to the menu does not', async () => {
  const score = player();
  await listen(player(), Promise.resolve(score), (s) => { s.enter('battle'); s.stoke(); s.enter('battle'); assert.equal(s.heat, 0); s.enter('menu'); assert.equal(score.begun, 2); }, silent, () => {}, 'menu');
});

test('one shot by the player at any enemy starts the battle music, which outlasts a reload and then ends', async () => {
  const score = await Score.load(context(), {}, async (name) => name), fighting = () => score.battle.gain.value > 0;
  await listen(player(), Promise.resolve(score), (s) => {
    const wait = (seconds) => { for (let t = 0; t < seconds; t += 0.12) s.update(); };
    s.stoke(); s.update(); assert.ok(!fighting()); s.engage(); s.update(); assert.ok(fighting()); wait(6); assert.ok(fighting()); wait(4); assert.ok(!fighting());
  });
});

test('the player attacking counts for more than others shooting, and sheep do not count', () => {
  const bus = () => ({ on(name, f) { (this[name] ??= []).push(f); } }), events = bus(), sound = new Sound({}), calls = [];
  sound.music = { stoke: () => calls.push('stoke'), engage: () => calls.push('engage') };
  sound.attach(events, 0, { sees: () => false, visibleAt: () => false, calls: { events: bus() }, herd: { events: bus() } });
  const fire = (owner, kind) => events.fire.forEach((f) => f({ shooter: { owner, x: 0, z: 0 }, target: { kind }, kind: 'shell' }));
  fire(0, 'sheep'); fire(1, 'sheep'); assert.deepEqual(calls, []); fire(1, 'unit'); fire(0, 'unit'); fire(0, 'building'); assert.deepEqual(calls, ['stoke', 'engage', 'engage']);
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

test('the song makes way for a film, whatever else happens meanwhile, and then goes on', () => {
  const s = song(), theme = new Theme(context(), {}, s); theme.play(); theme.makeWay(true); assert.ok(s.paused);
  theme.start(); theme.hush(true); theme.hush(false); assert.ok(s.paused); // a click, or a look at another tab
  theme.makeWay(false); assert.ok(!s.paused);
  theme.makeWay(true); theme.stop(); clearTimeout(theme.rest); theme.makeWay(false); assert.ok(s.paused); // a battle has begun
});

test('a browser that refuses to play does no harm', async () => { const s = song(false); new Theme(context(), {}, s).play(); await new Promise((r) => setTimeout(r)); assert.ok(s.paused); });
