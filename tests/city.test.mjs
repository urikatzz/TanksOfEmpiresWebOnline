import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { checksum } from '../src/core/checksum.js';
import { PAVING } from '../src/core/City.js';
import { CAR, CITY, TICK } from '../src/core/config.js';
import { generateMap } from '../src/core/MapGenerator.js';
import { World } from '../src/core/World.js';
import { encode, execute } from '../src/net/wire.js';
import { HostRoom, isPlan } from '../src/net/Room.js';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], made = new Map(), make = (seed, teamSize) => { const k = `${seed}/${teamSize}`; if (!made.has(k)) made.set(k, generateMap({ seed, mapId: 'city', teamSize })); return made.get(k); };
const each = (fn) => { for (const teamSize of [1, 2]) for (const seed of SEEDS) fn(make(seed, teamSize), `city#${seed} ${teamSize}v${teamSize}`); };
const battle = (seed = 3, more = {}) => new World({ seed, mapId: 'city', players: [{ name: 'A', color: 'blue' }, { name: 'B', color: 'red' }], ...more }), run = (w, s) => { for (let t = 0; t < s; t += TICK) w.step(); };
const house = (w, type) => w.houses.find((h) => h.type === type);
/** Tanks of the first player next to a house. */
const crew = (w, h, n = 4, type = 'heavy') => Array.from({ length: n }, () => { const p = w.nav.nearestFree(h.x + h.size / 2 + 2, h.z); return w.addUnit(type, 0, p.x, p.z); });

test('a city has homes, offices and one of every landmark, the same for both sides', () => {
  each((m, name) => {
    const S = m.size, key = (s, x, z, turn) => `${s.type}/${x}/${z}/${turn}`, all = new Set(m.structures.map((s) => key(s, s.cx, s.cz, s.turn)));
    for (const s of m.structures) { const n = CITY[s.type].size; if (s.type !== 'monument') assert.ok(all.has(key(s, S - n - s.cx, S - n - s.cz, (s.turn + 2) % 4)), `${name} ${s.type} has no twin`); }
    for (const type of Object.keys(CITY)) assert.ok(m.structures.some((s) => s.type === type), `${name} has no ${type}`);
    assert.ok(m.structures.length > 180, `${name} ${m.structures.length}`);
  });
});

test('streets stay free: no house, tree or deposit on them, and nobody can build there', () => {
  each((m, name) => {
    const taken = [...m.structures.map((s) => ({ ...s, size: CITY[s.type].size })), ...m.resources], seen = new Set();
    for (const r of taken) for (let z = r.cz; z < r.cz + r.size; z++) for (let x = r.cx; x < r.cx + r.size; x++) { assert.ok(m.city.paved(x, z) !== PAVING.road && m.city.paved(x, z) !== PAVING.walk, `${name} ${r.type ?? r.kind} on the street at ${x},${z}`); const k = z * m.size + x; assert.ok(!seen.has(k), `${name} two things at ${x},${z}`); seen.add(k); }
  });
  const w = battle(), S = w.map.size; w.vision.explored[0].fill(1); w.vision.visible[0].fill(1); w.players[0].age = 4; let roads = 0;
  w.map.city.paving.forEach((p, i) => { if (p === PAVING.road) { roads++; assert.ok(w.commands.placementError('tower', 0, i % S, (i / S) | 0)); } }); assert.ok(roads > 2000);
});

test('no animals live in the city, and there is no sheep hunt', () => {
  const w = battle(3, { hunt: 5 }); assert.equal(w.hunt, null); run(w, 90); assert.equal(w.herd.sheep.length, 0);
  assert.ok(!isPlan('city', 5) && isPlan('city', 0) && isPlan('valley', 5));
  const room = new HostRoom({ code: 'ABCDEF', name: 'H', map: 'valley', hunt: 5, isPublic: false }); room.setMap('city'); assert.equal(room.hunt, 0); room.setHunt(10); assert.equal(room.hunt, 0); room.setMap('mesa'); room.setHunt(10); assert.equal(room.hunt, 10);
});

test('tanks knock a house down when told to, and then drive where it stood', () => {
  const w = battle(), h = house(w, 'house'), tanks = crew(w, h), at = [h.cx + 1, h.cz + 1]; assert.ok(!w.nav.free(...at)); run(w, 5); assert.equal(h.hp, h.maxHp, 'shot at unasked');
  assert.ok(execute(w, w.players[0], encode('attack', [tanks, h, false]))?.ok); run(w, 40); assert.ok(!h.alive && !w.houses.includes(h)); assert.ok(w.nav.free(...at));
  assert.ok(tanks.every((t) => t.kills === 0)); const p = w.nav.nearestFree(h.x, h.z); assert.ok(Math.hypot(p.x - h.x, p.z - h.z) < 1);
});

test('shells and bombs that miss their target hurt the houses beside it', () => {
  const w = battle(), h = house(w, 'terrace'), [t] = crew(w, h, 1, 'artillery'); w.weapons.splash(h.cx - 0.5, h.z, 3, t.weapon.def, t, null); assert.ok(h.hp < h.maxHp);
});

test('a petrol station takes everyone around with it, once', () => {
  const w = battle(), s = house(w, 'station'), near = crew(w, s, 3, 'scout'), far = w.nav.nearestFree(s.x + 20, s.z), safe = w.addUnit('scout', 1, far.x, far.z); let bursts = 0; w.events.on('burst', () => { bursts++; });
  w.destroy(s, null); w.step(); w.step(); w.step(); assert.equal(bursts, w.map.structures.filter((q) => q.type === 'station').length - w.houses.filter((q) => q.type === 'station').length); assert.ok(near.every((u) => !u.alive || u.hp < u.maxHp)); assert.equal(safe.hp, safe.maxHp);
});

/** A car with open road around it, and a spot on that road `d` away from it, on the side away from the kerb. */
const parked = (w) => w.traffic.cars.find((c) => c.x > 40 && c.x < 88 && c.z > 40 && c.z < 88), beside = (w, c, d) => { for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (w.nav.freeAt(x, z) && w.nav.clear(x, z, c.x, c.z) && !w.traffic.cars.some((o) => Math.hypot(o.x - x, o.z - z) < 1.6)) return { x, z }; } return null; };

test('cars are parked in pairs on the road, and in nobody\'s way', () => {
  each((m, name) => {
    const S = m.size, key = (x, z) => `${x.toFixed(6)}/${z.toFixed(6)}`, all = new Set(m.cars.map((c) => key(c.x, c.z))); assert.ok(m.cars.length > 200, `${name} ${m.cars.length}`); assert.equal(all.size, m.cars.length);
    for (const c of m.cars) { assert.ok(all.has(key(S - c.x, S - c.z)), `${name} a car has no twin`); assert.equal(m.city.paved(Math.floor(c.x), Math.floor(c.z)), PAVING.road, name); }
  });
  assert.equal(generateMap({ seed: 1, mapId: 'valley', teamSize: 1 }).cars.length, 0); const w = battle(); for (const c of w.traffic.cars) assert.ok(w.nav.freeAt(c.x, c.z));
});

test('whatever drives over a car flattens it, and aircraft do not', () => {
  const w = battle(), c = parked(w), p = beside(w, c, 2.5), flat = []; w.events.on('flattened', (e) => flat.push(e)); w.addUnit('hornet', 0, c.x, c.z); run(w, 1); assert.ok(c.alive);
  const u = w.addUnit('scout', 0, p.x, p.z); w.commands.move([u], c.x, c.z); run(w, 4); assert.ok(!c.alive && !w.traffic.cars.includes(c) && w.get(c.id) === null); assert.ok(flat.some((e) => e.car === c && e.unit === u)); assert.equal(u.hp, u.maxHp); assert.equal(u.kills, 0);
});

test('tanks leave cars alone until told to shoot, and then a shot or two is enough', () => {
  const w = battle(), c = parked(w), p = beside(w, c, 3.5), u = w.addUnit('battle', 0, p.x, p.z); let shots = 0; w.events.on('fire', ({ shooter }) => { if (shooter === u) shots++; }); run(w, 5); assert.equal(shots, 0); assert.equal(c.hp, CAR.hp);
  assert.ok(execute(w, w.players[0], encode('attack', [[u], c, false]))?.ok); run(w, 8); assert.ok(!c.alive); assert.ok(shots <= 2, `${shots} shots`); assert.equal(u.kills, 0); assert.equal(w.players[0].stats.killed + w.players[0].stats.razed, 0); assert.ok(u.idle);
});

test('blasts and burning ground destroy cars', () => {
  const w = battle(), c = parked(w), t = w.addUnit('artillery', 0, 20, 20); w.weapons.splash(c.x, c.z, 1.7, t.weapon.def, t, null); assert.ok(!c.alive);
  const d = parked(w), by = w.addUnit('torch', 0, 20, 20); w.fires.patches.push({ x: d.x, z: d.z, r: 1, left: 20, life: 20, by }); run(w, 15); assert.ok(!d.alive);
});

test('two copies of a battle agree on every house', () => {
  const play = () => { const w = battle(6), bots = [new Bot(w, 0, 'hard'), new Bot(w, 1, 'hard')], h = house(w, 'shop'), tanks = crew(w, h, 3), sums = []; w.commands.attack(tanks, h); for (let i = 0; i < 2400; i++) { w.step(); for (const b of bots) b.update(TICK); if (i % 400 === 0) sums.push(checksum(w)); } return sums; };
  const [a, b] = [play(), play()]; assert.deepEqual(a, b); const w = battle(), before = checksum(w); w.houses[0].hp -= 1; assert.notEqual(checksum(w), before); const now = checksum(w); w.traffic.cars[0].hp -= 1; assert.notEqual(checksum(w), now);
});
