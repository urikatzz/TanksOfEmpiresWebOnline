import { DIFFICULTY, RACES } from '../core/config.js';
import { hasSheep, MAPS } from '../core/MapGenerator.js';
import { Rng } from '../core/math.js';
import { DEFAULT_RACE, isRace } from '../core/Race.js';
import { isHunt } from '../core/systems/SheepHunt.js';
import { MAX_ORDERS } from './Lockstep.js';
import { cleanName } from './protocol.js';

export const SIZES = [2, 4];
const FILL_IN = 'normal', MIN_DELAY = 2, MAX_DELAY = 10;
export const isMap = (m) => typeof m === 'string' && Object.hasOwn(MAPS, m);
/** Can this map be played with this goal? Both come from strangers. */
export const isPlan = (map, hunt) => isMap(map) && isHunt(hunt) && (!hunt || hasSheep(map));
const isLevel = (l) => typeof l === 'string' && Object.hasOwn(DIFFICULTY, l);
const isIndex = (i, n) => Number.isInteger(i) && i >= 0 && i < n;
const raceOr = (r) => (isRace(r) ? r : DEFAULT_RACE);
const open = () => ({ kind: 'open' }), bot = (level, race) => ({ kind: 'bot', level, race: raceOr(race) });

/** Seats as they arrive from a stranger's computer, or null if they make no sense. */
function readSeats(v) {
  if (!Array.isArray(v) || !SIZES.includes(v.length)) return null;
  const seats = v.map((s) => (s?.kind === 'open' ? open() : s?.kind === 'bot' && isLevel(s.level) ? bot(s.level, s.race) : s?.kind === 'person' ? { kind: 'person', name: cleanName(s.name), race: raceOr(s.race), ready: s.ready === true, host: s.host === true } : null));
  return seats.every(Boolean) && seats.filter((s) => s.host).length === 1 ? seats : null;
}

/** One battle as seen by one player: who sits where, on what ground, and a pipe for turns. */
class Session {
  constructor(setup, me, { send, drop }) {
    Object.assign(this, setup); this.me = me; this.host = this.seats.findIndex((s) => s.host); this.send = send;
    /** Host only: takes a player out of the battle for everyone. */
    this.drop = drop;
    /** Set by the match. onTurn may return false to reject a turn. */
    this.onTurn = this.onGone = this.onEnd = () => {};
  }
  get people() { return this.seats.flatMap((s, i) => (s.kind === 'person' ? [i] : [])); }
}

/**
 * The host's side of a room. Seats in the first half are one team, the second half the other.
 * Guests are connected only to the host, who passes every turn on and has the last word on who
 * sits where, so all copies hear about everything in the same order.
 */
export class HostRoom {
  constructor({ code, name, race, map, size = 2, hunt = 0, isPublic, onChange = () => {}, onStart = () => {}, onNotice = () => {} }) {
    Object.assign(this, { code, map, hunt: hasSheep(map) ? hunt : 0, isPublic, onChange, onStart, onNotice }); this.host = true; this.session = null; this.matches = 0; this.links = new Set();
    this.seats = [{ kind: 'person', name: cleanName(name), race: raceOr(race), ready: true, host: true }, ...Array.from({ length: size - 1 }, open)];
  }
  get size() { return this.seats.length; }
  get mine() { return this.seats.findIndex((s) => s.host); }
  get guests() { return [...this.links].filter((l) => l.seat); }
  get hasSpace() { return this.seats.some((s) => s.kind === 'open'); }
  get canStart() { return !this.session && this.guests.length > 0 && this.guests.every((l) => l.seat.ready && l.peer.open); }

  /* ---- arranging the battle ---- */
  /** After a change to the battle itself everybody has to agree again. */
  rearranged() { for (const l of this.guests) l.seat.ready = false; this.changed(); }
  changed() { const seats = this.seats.map(({ link, ...s }) => s); for (const l of this.guests) l.peer.send({ k: 'room', map: this.map, hunt: this.hunt, isPublic: this.isPublic, seats, you: this.seats.indexOf(l.seat) }); this.onChange(); }
  setMap(map) { if (isMap(map) && map !== this.map) { this.map = map; if (!hasSheep(map)) this.hunt = 0; this.rearranged(); } }
  /** Minutes of a sheep hunt, or 0 for an ordinary battle. */
  setHunt(minutes) { if (isPlan(this.map, minutes) && minutes !== this.hunt) { this.hunt = minutes; this.rearranged(); } }
  setSize(size) {
    if (!SIZES.includes(size) || size === this.size || this.guests.length >= size) return;
    const people = this.seats.filter((s) => s.kind === 'person'); this.seats = Array.from({ length: size }, (_, i) => people[i] ?? open()); this.rearranged();
  }
  /** Fills an empty chair with a bot of some level, or opens it again. One against one is for people. */
  setSeat(i, what) { if (this.size > 2 && isIndex(i, this.size) && this.seats[i].kind !== 'person' && (what === 'open' || isLevel(what))) { this.seats[i] = what === 'open' ? open() : bot(what, this.seats[i].race); this.rearranged(); } }
  /** The host picks an army for themselves and for the bots. */
  setRace(race, i = this.mine) { const s = this.seats[i]; if (isRace(race) && s && !s.link && s.kind !== 'open' && s.race !== race) { s.race = race; this.rearranged(); } }
  sit(i) { if (this.move(this.seats[this.mine], i)) this.rearranged(); }
  move(seat, i) { if (!isIndex(i, this.size) || this.seats[i].kind !== 'open') return false; this.seats[this.seats.indexOf(seat)] = open(); this.seats[i] = seat; return true; }
  remove(i) { const l = this.seats[i]?.link; if (l) this.expel(l, 'removed'); }

  /* ---- guests ---- */
  admit(peer) {
    if (this.session || !this.hasSpace) { peer.close({ k: 'no', why: 'full' }); return; }
    const link = { peer, seat: null, player: null, next: 0 }; this.links.add(link);
    peer.onMessage = (m) => this.heard(link, m); peer.onClose = () => this.parted(link, 'lost');
  }
  heard(link, m) {
    if (!this.links.has(link)) return;
    if (m.k === 'turn') this.passOn(link, m);
    else if (m.k === 'bye') { link.peer.close(); this.parted(link, 'left'); }
    else if (m.k === 'hello' && !link.seat) {
      const i = this.seats.findIndex((s) => s.kind === 'open'); if (i < 0 || this.session) { this.expel(link, 'full'); return; }
      link.seat = this.seats[i] = { kind: 'person', name: cleanName(m.name), race: raceOr(m.race), ready: false, host: false, link }; this.changed();
    } else if (m.k === 'ready' && link.seat) { link.seat.ready = m.on === true; this.changed(); }
    else if (m.k === 'race' && link.seat && isRace(m.race) && m.race !== link.seat.race) { link.seat.race = m.race; link.seat.ready = false; this.changed(); }
    else if (m.k === 'sit' && link.seat && this.move(link.seat, m.i)) { link.seat.ready = false; this.changed(); }
  }
  expel(link, why) { link.peer.close({ k: 'no', why }); this.parted(link, why); }
  parted(link, why) {
    if (!this.links.delete(link)) return; const { seat, player } = link; if (!seat) return;
    const i = this.seats.indexOf(seat); if (i >= 0) this.seats[i] = open();
    if (player !== null) { for (const l of this.playing) l.peer.send({ k: 'gone', n: this.matches, p: player, from: link.next }); this.session?.onGone(player, why, link.next); }
    if (!this.session) this.onNotice(why === 'removed' ? `${seat.name} was removed` : `${seat.name} left the room`);
    this.changed();
  }

  /* ---- the battle ---- */
  get playing() { return [...this.links].filter((l) => l.player !== null); }
  start(seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 2) {
    if (!this.canStart) return;
    // An order travels guest, host, other guest. Wait just long enough for the slowest such trip, plus a cushion.
    const trips = this.guests.map((l) => l.peer.rtt / 2).sort((a, b) => b - a), trip = trips[0] + (trips[1] ?? 0);
    const delay = Math.min(MAX_DELAY, Math.max(MIN_DELAY, Math.ceil((trip + 50) / 100) + 1));
    const rng = new Rng(seed); this.seats.forEach((s, i) => { if (s.kind === 'open') this.seats[i] = bot(FILL_IN, rng.pick(Object.keys(RACES))); });
    const setup = { n: ++this.matches, seed, map: this.map, hunt: this.hunt, delay, seats: this.seats.map(({ link, ...s }) => ({ ...s })) };
    for (const l of this.guests) { l.player = this.seats.indexOf(l.seat); l.next = delay; l.seat.ready = false; l.peer.send({ k: 'start', ...setup, you: l.player }); }
    const me = this.mine;
    this.session = new Session(setup, me, {
      send: (turn) => { for (const l of this.playing) l.peer.send({ k: 'turn', n: setup.n, p: me, ...turn }); },
      drop: (p, why) => { const l = this.playing.find((x) => x.player === p); if (l) this.expel(l, why); },
    });
    this.changed(); this.onStart(this.session);
  }
  /** Checks a guest's turn before anybody else sees it. Keeps working after the host's own battle has ended, for slower guests. */
  passOn(link, { n, t, c, s }) {
    if (n !== this.matches || link.player === null) return;
    const turn = { t, c, s: Number.isInteger(s) ? s : undefined };
    if (t !== link.next || !Array.isArray(c) || c.length > MAX_ORDERS) { this.expel(link, 'protocol'); return; }
    if (this.session?.onTurn(link.player, turn) === false || !this.links.has(link)) return;
    link.next++; for (const l of this.playing) if (l !== link) l.peer.send({ k: 'turn', n, p: link.player, ...turn });
  }
  returned() { this.session = null; this.changed(); }
  close() { for (const l of this.links) l.peer.close({ k: 'bye' }); this.links.clear(); this.session = null; }
}

/** A guest's side of a room: a picture of what the host says, plus a few requests. */
export class GuestRoom {
  constructor({ code, name, race, peer, onChange = () => {}, onStart = () => {}, onClosed = () => {} }) {
    Object.assign(this, { code, peer, onChange, onStart, onClosed }); this.host = false; this.session = null; this.seats = []; this.mine = -1; this.map = 'valley'; this.hunt = 0; this.isPublic = false;
    peer.onMessage = (m) => this.heard(m); peer.onClose = () => this.closed('lost'); peer.send({ k: 'hello', name, race });
  }
  get size() { return this.seats.length; }
  get ready() { return this.seats[this.mine]?.ready ?? false; }
  get hostName() { return this.seats.find((s) => s.host)?.name ?? 'The host'; }
  heard(m) {
    if (m.k === 'turn' || m.k === 'gone') {
      const s = this.session; if (!s || m.n !== s.n || m.p === s.me || !s.people.includes(m.p)) return;
      if (m.k === 'turn') s.onTurn(m.p, { t: m.t, c: m.c, s: m.s }); else s.onGone(m.p, 'left', m.from);
    } else if (m.k === 'room') {
      const seats = readSeats(m.seats); if (!seats || !isPlan(m.map, m.hunt) || seats[m.you]?.kind !== 'person' || seats[m.you].host) return;
      Object.assign(this, { seats, mine: m.you, map: m.map, hunt: m.hunt, isPublic: m.isPublic === true }); this.onChange();
    } else if (m.k === 'start') {
      const seats = readSeats(m.seats), whole = [m.n, m.seed, m.delay].every(Number.isInteger);
      if (!this.ready || !seats || !whole || !isPlan(m.map, m.hunt) || m.delay < MIN_DELAY || m.delay > MAX_DELAY || seats.some((s) => s.kind === 'open') || seats[m.you]?.kind !== 'person' || seats[m.you].host) return;
      this.session = new Session({ n: m.n, seed: m.seed, map: m.map, hunt: m.hunt, delay: m.delay, seats }, m.you, { send: (turn) => this.peer.send({ k: 'turn', n: m.n, ...turn }), drop() {} });
      this.onStart(this.session);
    } else if (m.k === 'bye' || m.k === 'no') { this.peer.close(); this.closed(m.k === 'bye' ? 'left' : String(m.why)); }
  }
  setReady(on) { this.peer.send({ k: 'ready', on }); }
  sit(i) { this.peer.send({ k: 'sit', i }); }
  setRace(race) { this.peer.send({ k: 'race', race }); }
  returned() { this.session = null; this.onChange(); }
  closed(why) { if (this.over) return; this.over = true; this.onClosed(why); }
  close() { this.over = true; this.peer.close({ k: 'bye' }); this.session = null; }
}
