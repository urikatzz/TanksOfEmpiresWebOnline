import { escapeHtml } from './dom.js';

const el = () => document.getElementById('dialog');
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Opens a modal. `buttons` is [[label, handler, isPrimary], ...]. */
export function openDialog(html, buttons) {
  const d = el(); d.innerHTML = `<div class="plate box" role="dialog" aria-modal="true">${html}<div class="row">${buttons.map(([t, , p]) => `<button class="${p ? 'big' : 'flat'}">${t}</button>`).join('')}</div></div>`; d.hidden = false;
  d.querySelectorAll('.row button').forEach((b, i) => { b.onclick = buttons[i][1]; }); d.querySelector('.row button').focus();
}
export const closeDialog = () => { el().hidden = true; el().innerHTML = ''; };

export const HELP = `<h2>How to play</h2><p class="lead">Destroy the enemy Command HQ. Lose your last one and it is over.</p>
<dl><dt>Dozers</dt><dd>Harvest timber and ore, build and repair. Right-click trees, ore, a seep, a site or a damaged tank.</dd><dt>Oil</dt><dd>Comes from Derricks built on black seeps. It never runs out.</dd><dt>Tank limit</dt><dd>Supply Depots raise it, up to 120.</dd><dt>Ages</dt><dd>Advance at the HQ. New tanks and buildings unlock, and all tanks get tougher.</dd><dt>Counters</dt><dd>Hunters beat Heavies. Scouts and Flames beat Hunters and Artillery. Artillery and Flames beat buildings.</dd><dt>Colossus</dt><dd>In the Fusion Age, hold one for 4 minutes to win outright.</dd></dl>
<h3>Controls</h3><dl><dt>Left-click, drag</dt><dd>Select. Double-click takes all of that type</dd><dt>Right-click</dt><dd>Move, attack, harvest, repair, set rally point. Shift queues</dd><dt>WASD, arrows, edges</dt><dd>Move the camera. Wheel zooms, middle-drag pans</dd><dt>Letters on buttons</dt><dd>Trigger that button. Q is attack-move for tanks</dd><dt>Shift+1–9, then 1–9</dt><dd>Save and recall groups</dd><dt>. &nbsp; U &nbsp; H &nbsp; Space</dt><dd>Idle Dozer, whole army, HQ, last alert</dd><dt>P &nbsp; + &nbsp; − &nbsp; M &nbsp; Esc</dt><dd>Pause, speed, sound, cancel or menu</dd><dt>Online</dt><dd>Host a battle or join one from Play online. No pausing, same rules</dd><dt>Touch</dt><dd>Tap to select and order, drag to pan, pinch to zoom</dd></dl>`;

export function reportHtml(world, me, winner, reason) {
  const a = world.players[me], b = world.players[1 - me], won = winner === me, sum = (p) => Math.round(Object.values(p.stats.gathered).reduce((x, y) => x + y, 0)), rows = [['Tanks destroyed', a.stats.killed, b.stats.killed], ['Tanks lost', a.stats.lost, b.stats.lost], ['Buildings razed', a.stats.razed, b.stats.razed], ['Tanks trained', a.stats.trained, b.stats.trained], ['Resources gathered', sum(a), sum(b)]];
  const broken = { lost: 'The connection to the other player was lost, so nobody wins this one.', desync: 'The two copies of the battle no longer matched, so it had to stop. Nobody wins this one.', protocol: 'The connection sent something unreadable, so the battle had to stop.' }[reason];
  const why = winner === null ? broken : reason === 'left' ? `${escapeHtml(b.name)} left the battle.` : reason === 'surrender' ? (won ? `${escapeHtml(b.name)} surrendered.` : 'You surrendered.') : won ? (reason === 'wonder' ? 'The Colossus stood. Nobody argues with it.' : 'Their last Command HQ is rubble.') : reason === 'wonder' ? 'The enemy Colossus outlasted you.' : 'Your last Command HQ has fallen.';
  return `<h2>${winner === null ? 'Battle broken off' : won ? 'Victory' : 'Defeat'}</h2><p class="lead">${why} The war took ${clock(world.time)}.</p><table><tr><th></th><th>You</th><th>${escapeHtml(b.name)}</th></tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
}
