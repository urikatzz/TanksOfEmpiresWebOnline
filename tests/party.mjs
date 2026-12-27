// A whole online battle for up to four people without browsers: the real rooms and matches, joined by slow, jittery pipes.
// Each "person" is a bot that can only act through the online order queue, like a player pressing buttons.
import { Bot } from '../src/ai/Bot.js';
import { OnlineMatch } from '../src/app/matches.js';
import { checksum } from '../src/core/checksum.js';
import { TICK } from '../src/core/config.js';
import { Rng } from '../src/core/math.js';
import { GuestRoom, HostRoom } from '../src/net/Room.js';

/** Two ends of a pretend connection on a pretend clock. */
export function pipe(net, lag) {
  const make = () => ({ open: true, rtt: lag[1] * 50, inbox: [], onMessage() {}, onClose() {}, gone: false });
  const a = make(), b = make();
  for (const [me, other] of [[a, b], [b, a]]) {
    const post = (m) => other.inbox.push({ at: Math.max(net.clock + net.rng.int(...lag), other.inbox.at(-1)?.at ?? 0), text: m && JSON.stringify(m) });
    me.send = (m) => { if (me.open) post(m); };
    me.close = (last) => { if (me.gone) return; if (last) me.send(last); post(null); me.gone = true; me.open = false; };
  }
  net.ends.push(a, b);
  return [a, b];
}
export function makeNet(seed = 1) {
  const net = { clock: 0, ends: [], rng: new Rng(seed) };
  net.deliver = () => { for (const e of net.ends) while (e.inbox.length && e.inbox[0].at <= net.clock) { const { text } = e.inbox.shift(); if (e.gone) continue; if (text) e.onMessage(JSON.parse(text)); else { e.gone = true; e.open = false; e.onClose(); } } };
  net.settle = (n = 60) => { while (n--) { net.clock++; net.deliver(); } };
  return net;
}
/** A host and some guests in one room, everybody seated. */
export function gather({ net, size = 4, guests = 1, map = 'valley', hunt = 0, lag = [1, 4], onStart = () => {} }) {
  const notices = [], host = new HostRoom({ code: 'ABCDEF', name: 'P0', map, size, hunt, isPublic: true, onStart: (s) => onStart(0, s), onNotice: (t) => notices.push(t) }), ends = [], rooms = [host], closed = [];
  for (let i = 1; i <= guests; i++) { const [a, b] = pipe(net, lag); ends.push([a, b]); rooms.push(new GuestRoom({ code: 'ABCDEF', name: `P${i}`, peer: b, onStart: (s) => onStart(i, s), onClosed: (why) => { closed[i] = why; rooms[i].session?.onEnd(why); } })); host.admit(a); net.settle(); }
  return { host, rooms, ends, notices, closed };
}

/**
 * `events` maps battle seconds to things that happen, given ({rooms, ends, people}). `meddle(i, message)` may alter
 * what guest i sends. Returns one entry per person still playing.
 */
export function party({ seed, map = 'valley', hunt = 0, guests = 1, bots = {}, skill = 'normal', minutes = 12, lag = [1, 4], events = {}, meddle = null, sits = {}, races = {} }) {
  const net = makeNet(seed), people = [], log = [];
  const room = gather({ net, guests, map, hunt, lag, onStart: (i, session) => {
    const match = new OnlineMatch(session, ['blue', 'green', 'gold', 'violet'][i]), eyes = Object.create(match.world, { commands: { value: match.commands } });
    // Copies are compared at the same battle times, not whenever each happens to stop.
    const marks = [], step = match.crew.step.bind(match.crew); let ticks = 0; match.crew.step = () => { step(); if (++ticks % 400 === 0) marks.push(checksum(match.world)); };
    people[i] = { i, marks, match, world: match.world, bot: new Bot(eyes, session.me, skill), ended: null }; match.onEnd = (why) => { people[i].ended ??= why; }; match.onStandIn = (name) => log.push(`${i}: bot for ${name} at ${match.world.time.toFixed(1)}`);
  } });
  for (const [i, seat] of Object.entries(sits)) { room.rooms[i].sit(seat); net.settle(); }
  for (const [i, race] of Object.entries(races)) { room.rooms[i].setRace(race); net.settle(); }
  for (const [i, level] of Object.entries(bots)) room.host.setSeat(+i, level); net.settle();
  if (meddle) room.ends.forEach(([, b], k) => { const send = b.send; b.send = (m) => { const x = meddle(k + 1, m); if (x) send(x); }; });
  for (const r of room.rooms.slice(1)) r.setReady(true); net.settle(); room.host.start(seed); net.settle(5);
  const todo = Object.entries(events).map(([s, run]) => ({ s: +s, run })); let waits = 0;
  const live = () => people.filter((p) => p && !p.quit && !p.ended), done = (p) => p.world.victory.winner !== null || p.world.time >= minutes * 60;
  for (let n = 0; n < minutes * 1200 * 2 && live().length && !live().every(done); n++) {
    net.clock++; net.deliver();
    for (const e of todo) if (!e.done && people[0].world.time >= e.s) { e.done = true; e.run({ ...room, people }); }
    for (const p of live()) {
      if (done(p) || p.frozen || net.rng.next() < 0.03) continue; // a dropped frame now and then
      const t = p.world.time; p.match.advance(TICK); const ticks = Math.round((p.world.time - t) / TICK); if (!ticks) waits++;
      for (let k = 0; k < ticks; k++) p.bot.update(TICK);
    }
  }
  return { ...room, people, log, waits, results: live().map((p) => ({ i: p.i, winner: p.world.victory.winner, marks: p.marks })) };
}
