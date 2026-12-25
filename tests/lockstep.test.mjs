import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duel } from './duel.mjs';

for (const [mapId, seed, levels, races] of [['valley', 11, ['hard', 'normal']], ['frost', 5, ['normal', 'hard']], ['mesa', 7, ['hard', 'hard'], ['reapers', 'legion']], ['valley', 8, ['hard', 'normal'], ['reapers', 'reapers']]]) {
  test(`two copies of a full battle stay identical over a laggy line (${mapId}${races ? `, ${races.join(' against ')}` : ''})`, () => {
    const r = duel({ seed, mapId, levels, races, minutes: 14 });
    assert.deepEqual(r.faults, []);
    assert.equal(r.winners[0], r.winners[1]);
    if (r.winners[0] === null) assert.ok(Math.abs(r.times[0] - r.times[1]) < 1); else assert.equal(r.sums[0], r.sums[1]);
    const [w] = r.sides.map((s) => s.world);
    assert.ok(w.players.every((p) => p.stats.trained > 20), 'both sides really played'); assert.ok(r.waits > 0, 'the line was slow enough to matter');
  });
}

test('a tampered order stream is caught, not played on', () => {
  // Side 1 tells the other computer something different from what it does itself.
  const r = duel({ seed: 3, mapId: 'valley', minutes: 5, meddle: (me, t) => (me === 1 && t.c.length && t.t > 100 ? { ...t, c: [] } : null) });
  assert.ok(r.faults.length > 0); assert.match(r.faults[0], /desync/);
});
