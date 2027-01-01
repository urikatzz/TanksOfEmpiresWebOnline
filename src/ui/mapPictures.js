import * as THREE from 'three';
import { CITY } from '../core/config.js';
import { BRIDGE, generateMap, MAPS, ROCK, SHALLOW, WATER } from '../core/MapGenerator.js';
import { BIOMES } from '../render/biomes.js';

const SAMPLE_SEED = 12, WIDTH = 320, HEIGHT = 150, TREE = '#2c4a26', ORE = '#dfe6ec', DECK = 0xa8492f;
/** Paving by kind, see PAVING, and what houses look like from above. */
const PAVED = [null, [72, 75, 82], [166, 162, 152], [190, 170, 132], [122, 118, 108]];
export const HOUSE = '#8d4a38';

/** The terrain from above, one pixel per tile. */
export function paintMap(map) {
  const S = map.size, b = BIOMES[map.def.biome], c = document.createElement('canvas'), img = new ImageData(S, S); c.width = c.height = S;
  const col = (h) => { const k = new THREE.Color(h).getHex(); return [k >> 16, (k >> 8) & 255, k & 255]; }, ground = col(b.groundA), alt = col(b.groundB), rock = col(b.rockB), water = col(b.waterDeep), ford = col(b.waterShallow), deck = col(DECK), snow = [226, 232, 238];
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const t = map.cell(x, z), h = map.heightAt(x + 0.5, z + 0.5), paved = map.city && PAVED[map.city.paved(x, z)], k = paved ? paved : t === BRIDGE ? deck : t === ROCK && h > (map.def.snowline ?? Infinity) ? snow : t === WATER ? water : t === ROCK ? rock : t === SHALLOW ? ford : h > 0.7 ? alt : ground, i = (z * S + x) * 4, l = t === ROCK ? 0.85 + Math.min(h, 12) * 0.03 - (h > 2 && map.def.snowline ? 0.25 : 0) : t ? 1 : 0.86 + Math.min(h, 2) * 0.12 + Math.max(0, h - 2) * 0.025; for (let j = 0; j < 3; j++) img.data[i + j] = k[j] * l; img.data[i + 3] = 255; }
  c.getContext('2d').putImageData(img, 0, 0); return c;
}

const cache = new Map();
/** A typical battlefield of this kind, turned like the minimap, for the setup screens. */
function mapPicture(id) {
  if (cache.has(id)) return cache.get(id);
  const map = generateMap({ seed: SAMPLE_SEED, mapId: id }), base = paintMap(map), b = base.getContext('2d'); for (const r of map.resources) { b.fillStyle = r.kind === 'tree' ? TREE : r.kind === 'ore' ? ORE : '#0c0b0a'; b.fillRect(r.cx, r.cz, r.size, r.size); }
  b.fillStyle = HOUSE; for (const s of map.structures) b.fillRect(s.cx, s.cz, CITY[s.type].size, CITY[s.type].size);
  const c = document.createElement('canvas'), g = c.getContext('2d'), k = WIDTH / map.size; c.width = WIDTH; c.height = HEIGHT; g.translate(WIDTH / 2, HEIGHT / 2); g.rotate(Math.PI / 4); g.scale(k, k); g.drawImage(base, -map.size / 2, -map.size / 2);
  cache.set(id, c.toDataURL('image/jpeg', 0.86)); return cache.get(id);
}
export const mapStyle = (id) => `background-image:url(${mapPicture(MAPS[id] ? id : 'valley')})`;
