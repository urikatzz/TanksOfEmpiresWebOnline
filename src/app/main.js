import { Sound } from '../audio/Sound.js';
import { Portraits } from '../render/Portraits.js';
import { Stage } from '../render/Stage.js';
import { closeDialog, HELP, openDialog } from '../ui/dialogs.js';
import { Menu } from '../ui/Menu.js';
import { Overlay } from '../ui/Overlay.js';
import { Attract } from './Attract.js';
import { Game } from './Game.js';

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
  const canvas = document.getElementById('gl'), stage = new Stage(canvas), overlay = new Overlay(document.getElementById('overlay')), sound = new Sound(), governor = new QualityGovernor(stage); let portraits = null, scene = null;
  const fit = () => { stage.resize(innerWidth, innerHeight); overlay.resize(); }; fit(); addEventListener('resize', fit);
  const swap = (make) => { scene?.dispose(); scene = null; scene = make(); governor.reset(); };
  const play = (setup) => { sound.unlock(); menu.hide(); closeDialog(); portraits ??= new Portraits(); swap(() => new Game({ stage, overlay, sound, portraits, canvas, onExit: (again) => (again ? play(again) : home()) }, setup)); window.game = scene; };
  const home = () => { closeDialog(); swap(() => new Attract(stage)); menu.show(); };
  const menu = new Menu(play, () => openDialog(HELP, [['Got it', closeDialog, true]]));
  let last = performance.now();
  const loop = (now) => { requestAnimationFrame(loop); const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; if (!scene) return; if (scene.over && scene instanceof Attract) home(); scene.frame(dt); governor.sample(raw); };
  setTimeout(() => { home(); last = performance.now(); requestAnimationFrame(loop); }, 30); // let the loading line paint first
  window.stage = stage;
}

try { boot(); } catch (e) { console.error(e); document.getElementById('loading').textContent = 'This game needs WebGL 2. Turn on hardware acceleration, or try another browser.'; }
