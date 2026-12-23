import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateMap, MAPS } from '../src/core/MapGenerator.js';
import { World } from '../src/core/World.js';
import { encode, execute } from '../src/net/wire.js';

const four = (o = {}) => new World({ seed: 4, mapId: 'valley', players: [0, 0, 1, 1].map((team, i) => ({ name: `P${i}`, team })), ...o });
const run = (w, s) => { const end = w.time + s; while (w.time < end && w.victory.winner === null) w.step(); };
const hq = (w, p) => w.buildings.find((b) => b.owner === p && b.type === 'hq');

test('2v2 maps are mirrored, connected and give all four bases the same start', () => {
  for (const mapId of Object.keys(MAPS)) for (let seed = 1; seed <= 6; seed++) {
    const m = generateMap({ seed, mapId, teamSize: 2 }), L = m.cells.length; assert.equal(m.bases.length, 4);
    for (let i = 0; i < L; i++) if (m.cells[i] !== m.cells[L - 1 - i]) assert.fail(`${mapId}#${seed} not mirrored`);
    for (const [i, b] of m.bases.entries()) { const near = (kind) => m.resources.filter((r) => r.kind === kind && Math.hypot(r.cx + r.size / 2 - b.x, r.cz + r.size / 2 - b.z) < 21).length; assert.ok(near('ore') >= 8 && near('vent') >= 2 && near('tree') >= 40, `${mapId}#${seed} base ${i}: ${near('ore')} ore ${near('vent')} oil ${near('tree')} trees`); }
    const w = four({ seed, mapId }), r = m.bases.map((b, i) => w.nav.regionAt(w.units.find((u) => u.owner === i).x, w.units.find((u) => u.owner === i).z)); assert.ok(r.every((x) => x === r[0]), `${mapId}#${seed} connected ${r}`);
  }
});

test('teammates share sight and never shoot each other', () => {
  const w = four(), c = w.map.bases[0], at = (x, z) => w.nav.nearestFree(x, z); assert.ok(w.vision.canSee(0, hq(w, 1))); assert.ok(!w.vision.canSee(0, hq(w, 2))); assert.deepEqual(hq(w, 0).seenBy, [true, true, false, false]);
  const tanks = [0, 1].map((p) => { const s = at(c.x + 8 + p * 2, c.z - 8); return w.addUnit('battle', p, s.x, s.z); }); run(w, 10); assert.ok(tanks.every((t) => t.hp === t.maxHp && !t.weapon.targetId));
  assert.equal(execute(w, w.players[0], encode('attack', [[tanks[0]], tanks[1], false])), null);
});

test('a team fights on until its last headquarters falls', () => { const w = four(); w.destroy(hq(w, 0), null); run(w, 2); assert.equal(w.victory.winner, null); w.destroy(hq(w, 1), null); run(w, 2); assert.equal(w.victory.winner, 1); });

test('surrender needs every person on the team, but not the bots', () => {
  const w = four(); execute(w, w.players[2], ['surrender']); assert.equal(w.victory.winner, null); execute(w, w.players[3], ['surrender']); assert.equal(w.victory.winner, 0);
  const v = four(); v.players[3].bot = true; execute(v, v.players[2], ['surrender']); assert.equal(v.victory.winner, 0);
});

test('allies can repair each other but not command each other', () => {
  const w = four(), d = w.units.filter((u) => u.owner === 0 && u.def.worker), b = hq(w, 1); b.hp -= 500;
  assert.ok(execute(w, w.players[0], encode('service', [d, b, false]))?.ok); assert.equal(execute(w, w.players[0], encode('scrap', [b])), null); assert.equal(execute(w, w.players[0], encode('train', [b, 'dozer'])), null);
});
