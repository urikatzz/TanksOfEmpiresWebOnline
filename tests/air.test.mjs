import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { BUILDINGS, TICK, UNITS } from '../src/core/config.js';
import { ROCK, WATER } from '../src/core/MapGenerator.js';
import { World } from '../src/core/World.js';

const make = (o = {}) => new World({ seed: 3, mapId: 'valley', players: [{ name: 'A', color: 'blue' }, { name: 'B', color: 'red' }], ...o });
const run = (w, s, ...bots) => { const end = w.time + s; while (w.time < end && w.victory.winner === null) { w.step(); for (const b of bots) b.update(TICK); } };
/** An empty stretch of ground between the bases, with nobody's guns nearby. */
const field = (w) => w.nav.nearestFree(w.map.size / 2, w.map.size / 2, 30);
const put = (w, type, owner, x, z) => w.addUnit(type, owner, x, z);
const see = (w) => { w.movement.hash.rebuild(w.units); w.vision.refresh(); };
const FLYERS = Object.keys(UNITS).filter((t) => UNITS[t].fly);

test('flying tanks cross ground that stops everybody else', () => {
  for (const mapId of ['valley', 'mesa', 'frost']) {
    const w = make({ mapId }), S = w.map.size, blocked = [];
    for (let z = 4; z < S - 4; z++) for (let x = 4; x < S - 4; x++) if ([WATER, ROCK].includes(w.map.cell(x, z))) blocked.push([x + 0.5, z + 0.5]);
    assert.ok(blocked.length, mapId);
    const [x, z] = blocked[Math.floor(blocked.length / 3)], from = w.map.bases[0], u = put(w, 'hornet', 0, from.x + 5, from.z + 5);
    w.commands.move([u], x, z); run(w, 40);
    assert.ok(Math.hypot(u.x - x, u.z - z) < 0.5, `${mapId} stopped ${Math.hypot(u.x - x, u.z - z).toFixed(1)} short`); assert.ok(u.idle);
  }
});

test('flying tanks stay on the map, even when sent to its edge', () => {
  const w = make(), u = put(w, 'hornet', 0, 20, 20); w.commands.move([u], 0, 0); run(w, 20);
  assert.ok(u.x >= 0.6 && u.z >= 0.6 && u.idle, `${u.x} ${u.z}`);
});

test('air and ground do not push each other around', () => {
  const w = make(), f = field(w), a = put(w, 'battle', 0, f.x, f.z), b = put(w, 'skybreaker', 0, f.x, f.z); run(w, 3);
  assert.deepEqual([a.x, a.z, b.x, b.z], [f.x, f.z, f.x, f.z]);
});

test('only guns with an air rating can hit aircraft', () => {
  const hits = (t) => (t.weapon?.bonus.air ?? 0) > 0, pick = (table) => Object.keys(table).filter((t) => hits(table[t]));
  assert.deepEqual(pick(UNITS), ['scout', 'tesla', 'sidecar']); assert.deepEqual(pick(BUILDINGS), ['hq', 'tower', 'flak', 'arctower']);
  for (const type of ['battle', 'heavy', 'artillery', 'flame', 'hunter', 'titan']) {
    const w = make(), f = field(w), gun = put(w, type, 0, f.x, f.z), foe = put(w, 'hornet', 1, f.x + 3, f.z); foe.weapon = null; see(w);
    assert.equal(w.commands.attack([gun], foe).ok, false, type); w.commands.attackMove([gun], f.x + 6, f.z); run(w, 6);
    assert.equal(foe.hp, foe.maxHp, `${type} hurt an aircraft`);
  }
});

test('a mixed group attacks an aircraft with the tanks that can', () => {
  const w = make(), f = field(w), s = put(w, 'scout', 0, f.x, f.z), b = put(w, 'battle', 0, f.x + 1, f.z), foe = put(w, 'hornet', 1, f.x + 3, f.z); see(w);
  assert.ok(w.commands.attack([s, b], foe).ok); assert.equal(s.order?.name, 'attack'); assert.equal(b.order, null);
});

test('splash stays in its own layer', () => {
  const w = make(), f = field(w), above = put(w, 'hornet', 1, f.x, f.z), below = put(w, 'battle', 1, f.x + 0.4, f.z); see(w);
  const heavy = put(w, 'heavy', 0, f.x - 4, f.z), flak = { ...heavy, kind: 'building', team: 0, damageScale: 1, player: heavy.player, alive: true };
  w.weapons.splash(f.x, f.z, 1.5, UNITS.heavy.weapon, heavy, null); assert.equal(above.hp, above.maxHp); assert.ok(below.hp < below.maxHp);
  const hp = below.hp; w.weapons.splash(f.x, f.z, 1.5, BUILDINGS.flak.weapon, flak, null); assert.ok(above.hp < above.maxHp); assert.equal(below.hp, hp);
});

test('a Flak Tower ignores ground tanks and shoots down aircraft', () => {
  const w = make(), f = field(w), t = w.addBuilding('flak', 0, Math.floor(f.x), Math.floor(f.z), true), tank = put(w, 'battle', 1, f.x + 5, f.z); tank.weapon = null; run(w, 5);
  assert.equal(tank.hp, tank.maxHp);
  const foe = put(w, 'hornet', 1, f.x + 5, f.z + 1); run(w, 8); assert.equal(foe.alive, false); assert.ok(t.alive);
});

test('a guard gives up on an aircraft it cannot reach', () => {
  const w = make(), S = w.map.size; let spot = null;
  for (let z = 10; z < S - 10 && !spot; z++) for (let x = 10; x < S - 10 && !spot; x++) { let wet = true; for (let i = -6; i <= 6 && wet; i++) for (let j = -6; j <= 6 && wet; j++) if (w.nav.free(x + i, z + j)) wet = false; if (wet) spot = [x + 0.5, z + 0.5]; }
  if (!spot) { const f = field(w); w.nav.fill(Math.floor(f.x) + 1, Math.floor(f.z) - 6, 13, 9999); spot = [f.x + 7, f.z + 0.5]; } // no lake that wide: wall one off
  const shore = w.nav.nearestFree(spot[0], spot[1], 30), s = put(w, 'scout', 0, shore.x, shore.z), foe = put(w, 'hornet', 1, ...spot); foe.weapon = null; see(w);
  assert.ok(Math.hypot(s.x - foe.x, s.z - foe.z) > s.range + foe.radius); w.retaliate(s, foe); run(w, 12); assert.notEqual(s.order?.name, 'attack');
});

test('an Airfield builds flying tanks once the age allows', () => {
  const w = make(), p = w.players[0]; Object.assign(p.res, { timber: 9999, steel: 9999, oil: 9999 }); w.vision.explored[0].fill(1);
  const h = w.buildings.find((b) => b.owner === 0); let at = null;
  for (let r = 4; r < 20 && !at; r++) for (let a = 0; a < 6.28 && !at; a += 0.2) { const c = [Math.round(h.x + Math.cos(a) * r), Math.round(h.z + Math.sin(a) * r)]; if (!w.commands.placementError('airfield', 0, ...c)) at = c; }
  const d = w.units.filter((u) => u.owner === 0 && u.def.worker); assert.match(w.commands.build(d, 'airfield', ...at).reason, /Blitz/);
  p.age = 2; p.recomputeModifiers(); const { building } = w.commands.build(d, 'airfield', ...at); run(w, 60); assert.ok(building.complete);
  assert.match(w.commands.train(building, 'skybreaker').reason, /Atomic/); assert.ok(w.commands.train(building, 'hornet').ok); run(w, 25); assert.ok(w.units.some((u) => u.owner === 0 && u.type === 'hornet'));
});

test('the bot answers aircraft with flak and is not pinned down by them', () => {
  const w = make(), b = new Bot(w, 1, 'hard'), h = w.map.bases[1]; run(w, 330, b); assert.ok(w.players[1].age >= 2);
  const raid = Array.from({ length: 4 }, (_, i) => put(w, 'hornet', 0, h.x - 6 + i, h.z - 12)); for (const u of raid) u.hp = u.maxHp = 4000; // long enough to be noticed
  run(w, 90, b); assert.ok(w.buildings.some((x) => x.owner === 1 && x.type === 'flak'), 'built flak');
  assert.ok(b.army.memory.air > 0);
});

test('bots field flying tanks in a long battle', () => {
  const w = make({ seed: 5 }), bots = [new Bot(w, 0, 'hard'), new Bot(w, 1, 'hard')]; const flown = new Set(); w.events.on('trained', ({ unit }) => { if (unit.def.fly) flown.add(unit.type); }); run(w, 900, ...bots);
  assert.ok(flown.size > 0, 'nobody built one'); for (const t of flown) assert.ok(FLYERS.includes(t));
});
