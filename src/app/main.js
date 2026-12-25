import { Sound } from '../audio/Sound.js';
import { Heartbeat } from '../net/Heartbeat.js';
import { Lobby } from '../net/Lobby.js';
import { parseCode } from '../net/protocol.js';
import { Portraits } from '../render/Portraits.js';
import { Stage } from '../render/Stage.js';
import { closeDialog, HELP, openDialog } from '../ui/dialogs.js';
import { LobbyScreen } from '../ui/LobbyScreen.js';
import { Menu } from '../ui/Menu.js';
import { Overlay } from '../ui/Overlay.js';
import { volumeHtml, wireVolume } from '../ui/volume.js';
import { Attract } from './Attract.js';
import { Game } from './Game.js';
import { BotMatch, OnlineMatch } from './matches.js';

/** Steps quality down when frames run long, so weaker machines settle at a playable setting. */
class QualityGovernor {
  constructor(stage) { this.stage = stage; this.levels = ['high', 'medium', 'low']; this.i = 0; this.reset(); }
  reset() { this.sum = 0; this.n = 0; this.wait = 2.5; }
  sample(dt) {
    if (document.hidden || dt > 0.25) return; if ((this.wait -= dt) > 0) return; this.sum += dt; if (++this.n < 90) return;
    const avg = this.sum / this.n; this.reset(); if (avg > 1 / 38 && this.i < 2) this.stage.setQuality(this.levels[++this.i]);
  }
}

function boot() {
  const canvas = document.getElementById('gl'), stage = new Stage(canvas), overlay = new Overlay(document.getElementById('overlay')), sound = new Sound(), governor = new QualityGovernor(stage); let portraits = null, scene = null, beat = null;
  const fit = () => { stage.resize(innerWidth, innerHeight); overlay.resize(); }; fit(); addEventListener('resize', fit);
  const pictures = () => (portraits ??= new Portraits());
  const swap = (make) => { scene?.dispose(); scene = null; beat?.stop(); beat = null; scene = make(); governor.reset(); };
  const show = (match, onExit) => { sound.unlock(); menu.hide(); closeDialog(); swap(() => new Game({ stage, overlay, sound, portraits: pictures(), canvas, onExit }, match)); window.game = scene; };
  const home = () => { closeDialog(); swap(() => new Attract(stage)); menu.show(); };

  const play = (setup) => show(new BotMatch(setup), (again) => (again ? play(setup) : home()));

  const lobby = new Lobby(LobbyScreen.savedName());
  const front = () => { lobbyScreen.hide(); menu.open('home'); }, online = () => { lobby.race = menu.race; lobbyScreen.show(); menu.open('online'); };
  const lobbyScreen = new LobbyScreen(lobby, sound, front);
  lobby.onStart = (session) => {
    show(new OnlineMatch(session, menu.color), (again) => { if (again) { home(); lobby.returned(); lobbyScreen.show(); menu.open('online'); } else { lobby.close(); front(); home(); } });
    // Keep the battle moving in a background tab, where the browser stops drawing frames.
    beat = new Heartbeat(100, () => { if (document.hidden) advance(performance.now()); });
  };
  addEventListener('pagehide', () => lobby.close());

  const volume = () => { sound.unlock(); openDialog(`<h2>Sound</h2>${volumeHtml(sound.volumes)}`, [['Done', closeDialog, true]], 'menu'); wireVolume(sound); };
  const menu = new Menu(play, () => openDialog(HELP, [['Got it', closeDialog, true]]), volume, online, pictures);
  /** An invite link opens the lobby and knocks straight away. */
  const invited = () => { const code = /^#join-/i.test(location.hash) && parseCode(location.hash); if (!code || scene instanceof Game) return; history.replaceState(null, '', location.pathname + location.search); lobby.leave(); online(); lobby.join(code); };
  addEventListener('hashchange', invited);

  let last = performance.now();
  const advance = (now) => { const raw = (now - last) / 1000, dt = Math.min(scene?.match?.online ? 0.4 : 0.1, raw); last = now; if (!scene || dt <= 0) return; if (scene.over && scene instanceof Attract) home(); governor.sample(raw); scene.frame(dt); }; // a change of quality wipes the canvas, so it comes before drawing
  const loop = () => { requestAnimationFrame(loop); advance(performance.now()); };
  setTimeout(() => { home(); invited(); last = performance.now(); requestAnimationFrame(loop); }, 30); // let the loading line paint first
  window.stage = stage;
}

try { boot(); } catch (e) { console.error(e); document.getElementById('loading').textContent = 'This game needs WebGL 2. Turn on hardware acceleration, or try another browser.'; }
