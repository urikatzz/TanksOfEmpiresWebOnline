import { RIPPLES, shared } from './materials.js';

/** Rings spreading over water. The water shader reads the last few; the oldest makes room for a new one. */
export class Ripples {
  constructor() { this.i = 0; for (const v of shared.uRipple.value) v.set(0, 0, -99, 0); }
  drop(x, z, strength) { shared.uRipple.value[this.i].set(x, z, shared.uTime.value, strength); this.i = (this.i + 1) % RIPPLES; }
}
