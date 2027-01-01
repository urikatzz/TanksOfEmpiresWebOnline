import { DIFFICULTY, RACES } from '../core/config.js';
import { DEFAULT_RACE, isRace } from '../core/Race.js';
import { MAPS } from '../core/MapGenerator.js';
import { TEAMS } from '../render/palette.js';
import { GOALS, goalName, goalNote, limitGoals } from './goals.js';
import { icon } from './icons.js';
import { mapStyle } from './mapPictures.js';

const KEY = 'tanks-of-empires/setup', FACE = { legion: 'heavy', reapers: 'sidecar' }, FACE_AGE = 3;

/** The title screen and the match setup behind it. Remembers the last choices in this browser. */
export class Menu {
  /** `pictures` gives the portrait maker on demand: it needs the graphics card, so nobody waits for it on the title screen. */
  constructor(onStart, onHelp, onSettings, onOnline, onFilm, pictures, onBackdrop) {
    this.root = document.getElementById('menu'); this.form = document.getElementById('setup'); this.pictures = pictures; let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* storage is optional */ }
    const pick = { level: DIFFICULTY[saved.level] ? saved.level : 'easy', map: MAPS[saved.map] ? saved.map : 'valley', color: TEAMS[saved.color] && !TEAMS[saved.color].enemy ? saved.color : 'blue', size: saved.size === '4' ? '4' : '2', race: isRace(saved.race) ? saved.race : DEFAULT_RACE, foe: isRace(saved.foe) ? saved.foe : 'any', hunt: GOALS.map(String).includes(saved.hunt) ? saved.hunt : '0' };
    const radio = (name, v, label, cls = '', extra = '') => `<input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${pick[name] === v ? 'checked' : ''}><label class="${cls}" for="${name}-${v}" ${extra}>${label}</label>`;
    const races = Object.entries(RACES), army = (name, side) => races.map(([k, r]) => radio(name, k, `<img alt="" data-face="${side}:${k}"><span>${r.name}</span>`, 'army')).join('');
    document.getElementById('home').innerHTML = `
      <button class="big" id="go-battle">${icon('tank')}Battle${icon('advance')}</button>
      <button class="flat" id="go-online">${icon('online')}Play online</button>
      <button class="flat" id="go-film">${icon('film')}Watch the film</button>
      <button class="flat" id="go-help">${icon('book')}How to play</button>
      <button class="flat" id="go-settings">${icon('settings')}Settings</button>
      <button id="go-view" aria-pressed="false" title="Show a live battle in the background">${icon('view')}Live view</button>`;
    this.form.innerHTML = `<header class="sheet-head"><button type="button" class="key" id="go-back" aria-label="Back" title="Back">${icon('back')}</button><h2>Battle setup</h2><div class="opts size">${radio('size', '2', '1 v 1', '', 'aria-label="1 against 1"')}${radio('size', '4', '2 v 2', '', 'aria-label="2 against 2"')}</div></header>
      <div class="scroll"><fieldset class="aims"><legend>Goal</legend><div class="opts goals">${GOALS.map((n) => radio('hunt', String(n), goalName(n))).join('')}</div><p class="note" data-note="goal"></p></fieldset>
      <div class="sides"><fieldset><legend>Your army</legend><div class="opts">${army('race', 'mine')}</div></fieldset>
      <fieldset><legend>Enemy army</legend><div class="opts">${army('foe', 'foe')}${radio('foe', 'any', '<b>?</b><span>Any</span>', 'army')}</div></fieldset></div><p class="note" data-note="army"></p>
      <fieldset class="paint"><legend>Your colour</legend><div class="opts">${Object.entries(TEAMS).filter(([, t]) => !t.enemy).map(([k, t]) => radio('color', k, `<span>${t.name}</span>`, 'dot', `style="--team:${t.css}"`)).join('')}</div></fieldset>
      <fieldset class="levels"><legend>Enemy commander</legend><div class="opts">${Object.entries(DIFFICULTY).map(([k, d], i) => radio('level', k, `<i>${icon('rank').repeat(i + 1)}</i><span>${d.name}</span>`, 'level')).join('')}</div><p class="note" data-note="level"></p></fieldset>
      <fieldset class="maps"><legend>Battlefield</legend><div class="opts">${Object.entries(MAPS).map(([k, m]) => radio('map', k, `<i data-map="${k}"></i><span>${m.name}</span>`, 'map')).join('')}</div><p class="note" data-note="map"></p></fieldset></div>
      <footer class="go"><p id="summary"></p><button class="big">Roll out${icon('advance')}</button></footer>`;
    this.notes = Object.fromEntries([...this.form.querySelectorAll('[data-note]')].map((p) => [p.dataset.note, p])); this.form.onchange = () => this.describe(); this.describe();
    this.form.onsubmit = (e) => { e.preventDefault(); const v = this.read(); try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* fine */ } onStart(v); };
    const on = (id, f) => { document.getElementById(id).onclick = f; }; on('go-battle', () => this.open('setup')); on('go-back', () => this.open('home')); on('go-help', onHelp); on('go-settings', onSettings); on('go-online', onOnline); on('go-film', onFilm);
    on('go-view', (e) => {
      this.root.classList.toggle('live');
      e.currentTarget.setAttribute('aria-pressed', String(this.live));
      e.currentTarget.title = this.live ? 'Show the cover art' : 'Show a live battle in the background';
      onBackdrop();
    });
  }
  get live() { return this.root.classList.contains('live'); }
  read() { return Object.fromEntries(new FormData(this.form)); }
  get race() { return this.read().race ?? DEFAULT_RACE; }
  get color() { return this.read().color ?? 'blue'; }
  show() { this.root.hidden = false; this.root.classList.add('ready'); } hide() { this.root.hidden = true; }

  /** 'home', 'setup' or 'online'. */
  open(page) {
    this.root.dataset.page = page; this.root.scrollTop = 0; this.form.hidden = page !== 'setup'; document.getElementById('home').hidden = page !== 'home';
    if (page === 'setup') setTimeout(() => this.illustrate(), 30); // the page shows first, its pictures follow
  }
  describe() {
    limitGoals(this.form.querySelectorAll('[name=hunt]'), this.read().map); const v = this.read(), team = v.size === '4', { name, blurb } = DIFFICULTY[v.level]; this.notes.goal.textContent = goalNote(+v.hunt, v.map); this.notes.army.textContent = `${RACES[v.race].name}: ${RACES[v.race].blurb[0].toLowerCase()}${RACES[v.race].blurb.slice(1)}`; this.notes.level.textContent = team ? `${blurb}. Your ally is a ${name} too` : blurb; this.notes.map.textContent = MAPS[v.map].blurb;
    document.getElementById('summary').textContent = `${team ? '2 against 2' : '1 against 1'} on ${MAPS[v.map].name}, ${name}${+v.hunt ? `. ${goalName(+v.hunt)}` : ''}`; if (this.illustrated) this.faces();
  }
  illustrate() { if (this.form.hidden) return; this.illustrated = true; this.faces(); this.form.querySelectorAll('[data-map]').forEach((i) => { if (!i.style.backgroundImage) i.style.cssText = mapStyle(i.dataset.map); }); }
  faces() { const { color } = this; this.form.querySelectorAll('[data-face]').forEach((img) => { const [side, race] = img.dataset.face.split(':'); img.src = this.pictures().get('unit', FACE[race], side === 'mine' ? color : 'red', FACE_AGE, race); }); }
}
