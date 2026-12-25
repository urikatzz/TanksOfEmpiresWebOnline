/** Longest wait for the new scene's textures, and how long the old picture then takes to dissolve, in milliseconds. */
const PATIENCE = 1000, FADE = 1800;
/** A gap between frames that counts as smooth, in milliseconds, and how many frames to wait for that at most. */
const SMOOTH = 60, TRIES = 20;

/** The first frames of a scene compile its shaders and can hold everything up for seconds. A fade started before that would be over unseen. */
const smooth = () => new Promise((done) => {
  let last = null, good = 0, tries = 0;
  const step = () => { const now = performance.now(); good = last !== null && now - last < SMOOTH ? good + 1 : 0; last = now; if (good >= 3 || ++tries >= TRIES) done(); else requestAnimationFrame(step); };
  requestAnimationFrame(step);
});

/**
 * Dissolves from one scene to the next, so sun, rain and snow melt into each other. Only a still of the
 * old scene is kept: drawing two worlds at once would cost twice the memory and time.
 */
export class SceneFade {
  /** `canvas` shows the scenes; the still goes right above `below`, under the HUD and menu. */
  constructor(canvas, below) { this.canvas = canvas; this.below = below; this.still = null; }

  /** Freezes what is on screen. `draw` must render it again: a WebGL canvas can only be copied right after drawing. */
  cover(draw) {
    const { width, height } = this.canvas, old = this.still, still = document.createElement('canvas'), c = still.getContext('2d'); if (!c || !width || !height) return;
    still.className = 'still'; still.width = width; still.height = height; draw(); c.drawImage(this.canvas, 0, 0);
    if (old) { c.globalAlpha = +getComputedStyle(old).opacity; c.drawImage(old, 0, 0, width, height); old.remove(); } // a fade was still running
    this.below.after(still); this.still = still;
  }

  /** Lets the new scene show through once `ready` settles, or without it if that takes too long. */
  async reveal(ready) {
    const { still } = this; if (!still) return;
    await Promise.race([Promise.resolve(ready).catch(() => {}), new Promise((done) => setTimeout(done, PATIENCE))]); await smooth();
    if (this.still !== still) return; // covered again meanwhile
    try { await still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, easing: 'ease-in-out', fill: 'forwards' }).finished; } catch { /* removed while fading */ }
    still.remove(); if (this.still === still) this.still = null;
  }
}
