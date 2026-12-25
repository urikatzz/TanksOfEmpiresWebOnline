import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionsFor } from '../src/app/Actions.js';
import { Selection } from '../src/app/Selection.js';
import { checksum } from '../src/core/checksum.js';
import { World } from '../src/core/World.js';
import { encode, execute } from '../src/net/wire.js';

const make = () => new World({ seed: 3, mapId: 'valley', players: [{ name: 'A', color: 'blue' }, { name: 'B', color: 'red' }] });
const run = (w, s) => { const end = w.time + s; while (w.time < end) w.step(); };
/** A finished building on open ground some way from the HQ. */
function raise(w, type, p = 0, from = 7) {
  const h = w.buildings.find((b) => b.owner === p && b.type === 'hq');
  for (let r = from; r < 24; r++) for (let a = 0; a < 6.28; a += 0.2) { const cx = Math.round(h.x + Math.cos(a) * r), cz = Math.round(h.z + Math.sin(a) * r); if (!w.commands.placementError(type, p, cx, cz)) return w.addBuilding(type, p, cx, cz, true); }
  throw new Error(`no room for ${type}`);
}
/** An enemy that stands where it is put and survives being shot at. */
function dummy(w, type, x, z) { const u = w.addUnit(type, 1, x, z); u.hp = u.maxHp = 1e6; if (u.weapon) u.weapon.cooldown = 1e9; w.commands.hold([u]); return u; }
const shots = (w, by) => { const l = []; w.events.on('fire', ({ shooter, target }) => { if (shooter === by) l.push(target); }); return l; };

test('a tower shoots the chosen enemy instead of the nearest, until told to fire at will', () => {
  const w = make(), t = raise(w, 'tower'), near = dummy(w, 'battle', t.x + 3, t.z), far = dummy(w, 'battle', t.x - 6, t.z); run(w, 1.5);
  assert.equal(t.weapon.targetId, near.id);
  assert.ok(w.commands.aim([t], far).ok); const l = shots(w, t); run(w, 5);
  assert.ok(l.length > 2); assert.ok(l.every((e) => e === far));
  w.commands.standDown([t]); run(w, 1); assert.equal(t.weapon.forcedId, 0); assert.equal(t.weapon.targetId, near.id);
});

test('while the chosen enemy is out of range the tower defends itself, and turns to it once it is near', () => {
  const w = make(), t = raise(w, 'tower'), near = dummy(w, 'battle', t.x + 3, t.z), far = dummy(w, 'scout', t.x - 6, t.z);
  far.x = far.px = t.x - 25; assert.ok(w.commands.aim([t], far).ok); run(w, 1.5); assert.equal(t.weapon.targetId, near.id); assert.equal(t.weapon.forcedId, far.id);
  far.x = far.px = t.x - 6; run(w, 1); assert.equal(t.weapon.targetId, far.id);
});

test('the order ends with its target', () => {
  const w = make(), t = raise(w, 'tower'), a = dummy(w, 'battle', t.x + 3, t.z), b = dummy(w, 'battle', t.x - 5, t.z); run(w, 0.5);
  w.commands.aim([t], b); run(w, 0.5); w.destroy(b, null); run(w, 1); assert.equal(t.weapon.forcedId, 0); assert.equal(t.weapon.targetId, a.id);
});

test('orders that can never work are refused', () => {
  const w = make(), t = raise(w, 'tower'), flak = raise(w, 'flak'), depot = raise(w, 'depot'), tank = dummy(w, 'battle', t.x + 3, t.z), base = w.buildings.find((b) => b.owner === 1); run(w, 0.5);
  assert.equal(w.commands.aim([t], base).reason, 'Out of range'); assert.equal(w.commands.aim([flak], tank).ok, false); assert.equal(w.commands.aim([depot], tank).ok, false);
  assert.ok(w.commands.aim([t, flak], tank).ok); assert.equal(flak.weapon.forcedId, 0); assert.equal(t.weapon.forcedId, tank.id);
  t.weapon.forcedId = 0; t.complete = false; assert.equal(w.commands.aim([t], tank).ok, false);
});

test('tower orders travel online, change the checksum, and only work on your own towers', () => {
  const w = make(), t = raise(w, 'tower'), tank = dummy(w, 'battle', t.x + 3, t.z), before = checksum(w), packed = JSON.parse(JSON.stringify(encode('aim', [[t], tank])));
  assert.equal(execute(w, w.players[1], packed), null); assert.equal(checksum(w), before);
  assert.ok(execute(w, w.players[0], packed).ok); assert.notEqual(checksum(w), before);
  assert.equal(execute(w, w.players[1], encode('standDown', [[t]])), null); assert.equal(t.weapon.forcedId, tank.id); execute(w, w.players[0], encode('standDown', [[t]])); assert.equal(t.weapon.forcedId, 0);
});

test('towers group with tanks and get attack buttons', () => {
  const w = make(), sel = new Selection(w, 0), a = raise(w, 'tower'), b = raise(w, 'flak'), depot = raise(w, 'depot'), tank = w.addUnit('battle', 0, a.x + 3, a.z), game = { world: w, me: 0, selection: sel, commands: w.commands }, ids = () => actionsFor(game).map((x) => x.id);
  sel.set([a]); sel.toggle(b); assert.deepEqual(sel.guns, [a, b]); assert.ok(ids().includes('aim') && ids().includes('standDown'));
  sel.toggle(tank); assert.equal(sel.items.length, 3); assert.equal(sel.building, null); assert.ok(ids().includes('attackMove')); assert.ok(!ids().includes('aim'));
  sel.set([depot]); assert.ok(!ids().includes('aim')); sel.toggle(a); assert.deepEqual(sel.items, [a]);
});
