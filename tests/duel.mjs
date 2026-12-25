// Two complete copies of a battle, joined only by a slow, jittery pipe. Bots play both sides through the online order queue.
import { Bot } from '../src/ai/Bot.js';
import { checksum } from '../src/core/checksum.js';
import { TICK } from '../src/core/config.js';
import { World } from '../src/core/World.js';
import { Lockstep } from '../src/net/Lockstep.js';
import { Rng } from '../src/core/math.js';

export function duel({ seed, mapId, levels = ['normal', 'normal'], races = [], minutes = 20, delay = 3, lag = [1, 5], log = null, meddle = null }) {
  const rng = new Rng(seed), pipes = [[], []], faults = [], final = [], sides = [0, 1].map((me) => {
    // The names and colours differ per player, exactly as in the real game.
    const world = new World({ seed, mapId, players: [0, 1].map((p) => ({ name: p === me ? 'You' : 'Them', color: p === me ? 'blue' : 'red', race: races[p] })) });
    world.events.on('gameOver', () => { final[me] = checksum(world); }); // orders that arrive after the win no longer matter
    const lock = new Lockstep({ world, me, delay, onFault: (why) => { faults.push(`${me}:${why}@${world.time.toFixed(1)}`); },
      send: (t) => { const text = JSON.stringify(meddle?.(me, t) ?? t); log?.[me].push(text); const q = pipes[1 - me], at = clock + rng.int(...lag); q.push({ at: Math.max(at, q.at(-1)?.at ?? 0), text }); } });
    const eyes = Object.create(world, { commands: { value: lock.commands } }); // a bot that can only act through the queue
    return { world, lock, bot: new Bot(eyes, me, levels[me]) };
  });
  let clock = 0, waits = 0;
  for (; clock < minutes * 1200 * 2; clock++) {
    for (const [me, s] of sides.entries()) {
      while (pipes[me].length && pipes[me][0].at <= clock) s.lock.receive(1 - me, JSON.parse(pipes[me].shift().text));
      if (rng.next() < 0.03) continue; // a dropped frame now and then
      if (s.lock.step()) s.bot.update(TICK); else waits++;
    }
    if (faults.length || sides.every((s) => s.world.victory.winner !== null || s.world.time >= minutes * 60)) break;
  }
  return { sides, faults, waits, sums: sides.map((s, me) => final[me] ?? checksum(s.world)), winners: sides.map((s) => s.world.victory.winner), times: sides.map((s) => s.world.time) };
}
