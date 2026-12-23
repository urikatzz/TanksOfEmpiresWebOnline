import { checksum } from '../core/checksum.js';
import { QueuedCommands } from './QueuedCommands.js';
import { execute } from './wire.js';

export const TICKS_PER_TURN = 2, MAX_ORDERS = 40;
const CHECK_EVERY = 20, KEEP_SUMS = 12;

/**
 * Keeps every copy of a battle identical. Time is cut into turns of 0.1 s. Orders given in
 * turn T are sent to everybody and carried out by all in turn T + delay. A turn only starts
 * once the orders of every person are here, so nobody can run ahead, and only orders cross
 * the network, however many tanks are fighting.
 *
 * Guests compare checksums with the host, the host with every guest. When somebody leaves, the
 * host's ordered stream puts that at the same turn for everyone, and `onGone` runs there.
 *
 * Knows nothing about WebRTC: it is handed a `send` function and fed with receive() and gone().
 */
export class Lockstep {
  /**
   * `people` are the player numbers driven by humans, `host` is one of them. `advance` moves the
   * battle one tick. `onFault(why, player)` may return true if it dealt with the culprit;
   * otherwise the battle stops here.
   */
  constructor({ world, me, people = [0, 1], host = 0, delay, send, advance = () => world.step(), onGone = () => {}, onFault = () => {}, onRefused = () => {} }) {
    Object.assign(this, { world, me, people: [...people].sort((a, b) => a - b), host, delay, send, advance, onGone, onFault, onRefused });
    this.commands = new QueuedCommands(world, me);
    this.turn = 0; this.tick = 0; this.broken = false;
    this.inputs = new Map(); this.next = new Map(); this.sums = new Map(); this.leaves = new Map();
    for (const p of this.people) { this.inputs.set(p, new Map()); this.next.set(p, delay); this.sums.set(p, new Map()); }
    for (let t = 0; t < delay; t++) { for (const q of this.inputs.values()) q.set(t, []); this.commands.inFlight.push([]); }
  }

  get others() { return this.people.filter((p) => p !== this.me && !this.leaves.has(p)); }
  /** Turns already waiting here from the slowest of the others. */
  get buffered() { const l = this.others; return l.length ? Math.min(...l.map((p) => this.next.get(p))) - this.turn : this.delay; }
  /** Whose orders the next turn is still missing. */
  get waitingFor() { return this.people.filter((p) => !this.has(p, this.turn)); }
  has(p, t) { return this.inputs.get(p).has(t) || t >= (this.leaves.get(p) ?? Infinity); }

  /** One turn of player p: {t: turn, c: orders, s: checksum of turn t - delay, if any}. Returns false if it was unacceptable. */
  receive(p, { t, c, s }) {
    if (this.leaves.has(p)) return true;
    // Channels are ordered and reliable, so anything else is a broken or hostile client. The host is stricter, so it notices first.
    const far = (this.delay * 3 + 20) * (this.me === this.host ? 1 : 2);
    if (p === this.me || t !== this.next.get(p) || !Array.isArray(c) || c.length > MAX_ORDERS || t - this.turn > far) { this.fault('protocol', p); return false; }
    this.next.set(p, t + 1); this.inputs.get(p).set(t, c);
    if (Number.isInteger(s) && (this.me === this.host || p === this.host)) { this.sums.get(p).set(t - this.delay, s); this.compare(p, t - this.delay); }
    return true;
  }
  /** Player p has left. `from` is the first turn without them: one past the last turn the host passed on. */
  gone(p, from) {
    if (!this.next.has(p) || p === this.me || this.leaves.has(p)) return;
    if (!Number.isInteger(from) || from < this.turn || from > this.next.get(p)) { this.fault('protocol', p); return; }
    this.leaves.set(p, from); this.inputs.get(p).delete(from);
  }

  /** Advances the battle one tick. Returns false if it has to wait for somebody. */
  step() {
    if (this.broken) return false;
    if (this.tick === 0 && !this.beginTurn()) return false;
    this.advance();
    if (++this.tick === TICKS_PER_TURN) { this.tick = 0; this.turn++; }
    return true;
  }

  beginTurn() {
    const t = this.turn, { world } = this;
    if (!this.people.every((p) => this.has(p, t))) return false;
    const sum = t % CHECK_EVERY === 0 ? checksum(world) : undefined;
    if (sum !== undefined) {
      const mine = this.sums.get(this.me); mine.set(t, sum); if (mine.size > KEEP_SUMS) mine.delete(mine.keys().next().value);
      for (const p of this.others) this.compare(p, t);
      if (this.broken) return false;
    }
    // Same order on every computer: lowest player first.
    for (const p of this.people) {
      if (this.leaves.get(p) === t) this.onGone(p);
      const q = this.inputs.get(p);
      for (const order of q.get(t) ?? []) { const r = execute(world, world.players[p], order); if (p === this.me && r && !r.ok) this.onRefused(r); }
      q.delete(t);
    }
    this.commands.landed();
    const c = this.commands.take(MAX_ORDERS), at = t + this.delay;
    this.inputs.get(this.me).set(at, c); this.next.set(this.me, at + 1);
    this.send({ t: at, c, s: sum });
    return true;
  }

  compare(p, t) {
    const mine = this.sums.get(this.me), theirs = this.sums.get(p);
    if (!mine.has(t) || !theirs.has(t)) return;
    const same = mine.get(t) === theirs.get(t); theirs.delete(t);
    if (!same) this.fault('desync', p);
  }
  fault(why, p) { if (!this.broken && !this.leaves.has(p) && !this.onFault(why, p)) this.broken = true; }
}
