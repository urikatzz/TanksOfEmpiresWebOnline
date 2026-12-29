import { Sound } from '../audio/Sound.js';
import { Heartbeat } from '../net/Heartbeat.js';
import { Lobby } from '../net/Lobby.js';
import { parseCode } from '../net/protocol.js';
import { Portraits } from '../render/Portraits.js';
import { Stage } from '../render/Stage.js';
import { closeDialog, HELP, openDialog } from '../ui/dialogs.js';
import { Cinema } from '../ui/Cinema.js';
import { LobbyScreen } from '../ui/LobbyScreen.js';
import { Menu } from '../ui/Menu.js';
import { TOUCH } from '../ui/dom.js';
import { Overlay } from '../ui/Overlay.js';
import { graphicsHtml, wireGraphics } from '../ui/graphics.js';
import { volumeHtml, wireVolume } from '../ui/volume.js';
import { Attract } from './Attract.js';
import { FirstGame } from './FirstGame.js';
import { FramePacer } from './FramePacer.js';
import { Game } from './Game.js';
import { GraphicsSettings } from './GraphicsSettings.js';
import { BotMatch, OnlineMatch } from './matches.js';
import { choicesFor, ladder, levelsFor, QualityGovernor } from './QualityGovernor.js';
import { SceneFade } from './SceneFade.js';

const WAKING = ['pointerdown', 'pointerup', 'click', 'keydown'];

function boot() {
  const canvas = document.getElementById('gl'), stage = new Stage(canvas), overlay = new Overlay(document.getElementById('overlay')), sound = new Sound(), device = { touch: TOUCH, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency };
  const graphics = new GraphicsSettings(choicesFor(device), levelsFor(device)[0]), rungs = () => ladder(graphics.allowed, Stage.ratio); stage.setQuality(graphics.level);
  const governor = new QualityGovernor(rungs(), (rung) => stage.changeQuality(rung.level, rung.scale), graphics.auto); graphics.onChange = () => governor.use(rungs(), graphics.auto);
  const firstGame = new FirstGame(), fade = new SceneFade(canvas, document.getElementById('overlay')); let portraits = null, scene = null, beat = null;
  const fit = () => { stage.resize(innerWidth, innerHeight); overlay.resize(); }; fit(); addEventListener('resize', fit);
  const pictures = () => (portraits ??= new Portraits());
  const swap = (make) => {
    if (scene && make) fade.cover(() => stage.render());
    scene?.dispose(); scene = null; beat?.stop(); beat = null;
    if (!make) return; // The illustrated menu needs no simulation or WebGL frames.
    scene = make(); governor.reset(); fade.reveal(stage.ready(scene.world.map.def.biome));
  };
  const show = (match, onExit) => { sound.enter('battle'); sound.unlock(); menu.hide(); closeDialog(); swap(() => new Game({ stage, overlay, sound, graphics, portraits: pictures(), canvas, onExit, guided: firstGame.claim() }, match)); window.game = scene; };
  const backdrop = () => swap(menu.live ? () => new Attract(stage) : null);
  const home = () => { sound.enter('menu'); closeDialog(); backdrop(); menu.show(); };

  const play = (setup) => show(new BotMatch(setup), (again) => (again ? play(setup) : home()));

  const lobby = new Lobby(LobbyScreen.savedName());
  const front = () => { lobbyScreen.hide(); menu.open('home'); }, online = () => { lobby.race = menu.race; lobbyScreen.show(); menu.open('online'); };
  const lobbyScreen = new LobbyScreen(lobby, sound, front);
  lobby.onStart = (session) => {
    show(new OnlineMatch(session, menu.color), (again) => { if (again) { home(); lobby.returned(); lobbyScreen.show(); menu.open('online'); } else { lobby.close(); front(); home(); } });
    // Keep the battle moving in a background tab, where the browser stops drawing frames.
    beat = new Heartbeat(100, () => { if (document.hidden) advance(performance.now()); });
  };
  // The song of the title screen starts with the page where the browser allows it, otherwise with the first press anywhere.
  const wake = () => { sound.unlock(); if (sound.awake) for (const e of WAKING) removeEventListener(e, wake); }; for (const e of WAKING) addEventListener(e, wake); wake();
  addEventListener('pagehide', () => lobby.close());

  const settings = () => { sound.unlock(); openDialog(`<h2>Settings</h2>${volumeHtml(sound.volumes)}${graphicsHtml(graphics)}`, [['Done', closeDialog, true]], 'menu'); wireVolume(sound); wireGraphics(graphics); };
  const cinema = new Cinema(sound);
  const menu = new Menu(play, () => openDialog(HELP, [['Got it', closeDialog, true]]), settings, online, () => cinema.open(), pictures, backdrop);
  /** An invite link opens the lobby and knocks straight away. */
  const invited = () => { const code = /^#join-/i.test(location.hash) && parseCode(location.hash); if (!code || scene instanceof Game) return; history.replaceState(null, '', location.pathname + location.search); lobby.leave(); online(); lobby.join(code); };
  addEventListener('hashchange', invited);

  let last = performance.now();
  const advance = (now) => { const raw = (now - last) / 1000, dt = Math.min(scene?.match?.online ? 0.4 : 0.1, raw); last = now; if (!scene || dt <= 0) return; if (scene.over && scene instanceof Attract) home(); governor.sample(document.hidden ? 1 : raw); scene.frame(dt); }; // a change of quality may wipe the canvas, so it comes before drawing
  const pacer = TOUCH ? new FramePacer() : null, loop = (refresh) => { requestAnimationFrame(loop); if (!pacer || pacer.due(refresh)) advance(performance.now()); };
  setTimeout(() => { home(); invited(); last = performance.now(); requestAnimationFrame(loop); }, 30); // let the loading line paint first
  window.stage = stage; window.governor = governor;
}

try { boot(); } catch (e) { console.error(e); document.getElementById('loading').textContent = 'This game needs WebGL 2. Turn on hardware acceleration, or try another browser.'; }
