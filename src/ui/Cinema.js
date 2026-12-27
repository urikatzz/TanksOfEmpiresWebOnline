import { closeDialog, openDialog } from './dialogs.js';

const FOLDER = new URL('../../assets/film/', import.meta.url), FILM = new URL('legions.mp4', FOLDER), POSTER = new URL('legions.jpg', FOLDER);

/** Shows the film of the two legions over the menu. Nothing of it is downloaded before it is opened. */
export class Cinema {
  constructor(sound) { this.sound = sound; this.video = null; }

  open() {
    this.sound.unlock(); this.sound.makeWay(true);
    openDialog(`<h2>Legion against Reapers</h2><video src="${FILM}" poster="${POSTER}" controls playsinline preload="auto"></video>`, [['Close', () => this.close(), true]], 'cinema');
    const v = this.video = document.querySelector('#dialog video'); v.volume = this.sound.filmVolume; v.muted = this.sound.muted;
    v.onended = () => this.close();
    v.onerror = () => { const p = document.createElement('p'); p.className = 'lead'; p.textContent = 'The film could not be loaded. Check your connection and try again.'; v.replaceWith(p); };
    v.onpause = () => { if (!v.isConnected) this.release(v); }; // another dialog or a battle took its place
    this.keys = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) this.close(); }; addEventListener('keydown', this.keys);
    v.play().catch(() => {}); // a browser that refuses still shows the play button
  }
  close() { const v = this.video; if (!v) return; if (document.fullscreenElement === v) document.exitFullscreen(); v.pause(); closeDialog(); this.release(v); }
  /** Lets the menu's song play again. Does nothing for a film that is already over. */
  release(v) { if (v !== this.video) return; this.video = null; removeEventListener('keydown', this.keys); this.sound.makeWay(false); }
}
