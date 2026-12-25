import { clamp } from '../core/math.js';

const KEY = 'tanks-of-empires/volume';
/** The sliders start here, which leaves room to go louder: the game is mixed for this setting. */
export const NORMAL = 0.7;

/** What the player chose for each kind of sound, from 0 to 1. Remembered in this browser. */
export class Volumes {
  /** `storage` is a function because merely touching localStorage throws in some private windows. */
  constructor(storage = () => localStorage) {
    this.storage = storage; this.effects = this.music = NORMAL; let saved = null; try { saved = JSON.parse(storage().getItem(KEY)); } catch { /* storage is optional */ }
    for (const kind of ['effects', 'music']) if (Number.isFinite(saved?.[kind])) this[kind] = clamp(saved[kind], 0, 1);
  }
  set(kind, v) { this[kind] = clamp(v, 0, 1); try { this.storage().setItem(KEY, JSON.stringify({ effects: this.effects, music: this.music })); } catch { /* fine */ } }
  /** Ears judge loudness in ratios, so the slider is squared to feel even along its length. */
  gain(kind) { return (this[kind] / NORMAL) ** 2; }
}
