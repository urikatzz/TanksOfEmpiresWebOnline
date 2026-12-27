import assert from 'node:assert/strict';
import test from 'node:test';
import { Bot } from '../src/ai/Bot.js';
import { BotMatch } from '../src/app/matches.js';
import { HUNT, TICK } from '../src/core/config.js';
import { World } from '../src/core/World.js';
import { Lobby } from '../src/net/Lobby.js';
import { BUILD } from '../src/net/protocol.js';
import { gather, makeNet, party } from './party.mjs';

const hunt = (minutes = 5, seed = 11, more = {}) => new World({ seed, mapId: 'valley', hunt: minutes, players: [{ name: 'A', race: 'legion' }, { name: 'B', race: 'reapers' }], ...more });
const listen = (world) => { const seen = []; for (const e of ['lastMinute', 'overtime']) world.events.on(e, () => seen.push(e)); world.events.on('gameOver', (r) => seen.push(r)); return seen; };
/** Lets the clock run without the battle around it. */
const wind = (world, seconds) => { for (let t = 0; t < seconds && world.victory.winner === null; t += 1) world.hunt.update(1); };
const kill = (world, player, n = 1) => { while (n--) world.herd.shoot(world.herd.sheep.find((s) => s.alive), { player: world.players[player] }); };
const until = (world, seconds, done) => { const end = world.time + seconds; while (world.time < end && !done()) world.step(); };

test('when time is up, the side with more sheep wins', () => {
  for (const minutes of HUNT.minutes) {
    const world = hunt(minutes), seen = listen(world); kill(world, 0, 2); kill(world, 1, 3); assert.deepEqual([world.hunt.score(0), world.hunt.score(1)], [2, 3]);
    wind(world, minutes * 60 - 1); assert.deepEqual(seen, ['lastMinute']); wind(world, 5); assert.deepEqual(seen, ['lastMinute', { winner: 1, reason: 'hunt' }]);
  }
});

test('with a tie the next sheep decides', () => {
  const world = hunt(), seen = listen(world); kill(world, 0); kill(world, 1); wind(world, 400); assert.deepEqual(seen, ['lastMinute', 'overtime']); assert.equal(world.victory.winner, null);
  kill(world, 0); wind(world, 2); assert.deepEqual(seen.at(-1), { winner: 0, reason: 'hunt' });
});

test('allies hunt for the same score', () => {
  const world = hunt(5, 3, { players: [0, 0, 1, 1].map((team, i) => ({ name: `P${i}`, team, race: 'legion' })) }); kill(world, 0); kill(world, 1, 2); kill(world, 3); assert.deepEqual([world.hunt.score(0), world.hunt.score(1)], [3, 1]);
});

test('losing the last HQ still ends a hunt at once, whatever the score', () => {
  const world = hunt(), seen = listen(world); kill(world, 0, 5); world.destroy(world.buildings.find((b) => b.owner === 0 && b.type === 'hq'), null); until(world, 3, () => world.victory.winner !== null);
  assert.deepEqual(seen, [{ winner: 1, reason: 'conquest' }]);
});

test('an ordinary battle has no clock', () => { const world = hunt(0); assert.equal(world.hunt, null); });

/** Some of our tanks next to a flock, with the machines of both bases out of the way. */
const field = (minutes, types) => {
  const world = hunt(minutes); for (const u of [...world.units]) world.remove(u);
  const f = world.herd.flocks[2], spot = world.nav.nearestFree(f.x + 3, f.z), units = types.map((t) => world.addUnit(t, 0, spot.x, spot.z)); world.vision.refresh();
  return { world, units, flock: world.herd.sheep.filter((s) => s.flock === f) };
};

test('one order works through a flock in a hunt, but means a single sheep elsewhere', () => {
  const run = (minutes) => { const { world, units: [u], flock } = field(minutes, ['battle']); let shots = 0; world.herd.events.on('blasted', () => shots++); world.commands.attack([u], flock[0]); until(world, 60, () => u.idle); assert.ok(u.idle); return shots; };
  assert.ok(run(5) >= 4); assert.ok(run(0) <= 2);
});

test('hunters of one side pick different sheep', () => {
  const { world, units, flock } = field(5, ['battle', 'battle', 'battle']); world.commands.attack(units, flock[0]); assert.equal(new Set(units.map((u) => u.order.quarry)).size, 3);
});

test('a queued order comes after one sheep, and stop ends a hunt', () => {
  const { world, units: [u], flock } = field(5, ['battle']); world.commands.attack([u], flock[0]); world.commands.move([u], u.x + 1, u.z, true); until(world, 30, () => u.order?.name === 'move'); assert.equal(u.order.name, 'move');
  world.commands.attack([u], world.herd.sheep.find((s) => world.vision.canSee(0, s))); world.commands.stop([u]); assert.ok(u.idle); assert.equal(u.weapon.forcedId, 0);
});

test('a hunter shoots back at a tank in range, then hunts on', () => {
  const { world, units: [u], flock } = field(5, ['heavy']); world.commands.attack([u], flock[0]); const p = world.nav.nearestFree(u.x + 2, u.z + 2), foe = world.addUnit('scout', 1, p.x, p.z); world.vision.refresh();
  until(world, 30, () => !foe.alive); assert.ok(!foe.alive); const score = world.hunt.score(0); until(world, 20, () => world.hunt.score(0) > score); assert.ok(world.hunt.score(0) > score);
});

test('flocks come back sooner in a hunt', () => { const plain = hunt(0), timed = hunt(5); assert.equal(timed.herd.rest, HUNT.restock); assert.ok(plain.herd.rest > timed.herd.rest); });

const duel = (minutes, levels, seed) => { const world = hunt(minutes, seed), bots = levels.map((l, i) => new Bot(world, i, l)); while (world.victory.winner === null && world.time < minutes * 60 + 60) { world.step(); for (const b of bots) b.update(TICK); } return world; };

test('bots hunt from the first minute to the last', () => {
  const world = duel(5, ['normal', 'normal'], 4); assert.notEqual(world.victory.winner, null); for (const t of [0, 1]) assert.ok(world.hunt.score(t) > 100, `${world.hunt.score(t)}`); assert.ok(world.herd.sheep.length > 40, 'sheep are left');
});

test('a General out-hunts a Recruit from either side', () => { for (const [levels, best] of [[['hard', 'easy'], 0], [['easy', 'hard'], 1]]) { const world = duel(10, levels, 2); assert.equal(world.victory.winner, best); assert.ok(world.hunt.score(best) > world.hunt.score(1 - best)); } });

test('bots chase only sheep they can see', () => {
  const world = hunt(5, 6), bot = new Bot(world, 0, 'hard'), attack = world.commands.attack.bind(world.commands); let sent = 0;
  world.commands.attack = (units, t, append) => { if (t.kind === 'sheep') { sent++; assert.ok(world.vision.canSee(0, t)); } return attack(units, t, append); };
  while (world.time < 120) { world.step(); bot.update(TICK); } assert.ok(sent > 0);
});

test('the setup screen starts a hunt, and an older saved setup an ordinary battle', () => {
  const setup = { level: 'easy', map: 'valley', color: 'blue', race: 'legion' }; assert.equal(new BotMatch({ ...setup, hunt: '10' }).world.hunt.left, 600); assert.equal(new BotMatch({ ...setup, hunt: '0' }).world.hunt, null); assert.equal(new BotMatch(setup).world.hunt, null);
});

test('rooms: the host picks the goal, and everybody has to agree again', () => {
  const net = makeNet(), { host, rooms: [, g] } = gather({ net, guests: 1, size: 2 }); assert.equal(g.hunt, 0); g.setReady(true); net.settle(); assert.ok(host.canStart);
  host.setHunt(10); net.settle(); assert.equal(g.hunt, 10); assert.ok(!host.canStart && !g.ready); for (const bad of [7, -5, '5', null, undefined, NaN]) host.setHunt(bad); assert.equal(host.hunt, 10);
  g.setReady(true); net.settle(); host.start(5); net.settle(); assert.deepEqual([host.session.hunt, g.session.hunt], [10, 10]);
});

test('a guest ignores a hunt of odd length', () => {
  const net = makeNet(), { rooms: [, g], ends: [[a]] } = gather({ net, guests: 1 }), seats = [{ kind: 'person', name: 'H', host: true }, { kind: 'person', name: 'G' }], ok = { k: 'start', n: 1, seed: 1, map: 'valley', hunt: 5, delay: 3, seats, you: 1 }; g.setReady(true); net.settle();
  for (const bad of [1e9, -1, 0.5, 'x', undefined]) { a.send({ ...ok, hunt: bad }); net.settle(); assert.equal(g.session, null, String(bad)); } a.send(ok); net.settle(); assert.equal(g.session.hunt, 5);
});

test('the public list says which rooms are for hunting', () => {
  const lobby = new Lobby('Me'), room = { code: 'ABCDEF', name: 'H', map: 'valley', size: 2, free: 1, v: BUILD }; lobby.heard({ ...room, hunt: 3 }); lobby.heard(room); assert.equal(lobby.listings.length, 0);
  lobby.heard({ ...room, hunt: 15 }); assert.equal(lobby.listings[0].hunt, 15); lobby.heard({ ...room, hunt: 0 }); assert.equal(lobby.listings[0].hunt, 0);
});

test('an online hunt stays identical for everyone and ends with the same winner', () => {
  const r = party({ seed: 17, guests: 1, hunt: 5, map: 'mesa', minutes: 7, bots: { 2: 'normal', 3: 'normal' } }); assert.equal(r.results.length, 2); const [a, b] = r.results, n = Math.min(a.marks.length, b.marks.length);
  assert.ok(n >= 10); assert.deepEqual(a.marks.slice(0, n), b.marks.slice(0, n)); assert.notEqual(a.winner, null); assert.equal(a.winner, b.winner); assert.ok(r.people[0].world.players.every((p) => p.stats.sheep > 20));
});
