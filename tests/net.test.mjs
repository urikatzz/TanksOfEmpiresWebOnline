import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atan2, cos, hypot, sin } from '../src/core/dmath.js';
import { POP_LIMIT } from '../src/core/config.js';
import { World } from '../src/core/World.js';
import { Lockstep } from '../src/net/Lockstep.js';
import { PacketReader, publishPacket, readPublish } from '../src/net/Mqtt.js';
import { cleanName, parseCode, randomCode } from '../src/net/protocol.js';
import { roomTopic, Secret } from '../src/net/Secret.js';
import { COMMANDS, encode, execute } from '../src/net/wire.js';
import { checksum } from '../src/core/checksum.js';

const make = () => new World({ seed: 3, mapId: 'valley', players: [{ name: 'A' }, { name: 'B' }] });
const of = (w, p, type) => w.units.filter((u) => u.owner === p && (!type || u.type === type));

test('our own trigonometry agrees with the built-in one', () => {
  for (let i = -5000; i < 5000; i++) { const a = i * 0.0137, b = (i * 7919) % 613 - 300; for (const [x, y] of [[sin(a), Math.sin(a)], [cos(a), Math.cos(a)], [atan2(a, b), Math.atan2(a, b)], [hypot(a, b), Math.hypot(a, b)]]) assert.ok(Math.abs(x - y) < 1e-12, `${a} ${b}`); }
});

test('packed orders survive the trip and do what they say', () => {
  const w = make(), d = of(w, 0, 'dozer'), ore = w.economy.nearestNode('ore', d[0].x, d[0].z, 40);
  execute(w, w.players[0], JSON.parse(JSON.stringify(encode('gather', [d, ore, false])))); assert.ok(d.every((u) => u.order?.name === 'gather'));
  const hq = w.buildings.find((b) => b.owner === 0); assert.ok(execute(w, w.players[0], encode('train', [hq, 'dozer'])).ok); assert.equal(hq.queue.length, 1);
});

test('nobody can command, demolish or spend for the other side', () => {
  const w = make(), before = checksum(w), theirs = of(w, 0), hq = w.buildings.find((b) => b.owner === 0), cheat = w.players[1];
  for (const order of [encode('move', [theirs, 5, 5, false]), encode('scrap', [hq]), encode('train', [hq, 'dozer']), encode('stop', [theirs]), encode('advanceAge', [hq]), encode('build', [theirs, 'depot', 20, 20, false])]) assert.equal(execute(w, cheat, order), null);
  assert.equal(checksum(w), before);
});

test('garbage from the network never throws and never changes the battle', () => {
  const w = make(), before = checksum(w), junk = [undefined, null, NaN, Infinity, -1, 1e99, 0.5, 'x', '__proto__', 'constructor', [], {}, [null], [[]], [1e9], { length: 5 }, true];
  for (const v of [...junk, ['__proto__'], ['constructor', 1], ['toString']]) assert.equal(execute(w, w.players[1], v), null);
  for (const name of Object.keys(COMMANDS)) if (name !== 'surrender') for (const a of junk) for (const b of junk) execute(w, w.players[1], [name, a, b, a, b, a]);
  assert.equal(checksum(w), before);
});

test('a peer that sends turns out of order, too early or too big is cut off', () => {
  for (const bad of [{ t: 5, c: [] }, { t: 3, c: 'x' }, { t: 3, c: Array(500).fill(['hold', []]) }, { t: '3', c: [] }, {}]) { let why = null; const l = new Lockstep({ world: make(), me: 0, delay: 3, send() {}, onFault: (x) => { why = x; } }); l.receive(1, bad); assert.equal(why, 'protocol'); assert.equal(l.step(), false); }
});

test('the battle waits for the other side instead of running ahead', () => {
  const sent = [], l = new Lockstep({ world: make(), me: 0, delay: 3, send: (t) => sent.push(t) }); let n = 0; while (l.step()) n++;
  assert.equal(n, 6); assert.deepEqual(sent.map((t) => t.t), [3, 4, 5]); l.receive(1, { t: 3, c: [] }); assert.equal(l.step(), true);
});

test('orders refused locally are not sent, and queued ones count towards a building', () => {
  const w = make(), l = new Lockstep({ world: w, me: 0, delay: 3, send() {} }), hq = w.buildings.find((b) => b.owner === 0);
  assert.equal(l.commands.train(hq, 'titan').ok, false); assert.equal(l.commands.outbox.length, 0); assert.ok(l.commands.train(hq, 'dozer').ok); assert.equal(l.commands.queued(hq), 1); assert.equal(hq.queue.length, 0); l.step(); assert.equal(l.commands.queued(hq), 1);
});

test('surrender ends the battle for the one who asked', () => { const w = make(); execute(w, w.players[1], ['surrender']); assert.equal(w.victory.winner, 0); });

test('relay packets are cut correctly however they arrive', () => {
  const long = 'é'.repeat(300), stream = [...publishPacket('a/b', '{"x":1}'), ...publishPacket('a/c', long)];
  for (const size of [1, 7, 130, 5000]) { const r = new PacketReader(), got = []; for (let i = 0; i < stream.length; i += size) got.push(...r.push(Uint8Array.from(stream.slice(i, i + size))).map((p) => readPublish(p))); assert.deepEqual(got, [{ topic: 'a/b', payload: '{"x":1}' }, { topic: 'a/c', payload: long }]); }
  assert.throws(() => new PacketReader(100).push(publishPacket('t', 'y'.repeat(500))));
});

test('codes and names from strangers are cleaned up', () => {
  const c = randomCode(); assert.equal(parseCode(c), c); assert.equal(parseCode(` ${c.slice(0, 3)}-${c.slice(3).toLowerCase()} `), c); assert.equal(parseCode(`https://x.io/game/#join-${c}`), c);
  for (const bad of ['', null, 'ABC', 'ABCDE0', 'ABCDEFGH', {}]) assert.equal(parseCode(bad), null);
  assert.equal(cleanName('  Bad\u202e\n\u0000 name  '), 'Bad name'); assert.equal(cleanName({}), 'Commander'); assert.equal(cleanName('x'.repeat(99)).length, 18);
});

test('only the two players can read the introduction', async () => {
  const a = await Secret.create(), b = await Secret.create(), c = await Secret.create(), code = 'ABCDEF', box = await (await a.with(b.publicKey, code)).seal({ sdp: '10.0.0.1' });
  assert.ok(!box.includes('10.0')); assert.deepEqual(await (await b.with(a.publicKey, code)).open(box), { sdp: '10.0.0.1' });
  await assert.rejects(async () => (await c.with(a.publicKey, code)).open(box)); await assert.rejects(async () => (await b.with(a.publicKey, 'ZZZZZZ')).open(box));
  assert.ok(!(await roomTopic('t', code)).includes(code));
});

test('one order can move a whole army at the tank limit', () => {
  const w = make(), h = w.buildings.find((b) => b.owner === 0); while (of(w, 0).length < POP_LIMIT) w.addUnit('scout', 0, h.x + 5, h.z);
  const all = of(w, 0); execute(w, w.players[0], JSON.parse(JSON.stringify(encode('move', [all, 30, 30, false])))); assert.ok(all.every((u) => u.order?.name === 'move'));
});
