import { CALLS } from '../core/config.js';
import { TEAMS } from '../render/palette.js';

/** Crisp 2D layer over the battlefield: health bars, ranks, progress and the drag box. */
export class Overlay {
  constructor(canvas) { this.canvas = canvas; this.g = canvas.getContext('2d'); this.resize(); }
  resize() { this.k = Math.min(2, devicePixelRatio || 1); this.canvas.width = innerWidth * this.k; this.canvas.height = innerHeight * this.k; }
  clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.canvas.width, this.canvas.height); }

  bar(x, y, w, f, color, h = 4) { const g = this.g; g.fillStyle = '#10150cd9'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); g.fillStyle = color; g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), h);
    if (h < 4) return; g.fillStyle = '#ffffff4d'; g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), 1.2); if (w > 30) { g.fillStyle = '#10150cb0'; for (let i = 1; i < 4; i++) g.fillRect(x - w / 2 + (w * i) / 4 - 0.5, y, 1, h); }
  }
  hp(e) { const f = e.hp / e.maxHp; return f > 0.6 ? '#8fcf6a' : f > 0.3 ? '#e8b549' : '#e8553a'; }

  /** A dashed line from a building to the flag where its new units gather. */
  rally(b, view, world) {
    const { g } = this; const a = {}, r = {}; view.project(b.x, 0.6, b.z, a); view.project(b.rally.x, world.map.heightAt(b.rally.x, b.rally.z), b.rally.z, r); g.setLineDash([7, 6]); g.lineWidth = 2; g.strokeStyle = '#e2ad45'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(r.x, r.y); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(r.x, r.y - 24); g.stroke(); g.fillStyle = TEAMS[b.player.color].css; g.fillRect(r.x, r.y - 24, 15, 10);
  }

  draw(game) {
    this.clear(); const { g } = this, { world, view, selection: sel, input, me } = game, s = {}, zoom = innerHeight / view.rig.d; g.setTransform(this.k, 0, 0, this.k, 0, 0); g.textAlign = 'center'; g.font = "700 13px 'Barlow Semi Condensed', sans-serif";
    for (const u of world.units) {
      const picked = sel.has(u), hot = input.hovered === u; if (!view.sees(u) || !(picked || hot || (u.hp < u.maxHp - 1 && world.time - u.lastHit < 7) || u.rank)) continue;
      const c = view.centre(u); view.project(c[0], c[1] + u.radius + 0.45, c[2], s); if (!s.on) continue; const w = Math.max(18, u.radius * zoom * 1.05);
      if (picked || hot || u.hp < u.maxHp - 1) { if (u.owner !== me) { g.fillStyle = TEAMS[u.player.color].css; g.fillRect(s.x - w / 2 - 5, s.y - 1, 3, 6); } this.bar(s.x, s.y, w, u.hp / u.maxHp, this.hp(u)); }
      if (u.rank) { g.strokeStyle = '#10150c'; for (const [lw, col] of [[4, '#10150c'], [2, '#f3c65a']]) { g.lineWidth = lw; g.strokeStyle = col; g.beginPath(); for (let i = 0; i < u.rank; i++) { const y = s.y - 6 - i * 4; g.moveTo(s.x - 5, y); g.lineTo(s.x, y - 3); g.lineTo(s.x + 5, y); } g.stroke(); } }
      if (picked) { const n = sel.groupOf(u); if (n !== null) { g.fillStyle = '#f1e7c9'; g.fillText(n, s.x - w / 2 - 9, s.y + 6); } if (u.cargo.amount > 1) this.bar(s.x, s.y + 7, w, u.cargo.amount / (16 * u.player.mods.capacity), u.cargo.resource === 'timber' ? '#c98f4e' : '#a9b7c4', 3); }
    }
    for (const b of world.buildings) {
      if (!view.sees(b)) continue; const picked = sel.has(b), hot = input.hovered === b, hurt = b.hp < b.maxHp - 1 && world.time - b.lastHit < 9, filled = b.owner === me && b.complete && b.def.call ? b.charge / CALLS[b.def.call].charge : 1; if (!(picked || hot || hurt || !b.complete || filled < 1 || b.queue.length || b.wonderLeft !== null)) continue;
      const v = view.buildings.views.get(b.id); if (!v) continue; view.project(b.x, v.y + Math.min(v.model.height, 3.6) + 0.5, b.z, s); if (!s.on) continue; const w = b.size * zoom * 0.62; let y = s.y;
      if (picked || hot || hurt || !b.complete) { this.bar(s.x, y, w, b.hp / b.maxHp, this.hp(b), 5); y += 8; } if (!b.complete) this.bar(s.x, y, w, b.progress, '#f1e7c9', 4); else if (b.queue.length && b.owner === me) { this.bar(s.x, y, w * 0.7, b.queue[0].t / b.queue[0].total, b.stalled ? '#e8553a' : '#e2ad45', 4); } else if (filled < 1) this.bar(s.x, y, w * 0.7, filled, '#e2ad45', 4);
      if (b.wonderLeft !== null) { const t = Math.ceil(b.wonderLeft); g.font = "700 24px 'Barlow Condensed', Impact, sans-serif"; g.lineWidth = 5; g.strokeStyle = '#10150c'; const txt = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; g.strokeText(txt, s.x, s.y - 10); g.fillStyle = '#f3c65a'; g.fillText(txt, s.x, s.y - 10); g.font = "700 13px 'Barlow Semi Condensed', sans-serif"; }
    }
    if (sel.building) for (const b of sel.buildings) if (b.rally) this.rally(b, view, world);
    if (input.box?.live) { const q = input.box, x = Math.min(q.x0, q.x1), y = Math.min(q.y0, q.y1), w = Math.abs(q.x1 - q.x0), h = Math.abs(q.y1 - q.y0); g.fillStyle = '#f1e7c91f'; g.fillRect(x, y, w, h); g.lineWidth = 1.5; g.strokeStyle = '#f1e7c9'; g.strokeRect(x, y, w, h); }
  }
}
