import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS, WATER_LEVEL } from '../src/core/MapGenerator.js';
import { RACES } from '../src/core/config.js';
import { Rng } from '../src/core/math.js';
import { World } from '../src/core/World.js';
import { checksum } from '../src/core/checksum.js';
import { Crows } from '../src/render/wildlife/Crows.js';
import { FAUNA } from '../src/render/wildlife/fauna.js';
import { Geese } from '../src/render/wildlife/Geese.js';
import { Grazers } from '../src/render/wildlife/Grazers.js';
import { Vultures } from '../src/render/wildlife/Vultures.js';

const race = Object.keys(RACES)[0], battle = (mapId, seed = 11) => new World({ seed, mapId, players: [{ name: 'A', color: 'blue', race }, { name: 'B', color: 'red', race }] });
const ground = (world) => ({ size: world.map.size, bases: world.map.bases, open: (x, z) => world.herd.open(x, z), wooded: () => true });
const kindOf = (world) => FAUNA[world.map.def.biome].grazers, nobody = () => {}, among = (...units) => (x, z, r, fn) => units.filter((u) => Math.hypot(u.x - x, u.z - z) < r + 3).forEach(fn);
const machine = (x, z, speed = 2.7) => ({ x, z, radius: 0.58, mover: { speed }, def: {} });
const sky = (world, more = {}) => ({ size: world.map.size, bases: world.map.bases, height: (x, z) => world.map.heightAt(x, z), high: () => 7, focus: () => world.map.bases[0], near: nobody, visible: () => true, trees: world.nodes.filter((n) => n.type === 'tree').map((node) => ({ node, x: node.x, y: 2, z: node.z })), ...more });
const run = (animals, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { animals.update(1 / 30); each(t); } };

/** Battlefields where animals live: not the city. */
const WILD = Object.keys(MAPS).filter((id) => MAPS[id].sheep !== false);

test('every map has herds on dry open ground, one of them near each base', () => {
  for (const id of WILD) for (const seed of [3, 11, 99]) {
    const world = battle(id, seed), g = new Grazers(ground(world), kindOf(world), new Rng(seed), nobody); assert.ok(g.all.length > 15 && g.all.length < 80, `${id}/${seed}: ${g.all.length}`);
    for (const m of g.all) { assert.ok(world.nav.freeAt(m.x, m.z)); assert.ok(world.map.heightAt(m.x, m.z) > WATER_LEVEL); }
    world.map.bases.forEach((b, p) => assert.ok(g.all.some((m) => world.vision.isVisible(p, m.x, m.z)), `${id}/${seed}: no herd in sight of a base`));
  }
});

test('a herd left alone grazes near its place and never walks into water, rock or trees', () => {
  const world = battle('frost'), g = new Grazers(ground(world), kindOf(world), new Rng(5), nobody);
  run(g, 120, () => { for (const m of g.all) assert.ok(world.herd.open(m.x, m.z)); });
  for (const h of g.herds) for (const m of h.members) assert.ok(Math.hypot(m.x - h.x, m.z - h.z) < 8);
});

test('the whole herd runs from a machine and gets away, without leaving open ground', () => {
  let escaped = 0, all = 0;
  for (const id of WILD) for (let seed = 1; seed < 6; seed++) {
    const world = battle(id, seed), tank = machine(0, 0), g = new Grazers(ground(world), kindOf(world), new Rng(seed), among(tank)), h = g.herds[0], ran = new Set(); tank.x = h.x - 8; tank.z = h.z;
    run(g, 6, () => { const m = h.members[0], d = Math.hypot(m.x - tank.x, m.z - tank.z) || 1; tank.x += ((m.x - tank.x) / d) * 2.7 / 30; tank.z += ((m.z - tank.z) / d) * 2.7 / 30; for (const q of h.members) { if (q.mood === 'run') ran.add(q); assert.ok(world.herd.open(q.x, q.z)); } });
    assert.equal(ran.size, h.members.length, `${id}/${seed}`); for (const m of h.members) { all++; if (Math.hypot(m.x - tank.x, m.z - tank.z) > 1.2) escaped++; }
  }
  assert.ok(escaped > all * 0.95, `${escaped} of ${all}`);
});

test('a parked machine does not chase a herd around', () => {
  const world = battle('mesa'), tank = machine(0, 0, 0), g = new Grazers(ground(world), kindOf(world), new Rng(2), among(tank)), h = g.herds[0]; tank.x = h.x + 5; tank.z = h.z;
  run(g, 5, () => assert.ok(h.members.every((m) => m.mood !== 'run')));
});

test('crows leave their trees when something comes near, and all settle on standing trees again', () => {
  const world = battle('valley'), c = new Crows(sky(world), new Rng(4)), f = c.flocks[0]; assert.ok(c.birds.length > 20 && c.birds.every((b) => b.down && b.perch.node.alive));
  c.startle(f.x, f.z, 3); run(c, 2); assert.ok(f.birds.every((b) => !b.down), 'some stayed'); let back = null;
  run(c, 40, (t) => { if (back === null && f.birds.every((b) => b.down)) back = t; }); assert.ok(back !== null, 'some never landed');
  const felled = f.birds[0].perch.node; felled.alive = false; run(c, 60); for (const b of f.birds) assert.ok(!b.down || b.perch.node !== felled);
});

test('crows whose tree falls out of sight are not seen taking off', () => {
  const world = battle('valley'), c = new Crows(sky(world, { visible: () => false }), new Rng(4)), f = c.flocks[0]; f.birds[0].perch.node.alive = false; run(c, 1); assert.equal(f.state, 'roost'); assert.ok(f.birds.every((b) => b.down && b.perch.node.alive));
});

test('vultures gather above a wreck and stay above the ground', () => {
  const world = battle('mesa'), v = new Vultures(sky(world), new Rng(3)), g = v.groups[0], x = g.x + 12, z = g.z; v.carrion(x, z);
  run(v, 14, () => { for (const b of v.birds) assert.ok(b.y > world.map.heightAt(b.x, b.z) + 0.8); }); assert.ok(v.groups.some((q) => q.feast && q.birds.every((b) => Math.hypot(b.x - x, b.z - z) < 8)));
});

test('geese cross the map in turns, near what the player looks at', () => {
  const world = battle('frost'), base = world.map.bases[0];
  for (let seed = 1; seed < 9; seed++) { const g = new Geese(sky(world), new Rng(seed)); let near = Infinity, came = 0, was = 0; run(g, 200, () => { if (g.birds.length && !was) came++; was = g.birds.length; for (const b of g.birds) near = Math.min(near, Math.hypot(b.x - base.x, b.z - base.z)); }); assert.ok(near < 11, `seed ${seed}: ${near}`); assert.ok(came >= 1 && came <= 4, `seed ${seed}: ${came}`); }
});

test('wild animals leave no trace in the battle', () => {
  const play = (wild) => { const world = battle('mesa', 21), g = wild && new Grazers(ground(world), kindOf(world), new Rng(1), (x, z, r, fn) => world.movement.hash.query(x, z, r, fn)), v = wild && new Vultures(sky(world), new Rng(1)); for (let i = 0; i < 1200; i++) { world.step(); if (wild) { g.update(0.05); v.update(0.05); if (i % 200 === 0) g.startle(50, 50, 60); } } return checksum(world); };
  assert.deepEqual(play(true), play(false));
});
