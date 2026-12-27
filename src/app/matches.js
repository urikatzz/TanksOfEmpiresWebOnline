import { BotCrew } from '../ai/BotCrew.js';
import { DIFFICULTY, RACES, TICK } from '../core/config.js';
import { isRace } from '../core/Race.js';
import { World } from '../core/World.js';
import { Lockstep } from '../net/Lockstep.js';

const ENEMY_COLOURS = ['red', 'ember'], ALLY_COLOURS = ['green', 'blue'];
/** A race by name, or any of them for everything else, such as 'any'. Only for battles against bots: online, the host decides. */
const draw = (race) => (isRace(race) ? race : Object.keys(RACES)[(Math.random() * Object.keys(RACES).length) | 0]);
const both = (names) => names.join(' and ');

/**
 * Turns seats into players. The first half of the seats is one team, the second half the other.
 * Colours are each player's own view: mine as chosen, a friend in green or blue, enemies in warm
 * tones. Nothing in the simulation depends on names or colours.
 */
function lineUp(seats, me, color) {
  // Two bots of one level get numbers, so messages say which one is meant.
  const bots = seats.map((s) => (s.kind === 'bot' ? DIFFICULTY[s.level].name : null)), title = (i) => `${bots[i]} bot${bots.filter((b) => b === bots[i]).length > 1 ? ` ${bots.slice(0, i + 1).filter((b) => b === bots[i]).length}` : ''}`;
  const half = seats.length / 2, team = (i) => (i < half ? 0 : 1), allies = ALLY_COLOURS.filter((c) => c !== color), foes = [...ENEMY_COLOURS];
  return seats.map((s, i) => ({ name: s.kind === 'bot' ? title(i) : s.name, team: team(i), race: s.race, bot: s.kind === 'bot', incomeScale: s.kind === 'bot' ? DIFFICULTY[s.level].income : 1, color: i === me ? color : team(i) === team(me) ? allies.shift() : foes.shift() }));
}
const crewFor = (world, seats) => new BotCrew(world, seats.map((s) => s.level));
function introduce(players, me) {
  const names = (test) => both(players.filter((p, i) => i !== me && test(p)).map((p) => p.name)), ally = names((p) => p.team === players[me].team);
  return `You${ally && ` and ${ally}`} against ${names((p) => p.team !== players[me].team)}`;
}

/**
 * A match owns the world and decides when it moves. Game draws it and never needs to know
 * who is a bot and who is a person. advance(dt) returns {alpha, sim}: how far
 * between two ticks we are, and how many seconds of battle went by.
 */
export class BotMatch {
  constructor({ level, map, color, size = '2', race, foe = 'any', hunt = '0' }) {
    // An ally may be anybody; the choice of opponent is for the enemy team.
    const seats = [{ kind: 'person', name: 'You', race: draw(race) }, ...Array.from({ length: +size - 1 }, (_, i) => ({ kind: 'bot', level, race: draw(i + 1 < +size / 2 ? 'any' : foe) }))], players = lineUp(seats, 0, color);
    this.online = false; this.me = 0; this.intro = introduce(players, 0);
    this.world = new World({ seed: (Math.random() * 1e9) | 0, mapId: map, players, hunt: +hunt });
    this.commands = this.world.commands; this.crew = crewFor(this.world, seats); this.acc = 0;
  }
  advance(dt) {
    this.acc += dt; let guard = 8;
    while (this.acc >= TICK && guard--) { this.crew.step(); this.acc -= TICK; }
    if (this.acc > TICK) this.acc = 0;
    return { alpha: this.acc / TICK, sim: dt };
  }
  dispose() {}
}

// The host removes somebody who has gone quiet before anyone else gives up on the battle.
const NOTICE_AFTER = 1, DROP_AFTER = 20, GIVE_UP_AFTER = 35;

export class OnlineMatch {
  constructor(session, color) {
    const { seats, me } = session, players = lineUp(seats, me, color); this.online = true; this.session = session; this.me = me; this.intro = introduce(players, me);
    /** With four seats a bot can fill in, so the battle survives anyone but the host. */
    this.team = seats.length > 2; this.isHost = me === session.host;
    this.world = new World({ seed: session.seed, mapId: session.map, players, hunt: session.hunt }); this.crew = crewFor(this.world, seats);
    /** Set by Game. onWait(names or null), onStandIn(name), onEnd(why), onRefused({reason, short}). */
    this.onWait = this.onStandIn = this.onEnd = this.onRefused = () => {};
    this.lockstep = new Lockstep({ world: this.world, me, people: session.people, host: session.host, delay: session.delay, send: (t) => session.send(t), advance: () => this.crew.step(),
      onRefused: (r) => this.onRefused(r), onFault: (why, p) => this.fault(why, p), onGone: (p) => { this.crew.takeOver(p); this.onStandIn(this.world.players[p].name); } });
    this.commands = this.lockstep.commands; this.acc = 0; this.waited = 0; this.waitText = null;
    session.onTurn = (p, t) => this.lockstep.receive(p, t);
    session.onGone = (p, why, from) => { if (this.team) this.lockstep.gone(p, from); else this.onEnd(why === 'left' ? 'left' : 'lost'); };
    session.onEnd = (why) => this.onEnd(this.team ? (why === 'left' || why === 'lost' ? 'hostgone' : 'dropped') : why === 'left' ? 'left' : 'lost');
  }
  /** The host can save a team battle by removing whoever no longer matches. */
  fault(why, p) { if (this.team && this.isHost) { this.session.drop(p, why); return true; } this.onEnd(why); return false; }

  advance(dt) {
    // If turns are piling up we have fallen behind; run a little faster until level again.
    const { lockstep: l } = this, lag = Math.max(0, Math.min(8, l.buffered - this.session.delay)), before = this.world.time; let stalled = false;
    this.acc += dt * (1 + lag * 0.08);
    while (this.acc >= TICK) { if (!l.step()) { this.acc = TICK; stalled = true; break; } this.acc -= TICK; }
    const was = this.waited, passed = (s) => this.waited > s && was <= s; this.waited = stalled ? was + dt : 0;
    const text = this.waited > NOTICE_AFTER ? both(l.waitingFor.map((p) => this.world.players[p].name)) : null; if (text !== this.waitText) { this.waitText = text; this.onWait(text); }
    if (this.team && this.isHost) { if (passed(DROP_AFTER)) { for (const p of l.waitingFor) this.session.drop(p, 'lost'); this.waited = 0; } }
    else if (passed(this.team ? GIVE_UP_AFTER : DROP_AFTER)) this.onEnd(this.team ? 'hostgone' : 'lost');
    return { alpha: this.acc / TICK, sim: this.world.time > before ? dt : 0 };
  }
  dispose() { this.session.onTurn = this.session.onGone = this.session.onEnd = () => {}; }
}
