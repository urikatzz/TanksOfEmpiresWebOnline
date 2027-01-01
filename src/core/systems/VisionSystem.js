/** Fog of war: per player, which tiles are visible now and which have ever been seen. Teammates share one view. */
export class VisionSystem {
  constructor(world) {
    this.world = world; this.size = world.map.size;
    const perTeam = () => { const maps = new Map(); return world.players.map((p) => { if (!maps.has(p.team)) maps.set(p.team, new Uint8Array(this.size * this.size)); return maps.get(p.team); }); };
    this.visible = perTeam(); this.explored = perTeam();
    this.timer = 0; this.version = 0;
    this.discs = new Map();
  }

  update(dt) {
    if ((this.timer -= dt) > 0) return;
    this.timer = 0.25;
    this.refresh();
  }

  refresh() {
    const w = this.world;
    for (const v of this.visible) v.fill(0);
    for (const u of w.units) this.stamp(u.owner, u.x, u.z, u.sight);
    for (const b of w.buildings) this.stamp(b.owner, b.x, b.z, b.sight + b.radius * 0.5);
    for (const f of w.calls.flights) this.stamp(f.owner, f.x, f.z, f.def.sight);
    for (const b of w.buildings) for (const p of w.players) if (!b.seenBy[p.id] && this.canSee(p.id, b)) b.seenBy[p.id] = true;
    this.version++;
  }

  stamp(owner, x, z, r) {
    const S = this.size, vis = this.visible[owner], exp = this.explored[owner], cx = x | 0, cz = z | 0;
    for (const [dz, half] of this.disc(r)) {
      const row = cz + dz;
      if (row < 0 || row >= S) continue;
      const a = row * S + Math.max(0, cx - half), b = row * S + Math.min(S - 1, cx + half) + 1;
      if (b > a) { vis.fill(1, a, b); exp.fill(1, a, b); }
    }
  }

  /** Row spans of a filled circle, cached per radius. */
  disc(r) {
    const k = Math.round(r * 4);
    let d = this.discs.get(k);
    if (!d) {
      d = [];
      const q = k / 4, n = Math.floor(q);
      for (let z = -n; z <= n; z++) d.push([z, Math.floor(Math.sqrt(q * q - z * z))]);
      this.discs.set(k, d);
    }
    return d;
  }

  isVisible(p, x, z) { const S = this.size; return x >= 0 && z >= 0 && x < S && z < S && this.visible[p][(z | 0) * S + (x | 0)] === 1; }
  isExplored(p, x, z) { const S = this.size; return x >= 0 && z >= 0 && x < S && z < S && this.explored[p][(z | 0) * S + (x | 0)] === 1; }

  canSee(p, e) {
    if (e.team === this.world.players[p].team) return true;
    if (e.kind === 'plane') return e.x >= 0 && e.z >= 0 && e.x < this.size && e.z < this.size; // nobody misses those engines
    if (e.kind !== 'building' && e.kind !== 'house') return this.isVisible(p, e.x, e.z);
    const r = e.size - 0.5;
    return this.isVisible(p, e.x, e.z) || this.isVisible(p, e.cx + 0.5, e.cz + 0.5) || this.isVisible(p, e.cx + r, e.cz + 0.5)
      || this.isVisible(p, e.cx + 0.5, e.cz + r) || this.isVisible(p, e.cx + r, e.cz + r);
  }
}
