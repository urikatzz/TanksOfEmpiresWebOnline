import { DEFAULT_RACE } from '../core/Race.js';
import { isHunt } from '../core/systems/SheepHunt.js';
import { Heartbeat } from './Heartbeat.js';
import { Peer } from './Peer.js';
import { Relay } from './Relay.js';
import { GuestRoom, HostRoom, isMap, SIZES } from './Room.js';
import { roomTopic, Secret } from './Secret.js';
import { BUILD, cleanName, parseCode, randomCode } from './protocol.js';

const BASE = 'tanks-of-empires/v1', LOBBY = `${BASE}/lobby`;
const ANNOUNCE_MS = 2000, LISTING_MS = 7000, KNOCK_MS = 2000, NO_ANSWER_MS = 10000, CONNECT_MS = 20000, MAX_PENDING = 8, MAX_LISTED = 40;
/** A link that works is normally up within seconds, so early tries are cut short unless they got through. The last one gets the full time, for slow networks. */
const TRIES = 3, TRY_MS = 9000;
const GUEST_ID = /^[A-Z2-9]{10}$/;
const FULL = 'That room is already full.';
/** The introduction worked but the browsers cannot reach each other. On one Wi-Fi, a privacy setting or firewall can hide them from each other; then only some routers help out, and not every time. */
const NO_ROUTE = 'You two found each other, but could not connect directly. On the same Wi-Fi, allow your browser to use the local network on both computers: on a Mac in System Settings, Privacy & Security, Local Network; on Windows in the firewall. Then restart the browser. On different networks, try another one, such as a phone hotspot.';
const REFUSED = { version: 'You two have different versions of the game. Reload the page on both sides.', full: FULL, removed: 'The host removed you from the room.' };

/**
 * Finds people to play with. Public relays carry the list of open rooms and a sealed introduction;
 * from then on browsers talk directly. The relay is dropped as soon as no more people are needed.
 * What happens inside a room is up to HostRoom and GuestRoom.
 * Screens read the public fields and are told about changes through onChange.
 */
export class Lobby {
  constructor(name) {
    this.name = cleanName(name); this.race = DEFAULT_RACE; this.phase = 'closed'; this.rooms = new Map(); this.room = null; this.attempt = null; this.listed = false;
    this.pending = new Map(); this.onChange = this.onStart = this.onNotice = () => {};
  }
  get online() { return this.relay?.online ?? false; }
  get listings() { return [...this.rooms.values()].sort((a, b) => a.since - b.since); }

  /* ---- coming and going ---- */
  open() { if (this.phase === 'closed') this.browse(); }
  browse() { this.phase = 'browse'; this.room = this.attempt = null; this.connectRelay(); this.changed(); }
  close() { this.leave(); this.dropRelay(); this.phase = 'closed'; }
  rename(name) { this.name = cleanName(name); }
  changed() { this.onChange(); }

  connectRelay() { if (this.relay) return; this.relay = new Relay(() => this.changed()); this.beat = new Heartbeat(500, () => this.tick()); this.relay.on(LOBBY, (m) => this.heard(m)); }
  dropRelay() { this.relay?.close(); this.relay = null; this.beat?.stop(); this.beat = null; this.rooms.clear(); }

  tick() {
    const now = performance.now(); let stale = false;
    for (const [code, r] of this.rooms) if (now - r.heard > LISTING_MS) { this.rooms.delete(code); stale = true; }
    if (stale) this.changed();
    for (const [id, p] of this.pending) if (now - p.since > CONNECT_MS) { this.pending.delete(id); p.peer?.close(); }
    if (this.recruiting && this.room.isPublic && now >= this.announceAt) { this.announceAt = now + ANNOUNCE_MS; this.announce(); }
    if (this.phase === 'joining') this.knock(now);
  }

  /* ---- the public list ---- */
  announce() { const { code, map, hunt, size, seats } = this.room; this.listed = true; this.relay?.send(LOBBY, { code, name: this.name, map, hunt, size, free: seats.filter((s) => s.kind === 'open').length, v: BUILD }); }
  unlist() { if (this.listed) this.relay?.send(LOBBY, { gone: this.room.code }); this.listed = false; }
  heard(m) {
    if (typeof m.gone === 'string') { if (this.rooms.delete(m.gone)) this.changed(); return; }
    const code = parseCode(m.code); if (!code || m.v !== BUILD || !isMap(m.map) || !isHunt(m.hunt) || !SIZES.includes(m.size) || !Number.isInteger(m.free) || m.free < 1 || m.free >= m.size || code === this.room?.code) return;
    const old = this.rooms.get(code), now = performance.now(); if (!old && this.rooms.size >= MAX_LISTED) return;
    const next = { code, name: cleanName(m.name), map: m.map, hunt: m.hunt, size: m.size, free: m.free, heard: now, since: old?.since ?? now }; this.rooms.set(code, next);
    if (!old || ['name', 'map', 'hunt', 'size', 'free'].some((k) => old[k] !== next[k])) this.changed();
  }

  /* ---- hosting ---- */
  /** True while the room still wants more people. */
  get recruiting() { return !!(this.phase === 'room' && this.room?.host && this.room.hasSpace && !this.room.session); }
  async host(map, size, isPublic, hunt = 0) {
    const room = this.room = new HostRoom({ code: randomCode(), name: this.name, race: this.race, map, size, hunt, isPublic, onChange: () => this.roomChanged(), onStart: (s) => this.onStart(s), onNotice: (t) => this.onNotice(t) });
    this.phase = 'room'; this.announceAt = 0; this.changed();
    [room.topic, room.secret] = await Promise.all([roomTopic(BASE, room.code), Secret.create()]);
    if (this.room === room) this.roomChanged();
  }
  /** Stays reachable while there is room, and off the relays otherwise. */
  roomChanged() {
    const { room } = this; if (!room?.host) return;
    if (this.recruiting) { this.announceAt = 0; this.connectRelay(); if (room.topic) this.relay.on(room.topic, (m) => this.atDoor(m).catch(() => { /* garbled or hostile: ignore */ })); }
    else if (this.relay) { this.unlist(); this.turnAway(); this.dropRelay(); }
    this.changed();
  }
  turnAway() { for (const p of this.pending.values()) p.peer?.close(); this.pending.clear(); }
  async atDoor(m) {
    const { room } = this; if (typeof m.from !== 'string' || !GUEST_ID.test(m.from) || !room?.host) return;
    const reply = (msg) => this.relay?.send(`${room.topic}/${m.from}`, msg), known = this.pending.get(m.from);
    if (m.t === 'knock') {
      if (m.v !== BUILD) { reply({ t: 'no', why: 'version' }); return; }
      if (!room.hasSpace) { reply({ t: 'no', why: 'full' }); return; }
      if (known) { if (known.offer) reply(known.offer); return; }
      if (this.pending.size >= MAX_PENDING || typeof m.key !== 'string') return;
      const entry = { since: performance.now() }; this.pending.set(m.from, entry);
      entry.box = await room.secret.with(m.key, room.code); entry.peer = new Peer();
      entry.peer.onOpen = () => { this.pending.delete(m.from); if (this.room === room) room.admit(entry.peer); else entry.peer.close({ k: 'no', why: 'full' }); };
      entry.peer.onClose = () => this.pending.delete(m.from);
      entry.offer = { t: 'offer', key: room.secret.publicKey, box: await entry.box.seal(await entry.peer.describe()) }; reply(entry.offer);
    } else if (m.t === 'answer' && known?.box && !known.answered) {
      const d = await known.box.open(m.box); if (d?.type !== 'answer') return; known.answered = true; await known.peer.accept(d);
    }
  }

  /* ---- joining ---- */
  async join(text) {
    const code = parseCode(text); if (!code) { this.onNotice('A room code has six letters and digits'); return; }
    this.connectRelay(); await this.approach(code, 1);
  }
  /** One try at reaching the host. Each comes as a new guest, so the host answers with a fresh connection. */
  async approach(code, n) {
    const a = this.attempt = { code, n, guest: randomCode(10) }; this.phase = 'joining'; this.changed();
    [a.topic, a.secret] = await Promise.all([roomTopic(BASE, code), Secret.create()]); if (this.attempt !== a) return;
    a.inbox = `${a.topic}/${a.guest}`; a.wait = performance.now(); this.relay.on(a.inbox, (m) => this.fromHost(m, a).catch(() => { /* garbled or hostile: ignore */ }));
  }
  knock(now) {
    const a = this.attempt; if (!a?.inbox) return;
    if (a.offered) { if (now - a.offered > (a.n < TRIES && !a.room ? TRY_MS : CONNECT_MS)) this.unreachable(a); return; }
    if (now - a.wait > NO_ANSWER_MS) { this.giveUp(this.online ? 'Nobody answered. The room may be full or closed.' : 'The lobby cannot be reached. Check your connection.'); return; }
    if (this.online && now >= (a.knockAt ?? 0)) { a.knockAt = now + KNOCK_MS; this.relay.send(a.topic, { t: 'knock', from: a.guest, key: a.secret.publicKey, v: BUILD }); }
  }
  async fromHost(m, a) {
    if (this.attempt !== a) return;
    if (m.t === 'no') { this.giveUp(REFUSED[m.why === 'version' ? 'version' : 'full']); return; }
    if (m.t !== 'offer' || a.offered || typeof m.key !== 'string') return;
    const box = await a.secret.with(m.key, a.code), d = await box.open(m.box); if (d?.type !== 'offer' || a.offered) return;
    a.offered = performance.now(); const peer = a.peer = new Peer();
    peer.onOpen = () => { if (this.attempt === a) this.enter(peer, a); else peer.close(); };
    peer.onClose = () => { if (this.attempt === a) this.unreachable(a); };
    await peer.accept(d); this.relay?.send(a.topic, { t: 'answer', from: a.guest, box: await box.seal(await peer.describe()) });
  }
  /** Connected. We are in once the host has shown us the room. */
  enter(peer, a) {
    const room = a.room = new GuestRoom({ code: a.code, name: this.name, race: this.race, peer, onStart: (s) => this.onStart(s), onClosed: (why) => (this.attempt === a ? this.giveUp(Object.hasOwn(REFUSED, why) ? REFUSED[why] : 'The connection failed. Try again.') : this.expelled(room, why)),
      onChange: () => { if (this.attempt === a) { this.attempt = null; this.room = room; this.phase = 'room'; this.dropRelay(); } this.changed(); } });
  }
  /** Introduced, but no way through. That can be bad luck, so knock again before bothering the player. */
  unreachable(a) {
    if (a.n >= TRIES) { this.giveUp(NO_ROUTE); return; }
    this.attempt = null; a.peer?.close(); this.relay?.off(a.inbox);
    this.approach(a.code, a.n + 1); this.onNotice(`No connection yet. Trying again (${a.n + 1} of ${TRIES}).`);
  }
  giveUp(why) { const a = this.attempt; this.attempt = null; a?.peer?.close(); if (a?.inbox) this.relay?.off(a.inbox); this.browse(); this.onNotice(why); }

  /* ---- together in a room ---- */
  /** The host closed the room, removed us or vanished. A running battle reports it first; the lobby follows afterwards. */
  expelled(room, why) {
    if (this.room !== room) return; this.room = null; if (room.session) { room.session.onEnd(why); return; }
    this.browse(); this.onNotice(Object.hasOwn(REFUSED, why) ? REFUSED[why] : `${room.hostName} closed the room`);
  }
  /** The battle is over and this player is back. */
  returned() { if (this.room) this.room.returned(); else this.browse(); }
  leave() {
    if (this.room?.host) { this.unlist(); if (this.room.topic) this.relay?.off(this.room.topic); }
    this.turnAway(); const a = this.attempt; this.attempt = null; if (a?.inbox) this.relay?.off(a.inbox); if (a?.room) a.room.close(); else a?.peer?.close();
    const { room } = this; this.room = null; room?.close();
  }
}
