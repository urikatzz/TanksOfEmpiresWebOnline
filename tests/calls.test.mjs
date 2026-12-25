import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { checksum } from '../src/core/checksum.js';
import { BUILDINGS, CALLS, TICK, UNITS } from '../src/core/config.js';
import { World } from '../src/core/World.js';
import { encode, execute } from '../src/net/wire.js';

/** Both sides can pay for whatever they call in. */
const make = (o = {}) => { const w = new World({ seed: 3, mapId: 'valley', players: [{ name: 'A', race: 'legion' }, { name: 'B', race: 'reapers' }], ...o }); for (const p of w.players) Object.assign(p.res, { timber: 2000, steel: 2000, oil: 2000 }); return w; };
const run = (w, s, ...bots) => { const end = w.time + s; while (w.time < end && w.victory.winner === null) { w.step(); for (const b of bots) b.update(TICK); } };
/** Open ground far from everybody. Trees and ore are cleared away. */
const field = (w) => {
  for (const n of [...w.nodes]) w.remove(n);
  const S = w.map.size, open = (x, z) => { for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (!w.nav.free(x + i, z + j)) return false; return w.buildings.every((b) => Math.hypot(b.x - x, b.z - z) > 26); };
  for (let z = 10; z < S - 10; z++) for (let x = 10; x < S - 10; x++) if (open(x, z)) return { x: x + 0.5, z: z + 0.5 };
  throw new Error('no open field');
};
/** A finished building of player p, wherever there is room for it. */
const raise = (w, p, type) => {
  const h = w.map.bases[p], { size } = BUILDINGS[type];
  for (let r = 6; r < 22; r++) for (let a = 0; a < 6.28; a += 0.2) { const cx = Math.round(h.x + Math.cos(a) * r), cz = Math.round(h.z + Math.sin(a) * r); if (!w.commands.placementError(type, p, cx, cz)) return w.addBuilding(type, p, cx, cz, true); }
  throw new Error(`no room for ${type} of size ${size}`);
};
const explore = (w) => { for (const e of w.vision.explored) e.fill(1); };
const dummy = (w, type, x, z, owner) => { const u = w.addUnit(type, owner, x, z); u.weapon = null; u.maxHp = u.hp = 1e6; return u; };
const full = (b) => { b.charge = CALLS[b.def.call].charge; };
const troops = (w, p) => w.units.filter((u) => u.owner === p && u.type === 'trooper').length;

test('each race has its own call, one building at a time', () => {
  const w = make(), [a, b] = w.players; assert.ok(a.race.has('bomber') && !a.race.has('jumptower')); assert.ok(b.race.has('jumptower') && !b.race.has('bomber'));
  for (const p of w.players) { p.age = 3; p.recomputeModifiers(); Object.assign(p.res, { timber: 9999, steel: 9999, oil: 9999 }); }
  const dozers = w.units.filter((u) => u.owner === 0 && u.def.worker), spot = raise(w, 0, 'bomber'); assert.match(w.commands.checkBuild(dozers, 'bomber', spot.cx + 8, spot.cz).reason, /already have a Bomber Command/);
  const rival = w.units.filter((u) => u.owner === 1 && u.def.worker); assert.match(w.commands.checkBuild(rival, 'bomber', 50, 50).reason, /Road Reapers cannot/); assert.match(w.commands.checkBuild(dozers, 'jumptower', 50, 50).reason, /Iron Legion cannot/);
  w.commands.scrap(spot); assert.ok(w.commands.build(dozers, 'bomber', spot.cx, spot.cz).ok, 'a lost one can be replaced');
  for (const type of ['bomber', 'jumptower']) assert.ok(CALLS[BUILDINGS[type].call], type); assert.equal(CALLS.paradrop.unit, 'trooper');
});

test('a call fills up over time, says when it is ready and starts again after use', () => {
  const w = make(), f = field(w), b = raise(w, 0, 'bomber'), { charge } = CALLS.airstrike; explore(w); let rang = 0; w.events.on('charged', ({ building }) => { assert.equal(building, b); rang++; });
  run(w, charge - 1); assert.equal(rang, 0); const early = w.commands.callIn(b, f.x, f.z); assert.equal(early.ok, false); assert.match(early.reason, /ready in 1s/); assert.equal(w.calls.flights.length, 0);
  run(w, 1.1); assert.equal(rang, 1); assert.equal(b.charge, charge); run(w, 5); assert.equal(rang, 1, 'rings once');
  assert.ok(w.commands.callIn(b, f.x, f.z).ok); assert.equal(w.commands.callIn(b, f.x, f.z).ok, false); run(w, 10); assert.ok(b.charge > 9 && b.charge < 11); assert.equal(w.calls.flights.length, 0, 'the planes have left');
  const site = raise(w, 1, 'jumptower'); site.complete = false; run(w, 2); assert.equal(site.charge, 0, 'nothing fills during construction');
});

test('bombs hurt enemies along the strip, spare friends and aircraft, and need explored ground', () => {
  const w = make(), f = field(w), b = raise(w, 0, 'bomber'); full(b); assert.match(w.commands.callIn(b, f.x, f.z).reason, /Unexplored/); explore(w); assert.match(w.commands.callIn(b, -4, f.z).reason, /Outside/);
  const foe = dummy(w, 'sidecar', f.x, f.z, 1), friend = dummy(w, 'battle', f.x + 1.5, f.z, 0), flyer = dummy(w, 'hornet', f.x, f.z + 1, 1), a = Math.atan2(f.x - b.x, f.z - b.z), side = dummy(w, 'sidecar', f.x + Math.cos(a) * 9, f.z - Math.sin(a) * 9, 1);
  assert.ok(w.commands.callIn(b, f.x, f.z).ok); run(w, CALLS.airstrike.delay - 0.2); assert.equal(foe.hp, foe.maxHp, 'there is time to get away'); assert.ok(w.vision.isVisible(0, f.x, f.z), 'the crews see the target'); run(w, 5);
  assert.ok(foe.maxHp - foe.hp > 120, `${foe.maxHp - foe.hp}`); for (const u of [friend, flyer, side]) assert.equal(u.hp, u.maxHp);
});

test('a strike wrecks a building or two but never a healthy HQ', () => {
  const w = make(), b = raise(w, 0, 'bomber'), hq = w.buildings.find((x) => x.owner === 1 && x.type === 'hq'); w.players[0].age = 4; w.players[0].mods.damage = 1.5; explore(w); full(b); assert.ok(w.commands.callIn(b, hq.x, hq.z).ok); run(w, 9);
  assert.ok(hq.hp < hq.maxHp * 0.9 && hq.hp > hq.maxHp * 0.6, `${hq.hp} of ${hq.maxHp}`);
});

test('the planes finish the job even if their base is gone', () => {
  const w = make(), f = field(w), b = raise(w, 0, 'bomber'), foe = dummy(w, 'battle', f.x, f.z, 1); explore(w); full(b); w.commands.callIn(b, f.x, f.z); run(w, 1); w.destroy(b, null); run(w, 8); assert.ok(foe.hp < foe.maxHp);
});

test('paratroopers land where they were sent, armed and ready', () => {
  const w = make(), f = field(w), b = raise(w, 1, 'jumptower'); explore(w); w.players[1].popCap = 50; for (let i = 0; i < 4; i++) raise(w, 1, 'depot'); w.step(); full(b); let landed = 0; w.events.on('landed', ({ unit, flight }) => { landed++; assert.equal(flight.type, 'paradrop'); assert.ok(w.nav.freeAt(unit.x, unit.z)); assert.ok(Math.hypot(unit.x - f.x, unit.z - f.z) < CALLS.paradrop.length); });
  const before = w.players[1].pop; assert.ok(w.commands.callIn(b, f.x, f.z).ok); run(w, 2); assert.equal(troops(w, 1), 0); assert.equal(w.players[1].pop, before + 8, 'they count while they fall'); run(w, 8); assert.equal(landed, 8); assert.equal(troops(w, 1), 8); assert.equal(w.players[1].pop, before + 8);
  const foe = dummy(w, 'battle', f.x + 2, f.z, 0); run(w, 5); assert.ok(foe.hp < foe.maxHp, 'they fight without being told');
});

test('the tank limit holds for jumpers, also on rocks and water', () => {
  const w = make(), f = field(w), b = raise(w, 1, 'jumptower'), p = w.players[1]; explore(w); w.step(); const room = p.popCap - p.pop; assert.ok(room > 0);
  for (let i = 0; i < room - 3; i++) w.addUnit('scrapper', 1, w.map.bases[1].x, w.map.bases[1].z); w.step(); full(b); assert.ok(w.commands.callIn(b, f.x, f.z).ok); run(w, 9); assert.equal(troops(w, 1), 3); assert.equal(p.pop, p.popCap);
  full(b); assert.match(w.commands.callIn(b, f.x, f.z).reason, /limit/); assert.ok(b.charge > 0, 'a refused call costs nothing');
});

test('calls travel over the wire, and only for the own building', () => {
  const w = make(), f = field(w), b = raise(w, 0, 'bomber'); explore(w); full(b); const order = encode('callIn', [b, f.x, f.z]); assert.equal(execute(w, w.players[1], order), null); assert.equal(execute(w, w.players[0], ['callIn', b.id, 'x', 3]), null); assert.equal(w.calls.flights.length, 0);
  const plain = w.buildings.find((x) => x.owner === 0 && x.type === 'hq'); assert.equal(execute(w, w.players[0], encode('callIn', [plain, f.x, f.z])).ok, false); assert.ok(execute(w, w.players[0], order).ok); assert.equal(w.calls.flights.length, 1);
});

test('equal worlds stay equal through a strike and a jump', () => {
  const play = () => { const w = make(), f = field(w), a = raise(w, 0, 'bomber'), b = raise(w, 1, 'jumptower'); explore(w); full(a); full(b); w.commands.callIn(b, f.x, f.z); run(w, 6); const mid = checksum(w); w.commands.callIn(a, f.x, f.z); run(w, 9); return [mid, checksum(w)]; };
  assert.deepEqual(play(), play()); const w = make(), b = raise(w, 0, 'bomber'), sum = checksum(w); b.charge = 9; assert.notEqual(checksum(w), sum);
});

test('jumpers land on their bikes and fight like the rest of the gang', () => {
  const w = make(), f = field(w), b = raise(w, 1, 'jumptower'); explore(w); w.players[1].popCap = 50; w.calls.launch(b, f.x, f.z); run(w, 9);
  const squad = w.units.filter((u) => u.type === 'trooper'); assert.equal(squad.length, 8); assert.ok(UNITS.trooper.momentum && UNITS.trooper.speed > UNITS.battle.speed);
  w.players[1].mods.nitro = 1; assert.ok(squad.every((u) => w.commands.hasNitro(u)), 'nitro is for every bike');
  const foe = dummy(w, 'heavy', f.x, f.z, 0), u = squad[0], calm = u.damageScale, open = u.exposure; w.commands.attack(squad, foe); let pace = 0, n = 0, hard = 0, safe = 1;
  run(w, 3); for (let i = 0; i < 200; i++) { w.step(); for (const q of squad) { pace += q.pace; n++; } hard = Math.max(hard, u.damageScale); safe = Math.min(safe, u.exposure); }
  assert.ok(pace / n > 0.4, `they keep riding: ${(pace / n).toFixed(2)}`); assert.ok(hard > calm && safe < open); assert.ok(foe.hp < foe.maxHp);
});

test('bots put up their call building and use it on something worthwhile', () => {
  const w = make(), bots = [new Bot(w, 0, 'hard'), new Bot(w, 1, 'hard')], used = [0, 0], built = [0, 0];
  w.events.on('called', ({ flight: f }) => { used[f.owner]++; assert.ok([...w.units, ...w.buildings].some((e) => e.team !== f.team && Math.hypot(e.x - f.x, e.z - f.z) < 8), 'there is an enemy under it'); });
  for (const p of w.players) { p.age = 3; p.recomputeModifiers(); } explore(w);
  const end = 420; while (w.time < end && w.victory.winner === null && !(used[0] && used[1])) { for (const p of w.players) Object.assign(p.res, { timber: 3000, steel: 3000, oil: 3000 }); w.step(); for (const b of bots) b.update(TICK); for (const b of w.buildings) if (b.def.call) { built[b.owner] = 1; if (b.complete && !b.charge) b.charge = CALLS[b.def.call].charge - 5; } }
  assert.deepEqual(built, [1, 1]); assert.ok(used[0] + used[1] > 0, `${used}`);
});

test('every building of a race has a button', async () => {
  const { HOTKEYS } = await import('../src/app/Actions.js'), w = make();
  for (const p of w.players) assert.ok(p.race.buildMenu.length + 2 <= HOTKEYS.length, 'with Stop and Destroy'); assert.equal(new Set(HOTKEYS).size, HOTKEYS.length);
});

test('a call is paid for when it is used, and a refused one is free', () => {
  const w = make(), f = field(w), b = raise(w, 0, 'bomber'), p = w.players[0], { cost } = CALLS.airstrike; explore(w); full(b); Object.assign(p.res, { timber: 0, steel: cost.steel, oil: cost.oil - 1 });
  const poor = w.commands.callIn(b, f.x, f.z); assert.match(poor.reason, /Not enough oil/); assert.equal(poor.short, 'oil'); assert.equal(p.res.steel, cost.steel); assert.equal(b.charge, CALLS.airstrike.charge); assert.equal(w.calls.flights.length, 0);
  p.res.oil = cost.oil; assert.ok(w.commands.callIn(b, f.x, f.z).ok); assert.deepEqual([p.res.steel, p.res.oil], [0, 0]);
});

/** Flak of player p in a ring around a spot. */
const battery = (w, p, f, n) => { for (let i = 0; i < n; i++) w.addBuilding('flak', p, Math.round(f.x + Math.cos(i * 1.6) * 5) - 1, Math.round(f.z + Math.sin(i * 1.6) * 5) - 1, true); };
const raid = (type, n) => {
  const w = make(), f = field(w), o = type === 'bomber' ? 0 : 1, b = raise(w, o, type), seen = { lost: 0, down: 0, all: 0 }; battery(w, 1 - o, f, n); w.players[o].popCap = 99;
  w.events.on('destroyed', ({ entity: e }) => { if (e.kind === 'plane') seen.lost++; }); w.events.on('impact', ({ kind }) => { if (kind === 'bomb') seen.down++; }); w.events.on('landed', () => { seen.down++; });
  const flight = w.calls.launch(b, f.x, f.z), ids = flight.planes.map((q) => q.id); seen.all = flight.drops.length; run(w, 12); assert.equal(w.calls.flights.length, 0); assert.ok(ids.every((id) => !w.byId.has(id)), 'no plane stays behind'); return { w, o, ...seen };
};
test('flak shoots planes down, and what they still carry is lost with them', () => {
  for (const type of ['bomber', 'jumptower']) {
    const calm = raid(type, 0), hot = raid(type, 4); assert.deepEqual([calm.lost, calm.down], [0, calm.all]);
    assert.ok(hot.lost > 0, type); assert.ok(hot.down < hot.all * 0.8, `${type}: ${hot.down} of ${hot.all}`); assert.equal(hot.w.players[1 - hot.o].stats.killed, hot.lost);
    hot.w.step(); const { pop } = hot.w.players[hot.o], units = hot.w.units.filter((u) => u.owner === hot.o).reduce((n, u) => n + u.def.pop, 0); assert.equal(pop, units, 'the lost jumpers no longer count');
  }
});

test('only guns that can hit aircraft fire at planes, and nobody drives after them', () => {
  const w = make(), f = field(w), b = raise(w, 0, 'bomber'), shot = new Set(); w.players[0].mods.damage = 0.001; w.events.on('fire', ({ shooter, target }) => { if (target.kind === 'plane') shot.add(shooter.type); });
  const scout = w.addUnit('sidecar', 1, f.x, f.z), quad = w.addUnit('quad', 1, f.x + 2, f.z), own = w.addUnit('scout', 0, f.x - 60 < 0 ? f.x + 9 : f.x - 9, f.z); w.remove(own);
  w.calls.launch(b, f.x, f.z); run(w, 11); assert.ok(shot.has('sidecar')); assert.ok(!shot.has('quad')); for (const u of [scout, quad]) assert.ok(u.alive && Math.hypot(u.x - f.x, u.z - f.z) < 4, u.type);
});

test('paratroopers fire slow rockets that also hurt whoever stands beside the target', () => {
  const w = make(), f = field(w), foe = dummy(w, 'heavy', f.x, f.z, 0), near = dummy(w, 'battle', f.x, f.z + 1.3, 0), far = dummy(w, 'battle', f.x, f.z + 4, 0), friend = dummy(w, 'sidecar', f.x, f.z - 1.3, 1), u = w.addUnit('trooper', 1, f.x - 5, f.z), fired = [], landed = [];
  w.events.on('fire', ({ kind }) => { assert.equal(kind, 'rocket'); fired.push(w.time); }); w.events.on('impact', ({ kind, target, shot }) => { assert.equal(kind, 'rocket'); assert.equal(target, foe); assert.ok(shot.dead); landed.push(w.time); });
  w.step(); w.commands.attack([u], foe); run(w, 14); assert.ok(fired.length >= 3, `${fired.length}`); assert.ok(landed.length >= fired.length - 1);
  const { reload, speed } = UNITS.trooper.weapon; assert.ok(speed < UNITS.quad.weapon.speed && reload > UNITS.trike.weapon.reload);
  for (let i = 1; i < fired.length; i++) assert.ok(fired[i] - fired[i - 1] > reload * 0.9, 'time to reload'); assert.ok(landed[0] - fired[0] > 0.3, 'it can be seen coming');
  const lost = (e) => e.maxHp - e.hp; assert.ok(lost(near) > 0 && lost(near) < lost(foe)); assert.equal(lost(far), 0); assert.equal(lost(friend), 0, 'friends are safe');
});

test('a rocket follows a target that drives away, and bursts where it was if it is gone', () => {
  const w = make(), f = field(w), foe = dummy(w, 'battle', f.x, f.z, 0), u = w.addUnit('trooper', 1, f.x - 5, f.z); let hit = null; w.events.on('impact', (e) => { hit ??= { x: e.x, z: e.z, target: e.target }; });
  const shoot = () => { hit = null; u.weapon.cooldown = 0; while (!w.weapons.projectiles.length) w.step(); }; w.step(); shoot(); foe.x = foe.px = f.x + 2; const { hp } = foe; run(w, 1.5); assert.equal(hit.target, foe); assert.ok(Math.abs(hit.x - foe.x) < 0.2); assert.ok(foe.hp < hp);
  foe.x = foe.px = f.x; shoot(); w.remove(foe); run(w, 1.5); assert.equal(hit.target, null); assert.ok(Math.abs(hit.x - f.x) < 0.2);
});
