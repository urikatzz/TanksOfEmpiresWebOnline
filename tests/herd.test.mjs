import assert from 'node:assert/strict';
import test from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { checksum } from '../src/core/checksum.js';
import { MAPS, WATER_LEVEL } from '../src/core/MapGenerator.js';
import { RACES, SHEEP, TICK } from '../src/core/config.js';
import { encode, execute } from '../src/net/wire.js';
import { World } from '../src/core/World.js';
import { Herd } from '../src/core/Herd.js';

const race = Object.keys(RACES)[0], battle = (mapId, seed = 11) => new World({ seed, mapId, players: [{ name: 'A', color: 'blue', race }, { name: 'B', color: 'red', race }] });
const herdOf = (world) => new Herd(world.map, (x, z) => world.nav.freeAt(x, z));
/** Hands the herd a fixed list of machines, the way the battle hands it those nearby. */
const among = (...units) => (x, z, fn) => units.filter((u) => !u.def.fly).forEach(fn);
const machine = (x, z, heading, more = {}) => ({ x, z, heading, radius: 0.58, pace: 1, mover: { speed: 2.7 }, def: {}, ...more });
/** Drives a machine straight over a sheep and returns how many events of a kind there were. */
const driveOver = (more) => { const world = battle('valley'), herd = herdOf(world), s = herd.sheep[0]; let crushed = 0; herd.events.on('crushed', () => crushed++); herd.update(0.05, among(machine(s.x, s.z, 0, more))); return { crushed, herd, s }; };

/** Battlefields where animals live: not the city. */
const WILD = Object.keys(MAPS).filter((id) => MAPS[id].sheep !== false);

test('every map has flocks near each base, all on dry open ground', () => {
  for (const id of WILD) for (const seed of [3, 11, 99]) {
    const world = battle(id, seed), herd = herdOf(world), land = (world.map.size / 112) ** 2; assert.ok(herd.sheep.length > 150 * land && herd.sheep.length < 330 * land, `${id}: ${herd.sheep.length}`);
    for (const s of herd.sheep) { assert.ok(world.nav.freeAt(s.x, s.z)); assert.ok(world.map.heightAt(s.x, s.z) > WATER_LEVEL); }
    for (const b of world.map.bases) assert.ok(herd.flocks.some((f) => Math.hypot(f.x - b.x, f.z - b.z) < 17), `${id}/${seed}: no sheep near a base`);
  }
});

test('a moving vehicle crushes a sheep, one that flies or stands still does not', () => {
  const hit = driveOver({}); assert.ok(hit.crushed >= 1); // a neighbour may be under the other track assert.ok(!hit.s.alive && hit.herd.dead.includes(hit.s) && !hit.herd.sheep.includes(hit.s));
  assert.equal(driveOver({ def: { fly: true } }).crushed, 0); assert.equal(driveOver({ mover: { speed: 0 } }).crushed, 0);
});

test('sheep run from a vehicle that comes close, but not all of them get away', () => {
  let ran = 0, crushed = 0, all = 0;
  for (let seed = 1; seed < 25; seed++) {
    const world = battle('valley', seed), herd = herdOf(world), f = herd.flocks[0], tank = machine(f.x, f.z - 6, 0), own = herd.sheep.filter((s) => s.flock === f); all += own.length; herd.events.on('crushed', () => crushed++); const scared = new Set();
    for (let t = 0; t < 5; t += TICK) { tank.z += 2.7 * TICK; herd.update(TICK, among(tank)); for (const s of own) if (s.mood === 'run') scared.add(s); } ran += scared.size;
  }
  assert.ok(ran > all * 0.4, `${ran} of ${all} ran`); assert.ok(crushed > all * 0.05 && crushed < all * 0.7, `${crushed} of ${all} crushed`);
});

test('sheep stay off water, rocks, trees and buildings, and blasts kill only those close by', () => {
  const world = battle('frost'), herd = herdOf(world);
  for (let i = 0; i < 1200; i++) { if (i % 60 === 0) for (const f of herd.flocks) herd.bang(f.x, f.z, 0, 6); herd.update(0.1, among()); }
  for (const s of herd.sheep) assert.ok(herd.open(s.x, s.z));
  const s = herd.sheep[0], before = herd.sheep.length; herd.bang(s.x, s.z, 0.3, 4); assert.ok(!s.alive); assert.ok(herd.dead.length < before / 3);
});

test('a flock that is gone comes back, but only where nobody looks', () => {
  const herd = herdOf(battle('valley')), f = herd.flocks[0], own = () => herd.sheep.filter((s) => s.flock === f); for (const s of own()) herd.kill(s); herd.update(0.05, among()); assert.equal(own().length, 0);
  for (let t = 0; t < 120; t++) herd.update(1, among(), () => false); assert.equal(own().length, 0);
  for (let t = 0; t < 30; t++) herd.update(1, among(), (x) => x < 50); assert.ok(own().length > 0); assert.ok(f.x < 50);
});

test('both sides find the same number of sheep in the same places', () => {
  for (const id of WILD) {
    const world = battle(id), herd = herdOf(world), S = world.map.size, near = (x, z) => herd.sheep.some((s) => Math.hypot(s.x - x, s.z - z) < 1e-6);
    for (const s of herd.sheep) assert.ok(near(S - s.x, S - s.z), id);
  }
});

test('whoever runs a sheep over gets the oil', () => {
  const world = battle('valley'), [a, b] = world.players, s = world.herd.sheep[0], u = world.addUnit('scout', 1, s.x, s.z), before = [a.res.oil, b.res.oil]; let killed = 0; world.herd.events.on('killed', () => killed++);
  u.mover.speed = 2; world.movement.hash.rebuild(world.units); world.herding.update(TICK);
  assert.ok(killed >= 1); assert.equal(a.res.oil, before[0]); assert.equal(b.res.oil, before[1] + killed * SHEEP.oil);
});

test('a shell that lands on sheep pays the one who fired it, demolishing your own building pays nobody', () => {
  const world = battle('valley'), [a] = world.players, oil = a.res.oil; let killed = 0; world.herd.events.on('killed', () => killed++);
  const at = world.herd.sheep[0]; world.events.emit('impact', { x: at.x, z: at.z, kind: 'arc', splash: 1, target: null, shooter: { player: a } }); assert.ok(killed >= 1); assert.equal(a.res.oil, oil + killed);
  const next = world.herd.sheep.find((s) => s.alive), paid = a.res.oil, count = killed; world.events.emit('destroyed', { entity: { x: next.x, z: next.z, radius: 1, def: {} }, attacker: null }); assert.ok(killed > count); assert.equal(a.res.oil, paid);
});

test('two copies of a battle agree on every sheep', () => {
  const run = () => { const world = battle('mesa'), bots = [new Bot(world, 0, 'hard'), new Bot(world, 1, 'hard')]; while (world.time < 150) { world.step(); for (const b of bots) b.update(TICK); } return [checksum(world), world.herd.sheep.length, world.herd.sheep.map((s) => s.x + s.z).join()]; };
  assert.deepEqual(run(), run());
});

/** A tank of ours `away` from a lone sheep, with the battle around it. */
const hunt = (type, away) => {
  const world = battle('valley'), { herd } = world, f = herd.flocks[2], q = herd.sheep.find((s) => s.flock === f), spot = world.nav.nearestFree(q.x + away, q.z), u = world.addUnit(type, 0, spot.x, spot.z), state = { world, herd, q, u, paid: 0 };
  herd.events.on('killed', ({ by }) => { if (by === u) state.paid++; }); world.vision.refresh(); return state;
};
const until = (world, seconds, done) => { const end = world.time + seconds; while (world.time < end && !done()) world.step(); };

test('every kind of gun can be ordered to shoot a sheep, from in range or not, and is paid for it', () => {
  for (const type of ['scout', 'battle', 'flame', 'artillery', 'tesla', 'hornet', 'torch', 'quad']) for (const away of [3, 7]) {
    const state = hunt(type, away), { world, q, u } = state, { res } = world.players[0], oil = res.oil; let shots = 0; world.events.on('fire', ({ shooter }) => { if (shooter === u) shots++; });
    assert.ok(world.commands.attack([u], q).ok); until(world, 40, () => !q.alive); assert.ok(!q.alive && shots > 0, `${type} from ${away}`);
    assert.ok(state.paid >= 1, `${type} is paid`); assert.equal(res.oil, oil + state.paid * SHEEP.oil); until(world, 1, () => u.idle); assert.ok(u.idle, `${type} is done`);
  }
});

test('nobody shoots sheep unasked, and a tank told to stop leaves them alone', () => {
  const { world, q, u } = hunt('battle', 3); let shots = 0; world.events.on('fire', ({ shooter }) => { if (shooter === u) shots++; });
  until(world, 6, () => false); assert.equal(shots, 0);
  if (q.alive) { world.commands.attack([u], q); world.weapons.update(TICK); world.commands.stop([u]); until(world, 6, () => false); assert.equal(shots, 0); }
});

test('guns that only reach the sky cannot aim at sheep', () => { const { world, q } = hunt('battle', 3), flak = world.addBuilding('flak', 0, 4, 4, true); assert.ok(!flak.weapon.canHit(q)); });

test('an order to shoot a sheep survives the trip to the other computer', () => {
  const { world, q, u } = hunt('battle', 3), sent = JSON.parse(JSON.stringify(encode('attack', [[u], q, false])));
  assert.ok(execute(world, world.players[0], sent).ok); assert.equal(u.order.id, q.id);
  for (const bad of [-99999, 0, -1.5, null]) assert.equal(execute(world, world.players[0], ['attack', [u.id], bad, 0]), null);
  assert.equal(execute(world, world.players[0], ['service', [u.id], q.id, 0]), null); assert.equal(execute(world, world.players[0], ['scrap', q.id]), null);
});
