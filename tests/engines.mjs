// Plays one recorded online battle in this JavaScript engine and prints its checksums. Run the same
// file in several engines and compare: node tests/engines.mjs   |   jsc -m tests/engines.mjs
import { duel } from './duel.mjs';
const out = [];
for (const [mapId, seed] of [['valley', 21], ['mesa', 22], ['frost', 23]]) { const r = duel({ seed, mapId, levels: ['hard', 'brutal'], minutes: 7 }); out.push(`${mapId} ${r.sums.join(' ')} winner ${r.winners[0]} at ${r.times[0].toFixed(2)} faults ${r.faults.length}`); }
(globalThis.console?.log ?? globalThis.print)(out.join('\n'));
