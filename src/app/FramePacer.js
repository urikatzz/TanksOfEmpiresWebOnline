const TARGET = 1000 / 60, SAMPLE = 48;

/**
 * Skips pictures on phones whose screens refresh at least twice as often as the game aims for: drawing
 * them all would only cost battery and heat. A screen of 90 Hz keeps every one, since every other would be 45.
 */
export class FramePacer {
  constructor() { this.gaps = []; this.last = 0; this.stride = 1; this.n = 0; }
  /** Whether to draw at this refresh of the screen; `now` is the time that the browser gave it, in ms. */
  due(now) {
    this.gaps.push(now - this.last); this.last = now;
    // A slow picture makes gaps longer, never shorter, so the short ones tell how fast the screen is.
    if (this.gaps.length === SAMPLE) { const gap = this.gaps.sort((a, b) => a - b)[SAMPLE >> 2]; this.stride = Math.max(1, Math.floor(TARGET / gap + 0.1)); this.gaps = []; }
    return ++this.n % this.stride === 0;
  }
}
