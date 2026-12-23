import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gather, makeNet } from './party.mjs';

test('rooms: seats, readiness and who may do what', () => {
  const net = makeNet(), { host, rooms: [, a, b], notices, closed } = gather({ net, guests: 2 });
  assert.deepEqual(a.seats.map((s) => s.name ?? s.kind), ['P0', 'P1', 'P2', 'open']); assert.equal(a.mine, 1); assert.equal(host.canStart, false);
  a.setReady(true); b.setReady(true); net.settle(); assert.ok(host.canStart && a.ready);
  host.setSeat(3, 'brutal'); net.settle(); assert.ok(!host.canStart && !a.ready, 'a change means agreeing again'); assert.equal(b.seats[3].level, 'brutal'); assert.equal(host.hasSpace, false);
  a.sit(3); a.sit(0); a.sit(-1); a.sit('x'); host.setSeat(1, 'easy'); host.setSize(2); net.settle(); assert.deepEqual([a.mine, b.mine, host.size], [1, 2, 4]);
  host.setSeat(3, 'open'); a.sit(3); net.settle(); assert.deepEqual([a.mine, host.seats[1].kind], [3, 'open']); host.sit(1); net.settle(); assert.equal(host.mine, 1); assert.equal(b.seats[1].host, true);
  host.remove(3); net.settle(); assert.equal(closed[1], 'removed'); assert.match(notices.at(-1), /P1 was removed/); host.setSize(2); net.settle(); assert.deepEqual(b.seats.map((s) => s.name), ['P0', 'P2']);
  b.setReady(true); net.settle(); host.start(5); net.settle(); assert.equal(b.session.seed, 5); assert.deepEqual([host.session.me, b.session.me, b.session.host], [0, 1, 0]);
});

test('a guest ignores a battle or a room that makes no sense', () => {
  const net = makeNet(), { rooms: [, g], ends: [[a]] } = gather({ net, guests: 1 }), seats = [{ kind: 'person', name: 'H', host: true }, { kind: 'person', name: 'G' }], ok = { k: 'start', n: 1, seed: 1, map: 'valley', delay: 3, seats, you: 1 };
  a.send(ok); net.settle(); assert.equal(g.session, null, 'not ready yet'); g.setReady(true); net.settle();
  for (const bad of [{ seats: [] }, { seats: [seats[0], { kind: 'bot', level: '__proto__' }] }, { you: 0 }, { you: 9 }, { delay: 0 }, { delay: 1e9 }, { map: 'constructor' }, { seed: 'x' }]) { a.send({ ...ok, ...bad }); net.settle(); assert.equal(g.session, null, JSON.stringify(bad)); }
  a.send(ok); net.settle(); assert.ok(g.session);
});
