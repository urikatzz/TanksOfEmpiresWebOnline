import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { Effects } from '../src/audio/Effects.js';

const variants = ['scout', 'cannon', 'heavy', 'rocket', 'flame', 'arc', 'hit', 'burst', 'boom', 'bomb'];

async function setup(t) {
  const requests = [], voices = [], filters = [], gains = [], panners = [];
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url.pathname.split('/').pop());
    return new Response(await readFile(url));
  });
  function node(list, props) {
    const item = { ...props, connect(next) { this.next = next; return next; } };
    list.push(item);
    return item;
  }
  const ctx = {
    currentTime: 0,
    decodeAudioData: async bytes => bytes,
    createGain: () => node(gains, { gain: {} }),
    createBiquadFilter: () => node(filters, { frequency: {}, gain: {} }),
    createStereoPanner: () => node(panners, { pan: {} }),
    createBufferSource: () => node(voices, { playbackRate: {}, start(time) { this.time = time; } }),
  };
  const effects = new Effects(ctx, {});
  await effects.ready;
  return { effects, ctx, requests, voices, filters, panners };
}

test('each recording loads once, with 30 public cues and no bleating', async t => {
  const { effects, requests, ctx } = await setup(t);
  const files = await readdir(new URL('../assets/effects/', import.meta.url));
  assert.deepEqual(requests.sort(), files.filter(f => f.endsWith('.mp3')).sort());
  assert.equal(effects.buffers.size, 53);
  assert.equal(effects.buffers.has('bleat'), false);
  for (const name of effects.buffers.keys()) {
    ctx.currentTime += 4;
    effects.play(name);
  }
  assert.equal(effects.last.size, 30);
});

test('every cue varies pitch and weapons avoid consecutive takes even on identical random draws', async t => {
  const { effects, ctx, voices } = await setup(t);
  t.mock.method(Math, 'random', () => 0.5);
  for (const name of effects.buffers.keys()) {
    if (/\d$/.test(name)) continue;
    let previous;
    for (let i = 0; i < 3; i++) {
      ctx.currentTime += 4;
      const start = voices.length;
      effects.play(name);
      const voice = voices[start], rate = voice.playbackRate.value;
      assert.ok(rate >= 0.95 && rate <= 1.05, name);
      assert.notEqual(rate, previous?.playbackRate.value, name);
      if (variants.includes(name)) {
        assert.notEqual(voice.buffer, previous?.buffer, name);
        for (const suffix of ['', '2', '3']) assert.ok(effects.buffers.has(name + suffix));
      }
      previous = voice;
    }
  }
});

test('volume and brightness vary within bounds, preserving distance gain and cue timing', async t => {
  const { effects, ctx, voices, filters } = await setup(t);
  let draw = 0;
  t.mock.method(Math, 'random', () => draw);
  effects.play('click', 0.5);
  effects.play('click', 0.5);
  ctx.currentTime = 0.1;
  draw = 0.999;
  effects.play('click', 0.5);
  effects.play('canopy');
  assert.deepEqual(voices.map(v => v.time), [0, 0.1, 0.6]);
  const [low, high] = filters;
  assert.equal(low.gain.value, -0.7);
  assert.ok(high.gain.value > 0.69 && high.gain.value <= 0.7);
  assert.equal(low.next.gain.value, 0.19 * 0.5 * 0.92);
  assert.ok(high.next.gain.value > 0.19 * 0.5 * 1.07 && high.next.gain.value <= 0.19 * 0.5 * 1.08);
});

test('blast and debris share processing, pan and cooldown, with missing clips skipped', async t => {
  const { effects, ctx, voices, panners } = await setup(t);
  for (const name of ['burst', 'boom', 'bomb']) {
    effects.play(name, 1, -0.4);
    effects.play(name);
    const [blast, debris] = voices.splice(0);
    assert.ok(debris.time >= blast.time + 0.09 && debris.time <= blast.time + 0.32);
    assert.equal(blast.next.next, debris.next.next);
    assert.equal(panners.at(-1).pan.value, -0.4);
  }
  ctx.currentTime++;
  for (const file of ['boom', 'boom3', 'debris1', 'debris2', 'debris3']) effects.buffers.delete(file);
  effects.play('boom');
  assert.equal(voices.length, 1);
  assert.equal(voices[0].buffer, effects.buffers.get('boom2'));
});
