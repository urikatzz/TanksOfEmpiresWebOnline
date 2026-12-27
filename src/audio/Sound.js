import { clamp } from '../core/math.js';
import { March } from './March.js';
import { Score } from './Score.js';
import { Soundtrack } from './Soundtrack.js';
import { Theme } from './Theme.js';
import { Volumes } from './Volumes.js';

/** What a shot and its impact sound like, where the kind of weapon decides it. Shells go by who fires them. */
const FIRED = { flame: 'flame', tesla: 'arc', rocket: 'rocket' }, LANDED = { bomb: 'bomb', arc: 'boom', rocket: 'burst' };

/** Synthesised sound: every shot, blast and fanfare is built from noise and oscillators. Only the music may be recorded. */
export class Sound {
  constructor(volumes = new Volumes()) { this.volumes = volumes; this.place = 'menu'; this.ctx = null; this.muted = false; this.last = {}; this.ear = () => ({ gain: 1, pan: 0 }); }

  /** Whether the player can hear something by now. */
  get awake() { return this.ctx?.state === 'running' && (this.place !== 'menu' || !this.music.theme.song.paused); }

  /** Called as soon as the page opens, and again from every click until the browser allows sound: most of them wait for the first one. */
  unlock() {
    if (this.ctx) { this.ctx.resume?.(); if (this.place === 'menu') this.music.theme.start(); return; }
    const C = window.AudioContext ?? window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.6;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; this.master.connect(comp).connect(c.destination);
    const n = c.sampleRate * 2, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const bus = (kind) => { const g = c.createGain(); g.gain.value = this.volumes.gain(kind); g.connect(this.master); return g; }; this.buses = { effects: bus('effects'), music: bus('music') };
    this.field = c.createGain(); this.field.gain.value = 0; this.field.connect(this.buses.music); const theme = new Theme(c, this.buses.music); theme.hush(document.hidden); const field = (v) => this.field.gain.setTargetAtTime(v, c.currentTime, 0.5);
    this.music = new Soundtrack(new March(this, 2), Score.load(c, this.field), theme, field, this.place); // the delay lets a quick download skip the march
    document.addEventListener('visibilitychange', () => theme.hush(document.hidden));
  }
  /** Where the player is, 'menu' or 'battle': each has its own music. A battle straight after another starts its music over. */
  enter(place) { if (place === this.place && place === 'menu') return; this.place = place; this.music?.enter(place); }
  /** Quiets the menu's song while a film brings its own sound. */
  makeWay(on) { this.music?.theme.makeWay(on); }
  /** How loud a film plays, from 0 to 1. It has effects and music in one, so the louder of the two settings counts. */
  get filmVolume() { return clamp(Math.max(this.volumes.effects, this.volumes.music), 0, 1); }
  setMuted(m) { this.muted = m; if (this.ctx) this.master.gain.linearRampToValueAtTime(m ? 0 : 0.6, this.ctx.currentTime + 0.1); }

  /** `kind` is 'effects' or 'music', `v` runs from 0 to 1. */
  setVolume(kind, v) { this.volumes.set(kind, v); if (this.ctx) this.buses[kind].gain.setTargetAtTime(this.volumes.gain(kind), this.ctx.currentTime, 0.03); }

  /** True when `key` has not sounded within `gap` seconds; stops big fights turning to mush. */
  free(key, gap) { const t = this.ctx.currentTime; if (t - (this.last[key] ?? -9) < gap) return false; this.last[key] = t; return true; }
  out(gain, pan) { const g = this.ctx.createGain(); g.gain.value = gain; if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); g.connect(p).connect(this.buses.effects); } else g.connect(this.buses.effects); return g; }
  hiss(dest, { t = 0, dur, from, to, q = 0.8, vol = 1, type = 'lowpass', attack = 0.002 }) {
    const c = this.ctx, at = c.currentTime + t, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0008, at + dur); s.connect(f).connect(g).connect(dest); s.start(at, Math.random() * 1.2); s.stop(at + dur + 0.02);
  }
  tone(dest, { t = 0, dur, from, to = from, vol = 0.3, type = 'sine', attack = 0.004 }) {
    const c = this.ctx, at = c.currentTime + t, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(Math.max(18, to), at + dur); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0008, at + dur); o.connect(g).connect(dest); o.start(at); o.stop(at + dur + 0.02);
  }

  /** Battlefield sound at a world position. */
  at(name, x, z) {
    if (!this.ctx || this.muted) return; const e = this.ear(x, z); if (e.gain < 0.03) return;
    const big = 0.9 + Math.random() * 0.2;
    if (name === 'scout' && this.free(name, 0.045)) { const o = this.out(0.2 * e.gain, e.pan); this.hiss(o, { dur: 0.09, from: 3400 * big, to: 500 }); this.tone(o, { dur: 0.07, from: 240, to: 90, vol: 0.5 }); }
    else if (name === 'cannon' && this.free(name, 0.05)) { const o = this.out(0.42 * e.gain, e.pan); this.hiss(o, { dur: 0.32, from: 2600 * big, to: 120 }); this.tone(o, { dur: 0.26, from: 150 * big, to: 38, vol: 0.9 }); }
    else if (name === 'heavy' && this.free(name, 0.07)) { const o = this.out(0.62 * e.gain, e.pan); this.hiss(o, { dur: 0.7, from: 1900 * big, to: 60 }); this.tone(o, { dur: 0.5, from: 110 * big, to: 28, vol: 1 }); }
    else if (name === 'flame' && this.free(name, 0.16)) { const o = this.out(0.2 * e.gain, e.pan); this.hiss(o, { dur: 0.42, from: 500, to: 1100, q: 0.5, type: 'bandpass', attack: 0.06, vol: 1.6 }); }
    else if (name === 'arc' && this.free(name, 0.08)) { const o = this.out(0.22 * e.gain, e.pan); for (let i = 0; i < 4; i++) this.hiss(o, { t: i * 0.045, dur: 0.06, from: 5200, to: 1800, q: 5, type: 'bandpass', vol: 2 }); this.tone(o, { dur: 0.25, from: 1500, to: 70, type: 'sawtooth', vol: 0.35 }); }
    else if (name === 'hit' && this.free(name, 0.06)) { const o = this.out(0.14 * e.gain, e.pan); this.hiss(o, { dur: 0.12, from: 1500, to: 300 }); this.tone(o, { dur: 0.12, from: 820 * big, to: 400, type: 'triangle', vol: 0.35 }); }
    else if (name === 'boom' && this.free(name, 0.09)) { const o = this.out(0.7 * e.gain, e.pan); this.hiss(o, { dur: 1.1, from: 1300 * big, to: 45 }); this.tone(o, { dur: 0.8, from: 85, to: 24, vol: 1 }); this.hiss(o, { t: 0.12, dur: 0.9, from: 3000, to: 400, vol: 0.16, type: 'highpass' }); }
    else if (name === 'nitro' && this.free(name, 0.12)) { const o = this.out(0.3 * e.gain, e.pan); this.hiss(o, { dur: 0.7, from: 700, to: 3800, q: 0.7, type: 'bandpass', attack: 0.05, vol: 1.3 }); this.tone(o, { dur: 0.6, from: 70 * big, to: 190, type: 'sawtooth', vol: 0.4 }); }
    else if (name === 'squash' && this.free(name, 0.07)) { const o = this.out(0.5 * e.gain, e.pan); this.hiss(o, { dur: 0.2, from: 1100 * big, to: 130, q: 1.6, vol: 1.2 }); this.tone(o, { dur: 0.14, from: 120, to: 42, vol: 0.8 }); for (let i = 0; i < 3; i++) this.hiss(o, { t: 0.05 + i * 0.05, dur: 0.05, from: 1700 * big, to: 600, q: 4, type: 'bandpass', vol: 1.4 }); }
    // The bang of the launch, the motor tearing away from it, and the hiss that hangs behind.
    else if (name === 'rocket' && this.free(name, 0.07)) { const o = this.out(0.55 * e.gain, e.pan); this.hiss(o, { dur: 0.16, from: 2400 * big, to: 140 }); this.tone(o, { dur: 0.24, from: 140 * big, to: 36, vol: 0.9 }); this.hiss(o, { t: 0.04, dur: 0.8, from: 620 * big, to: 2700, q: 0.9, type: 'bandpass', attack: 0.09, vol: 1.3 }); this.hiss(o, { t: 0.06, dur: 0.7, from: 5200, to: 2600, type: 'highpass', attack: 0.05, vol: 0.14 }); }
    // Sharper and shorter than a tank blowing up: a crack, the thump, then falling dirt.
    else if (name === 'burst' && this.free(name, 0.07)) { const o = this.out(0.58 * e.gain, e.pan); this.hiss(o, { dur: 0.07, from: 6500, to: 1400, vol: 0.6 }); this.hiss(o, { dur: 0.85, from: 1800 * big, to: 50 }); this.tone(o, { dur: 0.6, from: 108 * big, to: 26, vol: 1.1 }); this.hiss(o, { t: 0.14, dur: 0.6, from: 2600, to: 700, vol: 0.13, type: 'highpass', attack: 0.04 }); }
    // A bleat is one shaky note: short pieces of it, alternately higher and lower.
    else if (name === 'bleat' && this.free(name, 0.9)) { const o = this.out(0.27 * e.gain, e.pan), f = 330 + Math.random() * 190; for (let i = 0; i < 9; i++) this.tone(o, { t: i * 0.055, dur: 0.085, from: f * (i % 2 ? 1.09 : 1) * (1 - i * 0.012), vol: 0.45 - i * 0.025, type: 'sawtooth', attack: 0.012 }); }
    // Heavy engines swell and fade, two notes slightly apart so that they beat against each other.
    else if (name === 'planes' && this.free(name, 0.5)) { const o = this.out(0.5 * e.gain, e.pan); for (const [f, v] of [[58, 0.5], [61, 0.45], [116, 0.22], [87, 0.2]]) { this.tone(o, { dur: 2.8, from: f * 1.05, to: f * 1.05, vol: v, type: 'sawtooth', attack: 2.7 }); this.tone(o, { t: 2.6, dur: 3.6, from: f * 1.03, to: f * 0.84, vol: v, type: 'sawtooth', attack: 0.1 }); } this.hiss(o, { dur: 5.6, from: 240, to: 420, vol: 0.7, attack: 2.6 }); }
    else if (name === 'siren' && this.free(name, 3)) { const o = this.out(0.13 * e.gain, e.pan); for (let i = 0; i < 2; i++) { this.tone(o, { t: i * 1.7, dur: 1.1, from: 290, to: 640, vol: 0.7, type: 'sawtooth', attack: 0.5 }); this.tone(o, { t: i * 1.7 + 0.85, dur: 1, from: 640, to: 300, vol: 0.7, type: 'sawtooth', attack: 0.15 }); } }
    else if (name === 'whistle' && this.free(name, 0.13)) { const o = this.out(0.1 * e.gain, e.pan); this.tone(o, { dur: 1.1, from: 2100 * big, to: 620, vol: 0.6, attack: 0.25 }); }
    else if (name === 'bomb' && this.free(name, 0.06)) { const o = this.out(0.85 * e.gain, e.pan); this.hiss(o, { dur: 2.1, from: 1500 * big, to: 32, vol: 1.1 }); this.tone(o, { dur: 1.2, from: 74 * big, to: 20, vol: 1.1 }); this.hiss(o, { t: 0.02, dur: 0.12, from: 5200, to: 900, vol: 0.5 }); }
    else if (name === 'canopy' && this.free(name, 0.08)) { const o = this.out(0.22 * e.gain, e.pan); this.hiss(o, { t: 0.5, dur: 0.22, from: 900 * big, to: 240, vol: 1.2, attack: 0.02 }); this.hiss(o, { t: 0.62, dur: 0.7, from: 1900, to: 700, vol: 0.22, type: 'bandpass', attack: 0.1 }); }
    else if (name === 'chop' && this.free(name, 0.24)) { const o = this.out(0.07 * e.gain, e.pan); this.hiss(o, { dur: 0.08, from: 1300, to: 260 }); this.tone(o, { dur: 0.06, from: 210, to: 120, vol: 0.6 }); }
    else if (name === 'clank' && this.free(name, 0.24)) { const o = this.out(0.06 * e.gain, e.pan); for (const f of [1240, 1870]) this.tone(o, { dur: 0.14, from: f * big, vol: 0.4, type: 'triangle' }); }
  }

  /** Interface sound. */
  ui(name) {
    if (!this.ctx || this.muted || !this.free(`ui${name}`, 0.05)) return; const o = this.out(0.3, 0);
    const notes = (list, type, vol, gap, dur) => list.forEach((f, i) => { this.tone(o, { t: i * gap, dur, from: f, vol, type, attack: 0.015 }); this.tone(o, { t: i * gap, dur, from: f * 1.005, vol: vol * 0.6, type, attack: 0.015 }); });
    if (name === 'click') this.tone(o, { dur: 0.05, from: 620, to: 420, vol: 0.3, type: 'triangle' });
    else if (name === 'select') { this.hiss(o, { dur: 0.05, from: 2600, to: 1500, type: 'bandpass', vol: 0.4 }); this.tone(o, { dur: 0.06, from: 480, vol: 0.22, type: 'square' }); }
    else if (name === 'order') { this.tone(o, { dur: 0.05, from: 520, vol: 0.16, type: 'square' }); this.tone(o, { t: 0.06, dur: 0.07, from: 700, vol: 0.16, type: 'square' }); }
    else if (name === 'error') notes([190, 150], 'square', 0.2, 0.09, 0.1);
    else if (name === 'place') { this.hiss(o, { dur: 0.25, from: 700, to: 90 }); this.tone(o, { dur: 0.2, from: 130, to: 55, vol: 0.8 }); }
    else if (name === 'built') notes([392, 523, 659], 'triangle', 0.3, 0.09, 0.3);
    else if (name === 'ready') notes([440, 587], 'triangle', 0.22, 0.08, 0.16);
    else if (name === 'tech') notes([523, 659, 784, 1047], 'triangle', 0.22, 0.07, 0.26);
    else if (name === 'alarm') notes([466, 349, 466, 349], 'sawtooth', 0.14, 0.17, 0.2);
    else if (name === 'age') { notes([262, 330, 392, 523, 392, 523, 659], 'sawtooth', 0.13, 0.15, 0.6); notes([131, 131, 196], 'triangle', 0.3, 0.4, 0.9); }
    else if (name === 'win') notes([392, 392, 523, 659, 523, 659, 784, 1047], 'sawtooth', 0.14, 0.17, 0.7);
    else if (name === 'lose') notes([392, 370, 311, 262, 196], 'sawtooth', 0.14, 0.32, 0.9);
  }

  /** Subscribes to a battle. `sees` filters out what the player should not hear. */
  attach(events, me, view) {
    events.on('fire', ({ shooter: s, kind }) => { if (view.sees(s)) this.at(FIRED[kind] ?? (['scout', 'hornet', 'dirtbike', 'sidecar', 'flaktank', 'flakbike'].includes(s.type) ? 'scout' : ['heavy', 'titan', 'artillery', 'hunter', 'skybreaker', 'warrig'].includes(s.type) ? 'heavy' : 'cannon'), s.x, s.z); });
    events.on('fire', ({ shooter: s, target: t }) => { if (t.kind === 'sheep') return; if (s.owner === me) this.music?.engage(); else this.music?.stoke(); }); // hunting is not war
    events.on('impact', ({ x, z, kind }) => { if (view.visibleAt(x, z)) this.at(LANDED[kind] ?? 'hit', x, z); });
    events.on('called', ({ flight: f }) => { if (f.def.weapon && view.visibleAt(f.x, f.z)) this.at('siren', f.x, f.z); });
    view.calls.events.on('approach', ({ x, z }) => this.at('planes', x, z)); view.calls.events.on('crash', ({ x, z }) => this.at('bomb', x, z)); view.calls.events.on('release', ({ x, z, flight: f }) => this.at(f.def.unit ? 'canopy' : 'whistle', x, z));
    events.on('nitro', ({ unit: u }) => { if (view.sees(u)) this.at('nitro', u.x, u.z); });
    events.on('destroyed', ({ entity: e }) => { if (view.visibleAt(e.x, e.z)) this.at('boom', e.x, e.z); });
    const herd = view.herd.events, heard = (name) => ({ sheep: s }) => { if (view.visibleAt(s.x, s.z)) this.at(name, s.x, s.z); };
    herd.on('crushed', heard('squash')); herd.on('blasted', heard('squash')); herd.on('bleat', heard('bleat'));
    events.on('deposit', ({ unit: u, resource }) => { if (u.owner === me) this.at(resource === 'timber' ? 'chop' : 'clank', u.x, u.z); });
  }
}
