/** A slow generative march: drums, low strings, and a horn when nothing is on fire. Needs no files. */
export class March {
  /** Waits `delay` seconds before the first note. */
  constructor(sound, delay = 0.3) {
    this.s = sound; this.step = 0; this.bar = 0; const c = sound.ctx; this.bus = c.createGain(); this.bus.gain.value = 0.16; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1900; this.bus.connect(f).connect(sound.field); this.next = c.currentTime + delay;
    this.chords = [[45, 52, 57], [41, 48, 57], [43, 50, 59], [40, 47, 56], [45, 52, 60], [38, 45, 53], [41, 48, 57], [40, 47, 56]]; this.tunes = [[69, 0, 0, 72, 71, 0, 69, 0], [0, 0, 76, 0, 74, 72, 71, 0], [72, 0, 0, 0, 69, 0, 64, 0], [0, 0, 0, 0, 0, 0, 0, 0]]; this.tune = this.tunes[0];
  }
  /** A new match: back to the first bar. */
  begin() { this.step = this.bar = 0; }
  /** Schedules the next notes. `heat` runs from 0, all quiet, to 1, a big fight. */
  update(heat) {
    const c = this.s.ctx; if (c.state !== 'running' || this.s.muted) { this.next = Math.max(this.next, c.currentTime + 0.2); return; } if (this.next < c.currentTime - 1) this.next = c.currentTime;
    while (this.next < c.currentTime + 0.35) { this.play(this.next - c.currentTime, heat); this.next += 60 / (76 + heat * 26) / 2; }
  }
  /** Fades out what is already sounding. */
  stop() { this.bus.gain.setTargetAtTime(0, this.s.ctx.currentTime, 0.4); }
  play(t, heat) {
    const s = this.s, b = this.bus, i = this.step % 8, hz = (m) => 440 * 2 ** ((m - 69) / 12), ch = this.chords[this.bar % this.chords.length]; t = Math.max(0, t);
    if (i === 0) { for (const m of ch) for (const d of [-0.05, 0.05]) s.tone(b, { t, dur: 3.4, from: hz(m + d), vol: 0.13, type: 'sawtooth', attack: 0.5 }); this.tune = this.bar % 4 === 3 ? this.tunes[3] : this.tunes[(Math.random() * 3) | 0]; }
    if (i === 0 || i === 4 || (heat > 0.3 && i % 2 === 0) || (i === 7 && this.bar % 2)) s.tone(b, { t, dur: 0.4, from: 92, to: 46, vol: i === 0 ? 0.9 : 0.55 });
    if (i % 2 === 1 || heat > 0.5) s.hiss(b, { t, dur: 0.07, from: 2800, to: 1200, type: 'bandpass', vol: 0.16 + heat * 0.25 });
    if (heat > 0.35) s.tone(b, { t, dur: 0.16, from: hz(ch[0] - 12 + (i % 4 === 3 ? 3 : 0)), vol: 0.35, type: 'sawtooth' }); else if (this.tune[i] && this.bar % 8 > 1) s.tone(b, { t, dur: 0.85, from: hz(this.tune[i] - 12), vol: 0.2, type: 'triangle', attack: 0.06 });
    this.step++; if (this.step % 8 === 0) this.bar++;
  }
}
