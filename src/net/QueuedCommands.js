import { COMMANDS, encode } from './wire.js';

const OK = { ok: true };

/**
 * Stands in for world.commands in an online match. It has the same methods, but orders only
 * go into the outbox; both computers carry them out together a moment later. Anything that
 * plainly cannot work is refused on the spot, so buttons answer as fast as they do offline.
 */
export class QueuedCommands {
  constructor(world, playerId) { this.world = world; this.player = world.players[playerId]; this.outbox = []; this.inFlight = []; }

  issue(name, args) { this.outbox.push(encode(name, args)); return OK; }
  /** Takes up to `max` orders to send for a turn. */
  take(max) { const sent = this.outbox.splice(0, max); this.inFlight.push(sent); return sent; }
  /** A turn of ours has been carried out. */
  landed() { this.inFlight.shift(); }

  queued(building) { return [...this.inFlight, this.outbox].flat().reduce((n, [name, id]) => n + (name === 'train' && id === building.id ? 1 : 0), building.queue.length); }
  placementError(...a) { return this.world.commands.placementError(...a); }
  checkSend(...a) { return this.world.commands.checkSend(...a); }

  checked(check, name, args) { const r = this.world.commands[check](...args); return r.ok ? this.issue(name, args) : r; }
  attack(...a) { return a[0].length ? this.checked('checkAttack', 'attack', a) : OK; }
  gather(...a) { return a[0].length ? this.checked('checkGather', 'gather', a) : OK; }
  aim(...a) { return this.checked('checkAim', 'aim', a); }
  nitro(...a) { return this.checked('checkNitro', 'nitro', a); }
  build(...a) { return this.checked('checkBuild', 'build', a); }
  train(...a) { return this.checked('checkTrain', 'train', a); }
  research(...a) { return this.checked('checkResearch', 'research', a); }
  callIn(...a) { return this.checked('checkCallIn', 'callIn', a); }
  advanceAge(...a) { return this.checked('checkAdvanceAge', 'advanceAge', a); }
}
// The rest need no checking first: they are queued as they are.
for (const name of Object.keys(COMMANDS)) {
  if (name in QueuedCommands.prototype) continue;
  QueuedCommands.prototype[name] = function queue(...args) { return Array.isArray(args[0]) && !args[0].length ? OK : this.issue(name, args); };
}
