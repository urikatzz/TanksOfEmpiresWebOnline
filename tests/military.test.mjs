import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionsFor } from '../src/app/Actions.js';
import { Selection, trainsArmy } from '../src/app/Selection.js';
import { World } from '../src/core/World.js';

/** A player in the last age, with these finished buildings selected together. */
function base(race, ...types) {
  const world = new World({ seed: 3, mapId: 'valley', players: [{ name: 'A', color: 'blue', race }, { name: 'B', color: 'red' }] }), hq = world.buildings.find((b) => b.owner === 0 && b.type === 'hq');
  const raise = (type) => { for (let r = 7; r < 30; r++) for (let a = 0; a < 6.28; a += 0.2) { const cx = Math.round(hq.x + Math.cos(a) * r), cz = Math.round(hq.z + Math.sin(a) * r); if (!world.commands.placementError(type, 0, cx, cz)) return world.addBuilding(type, 0, cx, cz, true); } throw new Error(`no room for ${type}`); };
  const p = world.players[0], buildings = types.map(raise), selection = new Selection(world, 0); p.age = 4; p.res = { timber: 9999, steel: 9999, oil: 9999 }; selection.set(buildings);
  const game = { world, me: 0, selection, commands: world.commands };
  return { world, hq, buildings, selection, press: (id, ev) => actionsFor(game).find((a) => a.id === id).run(ev), ids: () => actionsFor(game).map((a) => a.id) };
}

test('only finished buildings that make fighting units count as military', () => {
  const { hq, buildings: [factory, armory, tower] } = base('legion', 'factory', 'armory', 'tower');
  assert.ok(trainsArmy(factory)); for (const b of [hq, armory, tower]) assert.ok(!trainsArmy(b));
  factory.complete = false; assert.ok(!trainsArmy(factory));
});

test('military buildings selected together offer every fighting unit of the race', () => {
  const legion = base('legion', 'factory', 'factory', 'heavyworks', 'airfield', 'lab').ids(), reapers = base('reapers', 'factory', 'heavyworks', 'lab').ids();
  assert.deepEqual(legion, [...['scout', 'battle', 'flame', 'hunter', 'flaktank', 'heavy', 'artillery', 'hornet', 'skybreaker', 'tesla', 'titan'].map((t) => `train:${t}`), 'rally']);
  assert.deepEqual(reapers, [...['dirtbike', 'sidecar', 'torch', 'trike', 'flakbike', 'quad', 'warrig'].map((t) => `train:${t}`), 'rally']);
});

test('an order goes to a building that can train it, spread over the shortest queues', () => {
  const { buildings: [f1, f2, works], press } = base('legion', 'factory', 'factory', 'heavyworks');
  assert.ok(press('train:battle', { shiftKey: true }).ok); assert.ok(press('train:heavy').ok);
  assert.deepEqual([f1, f2].map((b) => b.queue.length).sort(), [2, 3]); assert.deepEqual(works.queue.map((j) => j.id), ['heavy']);
});

test('one kind of military building, or towers in a group, keep their usual buttons', () => {
  assert.ok(base('legion', 'factory', 'factory').ids().includes('scrap'));
  assert.ok(base('legion', 'tower', 'flak').ids().includes('aim'));
});

test('orders of several selected buildings are listed together and can be cancelled one by one', () => {
  const { world, buildings: [factory, works], selection, press } = base('legion', 'factory', 'heavyworks'), p = world.players[0];
  assert.deepEqual(selection.jobs, []);
  press('train:battle'); press('train:battle'); const before = { ...p.res }; press('train:heavy');
  assert.deepEqual(selection.jobs.map(({ building, job, index }) => [building.id, job.id, index]), [[factory.id, 'battle', 0], [works.id, 'heavy', 0], [factory.id, 'battle', 1]]);
  const { building, index } = selection.jobs[1]; assert.ok(world.commands.cancel(building, index).ok);
  assert.deepEqual(p.res, before); assert.deepEqual(selection.jobs.map((j) => j.job.id), ['battle', 'battle']);
});
