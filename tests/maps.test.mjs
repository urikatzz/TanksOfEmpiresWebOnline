import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { DECK_HALF, LANE_HALF } from '../src/core/Bridges.js';
import { TICK } from '../src/core/config.js';
import { BRIDGE, generateMap, ROCK, WATER, WATER_LEVEL } from '../src/core/MapGenerator.js';
import { World } from '../src/core/World.js';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], SIZES = [1, 2], made = new Map(), make = (mapId, seed, teamSize) => { const name = `${mapId}#${seed} ${teamSize}v${teamSize}`; if (!made.has(name)) made.set(name, generateMap({ seed, mapId, teamSize })); return [made.get(name), name]; }, each = (mapId, fn) => { for (const teamSize of SIZES) for (const seed of SEEDS) fn(...make(mapId, seed, teamSize)); };
const battle = (mapId, seed = 3) => new World({ seed, mapId, players: [{ name: 'A', color: 'blue' }, { name: 'B', color: 'red' }] });

/** Higher than any open ground that is not on the mountain. */
const HILL = 3.2, at = (m, p) => (p.z | 0) * m.size + (p.x | 0);
/** Tiles that can be driven to from a place, as 1, as long as they also `fit`. */
function reach(m, from, fit) {
  const S = m.size, seen = new Uint8Array(S * S), todo = [at(m, from)]; seen[todo[0]] = 1;
  while (todo.length) { const k = todo.pop(), cx = k % S, cz = (k / S) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = cx + a, z = cz + b, q = z * S + x; if (m.cell(x, z) === ROCK || m.cell(x, z) === WATER || seen[q] || !fit(x, z)) continue; seen[q] = 1; todo.push(q); } }
  return seen;
}

test('islands: bridges join all of them, and nothing else does', () => {
  each('isles', (m, name) => {
    const over = reach(m, m.bases[0], () => true), dry = reach(m, m.bases[0], (x, z) => m.cell(x, z) !== BRIDGE);
    for (const b of m.bridges.list) for (const end of [b.a, b.b]) assert.ok(over[at(m, end)], `${name} bridge out of reach`);
    for (const b of m.bases.slice(1)) { assert.ok(over[at(m, b)], name); assert.ok(!dry[at(m, b)], `${name} has a way around the bridges`); }
  });
});

test('a tank on a bridge always stands on the deck, above the water', () => {
  each('isles', (m, name) => {
    let tiles = 0;
    for (let z = 0; z < m.size; z++) for (let x = 0; x < m.size; x++) { if (m.cell(x, z) !== BRIDGE) continue; tiles++; for (const [a, b] of [[0.01, 0.01], [0.99, 0.01], [0.01, 0.99], [0.99, 0.99], [0.5, 0.5]]) assert.ok(m.heightAt(x + a, z + b) > WATER_LEVEL + 0.15, `${name} sinks at ${x},${z}: ${m.heightAt(x + a, z + b)}`); }
    assert.ok(tiles > 100 && m.bridges.list.length >= 14); assert.ok(LANE_HALF + Math.SQRT1_2 < DECK_HALF);
    for (const b of m.bridges.list) { const mid = b.length / 2; assert.ok(b.deck(mid) > b.deck(0) + 0.3); assert.ok(m.groundAt(b.a.x + b.dx * mid, b.a.z + b.dz * mid) < WATER_LEVEL, `${name} bridge over dry land`); }
  });
});

test('nothing stands in front of a bridge and nobody can build there', () => {
  each('isles', (m, name) => { for (const r of m.resources) assert.ok(!m.blocksWay(r.cx, r.cz, r.size), `${name} ${r.kind} at ${r.cx},${r.cz}`); });
  const w = battle('isles'), b = w.map.bridges.list[0]; w.vision.explored[0].fill(1);
  assert.ok(w.commands.placementError('tower', 0, Math.round(b.a.x - b.dx * 2), Math.round(b.a.z - b.dz * 2)));
});

test('tanks cross from base to base over the bridges', () => {
  const w = battle('isles'), [a, b] = w.map.bases, p = w.nav.nearestFree(a.x + 5, a.z - 5), u = w.addUnit('scout', 0, p.x, p.z); let crossed = false;
  w.commands.move([u], b.x - 7, b.z + 7); while (w.time < 90 && Math.hypot(u.x - b.x, u.z - b.z) > 14 && u.alive) { w.step(); if (w.map.cell(u.x | 0, u.z | 0) === BRIDGE) crossed = true; }
  assert.ok(crossed); assert.ok(!u.alive || Math.hypot(u.x - b.x, u.z - b.z) <= 14, `stuck at ${u.x},${u.z}`);
});

test('the mountain is huge, its peak is out of reach, and both ways around it are open', () => {
  each('peak', (m, name) => {
    const c = m.size / 2; assert.equal(m.cell(c, c), ROCK, name); assert.ok(m.heightAt(c, c) > 17, `${name} only ${m.heightAt(c, c)}`);
    let high = 0; for (let z = 0; z < m.size; z++) for (let x = 0; x < m.size; x++) if (m.heightAt(x + 0.5, z + 0.5) > HILL) high++; assert.ok(high > 0.2 * m.size ** 2, `${name} covers ${high} tiles`);
    // Stay off the mountain and close one side at a time, with a line from the peak to the edge of the map.
    const [a, b] = [m.bases[0], m.bases[m.bases.length / 2]], dx = -(b.z - a.z), dz = b.x - a.x, turned = m.bases.length === 4 ? [(dx - (b.x - a.x)) / 2, (dz - (b.z - a.z)) / 2] : [dx, dz], l = Math.hypot(...turned);
    for (const side of [1, -1]) {
      const nx = (turned[0] / l) * side, nz = (turned[1] / l) * side, shut = (x, z) => { const px = x + 0.5 - c, pz = z + 0.5 - c; return px * nx + pz * nz > 0 && Math.abs(px * nz - pz * nx) < 1.5; };
      assert.ok(reach(m, a, (x, z) => m.heightAt(x + 0.5, z + 0.5) < HILL && !shut(x, z))[at(m, b)], `${name} closed on side ${-side}`);
    }
  });
});

test('most of everything lies on the mountain, and every base has enough to start with', () => {
  each('peak', (m, name) => {
    for (const [kind, least] of [['ore', 0.75], ['vent', 0.55], ['tree', 0.75]]) { const all = m.resources.filter((r) => r.kind === kind), up = all.filter((r) => m.heightAt(r.cx + 0.5, r.cz + 0.5) > HILL); assert.ok(up.length >= least * all.length, `${name} only ${up.length} of ${all.length} ${kind}`); }
    for (const b of m.bases) { const near = (kind) => m.resources.filter((r) => r.kind === kind && Math.hypot(r.cx + r.size / 2 - b.x, r.cz + r.size / 2 - b.z) < 21).length; assert.ok(near('ore') >= 8 && near('vent') >= 2 && near('tree') >= 40, name); }
  });
});

test('ramps are the only way up, and lead to every deposit', () => {
  each('peak', (m, name) => {
    const up = reach(m, m.bases[0], () => true), ground = reach(m, m.bases[0], (x, z) => !m.lanes[z * m.size + x]), high = (i) => m.heightAt((i % m.size) + 0.5, ((i / m.size) | 0) + 0.5) > HILL;
    let over = 0; for (let i = 0; i < up.length; i++) { if (up[i] && high(i)) over++; assert.ok(!ground[i] || !high(i), `${name} can be climbed without a ramp at ${i % m.size},${(i / m.size) | 0}`); } assert.ok(over > 1500, name);
    for (const r of m.resources) assert.ok(up[at(m, { x: r.cx, z: r.cz })], `${name} ${r.kind} out of reach`);
  });
});

test('a tank drives from its base up to the highest ledge', () => {
  for (const seed of [3, 4]) { const w = battle('peak', seed), a = w.map.bases[0], p = w.nav.nearestFree(a.x + 5, a.z), u = w.addUnit('scout', 0, p.x, p.z), goal = w.nodes.filter((n) => n.type === 'vent').sort((m, n) => w.map.heightAt(n.x, n.z) - w.map.heightAt(m.x, m.z))[0];
    w.commands.move([u], goal.x, goal.z); while (w.time < 90 && !u.idle) w.step(); assert.ok(w.map.heightAt(u.x, u.z) > 9, `seed ${seed}: stopped at height ${w.map.heightAt(u.x, u.z).toFixed(1)}`); }
});

test('bots go up the mountain for what is there', () => {
  const w = battle('peak', 5), bots = [new Bot(w, 0, 'hard'), new Bot(w, 1, 'hard')]; let posts = 0;
  while (w.time < 720 && w.victory.winner === null) { w.step(); for (const b of bots) b.update(TICK); posts = Math.max(posts, w.buildings.filter((b) => w.map.heightAt(b.x, b.z) > HILL).length); }
  assert.ok(posts >= 2, `${posts} buildings on the mountain`);
});

test('bases lie all around the mountain in 2 against 2', () => {
  const m = generateMap({ seed: 1, mapId: 'peak', teamSize: 2 }), c = m.size / 2, turns = m.bases.map((b) => Math.atan2(b.x - c, b.z - c)).sort((a, b) => a - b);
  turns.forEach((t, i) => { const gap = (turns[(i + 1) % 4] - t + Math.PI * 2) % (Math.PI * 2); assert.ok(Math.abs(gap - Math.PI / 2) < 0.05); });
});

test('bots fight each other across the islands', () => {
  const w = battle('isles', 5), bots = [new Bot(w, 0, 'hard'), new Bot(w, 1, 'hard')]; let crossings = 0;
  while (w.time < 600 && w.victory.winner === null) { w.step(); for (const b of bots) b.update(TICK); if (Math.round(w.time / TICK) % 20 === 0) crossings += w.units.filter((u) => u.weapon && !u.def.fly && w.map.cell(u.x | 0, u.z | 0) === BRIDGE).length; }
  assert.ok(crossings > 20, `${crossings} tanks on bridges`); assert.ok(w.players.some((p) => p.stats.killed > 3));
});
