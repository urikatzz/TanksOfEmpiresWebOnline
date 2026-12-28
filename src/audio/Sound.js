import { clamp } from '../core/math.js';
import { Effects } from './Effects.js';
import { March } from './March.js';
import { Score } from './Score.js';
import { Soundtrack } from './Soundtrack.js';
import { Theme } from './Theme.js';
import { Volumes } from './Volumes.js';

/** What a shot and its impact sound like, where the kind of weapon decides it. Shells go by who fires them. */
const FIRED = { flame: 'flame', tesla: 'arc', rocket: 'rocket' }, LANDED = { bomb: 'bomb', arc: 'boom', rocket: 'burst' };

export class Sound {
  constructor(volumes = new Volumes()) { this.volumes = volumes; this.place = 'menu'; this.ctx = null; this.muted = false; this.ear = () => ({ gain: 1, pan: 0 }); }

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
    this.effects = new Effects(c, this.buses.effects);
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

  /** The procedural backup music in March uses these two instruments. */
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
    this.effects.play(name, e.gain, e.pan);
  }

  ui(name) {
    if (!this.muted) this.effects?.play(name);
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
