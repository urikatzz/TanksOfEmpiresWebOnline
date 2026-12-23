import { MAPS } from '../core/MapGenerator.js';
import { Heartbeat } from './Heartbeat.js';
import { Peer } from './Peer.js';
import { Relay } from './Relay.js';
import { roomTopic, Secret } from './Secret.js';
import { BUILD, cleanName, parseCode, randomCode } from './protocol.js';

const BASE = 'tanks-of-empires/v1', LOBBY = `${BASE}/lobby`;
const ANNOUNCE_MS = 2000, LISTING_MS = 7000, KNOCK_MS = 2000, NO_ANSWER_MS = 10000, CONNECT_MS = 20000, MAX_PENDING = 4, MAX_LISTED = 40;
const GUEST_ID = /^[A-Z2-9]{10}$/;
const isMap = (m) => typeof m === 'string' && Object.hasOwn(MAPS, m);

/** One battle seen from one side: who plays, on what, and a pipe for turns. */
class Session {
  constructor(peer, setup) { Object.assign(this, setup); this.peer = peer; this.onTurn = this.onEnd = () => {}; }
  send(turn) { this.peer.send({ k: 'turn', n: this.n, ...turn }); }
}

/**
 * Finds opponents and prepares battles. Public relays carry the list of open rooms and a sealed
 * introduction; from then on the two browsers talk directly and the relay is dropped.
 * Screens read the public fields and are told about changes through onChange.
 */
export class Lobby {
  constructor(name) {
    this.name = cleanName(name); this.phase = 'closed'; this.rooms = new Map(); this.room = null; this.peer = null; this.session = null; this.matches = 0;
    this.pending = new Map(); this.onChange = this.onStart = this.onNotice = () => {};
  }
  get online() { return this.relay?.online ?? false; }
  get listings() { return [...this.rooms.values()].sort((a, b) => a.since - b.since); }

  /* ---- coming and going ---- */
  open() { if (this.phase === 'closed') this.browse(); }
  browse() { this.phase = 'browse'; this.room = null; this.connectRelay(); this.relay.on(LOBBY, (m) => this.heard(m)); this.changed(); }
  close() { this.leave(); this.dropRelay(); this.phase = 'closed'; this.rooms.clear(); }
  rename(name) { this.name = cleanName(name); }
  changed() { this.onChange(); }

  connectRelay() { this.relay ??= new Relay(() => this.changed()); this.beat ??= new Heartbeat(500, () => this.tick()); }
  dropRelay() { this.relay?.close(); this.relay = null; this.beat?.stop(); this.beat = null; }

  tick() {
    const now = performance.now(); let stale = false;
    for (const [code, r] of this.rooms) if (now - r.heard > LISTING_MS) { this.rooms.delete(code); stale = true; }
    if (stale) this.changed();
    for (const [id, p] of this.pending) if (now - p.since > CONNECT_MS) { this.pending.delete(id); p.peer?.close(); }
    if (this.phase === 'room' && this.room.host && !this.peer && this.room.isPublic && now >= (this.announceAt ?? 0)) { this.announceAt = now + ANNOUNCE_MS; this.announce(); }
    if (this.phase === 'joining') this.knock(now);
  }

  /* ---- the public list ---- */
  announce(gone = false) { this.relay?.send(LOBBY, gone ? { gone: this.room.code } : { code: this.room.code, name: this.name, map: this.room.map, v: BUILD }); }
  heard(m) {
    if (typeof m.gone === 'string') { if (this.rooms.delete(m.gone)) this.changed(); return; }
    const code = parseCode(m.code); if (!code || m.v !== BUILD || !isMap(m.map) || code === this.room?.code) return;
    const old = this.rooms.get(code), now = performance.now(); if (!old && this.rooms.size >= MAX_LISTED) return;
    const next = { code, name: cleanName(m.name), map: m.map, heard: now, since: old?.since ?? now }; this.rooms.set(code, next);
    if (!old || old.name !== next.name || old.map !== next.map) this.changed();
  }

  /* ---- hosting ---- */
  async host(map, isPublic) {
    const code = randomCode(); this.room = { code, map, isPublic, host: true, foe: null, ready: false }; this.phase = 'room'; this.announceAt = 0; this.changed();
    const room = this.room; [room.topic, room.secret] = await Promise.all([roomTopic(BASE, code), Secret.create()]);
    if (this.room === room) this.answerDoor();
  }
  answerDoor() { this.connectRelay(); this.relay.on(LOBBY, (m) => this.heard(m)); this.relay.on(this.room.topic, (m) => this.atDoor(m).catch(() => { /* garbled or hostile: ignore */ })); }
  async atDoor(m) {
    const { room } = this; if (typeof m.from !== 'string' || !GUEST_ID.test(m.from) || !room?.host) return;
    const reply = (msg) => this.relay?.send(`${room.topic}/${m.from}`, msg), known = this.pending.get(m.from);
    if (m.t === 'knock') {
      if (m.v !== BUILD) { reply({ t: 'no', why: 'version' }); return; }
      if (this.peer) { reply({ t: 'no', why: 'full' }); return; }
      if (known) { if (known.offer) reply(known.offer); return; }
      if (this.pending.size >= MAX_PENDING || typeof m.key !== 'string') return;
      const entry = { since: performance.now() }; this.pending.set(m.from, entry);
      entry.box = await room.secret.with(m.key, room.code); entry.peer = new Peer();
      entry.peer.onOpen = () => { this.pending.delete(m.from); this.admit(entry.peer, room); };
      entry.peer.onClose = () => this.pending.delete(m.from);
      entry.offer = { t: 'offer', key: room.secret.publicKey, box: await entry.box.seal(await entry.peer.describe()) }; reply(entry.offer);
    } else if (m.t === 'answer' && known?.box && !known.answered) {
      const d = await known.box.open(m.box); if (d?.type !== 'answer') return; known.answered = true; await known.peer.accept(d);
    }
  }
  admit(peer, room) {
    if (this.peer || this.room !== room) { peer.close({ k: 'no' }); return; }
    if (room.isPublic) this.announce(true);
    this.enter(peer); this.changed();
  }
  setMap(map) { if (this.room?.host && isMap(map)) { this.room.map = map; if (this.room.foe) this.room.foe.ready = false; this.peer?.send({ k: 'map', map }); this.announceAt = 0; this.changed(); } }
  get canStart() { return !!(this.room?.host && this.room.foe?.ready && this.peer?.open); }
  start() {
    if (!this.canStart) return;
    // Orders wait just long enough for the slower direction of the connection, plus a cushion.
    const delay = Math.min(8, Math.max(2, Math.ceil((this.peer.rtt / 2 + 50) / 100) + 1));
    const setup = { n: ++this.matches, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 2, map: this.room.map, delay };
    this.peer.send({ k: 'start', ...setup }); this.begin(setup);
  }

  /* ---- joining ---- */
  async join(text) {
    const code = parseCode(text); if (!code) { this.onNotice('A room code has six letters and digits'); return; }
    this.connectRelay(); const room = { code, host: false, foe: null, ready: false, map: 'valley', guest: randomCode(10), started: null }; this.room = room; this.phase = 'joining'; this.changed();
    [room.topic, room.secret] = await Promise.all([roomTopic(BASE, code), Secret.create()]); if (this.room !== room) return;
    room.inbox = `${room.topic}/${room.guest}`; room.wait = performance.now(); this.relay.on(room.inbox, (m) => this.fromHost(m, room).catch(() => { /* garbled or hostile: ignore */ }));
  }
  knock(now) {
    const { room } = this; if (!room.inbox) return;
    if (room.offered ? now - room.offered > CONNECT_MS : now - room.wait > NO_ANSWER_MS) { this.giveUp(room.offered ? 'Your networks do not allow a direct connection. Try another network, such as a phone hotspot.' : this.online ? 'Nobody answered. The room may be full or closed.' : 'The lobby cannot be reached. Check your connection.'); return; }
    if (!room.offered && this.online && now >= (room.knockAt ?? 0)) { room.knockAt = now + KNOCK_MS; this.relay.send(room.topic, { t: 'knock', from: room.guest, key: room.secret.publicKey, v: BUILD }); }
  }
  async fromHost(m, room) {
    if (this.room !== room || this.phase !== 'joining') return;
    if (m.t === 'no') { this.giveUp(m.why === 'version' ? 'You two have different versions of the game. Reload the page on both sides.' : 'That room is already full.'); return; }
    if (m.t !== 'offer' || room.offered || typeof m.key !== 'string') return;
    const box = await room.secret.with(m.key, room.code), d = await box.open(m.box); if (d?.type !== 'offer' || room.offered) return;
    room.offered = performance.now(); const peer = room.peer = new Peer();
    peer.onOpen = () => { if (this.room === room) this.enter(peer); else peer.close(); };
    peer.onClose = () => { if (this.room === room && this.phase === 'joining') this.giveUp('The connection failed. Try again.'); };
    await peer.accept(d); this.relay?.send(room.topic, { t: 'answer', from: room.guest, box: await box.seal(await peer.describe()) });
  }
  giveUp(why) { this.room?.peer?.close(); this.browse(); this.onNotice(why); }

  /* ---- together in a room ---- */
  enter(peer) {
    this.peer = peer; peer.onMessage = (m) => this.fromPeer(m); peer.onClose = () => this.parted('lost');
    for (const p of this.pending.values()) p.peer?.close(); this.pending.clear();
    peer.send({ k: 'hello', name: this.name, map: this.room.host ? this.room.map : undefined });
  }
  fromPeer(m) {
    const { room } = this; if (!room) return;
    if (m.k === 'turn') { if (this.session && m.n === this.session.n) this.session.onTurn(m); return; }
    if (m.k === 'hello' && !room.foe) { room.foe = { name: cleanName(m.name), ready: false }; if (!room.host && isMap(m.map)) room.map = m.map; this.phase = 'room'; this.dropRelay(); this.rooms.clear(); }
    else if (m.k === 'bye') { this.peer.close(); this.parted('left'); return; }
    else if (m.k === 'no' && !room.host) { this.peer = null; this.giveUp('That room is already full.'); return; }
    else if (m.k === 'map' && !room.host && isMap(m.map)) { room.map = m.map; room.ready = false; }
    else if (m.k === 'ready' && room.host && room.foe) room.foe.ready = m.on === true;
    else if (m.k === 'start' && !room.host && room.ready && isMap(m.map) && Number.isInteger(m.n) && Number.isInteger(m.seed) && Number.isInteger(m.delay) && m.delay >= 2 && m.delay <= 8) { this.begin({ n: m.n, seed: m.seed, map: m.map, delay: m.delay }); return; }
    else return;
    this.changed();
  }
  setReady(on) { if (this.room && !this.room.host) { this.room.ready = on; this.peer?.send({ k: 'ready', on }); this.changed(); } }
  begin(setup) { const { room } = this; room.ready = room.foe.ready = false; this.session = new Session(this.peer, { ...setup, me: room.host ? 0 : 1, foe: room.foe.name }); this.onStart(this.session); }
  /** The battle is over and this player is back in the room. */
  returned() { this.session = null; if (this.room?.host && !this.peer) this.answerDoor(); else if (!this.peer) this.browse(); this.changed(); }

  /** The other player is gone, politely or not. A host keeps the room open for the next one. */
  parted(why) {
    const { session, room } = this, name = room?.foe?.name; this.peer = null; if (!room) return; room.foe = null; room.ready = false;
    if (session) { session.onEnd(why); return; }
    if (room.host) this.answerDoor(); else this.browse();
    this.onNotice(`${name ?? 'The other player'} left the room`); this.changed();
  }
  leave() {
    this.session = null; if (this.room?.host && this.room.isPublic && !this.peer) this.announce(true);
    if (this.room?.topic) this.relay?.off(this.room.topic); if (this.room?.inbox) this.relay?.off(this.room.inbox);
    for (const p of this.pending.values()) p.peer?.close(); this.pending.clear();
    this.room?.peer?.close({ k: 'bye' }); this.peer?.close({ k: 'bye' }); this.peer = null; this.room = null;
  }
}
