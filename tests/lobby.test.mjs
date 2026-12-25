import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Lobby } from '../src/net/Lobby.js';
import { Secret } from '../src/net/Secret.js';

/** A browser connection that gets introduced, but never finds a way through. */
class DeadEnd {
  static last = null;
  constructor() { DeadEnd.last = this; this.connectionState = 'new'; }
  createDataChannel() { return this.channel = { readyState: 'connecting' }; }
  async setRemoteDescription() {}
  async setLocalDescription() { this.localDescription = { type: 'answer', sdp: '' }; queueMicrotask(() => queueMicrotask(() => this.onicecandidate?.({ candidate: null }))); }
  close() {}
  fail() { this.connectionState = 'failed'; this.onconnectionstatechange(); }
}

const code = 'ABCDEF', tick = () => new Promise((r) => setTimeout(r, 1));

/** A guest at the door of a room, with a host who answers every knock when told to. */
async function guest(t) {
  const before = globalThis.RTCPeerConnection; globalThis.RTCPeerConnection = DeadEnd; t.after(() => { globalThis.RTCPeerConnection = before; });
  const host = await Secret.create(), lobby = new Lobby('Guest'), notices = [], sent = [], inboxes = new Set();
  lobby.relay = { online: true, on: (topic) => inboxes.add(topic), off: (topic) => inboxes.delete(topic), close() {}, send: (_, m) => sent.push(m) }; lobby.onNotice = (n) => notices.push(n);
  await lobby.join(code);
  const introduce = async () => {
    while (!lobby.attempt.inbox) await tick();
    const a = lobby.attempt; lobby.knock(performance.now()); const m = sent.at(-1); assert.deepEqual([m.t, m.from], ['knock', a.guest]);
    await lobby.fromHost({ t: 'offer', key: host.publicKey, box: await (await host.with(m.key, code)).seal({ type: 'offer', sdp: '' }) }, a); assert.equal(sent.at(-1).t, 'answer'); return a;
  };
  return { lobby, notices, inboxes, introduce };
}

test('a guest who cannot get through tries again, then is told what to check', async (t) => {
  const { lobby, notices, inboxes, introduce } = await guest(t), guests = new Set();
  for (const n of [2, 3]) { guests.add((await introduce()).guest); DeadEnd.last.fail(); assert.equal(lobby.phase, 'joining'); assert.match(notices.at(-1), new RegExp(`${n} of 3`)); }
  guests.add((await introduce()).guest); assert.equal(guests.size, 3, 'the host sees a new guest each time'); assert.equal(inboxes.size, 1, 'old inboxes are closed');
  DeadEnd.last.fail(); assert.equal(lobby.phase, 'browse'); assert.equal(notices.length, 3); for (const advice of [/Local Network/, /firewall/, /hotspot/]) assert.match(notices.at(-1), advice);
});

test('early tries are cut short, the last one gets more time', async (t) => {
  const { lobby, notices, introduce } = await guest(t);
  for (const n of [2, 3]) { const a = await introduce(); lobby.knock(a.offered + 8000); assert.equal(lobby.attempt, a, 'still trying'); lobby.knock(a.offered + 9500); assert.equal(lobby.attempt.n, n); }
  const a = await introduce(); lobby.knock(a.offered + 19000); assert.equal(lobby.phase, 'joining'); lobby.knock(a.offered + 21000); assert.equal(lobby.phase, 'browse'); assert.match(notices.at(-1), /Local Network/);
});

test('cancelling between tries stops them', async (t) => {
  const { lobby, notices, introduce } = await guest(t); await introduce(); DeadEnd.last.fail(); lobby.leave(); lobby.browse(); await tick(); await tick();
  assert.equal(lobby.phase, 'browse'); assert.equal(lobby.attempt, null); assert.equal(notices.length, 1);
});

test('a link that opens late is kept while the host shows the room', async (t) => {
  const { lobby, introduce } = await guest(t), a = await introduce(); a.peer.channel.onopen(); t.after(() => a.peer.close());
  lobby.knock(a.offered + 9500); assert.equal(lobby.attempt, a);
});
