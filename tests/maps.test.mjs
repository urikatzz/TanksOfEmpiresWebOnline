import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { DECK_HALF, LANE_HALF } from '../src/core/Bridges.js';
import { TICK } from '../src/core/config.js';
import { BRIDGE, generateMap, GROUND, ROCK, WATER, WATER_LEVEL } from '../src/core/MapGenerator.js';
import { World } from '../src/core/World.js';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], SIZES = [1, 2], each = (mapId, fn) => { for (const teamSize of SIZES) for (const seed of SEEDS) fn(generateMap({ seed, mapId, teamSize }), `${mapId}#${seed} ${teamSize}v${teamSize}`); };
const battle = (mapId, seed = 3) => new World({ seed, mapId, players: [{ name: 'A', color: 'blue' }, { name: 'B', color: 'red' }] });

test('islands: bridges join all of them, and nothing else does', () => {
  each('isles', (m, name) => {
    const S = m.size, reach = (walk) => { const from = m.bases[0], seen = new Uint8Array(S * S), todo = [(from.z | 0) * S + (from.x | 0)]; seen[todo[0]] = 1; while (todo.length) { const c = todo.pop(); for (const d of [1, -1, S, -S]) if (!seen[c + d] && walk(m.cell((c + d) % S, ((c + d) / S) | 0))) { seen[c + d] = 1; todo.push(c + d); } } return seen; };
    const over = reach((c) => c !== WATER && c !== ROCK), dry = reach((c) => c !== WATER && c !== ROCK && c !== BRIDGE);
    for (const b of m.bridges.list) for (const end of [b.a, b.b]) assert.ok(over[(end.z | 0) * S + (end.x | 0)], `${name} bridge out of reach`);
    for (const b of m.bases.slice(1)) { const i = (b.z | 0) * S + (b.x | 0); assert.ok(over[i], name); assert.ok(!dry[i], `${name} has a way around the bridges`); }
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
  each('isles', (m, name) => { for (const r of m.resources) assert.ok(!m.blocksBridge(r.cx, r.cz, r.size), `${name} ${r.kind} at ${r.cx},${r.cz}`); });
  const w = battle('isles'), b = w.map.bridges.list[0]; w.vision.explored[0].fill(1);
  assert.ok(w.commands.placementError('tower', 0, Math.round(b.a.x - b.dx * 2), Math.round(b.a.z - b.dz * 2)));
});

test('tanks cross from base to base over the bridges', () => {
  const w = battle('isles'), [a, b] = w.map.bases, p = w.nav.nearestFree(a.x + 5, a.z - 5), u = w.addUnit('scout', 0, p.x, p.z); let crossed = false;
  w.commands.move([u], b.x - 7, b.z + 7); while (w.time < 90 && Math.hypot(u.x - b.x, u.z - b.z) > 14 && u.alive) { w.step(); if (w.map.cell(u.x | 0, u.z | 0) === BRIDGE) crossed = true; }
  assert.ok(crossed); assert.ok(!u.alive || Math.hypot(u.x - b.x, u.z - b.z) <= 14, `stuck at ${u.x},${u.z}`);
});

test('the mountain fills the middle, and both ways around it are open', () => {
  each('peak', (m, name) => {
    const c = m.size / 2; assert.equal(m.cell(c, c), ROCK, name); assert.ok(m.heightAt(c, c) > 9, `${name} only ${m.heightAt(c, c)}`);
    // Close off one side at a time: the line from the peak to the edge of the map, across the way between the teams.
    const [a, b] = [m.bases[0], m.bases[m.bases.length / 2]], dx = -(b.z - a.z), dz = b.x - a.x, turned = m.bases.length === 4 ? [(dx - (b.x - a.x)) / 2, (dz - (b.z - a.z)) / 2] : [dx, dz], l = Math.hypot(...turned);
    for (const side of [1, -1]) {
      const nx = (turned[0] / l) * side, nz = (turned[1] / l) * side, S = m.size, seen = new Uint8Array(S * S), todo = [(a.z | 0) * S + (a.x | 0)]; seen[todo[0]] = 1;
      const shut = (x, z) => { const px = x + 0.5 - c, pz = z + 0.5 - c; return px * nx + pz * nz > 0 && Math.abs(px * nz - pz * nx) < 1.5; };
      while (todo.length) { const k = todo.pop(); for (const d of [1, -1, S, -S]) { const q = k + d, x = q % S, z = (q / S) | 0, t = m.cell(x, z); if (q < 0 || q >= S * S || seen[q] || (t !== GROUND && t !== 3) || shut(x, z)) continue; seen[q] = 1; todo.push(q); } }
      assert.ok(seen[(b.z | 0) * S + (b.x | 0)], `${name} closed on side ${-side}`);
    }
  });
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
