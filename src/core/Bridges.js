import { clamp, lerp } from './math.js';
import { hypot } from './dmath.js';

/** Half the width of the deck, and of the strip whose tiles can be driven on: a tank in the outermost tile still stands on planks. */
export const DECK_HALF = 3, LANE_HALF = 1.9;
/** How far beside the deck it still counts, so a tank at the kerb does not tip over the edge. */
const KERB = 0.35;
/** Thickness of the planks on top of the banks, and how high the middle rises for each tile of length. */
const PLANKS = 0.1, CAMBER = 0.08, LOWEST = 0.5, HIGHEST = 1.5;

/** A straight deck from one bank to another. `a` and `b` are {x, z, y}: where it starts and ends, and how high the ground is there. */
export class Bridge {
  constructor(a, b) {
    this.a = a; this.b = b; this.length = hypot(b.x - a.x, b.z - a.z);
    this.dx = (b.x - a.x) / this.length; this.dz = (b.z - a.z) / this.length;
    this.rise = clamp(this.length * CAMBER, LOWEST, HIGHEST);
  }
  /** Distance from the start along the deck, and sideways from its middle. */
  along(x, z) { return (x - this.a.x) * this.dx + (z - this.a.z) * this.dz; }
  across(x, z) { return (x - this.a.x) * this.dz - (z - this.a.z) * this.dx; }
  /** Height of the deck at a distance from the start. Level at both ends, so nothing bumps on its way up. */
  deck(along) { const u = clamp(along / this.length, 0, 1), k = 4 * u * (1 - u); return lerp(this.a.y, this.b.y, u) + PLANKS + this.rise * k * k; }
  /** The same bridge on the other side of a map of this size. */
  mirrored(size) { const turn = ({ x, z, y }) => ({ x: size - x, z: size - z, y }); return new Bridge(turn(this.a), turn(this.b)); }
}

/** All bridges of a map, with a lookup from each tile to the bridge over it. */
export class Bridges {
  constructor(size, list = []) {
    this.size = size; this.list = list; this.at = new Uint8Array(size * size); // number of the bridge, 0 = none
    list.forEach((b, i) => this.near(b, DECK_HALF + KERB + 1, 1, (cell) => { this.at[cell] = i + 1; }));
  }
  /** Calls fn(cell, along, across) for tiles whose middle is at most `side` from a bridge's axis and `ahead` beyond its ends. */
  near(bridge, side, ahead, fn) {
    const { a, b, length } = bridge, S = this.size, r = side + ahead, from = (p, q) => Math.max(0, Math.floor(Math.min(p, q) - r)), to = (p, q) => Math.min(S - 1, Math.ceil(Math.max(p, q) + r));
    for (let z = from(a.z, b.z); z <= to(a.z, b.z); z++) for (let x = from(a.x, b.x); x <= to(a.x, b.x); x++) {
      const along = bridge.along(x + 0.5, z + 0.5), across = bridge.across(x + 0.5, z + 0.5);
      if (Math.abs(across) <= side && along >= -ahead && along <= length + ahead) fn(z * S + x, along, across);
    }
  }
  /** Height of the deck over a point, or -Infinity where there is none. */
  heightAt(x, z) {
    const i = this.at[(z | 0) * this.size + (x | 0)]; if (!i) return -Infinity;
    const b = this.list[i - 1], along = b.along(x, z);
    return along < 0 || along > b.length || Math.abs(b.across(x, z)) > DECK_HALF + KERB ? -Infinity : b.deck(along);
  }
}
