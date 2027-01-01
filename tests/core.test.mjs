import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { BUILDINGS, CALLS, NODES, POP_LIMIT, RACES, TECHS, TICK, UNITS } from '../src/core/config.js';
import { raceOf } from '../src/core/Race.js';
import { generateMap, MAPS } from '../src/core/MapGenerator.js';
import { NavGrid } from '../src/core/NavGrid.js';
import { World } from '../src/core/World.js';

const PLAYERS = [{ name: 'A', color: 'blue' }, { name: 'B', color: 'red' }];
const make = (o = {}) => new World({ seed: 3, mapId: 'valley', players: PLAYERS, ...o });
const run = (w, s, ...bots) => { const end = w.time + s; while (w.time < end && w.victory.winner === null) { w.step(); for (const b of bots) b.update(TICK); } };
const mine = (w, type, p = 0) => w.units.filter((u) => u.owner === p && u.type === type);
const hq = (w, p = 0) => w.buildings.find((b) => b.owner === p && b.type === 'hq');
const rich = (w, p = 0) => Object.assign(w.players[p].res, { timber: 9999, steel: 9999, oil: 9999 });
function site(w, type, p = 0) { const h = hq(w, p); for (let r = 4; r < 20; r++) for (let a = 0; a < 6.28; a += 0.2) { const cx = Math.round(h.x + Math.cos(a) * r), cz = Math.round(h.z + Math.sin(a) * r); if (!w.commands.placementError(type, p, cx, cz)) return [cx, cz]; } throw new Error('no site'); }
function raise(w, type, p = 0) { const [x, z] = site(w, type, p); const b = w.addBuilding(type, p, x, z, true); w.economy.update(0); return b; }

test('every map is fair: mirrored terrain, mirrored resources, connected bases', () => {
  for (const mapId of Object.keys(MAPS)) for (let seed = 1; seed <= 8; seed++) {
    const m = generateMap({ seed, mapId }), S = m.size;
    for (let i = 0; i < m.cells.length; i++) assert.equal(m.cells[i], m.cells[m.cells.length - 1 - i], `${mapId}#${seed} cell ${i}`);
    const spots = new Set(m.resources.map((r) => `${r.kind} ${r.cx} ${r.cz}`)); for (const r of m.resources) assert.ok(spots.has(`${r.kind} ${S - r.size - r.cx} ${S - r.size - r.cz}`), `${mapId}#${seed} ${r.kind} has no mirror image`);
    const away = (r, b) => Math.hypot(r.cx + r.size / 2 - b.x, r.cz + r.size / 2 - b.z), half = (b, o, kind) => m.resources.filter((r) => r.kind === kind && away(r, b) < away(r, o) - 1e-6).length; // what lies exactly between them is nobody's
    for (const kind of ['ore', 'vent']) assert.ok(Math.abs(half(m.bases[0], m.bases[1], kind) - half(m.bases[1], m.bases[0], kind)) <= 1);
    const w = new World({ seed, mapId, players: PLAYERS }), [a, b] = w.map.bases;
    assert.equal(w.nav.regionAt(a.x + 5, a.z), w.nav.regionAt(b.x - 5, b.z), `${mapId}#${seed} bases connected`);
    assert.ok(w.nodes.every((n) => n.cx > 0 && n.cz > 0 && n.cx + n.size < S && n.cz + n.size < S));
  }
});

test('paths go around walls and give up gracefully when sealed in', () => {
  const g = new NavGrid(20, new Uint8Array(400));
  for (let z = 0; z < 19; z++) g.fill(10, z, 1, 7);
  const goal = { x0: 15, z0: 3, x1: 15, z1: 3 }, p = g.findPath(3.5, 3.5, goal);
  assert.ok(p.reached); assert.ok(p.points.some((q) => q.z > 18));
  g.fill(10, 19, 1, 7);
  assert.equal(g.findPath(3.5, 3.5, goal).reached, false);
  assert.equal(g.touches(g.regionAt(3.5, 3.5), goal), false);
});

test('dozers harvest both resources and bank them', () => {
  const w = make(), d = mine(w, 'dozer'), start = { ...w.players[0].res };
  w.commands.gather(d.slice(0, 2), w.economy.nearestNode('ore', d[0].x, d[0].z, 40)); w.commands.gather(d.slice(2), w.economy.nearestNode('tree', d[0].x, d[0].z, 40));
  run(w, 60);
  assert.ok(w.players[0].res.steel > start.steel + 60); assert.ok(w.players[0].res.timber > start.timber + 60);
});

test('iron ore grows back after it was mined out, trees do not', () => {
  const w = make(), d = mine(w, 'dozer'), at = (type) => w.economy.nearestNode(type, d[0].x, d[0].z, 40), ore = at('ore'), tree = at('tree'), { rate, ripe } = NODES.ore.regrow;
  const others = w.nodes.filter((n) => n.type === 'ore' && n !== ore); for (const n of others) n.spent = true; // nowhere else to go
  ore.amount = tree.amount = 5; w.commands.gather(d.slice(0, 2), ore); w.commands.gather(d.slice(2, 4), tree); run(w, 25);
  assert.equal(w.get(tree.id), null); assert.equal(w.get(ore.id), ore); assert.ok(ore.spent && ore.amount < ripe); assert.equal(w.nav.free(ore.cx, ore.cz), false, 'keeps its place');
  assert.equal(ore.workers.size, 0); assert.ok(d.slice(0, 2).every((u) => u.idle && u.cargo.amount === 0), 'brought the last load home');
  assert.equal(at('ore'), null); assert.match(w.commands.gather([d[0]], ore).reason, /growing back/); assert.ok(d[0].idle);
  run(w, (ripe - ore.amount) / rate + 0.2); assert.equal(ore.spent, false); assert.equal(at('ore'), ore);
  const before = w.players[0].res.steel; assert.ok(w.commands.gather([d[0]], ore).ok); run(w, 40); assert.ok(w.players[0].res.steel > before + 10);
});

test('ore never grows past what it held at first, and workers leave a spent deposit for the next', () => {
  const w = make(), d = mine(w, 'dozer'), ore = w.economy.nearestNode('ore', d[0].x, d[0].z, 40), full = ore.full; ore.amount = full - 1; run(w, 10); assert.equal(ore.amount, full);
  ore.amount = 2; w.commands.gather([d[0]], ore); run(w, 30); assert.ok(ore.spent); assert.equal(d[0].order?.name, 'gather'); assert.notEqual(d[0].order.id, ore.id);
  assert.ok(w.commands.gather([d[1]], ore).ok); run(w, 1); assert.notEqual(d[1].order.id, ore.id);
});

test('building costs resources, takes time, and raises the tank limit', () => {
  const w = make(), d = mine(w, 'dozer'), before = w.players[0].res.timber, cap = w.players[0].popCap;
  const r = w.commands.build([d[0]], 'depot', ...site(w, 'depot'));
  assert.ok(r.ok); assert.equal(w.players[0].res.timber, before - BUILDINGS.depot.cost.timber); assert.equal(r.building.complete, false);
  run(w, 40);
  assert.ok(r.building.complete); assert.equal(w.players[0].popCap, cap + BUILDINGS.depot.pop);
});

test('placement rules reject bad sites', () => {
  const w = make(), h = hq(w), vent = w.nodes.find((n) => n.type === 'vent'), far = w.map.bases[1];
  assert.match(w.commands.placementError('depot', 0, h.cx, h.cz), /in the way/);
  assert.match(w.commands.placementError('depot', 0, Math.round(far.x), Math.round(far.z)), /Unexplored/);
  assert.match(w.commands.placementError('derrick', 0, h.cx + 7, h.cz), /seep/);
  w.vision.explored[0].fill(1); assert.equal(w.commands.placementError('derrick', 0, vent.cx, vent.cz), null);
});

test('training respects cost, age and the tank limit; cancelling refunds', () => {
  const w = make(), h = hq(w), p = w.players[0];
  assert.ok(w.commands.train(h, 'dozer').ok); assert.equal(p.res.steel, 210); w.commands.cancel(h, 0); assert.equal(p.res.steel, 260);
  rich(w); const f = raise(w, 'factory'), hw = raise(w, 'heavyworks');
  assert.match(w.commands.train(hw, 'heavy').reason, /Atomic/);
  for (let i = 0; i < 8; i++) w.commands.train(f, 'battle');
  run(w, 200); assert.ok(p.pop <= p.popCap); assert.equal(f.stalled, true);
});

test('ages need their building, unlock content and toughen tanks', () => {
  const w = make(), h = hq(w), p = w.players[0]; rich(w);
  assert.match(w.commands.advanceAge(h).reason, /Tank Factory/);
  raise(w, 'factory'); const s = mine(w, 'scout')[0], hp = s.maxHp;
  assert.ok(w.commands.advanceAge(h).ok); assert.equal(w.commands.advanceAge(h).ok, false);
  run(w, 45); assert.equal(p.age, 2); assert.ok(s.maxHp > hp);
});

test('research applies once and follows its prerequisites', () => {
  const w = make(), p = w.players[0]; rich(w); p.age = 4; p.recomputeModifiers(); const a = raise(w, 'armory'), base = p.mods.damage;
  assert.equal(w.commands.research(a, 'shells2').ok, false); assert.ok(w.commands.research(a, 'shells1').ok); assert.equal(w.commands.research(a, 'shells1').ok, false);
  run(w, TECHS.shells1.time + 1); assert.ok(p.mods.damage > base); assert.ok(w.commands.research(a, 'shells2').ok);
});

test('counters hold: equal steel of Hunters beats Heavies, Scouts beat Artillery', () => {
  const duel = (a, na, b, nb) => { const w = make(), c = w.map.bases[0], xs = [], ys = []; for (let i = 0; i < na; i++) xs.push(w.addUnit(a, 0, ...at(w, c.x + 9, c.z - 9 + i))); for (let i = 0; i < nb; i++) ys.push(w.addUnit(b, 1, ...at(w, c.x + 16, c.z - 9 + i))); w.buildings.find((q) => q.owner === 0).weapon = null; w.vision.refresh(); w.commands.attackMove(xs, ys[0].x, ys[0].z); w.commands.attackMove(ys, xs[0].x, xs[0].z); run(w, 90); return [xs.filter((u) => u.alive).length, ys.filter((u) => u.alive).length]; };
  const at = (w, x, z) => { const p = w.nav.nearestFree(x, z); return [p.x, p.z]; };
  const [h1, h2] = duel('hunter', 7, 'heavy', 4); assert.ok(h1 > 0 && h2 === 0, `hunters ${h1} heavies ${h2}`);
  const [s, r] = duel('scout', 8, 'artillery', 3); assert.ok(s > 0 && r === 0, `scouts ${s} artillery ${r}`);
});

test('fog of war hides the enemy and blocks targeting', () => {
  const w = make(), s = mine(w, 'scout')[0], foe = hq(w, 1);
  assert.equal(w.vision.canSee(0, foe), false); w.commands.attack([s], foe); run(w, 0.2); assert.notEqual(s.order?.name, 'attack');
});

test('losing the last HQ ends the war, and so does holding a Colossus', () => {
  const a = make(); a.destroy(hq(a, 1), null); run(a, 1); assert.equal(a.victory.winner, 0);
  const b = make(); const h = hq(b, 1), c = b.addBuilding('wonder', 1, h.cx - 8, h.cz, false); b.economy.finish(c); run(b, 239); assert.equal(b.victory.winner, null); run(b, 3); assert.equal(b.victory.winner, 1);
});

test('a group order never leaves tanks inside solid ground', () => {
  const w = make(); const c = w.map.bases[0], list = []; for (let i = 0; i < 20; i++) { const p = w.nav.nearestFree(c.x + 6 + (i % 5), c.z - 6 - Math.floor(i / 5)); list.push(w.addUnit('battle', 0, p.x, p.z)); }
  w.commands.move(list, 56, 56); run(w, 50); for (const u of list) assert.ok(w.nav.freeAt(u.x, u.z)); const d = list.map((u) => Math.hypot(u.x - 56, u.z - 56)); assert.ok(d.filter((x) => x < 14).length >= 18, `arrived ${d.map((x) => x.toFixed(0))}`);
});

test('the bot plays by the rules and grows an army on every map', () => {
  for (const mapId of Object.keys(MAPS)) { const w = make({ mapId }), b = new Bot(w, 1, 'normal'); run(w, 300, b); assert.ok(w.players[1].age >= 2, `${mapId} age`); assert.ok(w.units.filter((u) => u.owner === 1 && u.weapon).length >= 6, `${mapId} army`); for (const v of Object.values(w.players[1].res)) assert.ok(v >= -1e-6); assert.ok(w.players[1].pop <= w.players[1].popCap); }
});

test('data is consistent', () => {
  const races = Object.keys(RACES).map(raceOf);
  const makes = (d) => [...(d.trains ?? []), CALLS[d.call]?.unit]; // trained, or dropped from the air
  for (const [id, u] of Object.entries(UNITS)) assert.ok(races.some((r) => r.has(u.from) && makes(r.building(u.from)).includes(id)), id);
  for (const r of races) { assert.ok(UNITS[r.scout], r.id); for (const type of r.buildMenu) for (const t of r.building(type).trains ?? []) assert.equal(UNITS[t].from, type, t); }
  const offered = (r) => Object.keys(BUILDINGS).filter((t) => r.has(t)).flatMap((t) => r.building(t).techs ?? []);
  for (const r of races) for (const t of offered(r)) { assert.ok(TECHS[t], t); if (TECHS[t].needs) assert.ok(offered(r).includes(TECHS[t].needs), `${r.id} cannot reach ${t}`); }
  // Every effect must be one that Player knows, or it would silently do nothing.
  const { mods } = make().players[0]; for (const [id, t] of Object.entries(TECHS)) { assert.ok(races.some((r) => offered(r).includes(id)), `nobody researches ${id}`); for (const k in t.effect) assert.ok(k in mods, `${id}: ${k}`); }
});

test('depots raise the tank limit to 200 for every player, in small and big battles', () => {
  assert.equal(POP_LIMIT, 200);
  for (const count of [2, 4]) {
    const w = make({ players: Array.from({ length: count }, (_, i) => ({ name: `P${i}`, team: i % 2 })) });
    // Where the depots stand does not matter here, only that there are more than enough.
    for (let i = 0; i < 25; i++) raise(w, 'depot');
    assert.equal(w.players[0].popCap, 200, `${count} players`);
  }
});

test('destroying your own tanks and Dozers frees their room under the tank limit', () => {
  const w = make(), p = w.players[0], h = hq(w), tank = w.addUnit('heavy', 0, h.x + 6, h.z), [dozer] = mine(w, 'dozer'); w.economy.update(0);
  const before = p.pop; w.commands.scrap(tank); w.commands.scrap(dozer); run(w, 1);
  assert.ok(!tank.alive && !dozer.alive); assert.equal(p.pop, before - UNITS.heavy.pop - UNITS.dozer.pop);
});
