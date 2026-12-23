import { Bot } from '../ai/Bot.js';
import { DIFFICULTY, TICK } from '../core/config.js';
import { World } from '../core/World.js';
import { Lockstep } from '../net/Lockstep.js';

/**
 * A match owns the world and decides when it moves. Game draws it and never needs to know
 * whether the other side is a bot or a person. advance(dt) returns {alpha, sim}: how far
 * between two ticks we are, and how many seconds of battle went by.
 */
export class BotMatch {
  constructor({ level, map, color }) {
    const d = DIFFICULTY[level]; this.online = false; this.me = 0; this.foe = `${d.name} bot`; this.intro = `${d.name} commands the other side`;
    this.world = new World({ seed: (Math.random() * 1e9) | 0, mapId: map, players: [{ name: 'You', color }, { name: this.foe, color: 'red', incomeScale: d.income }] });
    this.commands = this.world.commands; this.bot = new Bot(this.world, 1, level); this.acc = 0;
  }
  advance(dt) {
    this.acc += dt; let guard = 8;
    while (this.acc >= TICK && guard--) { this.world.step(); this.bot.update(TICK); this.acc -= TICK; }
    if (this.acc > TICK) this.acc = 0;
    return { alpha: this.acc / TICK, sim: dt };
  }
  dispose() {}
}

const NOTICE_AFTER = 1, GIVE_UP_AFTER = 25;

export class OnlineMatch {
  constructor(session, color) {
    this.online = true; this.session = session; this.me = session.me; this.foe = session.foe; this.intro = `You against ${session.foe}`;
    const players = [{ name: 'You', color }, { name: session.foe, color: 'red' }]; if (this.me === 1) players.reverse();
    this.world = new World({ seed: session.seed, mapId: session.map, players });
    /** Set by Game. onWait(seconds or 0), onEnd('left' | 'lost' | 'desync'), onRefused({reason, short}). */
    this.onWait = this.onEnd = this.onRefused = () => {};
    this.lockstep = new Lockstep({ world: this.world, me: this.me, delay: session.delay, send: (t) => session.send(t), onRefused: (r) => this.onRefused(r), onDesync: () => this.onEnd('desync') });
    this.commands = this.lockstep.commands; this.acc = 0; this.waited = 0;
    session.onTurn = (t) => this.lockstep.receive(t); session.onEnd = (why) => this.onEnd(why);
  }
  advance(dt) {
    // If turns are piling up we have fallen behind; run a little faster until level again.
    const lag = Math.max(0, Math.min(8, this.lockstep.buffered - this.session.delay)), before = this.world.time; let stalled = false;
    this.acc += dt * (1 + lag * 0.08);
    while (this.acc >= TICK) { if (!this.lockstep.step()) { this.acc = TICK; stalled = true; break; } this.acc -= TICK; }
    const waited = stalled ? this.waited + dt : 0;
    if (waited > NOTICE_AFTER !== this.waited > NOTICE_AFTER) this.onWait(waited > NOTICE_AFTER);
    if (waited > GIVE_UP_AFTER && this.waited <= GIVE_UP_AFTER) this.onEnd('lost');
    this.waited = waited;
    return { alpha: this.acc / TICK, sim: this.world.time > before ? dt : 0 };
  }
  dispose() { this.session.onTurn = this.session.onEnd = () => {}; }
}
