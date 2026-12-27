const FILE = new URL('../../assets/music/menu.mp3', import.meta.url);
/** Louder than the battle music, as there is no gunfire to leave room for. Meant for a recording mastered to -16 LUFS. */
const VOLUME = 0.3;
/** Seconds of easing in and out, and how long until the fade out can no longer be heard. */
const IN = 0.4, OUT = 0.5, GONE = 2.5;

/**
 * The song of the title screen, from the top each time the player comes back to it. It is streamed:
 * unpacked in memory like the battle loops, a song this long would take 60 MB.
 */
export class Theme {
  constructor(ctx, out, song = new Audio(FILE)) {
    this.ctx = ctx; this.song = song; this.wanted = false; this.hidden = false; this.waiting = false; this.rest = 0; song.loop = true;
    this.gain = ctx.createGain(); this.gain.gain.value = 0; ctx.createMediaElementSource(song).connect(this.gain).connect(out);
  }
  play() {
    clearTimeout(this.rest); if (!this.wanted) this.song.currentTime = 0;
    this.wanted = true; this.gain.gain.setTargetAtTime(VOLUME, this.ctx.currentTime, IN); this.start();
  }
  stop() { if (!this.wanted) return; this.wanted = false; this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, OUT); this.rest = setTimeout(() => this.song.pause(), GONE * 1000); }
  /** Phones would play on after the player has switched to another app. */
  hush(hidden) { this.hidden = hidden; if (hidden) this.song.pause(); else if (this.wanted) this.start(); }
  /** Silent for as long as a film is playing, then on from where it was. */
  makeWay(on) { this.waiting = on; if (on) this.song.pause(); else if (this.wanted) this.start(); }
  /** Before the first click most browsers refuse, and without the file there is nothing to play. The menu is quiet then. */
  start() { if (!this.hidden && !this.waiting) this.song.play().catch(() => {}); }
}
