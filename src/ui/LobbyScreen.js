import { DIFFICULTY, RACES } from '../core/config.js';
import { hasSheep, MAPS } from '../core/MapGenerator.js';
import { randomName } from '../net/protocol.js';
import { h } from './dom.js';
import { GOALS, goalBlurb, goalName, goalNote, limitGoals } from './goals.js';
import { mapStyle } from './mapPictures.js';

const KEY = 'tanks-of-empires/name', NOTICE_MS = 6000;
const inviteLink = (code) => `${location.origin}${location.pathname}#join-${code}`;

/** Everything about playing online that happens before the battle: finding, hosting and waiting in a room. */
export class LobbyScreen {
  constructor(lobby, sound, onBack) {
    Object.assign(this, { lobby, sound, onBack }); this.root = document.getElementById('lobby'); this.view = null; this.note = null; this.noteUntil = 0; this.map = 'valley'; this.size = 2; this.hunt = 0; this.isPublic = true;
    lobby.onChange = () => this.render(); lobby.onNotice = (t) => this.notice(t);
  }
  static savedName() { try { return localStorage.getItem(KEY) || randomName(); } catch { return randomName(); } }
  show() { this.root.hidden = false; this.view = null; this.lobby.open(); this.render(); }
  hide() { this.root.hidden = true; }
  /** Stays up for a few seconds even if the screen is redrawn, but not after moving to another one. */
  notice(text) { this.note = text; this.noteUntil = performance.now() + NOTICE_MS; if (this.noteEl) { this.noteEl.textContent = text; this.noteEl.scrollIntoView({ block: 'nearest' }); } }

  render() {
    if (this.root.hidden) return; const { phase } = this.lobby; if (phase !== this.view) this.note = null;
    if (phase === 'browse') { if (this.view !== 'browse') this.browse(); this.refreshList(); } else if (phase === 'joining') this.joining(); else if (phase === 'room') this.room();
    this.view = phase;
  }
  paint(...children) { this.noteEl = h('p', { class: 'notice', role: 'status' }, (performance.now() < this.noteUntil && this.note) || ''); this.root.replaceChildren(...children.filter(Boolean), this.noteEl); }

  mapPicker(selected, onPick, disabled = false) {
    return h('div', { class: 'opts' }, Object.entries(MAPS).map(([k, m]) => [h('input', { type: 'radio', name: 'online-map', id: `online-${k}`, value: k, checked: k === selected, disabled, onchange: () => onPick(k) }), h('label', { class: 'map', for: `online-${k}` }, h('i', { 'data-map': k, style: mapStyle(k) }), h('span', {}, m.name))]));
  }

  sizePicker(selected, onPick, disabled = false) {
    return h('div', { class: 'opts' }, [[2, '1 against 1'], [4, '2 against 2']].map(([n, label]) => [h('input', { type: 'radio', name: 'online-size', id: `online-size-${n}`, value: n, checked: n === selected, disabled, onchange: () => onPick(n) }), h('label', { for: `online-size-${n}` }, label)]));
  }

  goalPicker(selected, onPick, disabled = false) {
    return h('div', { class: 'opts goals' }, GOALS.map((n) => [h('input', { type: 'radio', name: 'online-goal', id: `online-goal-${n}`, value: n, checked: n === selected, disabled, onchange: () => onPick(n) }), h('label', { for: `online-goal-${n}`, title: goalBlurb(n) }, goalName(n))]));
  }

  racePicker(selected, onPick) {
    return h('div', { class: 'opts' }, Object.entries(RACES).map(([k, r]) => [h('input', { type: 'radio', name: 'online-race', id: `online-race-${k}`, value: k, checked: k === selected, onchange: () => onPick(k) }), h('label', { for: `online-race-${k}`, title: r.blurb }, r.name)]));
  }

  /* ---- finding a battle ---- */
  browse() {
    const { lobby } = this, code = h('input', { type: 'text', id: 'room-code', class: 'field code', placeholder: 'Code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Room code', maxlength: 120 });
    const name = h('input', { type: 'text', id: 'player-name', class: 'field', value: lobby.name, maxlength: 18, autocomplete: 'off', spellcheck: 'false', onchange: () => { lobby.rename(name.value); name.value = lobby.name; try { localStorage.setItem(KEY, lobby.name); } catch { /* storage is optional */ } } });
    this.status = h('small'); this.list = h('ul', { class: 'rooms', 'aria-label': 'Open battles' });
    this.paint(
      h('div', { class: 'split' }, h('h2', {}, 'Play online'), this.status),
      h('div', { class: 'split wrap' }, h('label', { class: 'inline', for: 'player-name' }, 'Your name', name), h('form', { class: 'inline', onsubmit: (e) => { e.preventDefault(); lobby.join(code.value); } }, code, h('button', { class: 'flat' }, 'Join by code'))),
      h('fieldset', {}, h('legend', {}, 'Open battles'), this.list),
      h('fieldset', {}, h('legend', {}, 'Or host your own'), this.goalPicker(this.hunt, (n) => { this.hunt = n; }), this.sizePicker(this.size, (n) => { this.size = n; }), this.mapPicker(this.map, (m) => { this.map = m; this.limitGoals(m); }), h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'room-public', checked: this.isPublic, onchange: (e) => { this.isPublic = e.target.checked; } }), 'Show it in the list, so anyone can join')),
      h('div', { class: 'go' }, h('button', { class: 'big', id: 'room-host', onclick: () => { this.sound.unlock(); lobby.host(this.map, this.size, this.isPublic, this.hunt); } }, 'Host a battle'), h('button', { class: 'flat back', onclick: () => { lobby.close(); this.onBack(); } }, 'Back')),
      h('p', { class: 'fine' }, 'In 2 against 2, bots take the seats nobody wants. Browsers connect directly to the host, so host and guests can see each other’s IP address.'));
    this.limitGoals(this.map);
  }
  limitGoals(map) { limitGoals(this.root.querySelectorAll('[name=online-goal]'), map); if (!hasSheep(map)) this.hunt = 0; }
  refreshList() {
    const { lobby } = this; this.status.textContent = lobby.online ? 'Lobby connected' : 'Connecting to the lobby…'; this.status.className = lobby.online ? 'live' : '';
    const rows = lobby.listings.map((r) => h('li', {}, h('i', { style: mapStyle(r.map) }), h('b', {}, r.name), h('span', {}, `${r.size === 4 ? `2 against 2, ${r.free} free` : '1 against 1'}, ${MAPS[r.map].name}${r.hunt ? `, ${goalName(r.hunt).toLowerCase()}` : ''}`), h('button', { class: 'flat', 'aria-label': `Join ${r.name}`, onclick: () => { this.sound.unlock(); lobby.join(r.code); } }, 'Join')));
    this.list.replaceChildren(...(rows.length ? rows : [h('li', { class: 'none' }, lobby.online ? 'Nobody is waiting right now. Host a battle and it shows up here.' : 'Looking for battles…')]));
  }
  joining() {
    if (this.view === 'joining') return;
    this.paint(h('h2', {}, 'Joining…'), h('p', { class: 'lead' }, `Knocking on room ${this.lobby.attempt.code}. This can take a few seconds.`), h('div', { class: 'go' }, h('button', { class: 'flat', onclick: () => { this.lobby.leave(); this.lobby.browse(); } }, 'Cancel')));
  }

  /* ---- waiting in a room ---- */
  /** One chair: a person, a bot, or free. The host decides about chairs, anyone can move to a free one. */
  seat(s, i) {
    const { lobby } = this, r = lobby.room, me = i === r.mine, id = `seat-${i}`;
    if (s.kind === 'person') return h('li', { class: s.ready || s.host ? 'ok' : '' }, h('b', {}, s.name), h('span', {}, [me && 'You', s.host && 'host', RACES[s.race].name].filter(Boolean).join(', ')), h('em', {}, s.host ? '' : s.ready ? 'Ready' : 'Not ready'),
      r.host && !me && h('button', { class: 'flat', id: `${id}-remove`, 'aria-label': `Remove ${s.name}`, onclick: () => r.remove(i) }, 'Remove'));
    const free = s.kind === 'open', move = free && r.size > 2 && h('button', { class: 'flat', id: `${id}-sit`, onclick: () => r.sit(i) }, 'Sit here');
    if (r.size === 2) return h('li', { class: 'none' }, r.isPublic ? 'Waiting for someone to join…' : 'Waiting for your friend…');
    if (!r.host) return h('li', { class: free ? 'none' : 'ok' }, h('b', {}, free ? 'Free seat' : `${DIFFICULTY[s.level].name} bot`), !free && h('span', {}, RACES[s.race].name), move);
    const pick = h('select', { class: 'field', id, 'aria-label': `Seat ${i + 1}`, onchange: () => r.setSeat(i, pick.value) }, h('option', { value: 'open', selected: free }, 'Free seat'), Object.entries(DIFFICULTY).map(([k, d]) => h('option', { value: k, selected: s.level === k }, `${d.name} bot`)));
    const army = !free && h('select', { class: 'field', id: `${id}-race`, 'aria-label': `Army of seat ${i + 1}`, onchange: () => r.setRace(army.value, i) }, Object.entries(RACES).map(([k, x]) => h('option', { value: k, selected: s.race === k }, x.name)));
    return h('li', { class: free ? 'none' : 'ok' }, pick, army, move);
  }
  hint(r) {
    const guests = r.seats.filter((s) => s.kind === 'person' && !s.host), slow = guests.filter((s) => !s.ready).map((s) => s.name), free = r.size > 2 && r.seats.some((s) => s.kind === 'open') ? ' Officer bots take the free seats.' : '';
    if (!guests.length) return `Keep this page open. The battle can start once someone joins.${free}`;
    if (r.host) return slow.length ? `Waiting for ${slow.join(' and ')} to press Ready.` : `Everyone is ready.${free}`;
    return r.ready ? `Waiting for ${r.hostName} to start.${free}` : 'Press Ready when you are.';
  }
  room() {
    const { lobby } = this, r = lobby.room, focus = document.activeElement?.id, half = r.size / 2, link = h('input', { type: 'text', class: 'field link', readonly: true, value: inviteLink(r.code), 'aria-label': 'Invite link', id: 'room-link' });
    const copy = h('button', { class: 'flat', id: 'room-copy', onclick: async () => { try { await navigator.clipboard.writeText(inviteLink(r.code)); copy.textContent = 'Copied'; } catch { link.focus(); link.select(); } } }, 'Copy invite link');
    const main = r.host ? h('button', { class: 'big', id: 'room-main', disabled: !r.canStart, onclick: () => { this.sound.unlock(); r.start(); } }, 'Start battle') : h('button', { class: 'big', id: 'room-main', onclick: () => { this.sound.unlock(); r.setReady(!r.ready); } }, r.ready ? 'Cancel ready' : 'Ready');
    const chairs = r.seats.map((s, i) => this.seat(s, i)), team = (n) => h('div', {}, h('h3', {}, `Team ${n + 1}`), h('ul', { class: 'rooms seats', 'aria-label': `Team ${n + 1}` }, chairs.slice(n * half, (n + 1) * half))), together = r.seats.filter((s) => s.kind === 'person').length > 1;
    this.paint(h('div', { class: 'split' }, h('h2', {}, 'Room ', h('code', {}, r.code)), h('small', { class: together ? 'live' : '' }, together ? 'Connected' : r.isPublic ? 'Open to anyone' : 'Invite only')),
      r.seats.some((s) => s.kind === 'open') && h('div', { class: 'split' }, link, copy),
      r.size > 2 ? h('div', { class: 'teams' }, team(0), team(1)) : h('ul', { class: 'rooms seats', 'aria-label': 'Players' }, chairs),
      h('fieldset', {}, h('legend', {}, 'Your army'), this.racePicker(r.seats[r.mine]?.race, (k) => { lobby.race = k; r.setRace(k); })),
      h('fieldset', {}, h('legend', {}, r.host ? 'Battle' : 'Battle, set up by the host'), this.goalPicker(r.hunt, (n) => { this.hunt = n; r.setHunt(n); this.render(); }, !r.host), h('p', { class: 'note' }, goalNote(r.hunt, r.map)), this.sizePicker(r.size, (n) => { this.size = n; r.setSize(n); this.render(); }, !r.host), this.mapPicker(r.map, (m) => { this.map = m; r.setMap(m); }, !r.host)),
      h('p', { class: 'lead' }, this.hint(r)),
      h('div', { class: 'go' }, main, h('button', { class: 'flat', id: 'room-leave', onclick: () => { lobby.leave(); lobby.browse(); } }, 'Leave room')));
    if (r.host) this.limitGoals(r.map);
    if (focus) document.getElementById(focus)?.focus();
  }
}
