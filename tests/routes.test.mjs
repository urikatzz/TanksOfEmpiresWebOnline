import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Routes } from '../src/app/Routes.js';
import { checksum } from '../src/core/checksum.js';
import { World } from '../src/core/World.js';

const fresh = () => new World({ seed: 3, mapId: 'valley', players: [{ name: 'A', color: 'blue' }, { name: 'B', color: 'red' }] });
/** One of our units beside our HQ, and open spots around it that it can drive to. */
function setup(type = 'scout') {
  const world = fresh(), hq = world.buildings.find((b) => b.owner === 0 && b.type === 'hq'), at = (a, r) => world.nav.nearestFree(hq.x + Math.cos(a) * r, hq.z + Math.sin(a) * r), home = at(0.8, 7);
  return { world, hq, at, unit: world.addUnit(type, 0, home.x, home.z), routes: new Routes(world) };
}
/** Enough frames for every leg to get its search. */
const settled = (routes, units) => { let legs; for (let i = 0; i < 60; i++) legs = routes.of(units); return legs; };
const near = (p, q, d = 0.01) => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) <= d, `${p.x},${p.z} is not at ${q.x},${q.z}`);
const driveable = (world, points) => { for (let i = 1; i < points.length; i++) assert.ok(world.nav.clear(points[i - 1].x, points[i - 1].z, points[i].x, points[i].z, 0.3), `leg ${i} is blocked`); };

test('a route runs through every queued order, each leg starting where the last one ends', () => {
  const { world, at, unit, routes } = setup(), [a, b, c] = [at(1.6, 9), at(2.6, 10), at(4, 11)];
  world.commands.move([unit], a.x, a.z); world.commands.move([unit], b.x, b.z, true); world.commands.attackMove([unit], c.x, c.z, true); world.step();
  const legs = settled(routes, [unit]);
  assert.deepEqual(legs.map((l) => l.order.name), ['move', 'move', 'attackMove']);
  near(legs[0].points[0], unit); [a, b, c].forEach((p, i) => { near(legs[i].stop, p); near(legs[i].points.at(-1), p); });
  near(legs[1].points[0], a); near(legs[2].points[0], b); for (const l of legs) driveable(world, l.points);
});

test('the leg being driven is the real path, and it goes away as orders are carried out', () => {
  const { world, at, unit, routes } = setup(), a = at(1.6, 9), b = at(2.6, 10);
  world.commands.move([unit], a.x, a.z); world.commands.move([unit], b.x, b.z, true); world.step();
  assert.deepEqual(routes.of([unit])[0].points.slice(1), unit.mover.path.slice(unit.mover.i));
  while (unit.queue.length) world.step(); world.step(); assert.equal(routes.of([unit]).length, 1);
  while (!unit.idle) world.step(); assert.deepEqual(routes.of([unit]), []);
});

test('Dozers show the way to a site and on to the next job', () => {
  const { world, hq, unit, routes } = setup('dozer'), node = world.economy.nearestNode('tree', hq.x, hq.z, 40, unit) ?? world.nodes.find((n) => n.def.workers); hq.hp -= 500;
  world.commands.service([unit], hq); world.commands.gather([unit], node, true); world.step();
  const legs = settled(routes, [unit]); assert.deepEqual(legs.map((l) => l.order.name), ['service', 'gather']); near(legs[0].stop, hq); near(legs[1].stop, node);
});

test('patrols show both ends, and units standing fast show nothing', () => {
  const { world, at, unit, routes } = setup(), a = at(1.6, 9), home = { x: unit.x, z: unit.z };
  world.commands.patrol([unit], a.x, a.z); world.step(); const legs = settled(routes, [unit]); assert.equal(legs.length, 2); near(legs[0].stop, a); near(legs[1].stop, home);
  world.commands.hold([unit]); world.step(); assert.deepEqual(routes.of([unit]), []);
});

test('a target that is out of sight is not given away', () => {
  const { world, at, unit, routes } = setup(), p = at(0.8, 9), foe = world.addUnit('scout', 1, p.x, p.z); world.step(); world.commands.attack([unit], foe);
  assert.equal(routes.of([unit]).length, 1); const base = world.map.bases[1]; foe.x = base.x; foe.z = base.z; assert.deepEqual(routes.of([unit]), []);
});

test('flying tanks head straight for every stop', () => {
  const { world, at, unit, routes } = setup('hornet'), a = at(1.6, 9), b = at(4, 20); world.commands.move([unit], a.x, a.z); world.commands.move([unit], b.x, b.z, true);
  for (const l of routes.of([unit])) assert.equal(l.points.length, 2);
});

test('looking at routes does not change the battle', () => {
  const play = (look) => {
    const { world, at, routes } = setup(), units = Array.from({ length: 12 }, (_, i) => { const p = at(i / 2, 8); return world.addUnit('battle', 0, p.x, p.z); }), foe = world.map.bases[1];
    for (const [a, r] of [[1, 12], [3, 14]]) { const p = at(a, r); world.commands.move(units, p.x, p.z, true); } world.commands.attackMove(units, foe.x, foe.z, true);
    const sums = []; for (let i = 0; i < 1600; i++) { world.step(); if (look) routes.of(units.filter((u) => u.alive)); if (i % 100 === 0) sums.push(checksum(world)); } return sums;
  };
  assert.deepEqual(play(true), play(false));
});
