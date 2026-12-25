import { DIFFICULTY, RACES } from '../core/config.js';
import { DEFAULT_RACE, isRace } from '../core/Race.js';
import { MAPS } from '../core/MapGenerator.js';
import { TEAMS } from '../render/palette.js';

export const SCENES = { valley: 'linear-gradient(100deg,#64843a 0 38%,#c2aa72 38% 42%,#2f7480 42% 58%,#c2aa72 58% 62%,#8a9a4a 62%)', mesa: 'linear-gradient(100deg,#e0b87a 0 36%,#b4603c 36% 46%,#7e3c28 46% 58%,#d09a5e 58%)', frost: 'radial-gradient(ellipse 34% 75% at 50% 55%,#2f6780 0 72%,#cfe4ec 73% 90%,#f0f4f7 91%)' };
const KEY = 'tanks-of-empires/setup';

/** Match setup. Remembers the last choices in this browser. */
export class Menu {
  constructor(onStart, onHelp, onOnline) {
    this.root = document.getElementById('menu'); this.form = document.getElementById('setup'); let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* storage is optional */ }
    const pick = { level: DIFFICULTY[saved.level] ? saved.level : 'easy', map: MAPS[saved.map] ? saved.map : 'valley', color: TEAMS[saved.color] && !TEAMS[saved.color].enemy ? saved.color : 'blue', size: saved.size === '4' ? '4' : '2', race: isRace(saved.race) ? saved.race : DEFAULT_RACE, foe: isRace(saved.foe) ? saved.foe : 'any' };
    const radio = (name, v, label, cls = '', style = '') => `<input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${pick[name] === v ? 'checked' : ''}><label class="${cls}" for="${name}-${v}" ${style}>${label}</label>`;
    const races = Object.entries(RACES);
    this.form.innerHTML = `<fieldset><legend>Battle</legend><div class="opts">${radio('size', '2', '1 against 1')}${radio('size', '4', '2 against 2')}</div></fieldset>
      <div class="pair"><fieldset><legend>Your army</legend><div class="opts">${races.map(([k, r]) => radio('race', k, r.name)).join('')}</div></fieldset>
      <fieldset><legend>Enemy army</legend><div class="opts">${races.map(([k, r]) => radio('foe', k, r.name)).join('')}${radio('foe', 'any', 'Any')}</div></fieldset><p class="note"></p></div>
      <fieldset><legend>Enemy commander</legend><div class="opts">${Object.entries(DIFFICULTY).map(([k, d]) => radio('level', k, d.name)).join('')}</div><p class="note"></p></fieldset>
      <fieldset><legend>Battlefield</legend><div class="opts">${Object.entries(MAPS).map(([k, m]) => radio('map', k, `<i style="background:${SCENES[k]}"></i><span>${m.name}</span>`, 'map')).join('')}</div><p class="note"></p></fieldset>
      <fieldset><legend>Your colour</legend><div class="opts">${Object.entries(TEAMS).filter(([, t]) => !t.enemy).map(([k, t]) => radio('color', k, '', 'dot', `style="background:${t.css}" aria-label="${t.name}" title="${t.name}"`)).join('')}</div></fieldset>
      <div class="go"><button class="big">Roll out</button><button type="button" class="flat" id="go-online">Play online</button><button type="button" class="flat" id="go-help">How to play</button></div>`;
    const read = () => Object.fromEntries(new FormData(this.form)), notes = this.form.querySelectorAll('.note'), show = () => { const v = read(); notes[0].textContent = `${RACES[v.race].name}: ${RACES[v.race].blurb.toLowerCase()}`; notes[1].textContent = v.size === '4' ? `${DIFFICULTY[v.level].blurb}. Your ally is a ${DIFFICULTY[v.level].name} too` : DIFFICULTY[v.level].blurb; notes[2].textContent = MAPS[v.map].blurb; }; show(); this.form.onchange = show;
    this.form.onsubmit = (e) => { e.preventDefault(); const v = read(); try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* fine */ } onStart(v); }; document.getElementById('go-help').onclick = onHelp; document.getElementById('go-online').onclick = onOnline;
  }
  get race() { return new FormData(this.form).get('race') ?? DEFAULT_RACE; }
  get color() { return new FormData(this.form).get('color') ?? 'blue'; }
  show() { this.root.hidden = false; this.root.classList.add('ready'); } hide() { this.root.hidden = true; }
}
