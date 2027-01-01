import { TEAMS } from '../render/palette.js';
import { clock, escapeHtml, TOUCH } from './dom.js';

const el = () => document.getElementById('dialog');
let opener;
function setBackgroundInert(inert) {
  document.getElementById('menu').inert = inert;
  document.getElementById('hud').inert = inert;
}

/** Opens a modal. `buttons` is [[label, handler, isPrimary], ...]. The class 'menu' stacks them. */
export function openDialog(html, buttons, cls = '') {
  const d = el();
  if (d.hidden) { opener = document.activeElement; setBackgroundInert(true); }
  d.innerHTML = `<div class="plate box ${cls}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="body">${html}</div><div class="row">${buttons.map(([t, , p]) => `<button class="${p ? 'big' : 'flat'}">${t}</button>`).join('')}</div></div>`;
  d.querySelector('h2').id = 'dialog-title'; d.hidden = false;
  d.querySelectorAll('.row button').forEach((b, i) => { b.onclick = buttons[i][1]; }); d.querySelector('.row button').focus({ focusVisible: false });
}
export function closeDialog() {
  const d = el(); if (d.hidden) return;
  d.hidden = true; d.replaceChildren(); setBackgroundInert(false);
  opener?.focus({ preventScroll: true }); opener = null;
}

const list = (rows) => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`, keys = (...k) => k.map((x) => `<kbd>${x}</kbd>`).join(' ');
const BASICS = [
  ['Dozers and Scrappers', `Harvest timber and ore, build and repair. ${TOUCH ? 'Tap' : 'Right-click'} trees, ore, a seep, a site or a damaged tank.`],
  ['Iron ore', 'Deposits slowly grow back. One that is mined out can be harvested again after about three minutes, but a fresh one holds far more, so keep expanding. Trees do not grow back.'],
  ['Oil', 'Comes from Derricks built on black seeps. It never runs out.'],
  ['Sheep', `Each one is worth 1 oil. Run it over, or select tanks and ${TOUCH ? 'tap' : 'right-click'} it to shoot.`],
  ['Houses', `On Steel City, select tanks and ${TOUCH ? 'tap' : 'right-click'} a house to knock it down. It clears the way and leaves room to build. Petrol stations blow up and hurt everyone nearby.`],
  ['Cars', `Parked cars explode when you drive over them, which does your tanks no harm. To shoot one, select tanks and ${TOUCH ? 'tap' : 'right-click'} it.`],
  ['Sheep hunt', 'A battle with a clock: 5, 10 or 15 minutes, picked before you start. The side that kills the most sheep wins, and with a tie the next sheep decides. Tanks sent after a sheep go on to the next one nearby and shoot back at tanks in range. White dots on the small map are sheep you can see. You can still fight, and whoever loses the last HQ loses at once.'],
  ['Tank limit', 'Supply Depots raise it, up to 200 each. Big tanks count for more than one. To free up room, select some of your own and use Destroy.'],
  ['Ages', 'Advance at the HQ. New tanks and buildings unlock, and all tanks get tougher.'],
  ['Counters', 'Hunters beat Heavies. Scouts and Flames beat Hunters and Artillery. Artillery and Flames beat buildings.'],
  ['Colossus', 'In the Fusion Age, hold one for 4 minutes to win outright.'],
  ['Allies', 'You share sight. Your Dozers can repair their tanks and buildings'],
  ['Online', 'Host a battle or join one from Play online. No pausing, same rules'],
], ARMIES = [
  ['Iron Legion', 'Tanks. Thick armour, artillery and the only aircraft. In the Atomic Age, Bomber Command calls in air strikes.'],
  ['Road Reapers', 'Bikes. Their Scrappers are faster than Dozers but carry less and break sooner. They circle their target, hit harder and dodge more at speed, and earn steel from every kill. Harpoon Trikes slow heavy tanks, Torch Bikes set the ground on fire, Rocket Quads hit buildings and drive off, War Rigs repair whoever rides beside them. Flak Bikes and Sidecars shoot at aircraft. Their Armory has its own research: once they have Nitro Bottles, select bikes and press the Nitro button for a burst of speed. Scouts, Flame Tanks and towers stop them.'],
  ['Air support', 'Bomber Command (Legion) and the Jump Tower (Reapers) fill up on a timer. When one is ready, press its button and pick a spot: bombers flatten a strip of ground, or eight Paratroopers land there on motorbikes. You can own one. Each use costs steel and oil, and then it fills up again. Flak Towers near the target shoot the planes down before they have dropped everything.'],
  ['Flying tanks', 'Hornets and Skybreakers from the Airfield cross any terrain. Flak Tanks (Legion) and Flak Bikes (Reapers) are made to shoot them down, and so are Flak Towers. Scouts, Sidecars, Tesla Tanks, HQs and Gun and Arc Towers can hit them too. Everything else cannot.'],
], MOUSE = [
  [keys('Left-click'), 'Select. Drag for a box, double-click for all of that type'], [keys('Right-click'), 'Move, attack, harvest, repair, set the gathering point. Shift queues orders, and selected units show their route'],
  ['Towers', 'Select one or more, then right-click an enemy to shoot it first. Shift-click adds towers to a group'],
  [keys('W', 'A', 'S', 'D'), 'Move the camera. So do the arrow keys and the screen edges. The wheel zooms, middle-drag pans'], [keys('Q', 'E', 'R', '…'), 'The letter on a button triggers it. Q is attack-move for tanks'],
  [keys('Shift', '1–9'), 'Save a group. The number alone recalls it, twice goes there'], [`${keys('.')} ${keys('U')} ${keys(',')} ${keys('H')} ${keys('Space')}`, 'Idle Dozer, whole army, all military buildings, HQ, last alert'], [keys('Delete'), 'Destroy your selected tanks or building'], [`${keys('P')} ${keys('+')} ${keys('−')} ${keys('M')} ${keys('Esc')}`, 'Pause, speed, sound, cancel or menu'],
], FINGERS = [
  ['Swipe', 'Scroll through commands, queued units and saved groups. Tap a queued item to cancel it and get a refund.'],
  ['Tap', 'Select. With tanks selected, tap the ground, an enemy, trees or ore to send them there'], ['Towers', 'Select one, then tap an enemy to shoot it first'], ['Double-tap', 'Select all of that type on the screen'], ['Drag', 'Move the camera. Pinch to zoom'], ['Hold a button', 'See what it does, what it costs and what it needs'],
  ['Box button', 'Then drag over a group to select it'], ['× button', 'Deselect'], ['+ button', 'Save the selected tanks as a group. Tap the group to recall it, hold it to replace it'], ['Factory button', 'Select all military buildings: train any tank, and set one gathering point for all of them'], ['Flag button', 'Sets where new tanks gather'],
];
/** The field manual: three pages, switched without any script. */
export const HELP = `<h2>Field manual</h2><p class="lead">Destroy every enemy Command HQ. Your side is beaten when its last one falls. In a sheep hunt, kill the most sheep before time runs out.</p><div class="tabs">
${[['Controls', TOUCH ? FINGERS : MOUSE], ['Basics', BASICS], ['Armies', ARMIES]].map(([name, rows], i) => `<input type="radio" name="manual" id="manual-${i}" ${i ? '' : 'checked'}><label for="manual-${i}">${name}</label><div class="page">${list(rows)}</div>`).join('')}</div>`;

const BROKEN = {
  lost: 'The connection to the other player was lost, so nobody wins this one.', hostgone: 'The host is gone, and the battle cannot go on without them. Nobody wins this one.', dropped: 'Your connection fell too far behind, so a bot has taken over your tanks.',
  desync: 'The two copies of the battle no longer matched, so it had to stop. Nobody wins this one.', protocol: 'The connection sent something unreadable, so the battle had to stop.',
};
const STATS = [['Tanks destroyed', (s) => s.killed], ['Tanks lost', (s) => s.lost], ['Buildings razed', (s) => s.razed], ['Tanks trained', (s) => s.trained], ['Resources gathered', (s) => Math.round(Object.values(s.gathered).reduce((x, y) => x + y, 0))]];

/** `winner` is a team, or null when the connection decided. */
export function reportHtml(world, me, winner, reason) {
  const own = world.players[me], won = winner === own.team, side = (t) => world.players.filter((p) => (p.team === own.team) === t && p !== own), players = [own, ...side(true), ...side(false)], stats = world.hunt ? [['Sheep killed', (s) => s.sheep], ...STATS] : STATS, score = world.hunt && `${world.hunt.score(own.team)} sheep to ${world.hunt.score(1 - own.team)}`, foes = side(false).map((p) => escapeHtml(p.name)).join(' and '), many = players.length > 2;
  const how = { hunt: `Time is up: ${score}.`, left: `${foes} left the battle.`, surrender: won ? `${foes} surrendered.` : many ? 'Your team surrendered.' : 'You surrendered.', wonder: won ? 'The Colossus stood. Nobody argues with it.' : 'The enemy Colossus outlasted you.', conquest: won ? 'Their last Command HQ is rubble.' : many ? 'Your team has no Command HQ left.' : 'Your last Command HQ has fallen.' };
  const title = winner !== null ? (won ? 'Victory' : 'Defeat') : reason === 'dropped' ? 'You were disconnected' : 'Battle broken off';
  return `<h2 class="${winner === null ? '' : won ? 'won' : 'beaten'}">${title}</h2><p class="lead">${winner === null ? BROKEN[reason] ?? BROKEN.lost : how[reason]} The war took ${clock(world.time)}.</p><table class="${many ? 'wide' : ''}"><tr><th></th>${players.map((p) => `<th class="${p.team === own.team ? 'friend' : ''}" style="--team:${TEAMS[p.color].css}">${p === own ? 'You' : escapeHtml(p.name)}</th>`).join('')}</tr>${stats.map(([label, get]) => `<tr><td>${label}</td>${players.map((p) => `<td>${get(p.stats)}</td>`).join('')}</tr>`).join('')}</table>`;
}
