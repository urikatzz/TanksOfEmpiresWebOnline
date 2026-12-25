import { escapeHtml } from './dom.js';

const el = () => document.getElementById('dialog');
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Opens a modal. `buttons` is [[label, handler, isPrimary], ...]. */
export function openDialog(html, buttons) {
  const d = el(); d.innerHTML = `<div class="plate box" role="dialog" aria-modal="true">${html}<div class="row">${buttons.map(([t, , p]) => `<button class="${p ? 'big' : 'flat'}">${t}</button>`).join('')}</div></div>`; d.hidden = false;
  d.querySelectorAll('.row button').forEach((b, i) => { b.onclick = buttons[i][1]; }); d.querySelector('.row button').focus();
}
export const closeDialog = () => { el().hidden = true; el().innerHTML = ''; };

export const HELP = `<h2>How to play</h2><p class="lead">Destroy every enemy Command HQ. Your side is beaten when its last one falls.</p>
<dl><dt>Dozers and Scrappers</dt><dd>Harvest timber and ore, build and repair. Right-click trees, ore, a seep, a site or a damaged tank.</dd><dt>Oil</dt><dd>Comes from Derricks built on black seeps. It never runs out.</dd><dt>Tank limit</dt><dd>Supply Depots raise it, up to 200 each. Big tanks count for more than one. To free up room, select some of your own and use Destroy.</dd><dt>Ages</dt><dd>Advance at the HQ. New tanks and buildings unlock, and all tanks get tougher.</dd><dt>Counters</dt><dd>Hunters beat Heavies. Scouts and Flames beat Hunters and Artillery. Artillery and Flames beat buildings.</dd><dt>Iron Legion</dt><dd>Tanks. Thick armour, artillery and the only aircraft.</dd><dt>Road Reapers</dt><dd>Bikes. Their Scrappers are faster than Dozers but carry less and break sooner. They circle their target, hit harder and dodge more at speed, and earn steel from every kill. Harpoon Trikes slow heavy tanks, Torch Bikes set the ground on fire, Rocket Quads hit buildings and drive off, War Rigs repair whoever rides beside them. Sidecars shoot at aircraft. Their Armory has its own research: once they have Nitro Bottles, select bikes and press the Nitro button for a burst of speed. Scouts, Flame Tanks and towers stop them.</dd><dt>Flying tanks</dt><dd>Hornets and Skybreakers from the Airfield cross any terrain. Only Scouts, Sidecars, Tesla Tanks, HQs and Gun, Arc and Flak Towers can hit them.</dd><dt>Colossus</dt><dd>In the Fusion Age, hold one for 4 minutes to win outright.</dd></dl>
<h3>Controls</h3><dl><dt>Left-click, drag</dt><dd>Select. Double-click takes all of that type</dd><dt>Right-click</dt><dd>Move, attack, harvest, repair, set rally point. Shift queues</dd><dt>WASD, arrows, edges</dt><dd>Move the camera. Wheel zooms, middle-drag pans</dd><dt>Letters on buttons</dt><dd>Trigger that button. Q is attack-move for tanks</dd><dt>Shift+1–9, then 1–9</dt><dd>Save and recall groups</dd><dt>. &nbsp; U &nbsp; H &nbsp; Space</dt><dd>Idle Dozer, whole army, HQ, last alert</dd><dt>Delete</dt><dd>Destroy your selected tanks or building</dd><dt>P &nbsp; + &nbsp; − &nbsp; M &nbsp; Esc</dt><dd>Pause, speed, sound, cancel or menu</dd><dt>Allies</dt><dd>You share sight. Your Dozers can repair their tanks and buildings</dd><dt>Online</dt><dd>Host a battle or join one from Play online. No pausing, same rules</dd><dt>Touch</dt><dd>Tap to select and order, drag to pan, pinch to zoom. The box button lets you drag over a group, the flag button sets where new tanks gather</dd></dl>`;

const BROKEN = {
  lost: 'The connection to the other player was lost, so nobody wins this one.', hostgone: 'The host is gone, and the battle cannot go on without them. Nobody wins this one.', dropped: 'Your connection fell too far behind, so a bot has taken over your tanks.',
  desync: 'The two copies of the battle no longer matched, so it had to stop. Nobody wins this one.', protocol: 'The connection sent something unreadable, so the battle had to stop.',
};
const STATS = [['Tanks destroyed', (s) => s.killed], ['Tanks lost', (s) => s.lost], ['Buildings razed', (s) => s.razed], ['Tanks trained', (s) => s.trained], ['Resources gathered', (s) => Math.round(Object.values(s.gathered).reduce((x, y) => x + y, 0))]];

/** `winner` is a team, or null when the connection decided. */
export function reportHtml(world, me, winner, reason) {
  const own = world.players[me], won = winner === own.team, side = (t) => world.players.filter((p) => (p.team === own.team) === t && p !== own), players = [own, ...side(true), ...side(false)], foes = side(false).map((p) => escapeHtml(p.name)).join(' and '), many = players.length > 2;
  const how = { left: `${foes} left the battle.`, surrender: won ? `${foes} surrendered.` : many ? 'Your team surrendered.' : 'You surrendered.', wonder: won ? 'The Colossus stood. Nobody argues with it.' : 'The enemy Colossus outlasted you.', conquest: won ? 'Their last Command HQ is rubble.' : many ? 'Your team has no Command HQ left.' : 'Your last Command HQ has fallen.' };
  const title = winner !== null ? (won ? 'Victory' : 'Defeat') : reason === 'dropped' ? 'You were disconnected' : 'Battle broken off';
  return `<h2>${title}</h2><p class="lead">${winner === null ? BROKEN[reason] ?? BROKEN.lost : how[reason]} The war took ${clock(world.time)}.</p><table class="${many ? 'wide' : ''}"><tr><th></th>${players.map((p) => `<th class="${p.team === own.team ? 'friend' : ''}">${p === own ? 'You' : escapeHtml(p.name)}</th>`).join('')}</tr>${STATS.map(([label, get]) => `<tr><td>${label}</td>${players.map((p) => `<td>${get(p.stats)}</td>`).join('')}</tr>`).join('')}</table>`;
}
