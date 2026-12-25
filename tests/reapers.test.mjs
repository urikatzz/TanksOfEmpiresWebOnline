import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { TICK, UNITS } from '../src/core/config.js';
import { World } from '../src/core/World.js';

const make = (o = {}) => new World({ seed: 3, mapId: 'valley', players: [{ name: 'A', race: 'reapers' }, { name: 'B', race: 'legion' }], ...o });
const run = (w, s, ...bots) => { const end = w.time + s; while (w.time < end && w.victory.winner === null) { w.step(); for (const b of bots) b.update(TICK); } };
/** Open ground with room to ride around on. Trees and ore are cleared away: no map has this much of it. */
const field = (w) => {
  for (const n of [...w.nodes]) w.remove(n);
  const S = w.map.size, open = (x, z) => { for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) if (!w.nav.free(x + i, z + j)) return false; return w.buildings.every((b) => Math.hypot(b.x - x, b.z - z) > 24); };
  for (let z = 10; z < S - 10; z++) for (let x = 10; x < S - 10; x++) if (open(x, z)) return { x: x + 0.5, z: z + 0.5 };
  throw new Error('no open field');
};
const see = (w) => { w.movement.hash.rebuild(w.units); w.vision.refresh(); };
const hq = (w, p) => w.buildings.find((b) => b.owner === p && b.type === 'hq');
/** A target that stands still, does not shoot back and does not die. */
const dummy = (w, type, x, z, owner = 1) => { const u = w.addUnit(type, owner, x, z); u.weapon = null; u.maxHp = u.hp = 1e6; return u; };

test('each race starts with its own scout and builds only its own machines', () => {
  const w = make(), of = (p, type) => w.units.filter((u) => u.owner === p && u.type === type).length;
  assert.deepEqual([of(0, 'dirtbike'), of(0, 'scout'), of(1, 'dirtbike'), of(1, 'scout')], [1, 0, 0, 1]); assert.deepEqual([of(0, 'scrapper'), of(0, 'dozer'), of(1, 'scrapper'), of(1, 'dozer')], [5, 0, 0, 5]);
  assert.ok(w.commands.train(hq(w, 0), 'scrapper').ok); assert.equal(w.commands.train(hq(w, 0), 'dozer').ok, false); assert.equal(w.commands.train(hq(w, 1), 'scrapper').ok, false);
  for (const p of w.players) { p.age = 4; p.recomputeModifiers(); Object.assign(p.res, { timber: 9999, steel: 9999, oil: 9999 }); }
  const h = hq(w, 0), shop = w.addBuilding('factory', 0, h.cx + 8, h.cz, true), plant = w.addBuilding('factory', 1, hq(w, 1).cx - 8, hq(w, 1).cz, true);
  assert.equal(shop.def.name, 'Chop Shop'); assert.equal(plant.def.name, 'Tank Factory');
  assert.ok(w.commands.train(shop, 'sidecar').ok); assert.equal(w.commands.train(shop, 'battle').ok, false); assert.equal(w.commands.train(plant, 'sidecar').ok, false);
  const d = w.units.filter((u) => u.owner === 0 && u.def.worker); assert.match(w.commands.build(d, 'airfield', h.cx - 8, h.cz).reason, /Road Reapers cannot/);
});

test('bikes circle their target at speed, hit harder and are harder to hit', () => {
  const w = make(), f = field(w), foe = dummy(w, 'heavy', f.x, f.z), bike = w.addUnit('dirtbike', 0, f.x - 4, f.z); see(w);
  assert.equal(bike.pace, 0); const calm = bike.damageScale, open = bike.exposure; w.commands.attack([bike], foe); run(w, 3);
  let sum = 0, n = 0; const sides = new Set();
  for (let i = 0; i < 200; i++) { w.step(); sum += bike.pace; n++; sides.add(`${bike.x > foe.x}${bike.z > foe.z}`); assert.ok(w.nav.freeAt(bike.x, bike.z)); }
  assert.ok(sum / n > 0.6, `pace ${(sum / n).toFixed(2)}`); assert.equal(sides.size, 4, 'went all the way round'); assert.ok(bike.weapon.targetId === foe.id && foe.hp < foe.maxHp);
  assert.ok(bike.damageScale > calm && bike.exposure < open);
});

test('bikes keep hitting buildings while riding around them', () => {
  for (const type of ['dirtbike', 'sidecar', 'torch', 'trike']) {
    const w = make(), h = hq(w, 1), before = h.hp; h.weapon = null; w.units = w.units.filter((u) => u.owner === 0); // nobody at home
    const at = w.nav.nearestFree(h.x, h.z - 9), u = w.addUnit(type, 0, at.x, at.z); see(w); w.commands.attack([u], h); run(w, 25);
    const { weapon } = u.def, full = (25 / weapon.reload) * weapon.damage * weapon.bonus.structure; assert.ok(before - h.hp > full * 0.5, `${type} did ${Math.round(before - h.hp)} of ${Math.round(full)}`);
  }
});

test('a harpoon slows its victim, does not stack, and lets go', () => {
  const w = make(), f = field(w), foe = dummy(w, 'heavy', f.x + 4, f.z), t = w.addUnit('trike', 0, f.x, f.z); w.addUnit('trike', 0, f.x, f.z + 2); see(w);
  const full = foe.speed; w.commands.attack(w.units.filter((u) => u.type === 'trike'), foe); run(w, 5);
  assert.equal(foe.speed, full * (1 - UNITS.trike.weapon.snare.slow)); for (const u of w.units.filter((x) => x.type === 'trike')) w.remove(u);
  assert.equal(t.alive, false); run(w, 4); assert.equal(foe.speed, full);
});

test('the fire trail burns enemies but not friends, and goes out', () => {
  const w = make(), f = field(w), foe = dummy(w, 'battle', f.x, f.z), friend = dummy(w, 'sidecar', f.x + 2.4, f.z, 0), t = w.addUnit('torch', 0, f.x - 3, f.z); see(w);
  w.commands.attack([t], foe); run(w, 6); assert.ok(w.fires.patches.length > 3); assert.equal(friend.hp, friend.maxHp);
  const victim = dummy(w, 'battle', w.fires.patches.at(-1).x, w.fires.patches.at(-1).z); w.remove(t); w.step(); run(w, 1.1); assert.ok(victim.hp < victim.maxHp, 'burnt');
  run(w, UNITS.torch.trail.life); assert.equal(w.fires.patches.length, 0); const { hp } = victim; run(w, 2); assert.equal(victim.hp, hp);
});

test('a Rocket Quad drives off after its salvo and comes back', () => {
  const w = make(), f = field(w), foe = dummy(w, 'heavy', f.x, f.z), q = w.addUnit('quad', 0, f.x - 8, f.z); let shots = 0; w.events.on('fire', () => { shots++; }); see(w);
  w.commands.attack([q], foe); let far = 0; for (let i = 0; i < 400; i++) { w.step(); if (shots) far = Math.max(far, Math.hypot(q.x - foe.x, q.z - foe.z) - foe.radius); }
  assert.ok(far > q.range, `got ${far.toFixed(1)} away`); assert.ok(shots >= 3, `${shots} salvos`);
});

test('a War Rig repairs friends beside it, but not itself or those far away', () => {
  const w = make(), f = field(w), rig = w.addUnit('warrig', 0, f.x, f.z), near = w.addUnit('sidecar', 0, f.x + 2, f.z), far = w.addUnit('sidecar', 0, f.x + 12, f.z); see(w);
  for (const u of [rig, near, far]) u.hp = 50; const second = w.addUnit('warrig', 0, f.x, f.z + 3); run(w, 4);
  assert.ok(Math.abs(near.hp - 50 - UNITS.warrig.mends.hps * 4) <= UNITS.warrig.mends.hps * 0.5 + 1e-6, `${near.hp}`); assert.equal(far.hp, 50); assert.ok(rig.hp > 50, 'trucks look after each other'); assert.equal(second.hp, second.maxHp);
});

test('Reapers strip steel from kills, the Legion does not', () => {
  const w = make(), f = field(w), a = w.addUnit('sidecar', 0, f.x, f.z), b = w.addUnit('battle', 1, f.x + 2, f.z), before = w.players.map((p) => p.res.steel);
  w.damage(b, 1e6, a); assert.equal(w.players[0].res.steel, before[0] + UNITS.battle.cost.steel * 0.25);
  w.damage(a, 1e6, w.addUnit('battle', 1, f.x + 3, f.z)); assert.equal(w.players[1].res.steel, before[1]);
});

test('a Reaper bot grows through the ages and fields its whole roster', () => {
  const w = make({ seed: 5 }), bots = [new Bot(w, 0, 'hard'), new Bot(w, 1, 'normal')], seen = new Set(); w.players[0].incomeScale = 2;
  w.events.on('trained', ({ unit: u }) => { if (u.owner === 0) seen.add(u.type); }); run(w, 900, ...bots);
  for (const t of ['dirtbike', 'sidecar', 'torch', 'trike']) assert.ok(seen.has(t), `${t} missing from ${[...seen]}`);
  for (const t of seen) assert.ok(['scrapper', 'dirtbike', 'sidecar', 'torch', 'trike', 'quad', 'warrig'].includes(t), t);
});
