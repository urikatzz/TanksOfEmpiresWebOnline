import assert from 'node:assert/strict';
import { test } from 'node:test';
import { party } from './party.mjs';

/** Everybody still playing reached the same end of the same battle. */
const agree = (r, n) => {
  assert.equal(r.results.length, n, JSON.stringify([r.results, r.people.map((p) => p.ended)]));
  const [first] = r.results, upTo = Math.min(...r.results.map((x) => x.marks.length)); assert.ok(upTo >= 5, `only ${upTo} comparisons`);
  for (const x of r.results) { assert.equal(x.winner, first.winner); assert.deepEqual(x.marks.slice(0, upTo), first.marks.slice(0, upTo)); }
};

test('a guest who leaves is replaced by a bot at the same moment everywhere', () => {
  const r = party({ seed: 33, guests: 3, minutes: 9, events: { 200: ({ rooms, people }) => { rooms[2].close(); people[2].quit = true; } } });
  agree(r, 3); assert.equal(r.log.length, 3); assert.equal(new Set(r.log.map((l) => l.slice(3))).size, 1, r.log.join()); assert.ok(r.people[0].world.players[2].bot); assert.ok(r.people[0].world.players[2].stats.trained > 12);
});

test('a guest who freezes is dropped and the others play on', () => {
  const r = party({ seed: 34, guests: 2, minutes: 6, events: { 90: ({ people }) => { people[1].frozen = people[1].quit = true; } } });
  agree(r, 2); assert.equal(r.log.length, 2); assert.equal(r.closed[1], 'lost');
});

test('a guest whose game no longer matches is removed, not the whole battle', () => {
  const r = party({ seed: 35, guests: 2, minutes: 6, meddle: (i, m) => (i === 1 && m.k === 'turn' && m.t > 400 && Number.isInteger(m.s) ? { ...m, s: m.s ^ 1 } : m) });
  assert.equal(r.people[1].ended, 'dropped'); assert.equal(r.closed[1], 'desync'); agree(r, 2);
});

test('a guest sending rubbish turns is removed before anyone else sees them', () => {
  for (const bad of [(m) => ({ ...m, t: m.t + 7 }), (m) => ({ ...m, c: 'x' }), (m) => ({ ...m, c: Array(99).fill(['stop', []]) })]) { const r = party({ seed: 36, guests: 2, minutes: 2, meddle: (i, m) => (i === 2 && m.k === 'turn' && m.t === 300 ? bad(m) : m) }); assert.equal(r.closed[2], 'protocol'); agree(r, 2); }
});

test('when the host goes, the battle ends for the guests', () => { const r = party({ seed: 37, guests: 2, minutes: 3, events: { 30: ({ rooms, people }) => { rooms[0].close(); people[0].quit = true; } } }); assert.deepEqual(r.people.slice(1).map((p) => p.ended), ['hostgone', 'hostgone']); });
