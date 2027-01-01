// Bot-versus-bot exhibition: node tests/battle.mjs [levelA] [levelB] [seeds] [minutes] [map]
// A level may name a race: node tests/battle.mjs hard:reapers hard:legion 3 45
import { Bot } from '../src/ai/Bot.js';
import { DIFFICULTY, TICK } from '../src/core/config.js';
import { MAPS } from '../src/core/MapGenerator.js';
import { World } from '../src/core/World.js';

const [, , a = 'normal', b = 'normal', seeds = '3', minutes = '45', only] = process.argv, sides = [a, b].map((x) => x.split(':'));
for (const mapId of only ? [only] : Object.keys(MAPS)) {
  for (let seed = 1; seed <= +seeds; seed++) {
    const w = new World({ seed, mapId, players: sides.map(([level, race]) => ({ name: level, race, incomeScale: DIFFICULTY[level].income })) });
    const bots = sides.map(([level], i) => new Bot(w, i, level));
    const log = [];
    w.events.on('aged', (e) => log.push(`P${e.player.id}→${e.age}@${Math.round(w.time)}`));
    let end = null;
    w.events.on('gameOver', (e) => { end = e; });
    const t0 = Date.now(); let worst = 0;
    while (!end && w.time < +minutes * 60) { const t = performance.now(); w.step(); for (const x of bots) x.update(TICK); worst = Math.max(worst, performance.now() - t); }
    console.log(`${mapId}#${seed} ${end ? `P${end.winner} wins by ${end.reason}` : 'no result'} at ${(w.time / 60).toFixed(1)}min  cpu ${Date.now() - t0}ms worst ${worst.toFixed(1)}ms  ${log.join(' ')}`);
    for (const p of w.players) console.log(`   P${p.id} pop ${p.pop}/${p.popCap} doz ${w.units.filter((u) => u.owner === p.id && u.def.worker).length} k${p.stats.killed} l${p.stats.lost} r${p.stats.razed} gathered ${Object.values(p.stats.gathered).map(Math.round)} stock ${Object.values(p.res).map(Math.round)} waves ${bots[p.id].army.wave}  ${Object.entries(w.buildings.filter((x) => x.owner === p.id).reduce((m, x) => ({ ...m, [x.type]: (m[x.type] ?? 0) + 1 }), {})).map((x) => x.join(':')).join(' ')}`);
  }
}
