import { FLASHES, shared } from './materials.js';

/** Most lights remembered, and how much light all of them may shed together: many blasts at once must not hide the tanks. */
const MOST = 48, BUDGET = 16;

/**
 * Short-lived lights from blasts, muzzles and fires. Everything on the field can be lit by them, but
 * only the few strongest at any moment are: the shaders walk a list of fixed length, and skip it
 * when nothing is burning.
 */
export class FlashLights {
  constructor() { this.list = []; this.clear(); }
  clear() { for (const v of shared.uFlash.value) v.set(0, 0, 0, 0); }
  add(x, y, z, power, life, color) { if (this.list.length < MOST) this.list.push({ x, y, z, power, life, color, t: 0, now: power }); }
  update(dt) {
    for (const l of this.list) { l.t += dt; const k = Math.max(0, 1 - l.t / l.life); l.now = l.power * k * k; }
    this.list = this.list.filter((l) => l.t < l.life).sort((a, b) => b.now - a.now);
    let sum = 0; for (let i = 0; i < Math.min(FLASHES, this.list.length); i++) sum += this.list[i].now;
    const share = Math.min(1, BUDGET / (sum || 1));
    for (let i = 0; i < FLASHES; i++) { const l = this.list[i]; if (l) { shared.uFlash.value[i].set(l.x, l.y, l.z, l.now * share); shared.uFlashTint.value[i].set(...l.color); } else shared.uFlash.value[i].w = 0; }
  }
}
