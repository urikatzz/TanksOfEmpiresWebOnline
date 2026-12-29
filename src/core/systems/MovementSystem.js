import { angleDelta, clamp, headingTo, turnToward } from '../math.js';
import { edgeDistance } from '../Entities.js';
import { cos, hypot, sin } from '../dmath.js';

/** Buckets units so neighbour queries stay cheap with a hundred tanks on screen. */
export class SpatialHash {
  constructor(size, cell = 3) { this.cell = cell; this.n = Math.ceil(size / cell) + 1; this.b = Array.from({ length: this.n * this.n }, () => []); }
  rebuild(units) {
    for (const l of this.b) l.length = 0;
    for (const u of units) this.b[((u.z / this.cell) | 0) * this.n + ((u.x / this.cell) | 0)].push(u);
  }
  /** Puts everyone in the tiles around into `out` and returns how many; for the loops that run for every unit. */
  gather(x, z, r, out) {
    const c = this.cell, n = this.n; let count = 0;
    const x0 = Math.max(0, ((x - r) / c) | 0), x1 = Math.min(n - 1, ((x + r) / c) | 0), z0 = Math.max(0, ((z - r) / c) | 0), z1 = Math.min(n - 1, ((z + r) / c) | 0);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const l = this.b[j * n + i]; for (let k = 0; k < l.length; k++) out[count++] = l[k]; }
    return count;
  }
  query(x, z, r, fn) {
    const c = this.cell, n = this.n;
    const x0 = Math.max(0, ((x - r) / c) | 0), x1 = Math.min(n - 1, ((x + r) / c) | 0), z0 = Math.max(0, ((z - r) / c) | 0), z1 = Math.min(n - 1, ((z + r) / c) | 0);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) for (const u of this.b[j * n + i]) fn(u);
  }
}

/** Neighbours are turned down by the square of their distance first, with room to spare for rounding. */
const SLACK = 1 + 1e-9;

/**
 * Tank driving: turn, accelerate, follow the path, and do not park inside each other. Flying tanks
 * use the same steering but head straight for the goal, and only make room for each other.
 */
export class MovementSystem {
  constructor(world) { this.world = world; this.nav = world.nav; this.hash = new SpatialHash(world.map.size); this.near = []; this.steer = { x: 0, z: 0 }; }

  go(u, goal) {
    const m = u.mover;
    m.stop();
    if (u.def.fly) { this.fly(u, goal); return; }
    goal = this.standable(goal);
    m.goal = goal; m.state = 'pending'; m.stuck = 0;
    m.request = this.nav.request({
      x: u.x, z: u.z, goal,
      done: (found) => {
        m.request = null; m.path = this.finish(found, goal); m.i = 0; m.state = 'moving';
        m.checkAt = this.world.time + 1; m.checkX = u.x; m.checkZ = u.z;
      },
    });
  }

  /** A click on a blocked tile means "as close as you can get". */
  standable(goal) {
    const p = goal.px !== undefined && !this.nav.free(goal.x0, goal.z0) && this.nav.nearestFree(goal.px, goal.pz);
    return p ? { x0: Math.floor(p.x), z0: Math.floor(p.z), x1: Math.floor(p.x), z1: Math.floor(p.z), px: goal.px, pz: goal.pz, ex: p.x, ez: p.z } : goal;
  }
  /** Ends a path on the exact point asked for rather than the tile centre. */
  finish({ points, reached }, goal) {
    if (reached && goal.px !== undefined && goal.ex === undefined && points.length) points[points.length - 1] = { x: goal.px, z: goal.pz };
    return points;
  }

  /** The way go() would take from x, z, without sending anyone. It leaves the battle as it is, so online players may ask at any time. */
  preview(x, z, goal) { goal = this.standable(goal); return this.finish(this.nav.findPath(x, z, goal), goal); }

  /** One straight leg over ground the caller knows to be clear, without a path search. */
  ride(u, x, z) {
    const m = u.mover, cx = Math.floor(x), cz = Math.floor(z);
    m.stop();
    m.goal = { x0: cx, z0: cz, x1: cx, z1: cz, px: x, pz: z }; m.state = 'moving'; m.path = [{ x, z }];
    m.checkAt = this.world.time + 1; m.checkX = u.x; m.checkZ = u.z;
  }

  /** Nothing is in the way up there, so the whole path is one leg. */
  fly(u, goal) {
    const m = u.mover, S = this.world.map.size, inside = (v) => clamp(v, 1, S - 1);
    m.goal = goal; m.state = 'moving'; m.stuck = 0; m.i = 0;
    m.path = [{ x: inside(goal.px ?? (goal.x0 + goal.x1 + 1) / 2), z: inside(goal.pz ?? (goal.z0 + goal.z1 + 1) / 2) }];
    m.checkAt = this.world.time + 1; m.checkX = u.x; m.checkZ = u.z;
  }

  update(dt) {
    const { units } = this.world;
    this.nav.process();
    this.hash.rebuild(units);
    for (const u of units) {
      u.px = u.x; u.pz = u.z; u.ph = u.heading;
      if (u.snare && (u.snare.left -= dt) <= 0) u.snare = null;
      if (u.nitro > 0) u.nitro -= dt;
      if (!u.def.fly && !this.nav.freeAt(u.x, u.z)) this.escape(u, dt);
      else if (u.mover.state === 'moving') this.drive(u, dt);
      else {
        u.mover.speed = Math.max(0, u.mover.speed - 9 * dt);
        if (u.face != null) u.heading = turnToward(u.heading, u.face, u.def.turn * dt);
      }
    }
    for (const u of units) this.separate(u, dt);
  }

  /** A foundation was laid on top of us: slip out to the nearest open tile. */
  escape(u, dt) {
    const p = this.nav.nearestFree(u.x, u.z);
    if (!p) return;
    const dx = p.x - u.x, dz = p.z - u.z, d = hypot(dx, dz) || 1, s = Math.min(d, Math.max(2.4, u.speed) * dt);
    u.heading = turnToward(u.heading, headingTo(dx, dz), u.def.turn * 2 * dt);
    u.x += (dx / d) * s; u.z += (dz / d) * s;
  }

  drive(u, dt) {
    const m = u.mover, world = this.world;
    let wp = m.path[m.i];
    while (wp) {
      const last = m.i === m.path.length - 1;
      if (hypot(wp.x - u.x, wp.z - u.z) > (last ? 0.16 : 0.55)) break;
      wp = m.path[++m.i];
    }
    if (!wp) { m.stop(); return; }

    let dx = wp.x - u.x, dz = wp.z - u.z;
    const dist = hypot(dx, dz);
    dx /= dist; dz /= dist;
    const steer = this.avoid(u, dx, dz);
    const want = headingTo(dx + steer.x, dz + steer.z);
    u.heading = turnToward(u.heading, want, u.def.turn * dt);
    const off = Math.abs(angleDelta(u.heading, want));
    const last = m.i === m.path.length - 1;
    let target = u.speed * clamp(1.25 - off * 1.15, 0, 1);
    if (last) target = Math.min(target, 0.5 + dist * 2.6);
    m.speed += clamp(target - m.speed, -12 * dt, 5.5 * dt);
    const step = m.speed * dt;
    this.shift(u, sin(u.heading) * step, cos(u.heading) * step);

    // No headway for a second means a jam: repath once or twice, then accept where we are.
    if (world.time >= m.checkAt) {
      const gone = hypot(u.x - m.checkX, u.z - m.checkZ);
      if (gone < u.speed * 0.22) {
        const g = m.goal, near = g.px !== undefined && hypot(g.px - u.x, g.pz - u.z) < 2.6;
        const tries = m.stuck + 1;
        if (near || tries > 4) { m.stop(); return; }
        this.go(u, g); m.stuck = tries;
        return;
      }
      if (gone > u.speed * 0.6) m.stuck = 0;
      m.checkAt = world.time + 1; m.checkX = u.x; m.checkZ = u.z;
    }
  }

  /** Steers around neighbours that are in the way. The answer is only good until the next call. */
  avoid(u, dx, dz) {
    const out = this.steer; out.x = 0; out.z = 0;
    if (this.ghost(u)) return out;
    const near = this.near, count = this.hash.gather(u.x, u.z, u.radius + 2.1, near), fly = !u.def.fly;
    for (let i = 0; i < count; i++) {
      const n = near[i], rx = n.x - u.x, rz = n.z - u.z, room = u.radius + n.radius + 0.7;
      if (rx * rx + rz * rz > room * room * SLACK || n === u || !n.def.fly !== fly || this.ghost(n)) continue;
      const d = hypot(rx, rz);
      if (d > room || d < 0.01) continue;
      const ahead = (rx * dx + rz * dz) / d;
      if (ahead < 0.25) continue;
      const side = rx * dz - rz * dx > 0 ? -1 : 1; // pass on whichever side is already clearer
      const k = ((room - d) / room) * ahead * 1.7;
      out.x += dz * side * k; out.z += -dx * side * k;
    }
    return out;
  }

  /** Working Dozers pass through each other, otherwise a busy ore field gridlocks. */
  ghost(u) { return u.def.worker && u.order && (u.order.name === 'gather' || u.order.name === 'service'); }

  separate(u, dt) {
    const near = this.near, count = this.hash.gather(u.x, u.z, u.radius + 1.1, near), g = this.ghost(u), fly = !u.def.fly;
    let sx = 0, sz = 0;
    for (let i = 0; i < count; i++) {
      const n = near[i], touch = u.radius + n.radius; let rx = u.x - n.x, rz = u.z - n.z;
      if (rx * rx + rz * rz > touch * touch * SLACK || n === u || !n.def.fly !== fly || (g && this.ghost(n))) continue;
      let d = hypot(rx, rz);
      const gap = touch - d;
      if (gap <= 0) continue;
      if (d < 0.01) { rx = u.seed - 0.5; rz = n.seed - 0.5; d = hypot(rx, rz) || 1; }
      const share = clamp((n.def.radius * 2) / (u.def.radius + n.def.radius), 0.5, 1.4) * (u.order?.name === 'hold' ? 0.2 : 1);
      sx += (rx / d) * gap * share; sz += (rz / d) * gap * share;
    }
    if (sx || sz) { const k = Math.min(1, 7 * dt); this.shift(u, sx * k, sz * k); }
  }

  shift(u, dx, dz) {
    if (this.fits(u, u.x + dx, u.z + dz)) { u.x += dx; u.z += dz; }
    else if (this.fits(u, u.x + dx, u.z)) u.x += dx;
    else if (this.fits(u, u.x, u.z + dz)) u.z += dz;
    else u.mover.speed *= 0.5;
  }
  fits(u, x, z) { const lim = this.world.map.size - 0.6; return x > 0.6 && z > 0.6 && x < lim && z < lim && (u.def.fly || this.nav.freeAt(x, z)); }
}
