import assert from 'node:assert/strict';
import { test } from 'node:test';
import { party } from './party.mjs';

test('two friends with different armies against two bots stays identical', () => {
  const r = party({ seed: 35, guests: 1, map: 'mesa', races: { 0: 'reapers' }, bots: { 2: 'hard', 3: 'normal' }, minutes: 10 }), [a, b] = r.results, n = Math.min(a.marks.length, b.marks.length);
  assert.equal(r.results.length, 2, JSON.stringify(r.people.map((p) => p.ended))); assert.ok(n >= 5); assert.deepEqual(a.marks.slice(0, n), b.marks.slice(0, n)); assert.equal(a.winner, b.winner);
  for (const p of r.people) assert.deepEqual(p.world.players.slice(0, 2).map((x) => x.race.id), ['reapers', 'legion']);
  const trained = new Set(r.people[1].world.units.filter((u) => u.owner === 0).map((u) => u.type)); assert.ok(![...trained].some((t) => ['scout', 'battle', 'heavy'].includes(t)));
});
