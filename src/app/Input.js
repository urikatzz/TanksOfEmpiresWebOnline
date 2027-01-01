import * as THREE from 'three';
import { BUILDINGS } from '../core/config.js';
import { HOTKEYS } from './Actions.js';
import { canGroup } from './Selection.js';

const EDGE = 6, CURSORS = {
  normal: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28'%3E%3Cpath d='M3 2l19 9-8 3-3 9z' fill='%23f1e7c9' stroke='%231e251a' stroke-width='2' stroke-linejoin='round'/%3E%3C/svg%3E\") 3 2, default",
  attack: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Cg fill='none' stroke='%231e251a' stroke-width='5'%3E%3Ccircle cx='16' cy='16' r='9'/%3E%3Cpath d='M16 1v10M16 21v10M1 16h10M21 16h10'/%3E%3C/g%3E%3Cg fill='none' stroke='%23ff5a40' stroke-width='2.500'%3E%3Ccircle cx='16' cy='16' r='9'/%3E%3Cpath d='M16 2v9M16 21v9M2 16h9M21 16h9'/%3E%3C/g%3E%3C/svg%3E\") 16 16, crosshair",
  work: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 24 24'%3E%3Cpath d='M21 6.500a5.500 5.500 0 0 1-7.400 5.200L7 18.300A2.300 2.300 0 0 1 3.700 15l6.600-6.600A5.500 5.500 0 0 1 17.500 1L14 4.500l1 3.500 3.500 1z' fill='%23f0c060' stroke='%231e251a' stroke-width='1.500'/%3E%3C/svg%3E\") 6 26, pointer",
};

/** Mouse, touch and keyboard. Translates gestures into selections and commands. */
export class Input {
  constructor(game, surface) {
    this.game = game; this.el = surface; this.keys = new Set(); this.mode = null; this.placing = null; this.box = null; this.boxing = false; this.mouse = { x: innerWidth / 2, y: innerHeight / 2, inside: false }; this.touches = new Map(); this.box3 = new THREE.Box3(); this.hit = new THREE.Vector3(); this.lastTap = { t: 0 };
    this.off = []; const on = (t, e, f, o) => { t.addEventListener(e, f, o); this.off.push(() => t.removeEventListener(e, f, o)); };
    on(surface, 'pointerdown', (e) => this.down(e)); on(window, 'pointermove', (e) => this.move(e)); on(window, 'pointerup', (e) => this.up(e)); on(window, 'pointercancel', (e) => { if (this.touches.delete(e.pointerId)) this.box = null; });
    on(surface, 'wheel', (e) => { e.preventDefault(); this.view.rig.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035))); }, { passive: false });
    on(window, 'contextmenu', (e) => e.preventDefault()); on(window, 'keydown', (e) => this.key(e)); on(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase())); on(window, 'blur', () => { this.keys.clear(); this.mouse.inside = false; }); on(document, 'pointerleave', () => { this.mouse.inside = false; });
  }
  dispose() { this.off.forEach((f) => f()); this.el.style.cursor = ''; }
  get view() { return this.game.view; }
  get sel() { return this.game.selection; }

  ndc(x, y) { return [(x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1]; }
  ground(x, y) { return this.view.pickGround(...this.ndc(x, y)); }

  /** Entity under the pointer: tanks first, then buildings, houses and cars, sheep, resources. Sheep only count for a `hunt`, when someone selected can shoot them. */
  pick(x, y, { resources = true, hunt = false } = {}) {
    const { view, game } = this, w = game.world, s = {}; let best = null, bd = Infinity; const scale = (innerHeight / view.rig.d) * 0.9;
    for (const u of w.units) { if (!view.sees(u)) continue; const c = view.centre(u); view.project(...c, s); const d = Math.hypot(s.x - x, s.y - y), r = Math.max(16, u.radius * scale * 1.5); if (d < r && d - (u.owner === game.me ? 0 : 4) < bd) { bd = d; best = u; } }
    if (best) return best;
    view.ray.setFromCamera({ x: this.ndc(x, y)[0], y: this.ndc(x, y)[1] }, view.stage.camera); const ray = view.ray.ray, test = (e, h, y0, pad = 0) => { this.box3.min.set(e.cx + pad, y0, e.cz + pad); this.box3.max.set(e.cx + e.size - pad, y0 + h, e.cz + e.size - pad); return ray.intersectBox(this.box3, this.hit) ? this.hit.distanceToSquared(ray.origin) : Infinity; };
    for (const b of w.buildings) { if (!view.sees(b)) continue; const d = test(b, b.size * 0.62 + 0.4, view.buildings.views.get(b.id)?.y ?? 0, 0.15); if (d < bd) { bd = d; best = b; } }
    for (const h of w.houses) { if (!view.sees(h)) continue; const d = test(h, view.city.solid(h), view.city.ground(h), 0.15); if (d < bd) { bd = d; best = h; } }
    for (const c of w.traffic.cars) { if (!view.visibleAt(c.x, c.z)) continue; const d = this.carAt(c, ray); if (d < bd) { bd = d; best = c; } }
    if (!best && hunt) best = this.sheepAt(x, y);
    if (best || !resources) return best;
    for (const n of w.nodes) { if (n.derrick || !w.vision.isExplored(game.me, n.x, n.z)) continue; const d = test(n, n.type === 'tree' ? 1.7 : n.type === 'ore' ? 0.8 : 0.25, w.map.heightAt(n.x, n.z)); if (d < bd) { bd = d; best = n; } }
    return best;
  }

  /** How far away a car is along a line of sight, squared. Cars stand along one street or the other, so a plain box fits them. */
  carAt(c, ray) {
    const along = Math.abs(Math.cos(c.heading)) > 0.7, w = along ? 0.3 : 0.62, l = along ? 0.62 : 0.3, y = this.game.world.map.heightAt(c.x, c.z);
    this.box3.min.set(c.x - w, y, c.z - l); this.box3.max.set(c.x + w, y + 0.5, c.z + l); return ray.intersectBox(this.box3, this.hit) ? this.hit.distanceToSquared(ray.origin) : Infinity;
  }

  sheepAt(x, y) {
    const { view } = this, { army, guns } = this.sel, shooters = [...army, ...guns], s = {}; if (!shooters.length) return null; let best = null, bd = Math.max(14, (innerHeight / view.rig.d) * 0.4);
    for (const q of this.game.world.herd.sheep) { if (!view.visibleAt(q.x, q.z)) continue; view.project(...view.centre(q), s); const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = q; } }
    return best && shooters.some((u) => u.weapon.canHit(best)) ? best : null;
  }

  /* ---- modes ---- */
  startPlacing(type) { this.placing = type; this.mode = null; this.boxing = false; this.game.hud.refresh(); }
  /** Asks where a building should send its planes, if they can go. The selection stays as it is. */
  armCall(building) { const r = this.game.world.commands.checkSend(building); if (r.ok) { this.arm('call'); this.caller = building; } return r; }
  arm(mode) { this.mode = mode; this.placing = null; this.boxing = false; this.game.hud.refresh(); }
  /** Touch only: the next one-finger drag draws a selection box instead of moving the camera. */
  toggleBoxing() { const on = !this.boxing; this.cancel(); this.boxing = on; }
  cancel() { const had = this.placing || this.mode; this.placing = this.mode = null; this.boxing = false; this.view.setGhost(null); this.game.hud.refresh(); return had; }
  /** Footprint corner for the building being placed, snapped to seeps for Derricks. */
  siteAt(p) {
    const size = BUILDINGS[this.placing].size; let cx = Math.round(p.x - size / 2), cz = Math.round(p.z - size / 2);
    if (BUILDINGS[this.placing].onVent) { let bd = 9; for (const n of this.game.world.nodes) if (n.type === 'vent') { const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < Math.min(bd, 3.5)) { bd = d; cx = n.cx; cz = n.cz; } } }
    return { cx, cz };
  }

  /* ---- pointer ---- */
  down(e) {
    this.game.sound.unlock(); this.mouse.x = e.clientX; this.mouse.y = e.clientY; document.activeElement?.blur?.();
    if (e.pointerType === 'touch') { this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }); this.box = this.boxing && this.touches.size === 1 ? { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, live: false } : null; return; }
    if (e.button === 1) { this.drag = { x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
    const right = e.button === 2 || (e.button === 0 && e.ctrlKey);
    if (right) { if (!this.cancel()) this.command(e.clientX, e.clientY, e.shiftKey); return; }
    if (e.button !== 0) return;
    if (this.placing) { this.place(e.clientX, e.clientY, e.shiftKey); return; }
    if (this.mode) { this.targeted(e.clientX, e.clientY, e.shiftKey); return; }
    this.box = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, live: false };
  }
  move(e) {
    this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = e.pointerType !== 'touch';
    const t = this.touches.get(e.pointerId);
    if (t) {
      const px = t.x, py = t.y; t.x = e.clientX; t.y = e.clientY; if (Math.hypot(t.x - t.sx, t.y - t.sy) > 9) t.moved = true;
      if (this.box) { this.box.x1 = t.x; this.box.y1 = t.y; this.box.live = t.moved; }
      else if (this.touches.size === 1 && t.moved) { const a = this.ground(px, py), b = this.ground(t.x, t.y); this.view.rig.jump(this.view.rig.gx + a.x - b.x, this.view.rig.gz + a.z - b.z); }
      else if (this.touches.size === 2) { const [a, b] = [...this.touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (this.pinch) this.view.rig.zoom(this.pinch / d); this.pinch = d; a.moved = b.moved = true; }
      return;
    }
    if (this.drag) { const a = this.ground(this.drag.x, this.drag.y), b = this.ground(e.clientX, e.clientY), r = this.view.rig; r.jump(r.gx + a.x - b.x, r.gz + a.z - b.z); this.drag = { x: e.clientX, y: e.clientY }; }
    if (this.box) { this.box.x1 = e.clientX; this.box.y1 = e.clientY; if (Math.hypot(this.box.x1 - this.box.x0, this.box.y1 - this.box.y0) > 7) this.box.live = true; }
  }
  up(e) {
    const t = this.touches.get(e.pointerId);
    if (t) { this.touches.delete(e.pointerId); this.pinch = null; const b = this.box; this.box = null; if (b?.live) this.boxSelect(b, false); else if (!t.moved) this.tap(t.x, t.y); return; }
    if (e.button === 1) this.drag = null;
    if (e.button !== 0 || !this.box) return;
    const b = this.box; this.box = null; if (b.live) this.boxSelect(b, e.shiftKey); else this.click(e.clientX, e.clientY, e.shiftKey);
  }
  /** Touch has one button: tap own things to select them, anything else to give an order. */
  tap(x, y) {
    if (this.placing) { this.place(x, y, false); return; } if (this.mode) { this.targeted(x, y, false); return; }
    const e = this.pick(x, y, { hunt: true }); if (this.hostile(e) && this.sel.guns.length) { this.command(x, y, false); return; }
    if ((e && e.owner === this.game.me && !(this.sel.dozers.length && e.kind === 'building' && (!e.complete || e.hp < e.maxHp))) || !this.sel.units.length) this.click(x, y, false); else this.command(x, y, false);
  }

  hostile(e) { return !!e && e.kind !== 'node' && e.team !== this.game.team; }
  /** Selected tanks and towers go for the same target. Refused only if none of them can. */
  fireAt(target, append) {
    const { army, guns } = this.sel, c = this.game.commands, tried = [...(army.length ? [c.attack(army, target, append)] : []), ...(guns.length ? [c.aim(guns, target)] : [])];
    return tried.find((r) => r.ok) ?? tried[0] ?? { ok: true };
  }

  click(x, y, shift) {
    const e = this.pick(x, y), { me, world } = this.game, now = performance.now(), dbl = now - this.lastTap.t < 330 && this.lastTap.e === e && e; this.lastTap = { t: now, e };
    if (!e) { if (!shift) this.sel.clear(); return; }
    if (dbl && e.owner === me) { const s = {}, same = world[e.kind === 'unit' ? 'units' : 'buildings'].filter((u) => u.owner === me && u.type === e.type && (this.view.project(u.x, 0.5, u.z, s), s.on)); this.sel.set(same); }
    else if (shift && e.owner === me && canGroup(e)) this.sel.toggle(e); else this.sel.set([e]);
    this.game.sound.ui('select');
  }
  boxSelect(b, shift) {
    this.boxing = false;
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1), s = {}, inside = (e) => { this.view.project(...this.view.centre(e), s); return s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1; };
    let list = this.game.world.units.filter((u) => u.owner === this.game.me && inside(u));
    // Mixed boxes keep whichever is the majority: no Dozers dragged into battle, no stray Scout in a work crew.
    const armed = list.filter((u) => u.weapon); if (armed.length && armed.length < list.length) list = armed.length * 2 > list.length ? armed : list.filter((u) => !u.weapon);
    if (!list.length) { const h = this.game.world.buildings.filter((q) => q.owner === this.game.me && inside(q)); const towers = h.filter(canGroup); if (h.length) list = towers.length ? towers : h.filter((q) => q.type === h[0].type); }
    if (!list.length) { if (!shift) this.sel.clear(); return; } if (shift) this.sel.add(list); else this.sel.set(list); this.game.sound.ui('select');
  }

  place(x, y, again) {
    const { world, me, hud, sound } = this.game, { cx, cz } = this.siteAt(this.ground(x, y)), r = this.game.commands.build(this.sel.dozers, this.placing, cx, cz, again);
    if (!r.ok) { hud.refuse(r); return; } sound.ui('place'); if (!again || !world.players[me].canAfford(BUILDINGS[this.placing].cost)) this.cancel();
  }
  targeted(x, y, append) {
    if (this.mode === 'call') { this.callIn(this.ground(x, y)); return; }
    if (this.mode === 'rally') { this.rally(this.ground(x, y), this.pick(x, y)); this.cancel(); return; }
    const { sound, view } = this.game, p = this.ground(x, y), units = this.sel.units, t = this.pick(x, y, { resources: false, hunt: this.mode !== 'patrol' });
    if (this.mode === 'aim' && !this.hostile(t)) { this.game.hud.refuse({ reason: 'Pick an enemy to shoot at' }); return; }
    if (this.mode === 'attackMove' || this.mode === 'aim') { if (this.hostile(t)) { const r = this.fireAt(t, append); if (!r.ok) { this.game.hud.refuse(r); return; } } else this.game.commands.attackMove(units, p.x, p.z, append); } else this.game.commands.patrol(units, p.x, p.z);
    view.markers.ping(p.x, p.z, 0xff5a40); sound.ui('order'); if (!append) this.cancel();
  }

  callIn(p) {
    const { hud, sound } = this.game, r = this.game.commands.callIn(this.caller, p.x, p.z); if (!r.ok) { hud.refuse(r); return; }
    sound.ui('order'); this.cancel();
  }

  /** Where tanks from the selected buildings gather. */
  rally(p, target) {
    const { buildings } = this.sel; if (!buildings.some((b) => b.def.trains)) return;
    for (const b of buildings) this.game.commands.setRally(b, p.x, p.z, target); this.view.markers.ping(p.x, p.z, 0xe2ad45); this.game.sound.ui('order');
  }

  /** Right click: the obvious thing for this target. */
  command(x, y, append, at = null) {
    if (at && this.mode === 'call') { this.callIn(at); return; }
    const { sound, view, hud } = this.game, c = this.game.commands, sel = this.sel, p = at ?? this.ground(x, y), t = at ? null : this.pick(x, y, { hunt: true }), units = sel.units;
    const { dozers, army, guns } = sel, foe = this.hostile(t);
    if (!units.length && !(foe && guns.length)) { this.rally(p, t); return; }
    let color = 0x8fdf7a;
    if (foe) { const r = this.fireAt(t, append); if (!r.ok) { hud.refuse(r); return; } if (dozers.length) c.move(dozers, p.x, p.z, append); color = 0xff5a40; }
    else if (t?.kind === 'node' && dozers.length) {
      if (t.type === 'vent') { const r = c.build(dozers, 'derrick', t.cx, t.cz, append); if (!r.ok) { hud.refuse(r); return; } sound.ui('place'); } else { const r = c.gather(dozers, t, append); if (!r.ok) { hud.refuse(r); return; } }
      if (army.length) c.move(army, p.x, p.z, append); color = 0xe2ad45;
    } else if (t && t.team === this.game.team && dozers.length && (t.kind === 'building' ? !t.complete || t.hp < t.maxHp : t.hp < t.maxHp && !sel.has(t))) { c.service(dozers, t, append); if (army.length) c.move(army, p.x, p.z, append); color = 0xe2ad45; }
    else c.move(units, p.x, p.z, append);
    const spot = t && t.kind !== 'unit' && t.kind !== 'sheep' ? t : p; view.markers.ping(spot.x, spot.z, color); sound.ui('order');
  }

  /* ---- keyboard ---- */
  key(e) {
    const g = this.game, k = e.key.toLowerCase(); if (e.metaKey || e.altKey || g.modal) { if (k === 'escape' && g.modal) g.closeDialog(); return; }
    this.keys.add(k); g.sound.unlock();
    if (/^[0-9]$/.test(e.key) || /^Digit\d$/.test(e.code)) { const n = +e.code.slice(-1); e.preventDefault(); if (e.shiftKey || e.ctrlKey) { this.sel.save(n); g.hud.toast(`Group ${n} set`); } else this.recall(n); return; }
    if (e.ctrlKey || e.repeat) return;
    // The delete key on a Mac keyboard reports itself as Backspace.
    const scrap = () => g.confirmScrap(...this.sel.items.filter((x) => x.owner === g.me));
    const quick = { escape: () => { if (!this.cancel()) { if (this.sel.items.length) this.sel.clear(); else g.pauseMenu(); } }, p: () => g.togglePause(), h: () => g.goHome(), ' ': () => g.goAlert(), '.': () => g.nextIdle(), tab: () => g.nextIdle(), u: () => g.selectArmy(), ',': () => g.selectMilitary(), m: () => g.toggleMute(), delete: scrap, backspace: scrap, '+': () => g.setSpeed(1), '=': () => g.setSpeed(1), '-': () => g.setSpeed(-1), f1: () => g.help() };
    if (quick[k]) { e.preventDefault(); quick[k](); return; }
    const i = HOTKEYS.indexOf(k); if (i >= 0) g.hud.hotkey(i, e);
  }

  /** Selects a saved group. Asking twice in a row also moves the camera there. */
  recall(n) { const l = this.sel.recall(n), now = performance.now(); if (l.length && this.lastGroup === n && now - this.groupAt < 450) this.view.rig.glide(l[0].x, l[0].z); this.lastGroup = n; this.groupAt = now; }

  update(dt) {
    const { view, mouse, keys } = this, rig = view.rig, v = rig.gd * 0.95 * dt; let r = 0, u = 0; const on = (...k) => k.some((q) => keys.has(q));
    if (on('d', 'arrowright')) r++; if (on('a', 'arrowleft')) r--; if (on('w', 'arrowup')) u++; if (on('s', 'arrowdown')) u--;
    if (mouse.inside && !this.game.modal && !this.box?.live) { if (mouse.x < EDGE) r--; else if (mouse.x > innerWidth - EDGE) r++; if (mouse.y < EDGE) u++; else if (mouse.y > innerHeight - EDGE) u--; }
    if (r || u) { const n = Math.hypot(r, u); rig.pan((r / n) * v, (u / n) * v * 1.2); }
    if (this.mode === 'call' && !this.caller.alive) this.cancel();
    if (this.placing) { const { cx, cz } = this.siteAt(this.ground(mouse.x, mouse.y)); if (!this.sel.dozers.length) this.cancel(); else view.setGhost(this.placing, cx, cz, !this.game.commands.placementError(this.placing, this.game.me, cx, cz)); }
    this.hoverTimer = (this.hoverTimer ?? 0) - dt; if (this.hoverTimer <= 0) { this.hoverTimer = 0.07; this.hover(); }
  }
  hover() {
    if (this.touches.size) return; const over = document.elementFromPoint(this.mouse.x, this.mouse.y) === this.el, t = over && !this.placing ? this.pick(this.mouse.x, this.mouse.y, { hunt: true }) : null; this.hovered = t; let c = 'normal';
    if (this.mode) c = this.mode === 'rally' ? 'work' : 'attack'; else if (t && (this.sel.units.length || this.sel.guns.length)) { if (this.hostile(t) && (this.sel.army.some((u) => u.weapon.canHit(t)) || this.game.world.commands.checkAim(this.sel.guns, t).ok)) c = 'attack'; else if (this.sel.dozers.length && (t.kind === 'node' || (t.team === this.game.team && t.hp < t.maxHp))) c = 'work'; }
    if (c !== this.cursor) { this.cursor = c; this.el.style.cursor = CURSORS[c]; }
  }
}
