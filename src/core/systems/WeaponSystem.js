import { RANKS } from '../config.js';
import { armorClass, edgeDistance, neutral, roams } from '../Entities.js';
import { angleDelta, headingTo, turnToward } from '../math.js';
import { cos, hypot, sin } from '../dmath.js';

const TURRET_TURN = 3.8;
/** Shells and rockets find the target they were fired at. Lobbed ones come down where they were aimed. */
const homes = (p) => p.kind !== 'arc';
const aloft = (t) => armorClass(t) === 'air';

/** Aiming, firing, projectiles in flight and damage. */
export class WeaponSystem {
  constructor(world) { this.world = world; this.projectiles = []; }

  update(dt) {
    const w = this.world;
    for (const u of w.units) if (u.weapon) this.operate(u, dt);
    for (const b of w.buildings) if (b.weapon && b.complete) this.operate(b, dt);
    this.fly(dt);
  }

  operate(e, dt) {
    const w = this.world, g = e.weapon;
    g.prevAim = g.aim;
    g.cooldown -= dt;
    const ordered = this.usable(e, g.forcedId);
    // A building cannot drive after its target: while that is out of reach it defends itself as if it had no order.
    const bound = e.kind === 'building' ? ordered : g.forcedId;
    if (e.kind === 'building' && g.forcedId && !w.get(g.forcedId)) g.forcedId = 0;
    let t = ordered || this.usable(e, g.targetId);
    if ((g.scan -= dt) <= 0) {
      g.scan = 0.4;
      const plane = t && bound ? null : this.overhead(e);
      if (plane) t = plane; else if (!t || (!bound && t.kind === 'building')) t = this.findTarget(e, e.range) ?? t;
    }
    g.targetId = t ? t.id : 0;
    const fixed = !g.turreted; // casemates have to point the whole hull
    if (!t) {
      if (fixed) g.aim = e.heading;
      else if (e.kind === 'unit') g.aim = turnToward(g.aim, e.heading, TURRET_TURN * 0.4 * dt);
      if (fixed && e.order?.name !== 'gather') e.face = null;
      return;
    }
    const want = headingTo(t.x - e.x, t.z - e.z);
    if (fixed) {
      if (e.mover.busy) { g.aim = e.heading; return; }
      e.face = want; g.aim = e.heading;
    } else g.aim = turnToward(g.aim, want, TURRET_TURN * dt);
    if (g.cooldown <= 0 && Math.abs(angleDelta(g.aim, want)) < 0.14) { g.cooldown = g.def.reload * (0.94 + w.rng.next() * 0.12); this.fire(e, t); }
  }

  /** The target if it is still alive, visible and inside the firing band. */
  usable(e, id) {
    if (!id) return null;
    const t = this.world.get(id);
    if (!t || t.team === e.team || !e.weapon.canHit(t) || !this.world.vision.canSee(e.owner, t)) return null;
    if (neutral(t) && id !== e.weapon.forcedId) return null; // only while ordered to
    const d = edgeDistance(e.x, e.z, t) - (e.kind === 'building' ? e.radius * 0.5 : 0);
    return d <= this.reach(e, t) && d >= e.weapon.def.minRange ? t : null;
  }
  /** Flak reaches further up to planes that were called in, or they would be past before it has aimed. */
  reach(e, t) { return e.range + (t.kind === 'plane' ? e.weapon.def.high ?? 0 : 0); }

  /** The nearest enemy plane passing by. It is gone in a moment, so it comes before other targets, but no order ever chases it. */
  overhead(e) {
    let best = null, near = Infinity;
    for (const f of this.world.calls.flights) if (f.team !== e.team) for (const p of f.planes) { const d = hypot(p.x - e.x, p.z - e.z); if (d < near && this.usable(e, p.id)) { near = d; best = p; } }
    return best;
  }

  /** Picks the most sensible enemy within `radius`: close, armed, and weak to this gun. */
  findTarget(e, radius) {
    const w = this.world, def = e.weapon.def, reach = radius + (e.kind === 'building' ? e.radius * 0.5 : 0);
    // Ground tanks fire at aircraft overhead but do not drive after them: they would be led into lakes and rocks.
    const airReach = e.kind === 'unit' && !e.def.fly ? Math.min(reach, e.range) : reach;
    let best = null, score = Infinity;
    const consider = (t, bias) => {
      if (!e.weapon.canHit(t)) return;
      const d = edgeDistance(e.x, e.z, t);
      if (d > (t.def.fly ? airReach : reach) || d < def.minRange || !w.vision.canSee(e.owner, t)) return;
      const s = d + bias - (def.bonus[armorClass(t)] - 1) * 3;
      if (s < score) { score = s; best = t; }
    };
    w.movement.hash.query(e.x, e.z, reach + 1, (t) => { if (t.team !== e.team && t.alive) consider(t, t.weapon ? 0 : 2.5); });
    for (const b of w.buildings) if (b.team !== e.team) consider(b, b.weapon && b.complete ? 2 : 9);
    return best;
  }

  fire(e, t) {
    const w = this.world, d = e.weapon.def, dist = hypot(t.x - e.x, t.z - e.z);
    w.events.emit('fire', { shooter: e, target: t, kind: d.kind });
    if (d.kind === 'flame') { this.splash(t.x, t.z, d.splash, d, e, t, aloft(t)); w.damage(t, this.amount(e, d, t), e); return; }
    if (d.kind === 'tesla') { this.chain(e, t, d); return; }
    const barrels = (d.barrels ?? 1) + (d.kind === 'arc' ? e.player.mods.rockets : 0);
    for (let i = 0; i < barrels; i++) {
      let tx = t.x, tz = t.z;
      const time = dist / d.speed;
      if (d.kind === 'arc') {
        // Lead moving targets a little, then scatter: great against buildings, unreliable against tanks.
        if (t.kind === 'unit') { tx += sin(t.heading) * t.mover.speed * time * 0.6; tz += cos(t.heading) * t.mover.speed * time * 0.6; }
        tx += (w.rng.next() - 0.5) * 1.3; tz += (w.rng.next() - 0.5) * 1.3;
      }
      this.projectiles.push({ kind: d.kind, sx: e.x, sz: e.z, tx, tz, targetId: t.id, aloft: aloft(t), shooter: e, def: d, t: -i * 0.12, time: Math.max(0.06, time), side: barrels > 1 ? (i * 2) / (barrels - 1) - 1 : 0, dead: false });
    }
  }

  fly(dt) {
    const w = this.world;
    for (const p of this.projectiles) {
      p.t += dt;
      const t = w.get(p.targetId);
      if (homes(p) && t) { p.tx = t.x; p.tz = t.z; }
      if (p.t < p.time) continue;
      p.dead = true;
      w.events.emit('impact', { x: p.tx, z: p.tz, kind: p.kind, splash: p.def.splash, target: t, shooter: p.shooter, shot: p });
      if (homes(p)) { if (t) this.strike(p, t); if (p.def.splash) this.splash(p.tx, p.tz, p.def.splash, p.def, p.shooter, t, p.aloft); }
      else this.splash(p.tx, p.tz, p.def.splash, p.def, p.shooter, null, p.aloft);
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  strike(p, t) {
    const w = this.world, { snare } = p.def;
    w.damage(t, this.amount(p.shooter, p.def, t), p.shooter);
    // A second harpoon holds on for longer but does not slow any further.
    const { grip, hold } = p.shooter.player.mods;
    if (snare && t.alive && t.kind === 'unit') t.snare = { slow: snare.slow + grip, left: snare.time + hold, by: p.shooter };
  }

  /** Lightning loses a third of its power with each jump. */
  chain(e, first, d) {
    const w = this.world, hit = [first];
    let from = first, power = 1;
    const links = [{ from: e, to: first }];
    for (let i = 1; i < d.chain; i++) {
      let next = null, best = 3.4;
      w.movement.hash.query(from.x, from.z, 3.5, (u) => { const q = hypot(u.x - from.x, u.z - from.z); if (u.team !== e.team && u.alive && !hit.includes(u) && q < best) { best = q; next = u; } });
      if (!next) break;
      links.push({ from, to: next }); hit.push(next); from = next;
    }
    w.events.emit('lightning', { shooter: e, links });
    for (const t of hit) { w.damage(t, this.amount(e, d, t) * power, e); power *= 0.67; }
  }

  /** A blast up in the air leaves the ground alone and the other way round. Without `high` it hurts whatever the gun can hit. */
  splash(x, z, r, d, shooter, except, high = null) {
    const w = this.world, hits = [], hurts = (t) => d.bonus[armorClass(t)] > 0 && (high === null || high === aloft(t));
    w.movement.hash.query(x, z, r + 1.2, (u) => { if (u.team !== shooter.team && u !== except && u.alive && hurts(u) && edgeDistance(x, z, u) < r) hits.push(u); });
    for (const b of w.buildings) if (b.team !== shooter.team && b !== except && hurts(b) && edgeDistance(x, z, b) < r * 0.6) hits.push(b);
    for (const h of w.houses) if (h !== except && hurts(h) && edgeDistance(x, z, h) < r * 0.6) hits.push(h);
    w.traffic.near(x, z, r + 1, (c) => { if (c !== except && hurts(c) && edgeDistance(x, z, c) < r) hits.push(c); });
    for (const t of hits) w.damage(t, this.amount(shooter, d, t) * (except ? 0.45 : 1 - 0.5 * (edgeDistance(x, z, t) / r)), shooter);
  }

  amount(shooter, def, target) { return def.damage * shooter.damageScale * def.bonus[armorClass(target)]; }

  /** Some races strip steel from whatever they destroy. */
  salvage(shooter, target) {
    const steel = target.def.cost.steel * shooter.player.mods.salvage;
    if (!steel) return;
    shooter.player.earn('steel', steel);
    this.world.events.emit('salvaged', { player: shooter.player, target, steel });
  }

  credit(shooter, target) {
    const s = shooter.player.stats;
    if (roams(target)) s.killed++; else s.razed++;
    this.salvage(shooter, target);
    if (shooter.kind !== 'unit' || !shooter.alive) return;
    const { trophy } = shooter.player.mods;
    if (trophy && shooter.def.momentum && shooter.hp < shooter.maxHp) { shooter.hp = Math.min(shooter.maxHp, shooter.hp + shooter.maxHp * trophy); this.world.events.emit('mended', { unit: shooter, by: shooter }); }
    shooter.kills += target.kind === 'unit' ? 1 : 2;
    const rank = RANKS.kills.filter((k) => shooter.kills >= k).length;
    if (rank > shooter.rank) { shooter.rank = rank; this.world.events.emit('promoted', { unit: shooter }); }
  }
}
