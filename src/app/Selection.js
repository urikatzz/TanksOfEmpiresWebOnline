import { UNITS } from '../core/config.js';

/** A finished building that makes fighting units. The HQ only makes workers, so it does not count. */
export const trainsArmy = (e) => e.kind === 'building' && e.complete && !!e.def.trains?.some((t) => !UNITS[t].worker);
/** Tanks, and towers that do nothing but shoot, can be grouped freely. Other buildings are selected by type. */
export const canGroup = (e) => e.kind === 'unit' || (!!e.weapon && !e.def.trains);

/** What the player currently has selected, plus numbered control groups. */
export class Selection {
  constructor(world, me) { this.world = world; this.me = me; this.items = []; this.groups = new Map(); this.version = 0; }
  set(list) { this.items = [...new Set(list)]; this.version++; }
  add(list) { this.set([...this.items.filter((e) => e.owner === this.me && canGroup(e)), ...list]); }
  toggle(e) { this.items.includes(e) ? this.set(this.items.filter((x) => x !== e)) : this.add([e]); }
  clear() { if (this.items.length) this.set([]); }
  /** Drops the dead. Call once per frame. */
  prune() { if (this.items.some((e) => !e.alive)) this.set(this.items.filter((e) => e.alive)); }
  has(e) { return this.items.includes(e); }
  get units() { return this.items.filter((e) => e.kind === 'unit' && e.owner === this.me); }
  get dozers() { return this.units.filter((u) => u.def.worker); }
  get army() { return this.units.filter((u) => u.weapon); }
  /** Own finished buildings that can be told what to shoot. */
  get guns() { return this.buildings.filter((b) => b.weapon && b.complete); }
  /** The own building in focus, if any. Tanks selected along with it come first. */
  get building() { const b = this.units.length ? null : this.items[0]; return b?.kind === 'building' && b.owner === this.me ? b : null; }
  get buildings() { return this.items.filter((e) => e.kind === 'building' && e.owner === this.me); }
  /** Everything the selected buildings are making: what each works on now, then what waits, next in line first. */
  get jobs() { return this.buildings.flatMap((building) => building.queue.map((job, index) => ({ building, job, index }))).sort((a, b) => a.index - b.index); }
  save(n) { this.groups.set(n, this.items.filter((e) => e.owner === this.me)); }
  recall(n) { const g = (this.groups.get(n) ?? []).filter((e) => e.alive); this.groups.set(n, g); if (g.length) this.set(g); return g; }
  /** Numbered groups that still have someone alive, as [number, members]. */
  saved() { return [...this.groups].map(([n, g]) => [n, g.filter((e) => e.alive)]).filter(([, g]) => g.length).sort((a, b) => (a[0] || 10) - (b[0] || 10)); }
  groupOf(e) { for (const [n, g] of this.groups) if (g.includes(e)) return n; return null; }
}
