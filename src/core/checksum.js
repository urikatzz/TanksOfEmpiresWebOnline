const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);

/** A fingerprint of everything that decides how a battle continues. Equal worlds give equal numbers. */
export function checksum(world) {
  let h = 0x811c9dc5;
  const add = (v) => { f64[0] = v; h = Math.imul(h ^ u32[0], 0x01000193); h = Math.imul(h ^ u32[1], 0x01000193); };
  add(world.time); add(world.rng.s); add(world.nextId); add(world.victory.winner ?? -1);
  for (const p of world.players) { add(p.res.timber); add(p.res.steel); add(p.res.oil); add(p.age); add(p.techs.size); add(p.pop); add(p.bot ? 1 : 0); add(p.stats.sheep); }
  if (world.hunt) add(world.hunt.left);
  for (const u of world.units) { add(u.id); add(u.x); add(u.z); add(u.heading); add(u.hp); add(u.cargo.amount); add(u.nitro); }
  for (const b of world.buildings) { add(b.id); add(b.hp); add(b.progress); add(b.queue.length); add(b.queue[0]?.t ?? 0); add(b.charge); add(b.weapon?.forcedId ?? 0); }
  for (const f of world.calls.flights) { add(f.id); add(f.t); add(f.next); add(f.drops.length); add(f.x); add(f.z); for (const p of f.planes) add(p.alive ? p.hp : 0); }
  add(world.fires.patches.length); add(world.nodes.length); for (const n of world.nodes) { add(n.amount); add(n.spent ? 1 : 0); }
  add(world.houses.length); for (const h of world.houses) add(h.hp);
  add(world.traffic.cars.length); for (const c of world.traffic.cars) { add(c.id); add(c.hp); }
  add(world.herd.rng.s); for (const s of world.herd.sheep) { add(s.x); add(s.z); }
  return h >>> 0;
}
