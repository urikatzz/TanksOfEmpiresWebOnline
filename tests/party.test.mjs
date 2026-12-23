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

test('four people, four copies: a full 2v2 stays identical over laggy lines', () => { const r = party({ seed: 31, guests: 3, map: 'mesa', minutes: 11, lag: [1, 6] }); agree(r, 4); played(r); assert.ok(r.waits > 0, 'the lines were slow enough to matter'); });
