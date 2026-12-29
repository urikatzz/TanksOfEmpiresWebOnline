import { AGES, CALLS, MAX_AGE, NITRO, TECHS, UNITS } from '../core/config.js';
import { Rules } from '../core/systems/EconomySystem.js';
import { trainsArmy } from './Selection.js';

/** The first twelve fill a 4 by 3 grid; the rest are extra columns of three. The last one only opens for a list that needs it. */
export const HOTKEYS = ['q', 'e', 'r', 't', 'f', 'g', 'z', 'x', 'c', 'v', 'b', 'n', 'y', 'i', 'o', 'j', 'k', 'l'];

const destroyUnits = (game, slot) => ({ id: 'scrap', icon: 'scrap', title: 'Destroy', text: 'Blows up the selected tanks to free up the tank limit. No refund. The Delete key does the same.', slot, run: () => game.confirmScrap(...game.selection.units) });

/** The button of a building that calls something in: counts down while it fills, then asks for a target. */
const callIn = (game, b) => {
  const call = CALLS[b.def.call], check = game.world.commands.checkCharge(b), wait = Math.ceil(call.charge - b.charge);
  return { id: 'call', icon: call.icon, cls: 'call', title: call.name, text: `${call.text} Fills up again after each use.`, cost: call.cost, time: call.charge, badge: wait > 0 ? wait : '', on: game.input?.mode === 'call', locked: check.ok ? null : check.reason, run: () => game.input.armCall(b) };
};

/** Towers and HQs shoot by themselves; these choose what they shoot first. */
const gunnery = (game) => {
  const { guns } = game.selection, ordered = guns.some((b) => b.weapon.forcedId);
  return [
    { id: 'aim', icon: 'attack', title: 'Attack target', short: 'Attack', text: 'Shoot one enemy before all others, whenever it is in range. Then click the enemy.', on: game.input?.mode === 'aim', run: () => { game.input.arm('aim'); return { ok: true }; } },
    { id: 'standDown', icon: 'stop', title: 'Fire at will', text: 'Forget the chosen target and shoot whatever comes near.', on: !ordered, run: () => game.commands.standDown(guns) },
  ];
};

/** Trains a unit at whichever of these buildings has the shortest queue. Shift asks for five. */
const train = (game, buildings, t) => {
  const cmd = game.commands, p = game.world.players[game.me], shortest = () => buildings.reduce((a, x) => (cmd.queued(x) < cmd.queued(a) ? x : a));
  return {
    id: `train:${t}`, img: ['unit', t], title: UNITS[t].name, text: UNITS[t].role, cost: UNITS[t].cost, stats: UNITS[t], locked: Rules.unit(p, t),
    badge: buildings.reduce((n, x) => n + x.queue.filter((j) => j.id === t).length, 0) || '',
    run: (ev) => { let r; for (let i = 0; i < (ev?.shiftKey ? 5 : 1); i++) { const q = cmd.train(shortest(), t); r = r?.ok ? r : q; if (!q.ok) break; } return r; },
  };
};

/** Sets where new units go, for every selected building at once. */
const gatheringPoint = (game) => ({ id: 'rally', icon: 'rally', title: 'Gathering point', short: 'Gather at', text: game.world.players[game.me].race.inOwnWords('Choose where new tanks go. Pick trees or ore to put new Dozers straight to work.'), on: game.input?.mode === 'rally', slot: 10, run: () => { game.input.arm('rally'); return { ok: true }; } });

/** Different military buildings selected together: everything any of them trains, and one gathering point for all. */
const armyOrders = (game, makers) => {
  const types = [...new Set(makers.flatMap((b) => b.def.trains))];
  return [...types.map((t) => train(game, makers.filter((b) => b.def.trains.includes(t)), t)), { ...gatheringPoint(game), cls: 'lead' }];
};

/**
 * Describes the buttons for the current selection as plain data. The HUD draws them and
 * the keyboard triggers them, so both always agree.
 */
export function actionsFor(game) {
  const { selection: sel, world, me } = game, p = world.players[me], cmd = game.commands, out = [];
  const b = sel.building;
  if (b) {
    const makers = sel.buildings.filter(trainsArmy);
    if (new Set(makers.map((x) => x.type)).size > 1) return armyOrders(game, makers);
    const twins = sel.buildings.filter((x) => x.type === b.type && x.complete);
    if (b.complete) {
      for (const t of b.def.trains ?? []) out.push(train(game, twins, t));
      if (b.type === 'hq' && p.age < MAX_AGE) { const a = AGES[p.age + 1]; out.push({ id: 'age', icon: 'age', cls: 'age', title: `Advance to ${a.name}`, short: a.name, text: `Unlocks ${p.race.unlocks[p.age + 1]}. All tanks get tougher.`, cost: a.cost, time: a.time, locked: Rules.age(world, p), run: () => cmd.advanceAge(b) }); }
      for (const id of b.def.techs ?? []) {
        const t = TECHS[id]; if (p.techs.has(id) || (t.needs && !p.techs.has(t.needs))) continue;
        out.push({ id: `tech:${id}`, icon: t.icon, title: t.name, text: p.race.inOwnWords(t.desc), cost: t.cost, time: t.time, locked: Rules.tech(p, id), run: () => cmd.research(twins.find((x) => !x.queue.length) ?? b, id) });
      }
    }
    if (b.complete && b.def.call) out.push(callIn(game, b));
    if (b.complete && b.weapon) out.push(...gunnery(game));
    if (b.complete && b.def.trains) out.push(gatheringPoint(game));
    out.push({ id: 'scrap', icon: 'scrap', title: b.complete ? 'Demolish' : 'Cancel construction', short: b.complete ? 'Demolish' : 'Cancel', text: b.complete ? 'Blows it up. No refund.' : 'Returns most of the cost.', slot: 11, run: () => game.confirmScrap(b) });
    return out;
  }
  if (!sel.units.length) return out;
  if (sel.dozers.length && !sel.army.length) {
    for (const t of p.race.buildMenu) { const d = p.race.building(t); out.push({ id: `build:${t}`, img: ['building', t], title: d.name, text: d.role, cost: d.cost, time: d.time, locked: Rules.building(p, t) ?? Rules.limit(world, p, t), on: game.input?.placing === t, run: () => { if (!p.canAfford(d.cost)) return { ok: false, reason: `Not enough ${p.shortOf(d.cost)}`, short: p.shortOf(d.cost) }; game.input.startPlacing(t); return { ok: true }; } }); }
    out.push({ id: 'stop', icon: 'stop', title: 'Stop', text: 'Drop everything and wait.', slot: 11, run: () => cmd.stop(sel.units) }, destroyUnits(game, 14));
    return out;
  }
  const mode = game.input?.mode;
  out.push({ id: 'attackMove', icon: 'attack', title: 'Attack-move', short: 'Attack', text: 'Advance to a point and destroy anything on the way. Then click the ground.', on: mode === 'attackMove', run: () => { game.input.arm('attackMove'); return { ok: true }; } });
  out.push({ id: 'patrol', icon: 'patrol', title: 'Patrol', text: 'Drive back and forth between here and a point.', on: mode === 'patrol', run: () => { game.input.arm('patrol'); return { ok: true }; } });
  out.push({ id: 'hold', icon: 'hold', title: 'Hold position', short: 'Hold', text: 'Fire at what comes in range but never chase.', on: sel.army.length > 0 && sel.army.every((u) => u.order?.name === 'hold'), run: () => cmd.hold(sel.units) });
  out.push({ id: 'stop', icon: 'stop', title: 'Stop', text: 'Cancel orders and stand guard.', run: () => { cmd.standDown(sel.guns); return cmd.stop(sel.units); } });
  const bikes = sel.units.filter((u) => world.commands.hasNitro(u));
  if (bikes.length) {
    const wait = Math.ceil(Math.max(0, Math.min(...bikes.map((u) => u.nitro)))), check = world.commands.checkNitro(bikes);
    out.push({ id: 'nitro', icon: 'nitro', title: 'Nitro', text: `${NITRO.boost * 100}% faster for ${NITRO.time} seconds. Good for a chase or a quick way out. Orders carry on.`, on: bikes.some((u) => u.burning), badge: wait || '', locked: check.ok ? null : check.reason, run: () => cmd.nitro(bikes) });
  }
  out.push(destroyUnits(game, 11));
  return out;
}
