import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Lobby } from '../src/net/Lobby.js';
import { Secret } from '../src/net/Secret.js';

/** A browser connection that gets introduced, but never finds a way through. */
class DeadEnd {
  static last = null;
  constructor() { DeadEnd.last = this; this.connectionState = 'new'; }
  createDataChannel() { return { readyState: 'connecting' }; }
  async setRemoteDescription() {}
  async setLocalDescription() { this.localDescription = { type: 'answer', sdp: '' }; queueMicrotask(() => queueMicrotask(() => this.onicecandidate?.({ candidate: null }))); }
  close() {}
  fail() { this.connectionState = 'failed'; this.onconnectionstatechange(); }
}

/** A guest who has just answered the host's offer. */
async function introduced(t) {
  const before = globalThis.RTCPeerConnection; globalThis.RTCPeerConnection = DeadEnd; t.after(() => { globalThis.RTCPeerConnection = before; });
  const code = 'ABCDEF', host = await Secret.create(), secret = await Secret.create(), lobby = new Lobby('Guest'), notices = [], sent = [];
  lobby.relay = { online: true, on() {}, off() {}, close() {}, send: (_, m) => sent.push(m) }; lobby.onNotice = (n) => notices.push(n);
  const a = lobby.attempt = { code, guest: 'GUESTGUEST', topic: 't', inbox: 't/g', secret, wait: performance.now() }; lobby.phase = 'joining';
  await lobby.fromHost({ t: 'offer', key: host.publicKey, box: await (await host.with(secret.publicKey, code)).seal({ type: 'offer', sdp: '' }) }, a);
  assert.deepEqual(sent.map((m) => m.t), ['answer']); return { lobby, a, notices };
}

test('a guest who cannot get through is told what to check', async (t) => {
  const { lobby, notices } = await introduced(t); DeadEnd.last.fail();
  assert.equal(lobby.phase, 'browse'); assert.equal(notices.length, 1); assert.match(notices[0], /Local Network/); assert.match(notices[0], /firewall/); assert.match(notices[0], /hotspot/);
});

test('a connection that never decides gives the same advice', async (t) => {
  const { lobby, a, notices } = await introduced(t); lobby.knock(a.offered + 19000); assert.equal(notices.length, 0, 'still trying');
  lobby.knock(a.offered + 21000); assert.equal(lobby.phase, 'browse'); assert.equal(notices.length, 1); assert.match(notices[0], /Local Network/);
});
