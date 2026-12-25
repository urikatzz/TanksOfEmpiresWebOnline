import { BUILDINGS, TECHS, UNITS } from '../core/config.js';

/** Orders as plain data. Each argument type knows how to pack itself and how to unpack untrusted input. */
const MAX_IDS = 240;
const own = (table, k) => (typeof k === 'string' && Object.hasOwn(table, k) ? k : undefined);
const entity = (world, id) => (Number.isInteger(id) ? world.get(id) ?? undefined : undefined);
const mine = (kind) => ({ pack: (e) => e.id, unpack: (id, w, p) => { const e = entity(w, id); return e?.owner === p.id && (!kind || e.kind === kind) ? e : undefined; } });
const several = (kind) => ({
  pack: (l) => l.slice(0, MAX_IDS).map((e) => e.id),
  unpack: (ids, w, p) => {
    if (!Array.isArray(ids) || ids.length > MAX_IDS) return undefined;
    const list = [...new Set(ids)].map((id) => entity(w, id)).filter((e) => e?.kind === kind && e.owner === p.id);
    return list.length ? list : undefined;
  },
});

const ARG = {
  units: several('unit'),
  ownBuildings: several('building'),
  ownBuilding: mine('building'),
  ownEntity: mine(null),
  friend: { pack: (e) => e.id, unpack: (id, w, p) => { const e = entity(w, id); return e && e.team === p.team ? e : undefined; } },
  enemy: { pack: (e) => e.id, unpack: (id, w, p) => { const e = entity(w, id); return e && e.kind !== 'node' && e.team !== p.team ? e : undefined; } },
  node: { pack: (e) => e.id, unpack: (id, w) => { const e = entity(w, id); return e?.kind === 'node' ? e : undefined; } },
  nodeOrNone: { pack: (e) => (e?.kind === 'node' ? e.id : 0), unpack: (id, w) => { const e = entity(w, id); return e?.kind === 'node' ? e : null; } },
  coord: { pack: (v) => v, unpack: (v, w) => (Number.isFinite(v) ? Math.min(w.map.size, Math.max(0, v)) : undefined) },
  int: { pack: (v) => v, unpack: (v) => (Number.isInteger(v) && v >= 0 && v < 1000 ? v : undefined) },
  flag: { pack: (v) => (v ? 1 : 0), unpack: (v) => v === 1 },
  buildingType: { pack: (v) => v, unpack: (v) => own(BUILDINGS, v) },
  unitType: { pack: (v) => v, unpack: (v) => own(UNITS, v) },
  tech: { pack: (v) => v, unpack: (v) => own(TECHS, v) },
};

export const COMMANDS = {
  move: ['units', 'coord', 'coord', 'flag'], attackMove: ['units', 'coord', 'coord', 'flag'], patrol: ['units', 'coord', 'coord'],
  attack: ['units', 'enemy', 'flag'], hold: ['units'], stop: ['units'], nitro: ['units'], aim: ['ownBuildings', 'enemy'], standDown: ['ownBuildings'], gather: ['units', 'node', 'flag'], service: ['units', 'friend', 'flag'],
  build: ['units', 'buildingType', 'int', 'int', 'flag'], train: ['ownBuilding', 'unitType'], research: ['ownBuilding', 'tech'], advanceAge: ['ownBuilding'],
  cancel: ['ownBuilding', 'int'], setRally: ['ownBuilding', 'coord', 'coord', 'nodeOrNone'], callIn: ['ownBuilding', 'coord', 'coord'], scrap: ['ownEntity'], surrender: [],
};

export const encode = (name, args) => [name, ...COMMANDS[name].map((type, i) => ARG[type].pack(args[i]))];

/**
 * Carries out one packed order for one player. Anything malformed, or aimed at something the
 * player does not own, is ignored. Both computers run this, so both ignore the same things.
 */
export function execute(world, player, packed) {
  if (!Array.isArray(packed) || typeof packed[0] !== 'string' || !Object.hasOwn(COMMANDS, packed[0])) return null;
  const [name, ...raw] = packed, args = [];
  if (name === 'surrender') return world.commands.surrender(player);
  for (const [i, type] of COMMANDS[name].entries()) {
    const v = ARG[type].unpack(raw[i], world, player);
    if (v === undefined) return null;
    args.push(v);
  }
  return world.commands[name](...args);
}
