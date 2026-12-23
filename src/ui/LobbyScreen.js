import { MAPS } from '../core/MapGenerator.js';
import { randomName } from '../net/protocol.js';
import { SCENES } from './Menu.js';
import { h } from './dom.js';

const KEY = 'tanks-of-empires/name';
const inviteLink = (code) => `${location.origin}${location.pathname}#join-${code}`;

/** Everything about playing online that happens before the battle: finding, hosting and waiting in a room. */
export class LobbyScreen {
  constructor(lobby, sound, onBack) {
    Object.assign(this, { lobby, sound, onBack }); this.root = document.getElementById('lobby'); this.view = null; this.map = 'valley'; this.isPublic = true;
    lobby.onChange = () => this.render(); lobby.onNotice = (t) => this.notice(t);
  }
  static savedName() { try { return localStorage.getItem(KEY) || randomName(); } catch { return randomName(); } }
  show() { this.root.hidden = false; document.getElementById('menu').classList.add('online'); this.view = null; this.lobby.open(); this.render(); }
  hide() { this.root.hidden = true; document.getElementById('menu').classList.remove('online'); }
  notice(text) { this.note = text; if (this.noteEl) this.noteEl.textContent = text; }

  render() {
    if (this.root.hidden) return; const { phase } = this.lobby;
    if (phase === 'browse') { if (this.view !== 'browse') this.browse(); this.refreshList(); } else if (phase === 'joining') this.joining(); else if (phase === 'room') this.room();
    this.view = phase;
  }
  paint(...children) { this.noteEl = h('p', { class: 'notice', role: 'status' }, this.note ?? ''); this.note = null; this.root.replaceChildren(...children.filter(Boolean), this.noteEl); }

  mapPicker(selected, onPick, disabled = false) {
    return h('div', { class: 'opts' }, Object.entries(MAPS).map(([k, m]) => [h('input', { type: 'radio', name: 'online-map', id: `online-${k}`, value: k, checked: k === selected, disabled, onchange: () => onPick(k) }), h('label', { class: 'map', for: `online-${k}` }, h('i', { style: `background:${SCENES[k]}` }), h('span', {}, m.name))]));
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
      h('fieldset', {}, h('legend', {}, 'Or host your own'), this.mapPicker(this.map, (m) => { this.map = m; }), h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'room-public', checked: this.isPublic, onchange: (e) => { this.isPublic = e.target.checked; } }), 'Show it in the list, so anyone can join')),
      h('div', { class: 'go' }, h('button', { class: 'big', id: 'room-host', onclick: () => { this.sound.unlock(); lobby.host(this.map, this.isPublic); } }, 'Host a battle'), h('button', { class: 'flat', onclick: () => { lobby.close(); this.onBack(); } }, 'Back')),
      h('p', { class: 'fine' }, 'You and your opponent connect directly, so each can see the other’s IP address.'));
  }
  refreshList() {
    const { lobby } = this; this.status.textContent = lobby.online ? 'Lobby connected' : 'Connecting to the lobby…'; this.status.className = lobby.online ? 'live' : '';
    const rows = lobby.listings.map((r) => h('li', {}, h('i', { style: `background:${SCENES[r.map]}` }), h('b', {}, r.name), h('span', {}, MAPS[r.map].name), h('button', { class: 'flat', 'aria-label': `Join ${r.name}`, onclick: () => { this.sound.unlock(); lobby.join(r.code); } }, 'Join')));
    this.list.replaceChildren(...(rows.length ? rows : [h('li', { class: 'none' }, lobby.online ? 'Nobody is waiting right now. Host a battle and it shows up here.' : 'Looking for battles…')]));
  }
  joining() {
    if (this.view === 'joining') return;
    this.paint(h('h2', {}, 'Joining…'), h('p', { class: 'lead' }, `Knocking on room ${this.lobby.room.code}. This can take a few seconds.`), h('div', { class: 'go' }, h('button', { class: 'flat', onclick: () => { this.lobby.leave(); this.lobby.browse(); } }, 'Cancel')));
  }

  /* ---- waiting in a room ---- */
  room() {
    const { lobby } = this, r = lobby.room, foe = r.foe, focus = document.activeElement?.id;
    const seat = (name, tag, state, cls) => h('li', { class: cls }, h('b', {}, name), h('span', {}, tag), h('em', {}, state));
    const me = seat(lobby.name, r.host ? 'You, host' : 'You', r.host ? '' : r.ready ? 'Ready' : 'Not ready', r.ready || r.host ? 'ok' : ''), other = foe ? seat(foe.name, r.host ? 'Guest' : 'Host', r.host ? (foe.ready ? 'Ready' : 'Not ready') : '', foe.ready || !r.host ? 'ok' : '') : h('li', { class: 'none' }, r.isPublic ? 'Waiting for someone to join…' : 'Waiting for your friend…');
    const copy = h('button', { class: 'flat', id: 'room-copy', onclick: async () => { try { await navigator.clipboard.writeText(inviteLink(r.code)); copy.textContent = 'Copied'; } catch { link.focus(); link.select(); } } }, 'Copy invite link'), link = h('input', { type: 'text', class: 'field link', readonly: true, value: inviteLink(r.code), 'aria-label': 'Invite link', id: 'room-link' });
    const main = r.host ? h('button', { class: 'big', id: 'room-main', disabled: !lobby.canStart, onclick: () => { this.sound.unlock(); lobby.start(); } }, 'Start battle') : h('button', { class: 'big', id: 'room-main', onclick: () => { this.sound.unlock(); lobby.setReady(!r.ready); } }, r.ready ? 'Cancel ready' : 'Ready');
    const hint = !foe ? 'Keep this page open. The battle can start once someone joins.' : r.host ? (foe.ready ? 'Everyone is ready.' : `Waiting for ${foe.name} to press Ready.`) : r.ready ? `Waiting for ${foe.name} to start.` : 'Press Ready when you are.';
    this.paint(h('div', { class: 'split' }, h('h2', {}, 'Room ', h('code', {}, r.code)), h('small', { class: foe ? 'live' : '' }, foe ? 'Connected' : r.isPublic ? 'Open to anyone' : 'Invite only')),
      !foe && h('div', { class: 'split' }, link, copy),
      h('ul', { class: 'rooms seats', 'aria-label': 'Players' }, me, other),
      h('fieldset', {}, h('legend', {}, r.host ? 'Battlefield' : 'Battlefield, chosen by the host'), this.mapPicker(r.map, (m) => { this.map = m; lobby.setMap(m); }, !r.host)),
      h('p', { class: 'lead' }, hint),
      h('div', { class: 'go' }, main, h('button', { class: 'flat', id: 'room-leave', onclick: () => { lobby.leave(); lobby.browse(); } }, 'Leave room')));
    if (focus) document.getElementById(focus)?.focus();
  }
}
