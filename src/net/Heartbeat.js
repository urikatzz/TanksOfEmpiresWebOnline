/**
 * A timer that keeps its rhythm in a background tab. Browsers slow ordinary timers and stop
 * drawing there, which would freeze the opponent's battle too; timers in a worker are left alone.
 */
export class Heartbeat {
  constructor(ms, beat) {
    try {
      this.url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }));
      this.worker = new Worker(this.url); this.worker.onmessage = beat; this.worker.onerror = () => this.fallback(ms, beat);
    } catch { this.fallback(ms, beat); }
  }
  fallback(ms, beat) { this.timer ??= setInterval(beat, ms); }
  stop() { this.worker?.terminate(); clearInterval(this.timer); if (this.url) URL.revokeObjectURL(this.url); }
}
