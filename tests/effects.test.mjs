import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { Effects } from '../src/audio/Effects.js';

test('every effect loads once and repeated shots share a buffer but have separate voices', async (t) => {
  const files = await readdir(new URL('../assets/effects/', import.meta.url));
  const requests = [], voices = [];
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url.pathname.split('/').pop());
    return new Response(await readFile(url));
  });
  const ctx = {
    currentTime: 0,
    decodeAudioData: async bytes => bytes,
    createGain: () => ({ gain: {}, connect() {} }),
    createBufferSource: () => ({
      playbackRate: {}, connect() {}, start(time) { voices.push({ buffer: this.buffer, time, rate: this.playbackRate.value }); },
    }),
  };
  const effects = new Effects(ctx, {});
  await effects.ready;
  assert.deepEqual(requests.sort(), files.filter(f => f.endsWith('.mp3')).sort());
  assert.equal(effects.buffers.size, 30);
  assert.equal(effects.buffers.has('bleat'), false);
  effects.play('cannon');
  effects.play('cannon');
  ctx.currentTime = 0.1;
  effects.play('cannon');
  effects.play('canopy');
  assert.deepEqual(voices.map(v => v.time), [0, 0.1, 0.6]);
  assert.equal(voices[0].buffer, voices[1].buffer);
  assert.notEqual(voices[0].buffer, voices[2].buffer);

  // Even identical random draws must produce different consecutive pitches.
  t.mock.method(Math, 'random', () => 0.5);
  for (const name of effects.buffers.keys()) {
    const rates = [];
    for (let i = 0; i < 3; i++) {
      ctx.currentTime += 4;
      effects.play(name);
      const { rate } = voices.at(-1);
      assert.ok(rate >= 0.95 && rate <= 1.05, name);
      assert.notEqual(rate, rates.at(-1), name);
      rates.push(rate);
    }
  }
});
