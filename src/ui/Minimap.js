import { TEAMS } from '../render/palette.js';
import { HOUSE, paintMap } from './mapPictures.js';

const RC = Math.SQRT1_2;

/** The diamond map. Rotated 45 degrees so "up" matches the camera. */
export class Minimap {
  constructor(canvas, game) {
    this.canvas = canvas; this.game = game; this.S = game.world.map.size; this.pings = []; this.t = 0;
    const css = canvas.clientWidth || 218, k = Math.min(2, devicePixelRatio || 1); canvas.width = canvas.height = Math.round(css * k); this.scale = canvas.width / (this.S * Math.SQRT2);
    this.base = paintMap(game.world.map); this.fog = document.createElement('canvas'); this.fog.width = this.fog.height = this.S; this.fogData = new ImageData(this.S, this.S); this.fogVersion = -1;
    const go = (e) => { const r = canvas.getBoundingClientRect(), p = this.toWorld(((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height); if (e.button === 2 || e.ctrlKey) game.input.command(0, 0, e.shiftKey, p); else { game.view.rig.cut(p.x, p.z); this.t = 0; } };
    canvas.onpointerdown = (e) => { this.held = e.button !== 2 && !e.ctrlKey; canvas.setPointerCapture(e.pointerId); go(e); }; canvas.onpointermove = (e) => { if (this.held) go(e); }; canvas.onpointerup = () => { this.held = false; };
  }
  toWorld(px, py) { const h = this.canvas.width / 2, a = (px - h) / this.scale, b = (py - h) / this.scale; return { x: Math.min(this.S - 1, Math.max(1, (a + b) * RC + this.S / 2)), z: Math.min(this.S - 1, Math.max(1, (b - a) * RC + this.S / 2)) }; }

  ping(x, z, color = '#ff5a40') { this.pings.push({ x, z, color, t: 0 }); }

  update(dt) {
    for (const p of this.pings) p.t += dt; this.pings = this.pings.filter((p) => p.t < 3); if ((this.t -= dt) > 0) return; this.t = 0.1;
    const { game, S, canvas, scale } = this, { world, me, view } = game, g = canvas.getContext('2d'), vis = world.vision;
    if (vis.version !== this.fogVersion) { this.fogVersion = vis.version; const d = this.fogData.data, a = vis.visible[me], e = vis.explored[me]; for (let i = 0; i < a.length; i++) { d[i * 4] = 11; d[i * 4 + 1] = 20; d[i * 4 + 2] = 30; d[i * 4 + 3] = a[i] ? 0 : e[i] ? 115 : 255; } this.fog.getContext('2d').putImageData(this.fogData, 0, 0); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.translate(canvas.width / 2, canvas.height / 2); g.rotate(Math.PI / 4); g.scale(scale, scale); g.translate(-S / 2, -S / 2); g.imageSmoothingEnabled = true; g.drawImage(this.base, 0, 0);
    const dot = { tree: '#2c4a26', ore: '#dfe6ec', vent: '#0c0b0a' }, SPENT = '#69737a'; for (const n of world.nodes) { if (n.derrick) continue; g.fillStyle = n.spent ? SPENT : dot[n.type]; g.fillRect(n.cx, n.cz, n.size, n.size); if (n.type === 'vent') { g.fillStyle = '#e2ad45'; g.fillRect(n.cx + 0.4, n.cz + 0.4, 1.2, 1.2); } }
    g.fillStyle = HOUSE; for (const h of world.houses) g.fillRect(h.cx, h.cz, h.size, h.size);
    g.drawImage(this.fog, 0, 0);
    for (const b of world.buildings) if (view.sees(b)) { g.fillStyle = '#12170e'; g.fillRect(b.cx - 0.5, b.cz - 0.5, b.size + 1, b.size + 1); g.fillStyle = TEAMS[b.player.color].css; g.fillRect(b.cx, b.cz, b.size, b.size); }
    if (world.hunt) { g.fillStyle = '#fff6dc'; for (const s of world.herd.sheep) if (view.visibleAt(s.x, s.z)) g.fillRect(s.x - 0.5, s.z - 0.5, 1, 1); }
    for (const u of world.units) if (view.sees(u)) { const r = u.def.worker ? 0.8 : 1.15; g.fillStyle = game.selection.has(u) ? '#fff' : TEAMS[u.player.color].css; g.fillRect(u.x - r, u.z - r, r * 2, r * 2); }
    const q = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => view.pickGround(x, y)); g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.closePath(); g.stroke();
    for (const p of this.pings) { g.strokeStyle = p.color; g.lineWidth = 1.6; g.beginPath(); g.arc(p.x, p.z, 2 + ((p.t * 14) % 14), 0, 7); g.stroke(); }
  }
}
