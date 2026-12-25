import assert from 'node:assert/strict';
import test from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { checksum } from '../src/core/checksum.js';
import { MAPS, WATER_LEVEL } from '../src/core/MapGenerator.js';
import { RACES, TICK } from '../src/core/config.js';
import { World } from '../src/core/World.js';
import { Herd } from '../src/render/Herd.js';

const race = Object.keys(RACES)[0], battle = (mapId, seed = 11) => new World({ seed, mapId, players: [{ name: 'A', color: 'blue', race }, { name: 'B', color: 'red', race }] });
const herdOf = (world) => new Herd(world.map, (x, z) => world.nav.freeAt(x, z));
const machine = (x, z, heading, more = {}) => ({ x, z, heading, radius: 0.58, pace: 1, mover: { speed: 2.7 }, def: {}, ...more });
/** Drives a machine straight over a sheep and returns how many events of a kind there were. */
const driveOver = (more) => { const world = battle('valley'), herd = herdOf(world), s = herd.sheep[0]; let crushed = 0; herd.events.on('crushed', () => crushed++); herd.step(0.05, [machine(s.x, s.z, 0, more)]); return { crushed, herd, s }; };

test('every map has flocks near each base, all on dry open ground', () => {
  for (const id of Object.keys(MAPS)) for (const seed of [3, 11, 99]) {
    const world = battle(id, seed), herd = herdOf(world); assert.ok(herd.sheep.length > 40 && herd.sheep.length < 150, `${id}: ${herd.sheep.length}`);
    for (const s of herd.sheep) { assert.ok(world.nav.freeAt(s.x, s.z)); assert.ok(world.map.heightAt(s.x, s.z) > WATER_LEVEL); }
    for (const b of world.map.bases) assert.ok(herd.flocks.some((f) => Math.hypot(f.x - b.x, f.z - b.z) < 17), `${id}/${seed}: no sheep near a base`);
  }
});

test('a moving vehicle crushes a sheep, one that flies or stands still does not', () => {
  const hit = driveOver({}); assert.ok(hit.crushed >= 1); // a neighbour may be under the other track assert.ok(hit.s.dead && hit.herd.dead.includes(hit.s) && !hit.herd.sheep.includes(hit.s));
  assert.equal(driveOver({ def: { fly: true } }).crushed, 0); assert.equal(driveOver({ mover: { speed: 0 } }).crushed, 0);
});

test('sheep run from a vehicle that comes close, but not all of them get away', () => {
  let ran = 0, crushed = 0, all = 0;
  for (let seed = 1; seed < 25; seed++) {
    const world = battle('valley', seed), herd = herdOf(world), f = herd.flocks[0], tank = machine(f.x, f.z - 6, 0), own = herd.sheep.filter((s) => s.flock === f); all += own.length; herd.events.on('crushed', () => crushed++); const scared = new Set();
    for (let t = 0; t < 5; t += TICK) { tank.z += 2.7 * TICK; herd.update(TICK, [tank]); for (const s of own) if (s.mood === 'run') scared.add(s); } ran += scared.size;
  }
  assert.ok(ran > all * 0.4, `${ran} of ${all} ran`); assert.ok(crushed > all * 0.05 && crushed < all * 0.7, `${crushed} of ${all} crushed`);
});

test('sheep stay off water, rocks, trees and buildings, and blasts kill only those close by', () => {
  const world = battle('frost'), herd = herdOf(world);
  for (let i = 0; i < 1200; i++) { if (i % 60 === 0) for (const f of herd.flocks) herd.bang(f.x, f.z, 0, 6); herd.update(0.1, []); }
  for (const s of herd.sheep) assert.ok(herd.open(s.x, s.z));
  const s = herd.sheep[0], before = herd.sheep.length; herd.bang(s.x, s.z, 0.3, 4); assert.ok(s.dead); assert.ok(herd.dead.length < before / 3);
});

test('a flock that is gone comes back, but only where nobody looks', () => {
  const herd = herdOf(battle('valley')), f = herd.flocks[0], own = () => herd.sheep.filter((s) => s.flock === f); for (const s of own()) herd.kill(s); herd.step(0.05, []); assert.equal(own().length, 0);
  for (let t = 0; t < 120; t++) herd.update(1, [], () => false); assert.equal(own().length, 0);
  for (let t = 0; t < 30; t++) herd.update(1, [], (x) => x < 50); assert.ok(own().length > 0); assert.ok(f.x < 50);
});

test('sheep never change the battle', () => {
  const run = (withSheep) => { const world = battle('mesa'), bots = [new Bot(world, 0, 'hard'), new Bot(world, 1, 'hard')], herd = withSheep ? herdOf(world) : null; while (world.time < 150) { world.step(); for (const b of bots) b.update(TICK); herd?.update(TICK, world.units); } return checksum(world); };
  assert.equal(run(true), run(false));
});
