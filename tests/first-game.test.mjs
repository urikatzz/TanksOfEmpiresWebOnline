import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FirstGame } from '../src/app/FirstGame.js';

const shelf = (data = {}) => () => ({ getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });

test('only the first game counts as the first', () => {
  const first = new FirstGame(shelf()); assert.deepEqual([first.claim(), first.claim(), first.claim()], [true, false, false]);
});

test('later visits remember it', () => {
  const box = shelf(); new FirstGame(box).claim(); assert.equal(new FirstGame(box).claim(), false);
});

test('opening the page without playing does not use it up', () => {
  const box = shelf(); new FirstGame(box); assert.equal(new FirstGame(box).claim(), true);
});

test('without storage it still happens only once per visit', () => {
  const first = new FirstGame(() => { throw new Error('private window'); }); assert.deepEqual([first.claim(), first.claim()], [true, false]);
});
