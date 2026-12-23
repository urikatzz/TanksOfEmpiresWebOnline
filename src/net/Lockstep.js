import { checksum } from '../core/checksum.js';
import { QueuedCommands } from './QueuedCommands.js';
import { execute } from './wire.js';

export const TICKS_PER_TURN = 2;
const MAX_ORDERS = 40, CHECK_EVERY = 20;

/**
 * Keeps two copies of a battle identical. Time is cut into turns of 0.1 s. Orders given in
 * turn T are sent to the other side and carried out by both in turn T + delay. A turn only
 * starts once both sides' orders for it are here, so nobody can run ahead, and only orders
 * cross the network, however many tanks are fighting.
 *
 * Knows nothing about WebRTC: it is handed a `send` function and fed with receive().
 */
export class Lockstep {
  constructor({ world, me, delay, send, onDesync = () => {}, onRefused = () => {} }) {
    Object.assign(this, { world, me, delay, send, onDesync, onRefused });
    this.commands = new QueuedCommands(world, me);
    this.turn = 0; this.tick = 0; this.nextRemote = delay; this.broken = false;
    this.inputs = [new Map(), new Map()];   // per player: turn -> orders
    this.sums = [new Map(), new Map()];     // per side (mine, theirs): turn -> checksum
    for (let t = 0; t < delay; t++) { this.inputs[0].set(t, []); this.inputs[1].set(t, []); this.commands.inFlight.push([]); }
  }

  /** Turns of the other side's orders already waiting here. */
  get buffered() { return this.nextRemote - this.turn; }

  /** One packet from the other side: {t: turn, c: orders, s: checksum of turn t - delay, if any}. */
  receive({ t, c, s }) {
    // The channel is ordered and reliable, so anything else is a broken or hostile client.
    if (t !== this.nextRemote || !Array.isArray(c) || c.length > MAX_ORDERS || this.buffered > this.delay * 3 + 20) { this.fail('protocol'); return; }
    this.nextRemote++;
    this.inputs[1 - this.me].set(t, c);
    if (Number.isInteger(s)) { this.sums[1].set(t - this.delay, s); this.compare(t - this.delay); }
  }

  /** Advances the battle one tick. Returns false if it has to wait for the other side. */
  step() {
    if (this.broken) return false;
    if (this.tick === 0 && !this.beginTurn()) return false;
    this.world.step();
    if (++this.tick === TICKS_PER_TURN) { this.tick = 0; this.turn++; }
    return true;
  }

  beginTurn() {
    const t = this.turn, { world } = this;
    if (!this.inputs[0].has(t) || !this.inputs[1].has(t)) return false;
    const sum = t % CHECK_EVERY === 0 ? checksum(world) : undefined;
    if (sum !== undefined) { this.sums[0].set(t, sum); this.compare(t); if (this.broken) return false; }
    // Same order on both computers: player 0 first.
    for (const p of [0, 1]) {
      for (const order of this.inputs[p].get(t)) { const r = execute(world, world.players[p], order); if (p === this.me && r && !r.ok) this.onRefused(r); }
      this.inputs[p].delete(t);
    }
    this.commands.landed();
    const c = this.commands.take(MAX_ORDERS), at = t + this.delay;
    this.inputs[this.me].set(at, c);
    this.send({ t: at, c, s: sum });
    return true;
  }

  compare(t) {
    const [a, b] = this.sums;
    if (!a.has(t) || !b.has(t)) return;
    if (a.get(t) !== b.get(t)) this.fail('desync');
    a.delete(t); b.delete(t);
  }
  fail(why) { if (!this.broken) { this.broken = true; this.onDesync(why); } }
}
