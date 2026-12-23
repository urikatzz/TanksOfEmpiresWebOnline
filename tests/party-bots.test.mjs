import assert from 'node:assert/strict';
import { test } from 'node:test';
import { party } from './party.mjs';

/** Everybody still playing reached the same end of the same battle. */
const agree = (r, n) => {
  assert.equal(r.results.length, n, JSON.stringify([r.results, r.people.map((p) => p.ended)]));
  const [first] = r.results, upTo = Math.min(...r.results.map((x) => x.marks.length)); assert.ok(upTo >= 5, `only ${upTo} comparisons`);
  for (const x of r.results) { assert.equal(x.winner, first.winner); assert.deepEqual(x.marks.slice(0, upTo), first.marks.slice(0, upTo)); }
};
const played = (r) => assert.ok(r.people[0].world.players.every((p) => p.stats.trained > 12), r.people[0].world.players.map((p) => p.stats.trained).join());

test('two friends against two bots stays identical', () => { const r = party({ seed: 32, guests: 1, map: 'frost', bots: { 2: 'hard', 3: 'easy' }, minutes: 11 }); agree(r, 2); played(r); assert.deepEqual(r.people[1].world.players.map((p) => p.bot), [false, false, true, true]); });
