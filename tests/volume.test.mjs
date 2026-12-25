import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NORMAL, Volumes } from '../src/audio/Volumes.js';

const shelf = (data = {}) => () => ({ getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });

test('the first visit plays at the level the game is mixed for', () => {
  const v = new Volumes(shelf()); assert.deepEqual([v.effects, v.music], [NORMAL, NORMAL]); assert.equal(v.gain('music'), 1);
});

test('each volume is remembered on its own', () => {
  const box = shelf(); new Volumes(box).set('music', 0.25); const v = new Volumes(box);
  assert.deepEqual([v.effects, v.music], [NORMAL, 0.25]);
});

test('zero is silent, and more is louder', () => {
  const v = new Volumes(shelf()), gain = (x) => { v.set('effects', x); return v.gain('effects'); };
  assert.equal(gain(0), 0); assert.ok(gain(0.3) < gain(0.6) && gain(0.6) < gain(1));
});

test('damaged or missing storage falls back to normal', () => {
  const saved = (text) => new Volumes(() => ({ getItem: () => text })).music;
  assert.deepEqual(['{', 'null', '{"music":"loud"}', '{"music":7}'].map(saved), [NORMAL, NORMAL, NORMAL, 1]);
  const v = new Volumes(() => { throw new Error('private window'); }); v.set('music', 0.5); assert.equal(v.music, 0.5);
});
