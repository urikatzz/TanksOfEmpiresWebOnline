import * as THREE from 'three';

const PRIME = 0x01000193, HASHED = 6;
const rank = (g, a) => (a === g.attributes.position ? 0 : a === g.attributes.normal ? 1 : 2);

/**
 * Gives a triangle soup an index, so that corners which are equal in every way are worked out once
 * instead of for each triangle around them. The triangles, their order and the picture stay the same.
 */
export function weld(geometry) {
  const attributes = Object.values(geometry.attributes), n = geometry.attributes.position.count, stride = attributes.reduce((k, a) => k + a.itemSize, 0), all = new Uint32Array(n * stride);
  // Everything about a corner side by side, position and normal first: those two nearly always tell corners apart.
  attributes.sort((a, b) => rank(geometry, a) - rank(geometry, b)); let at = 0;
  for (const { array, itemSize: k } of attributes) { const bits = new Uint32Array(array.buffer, array.byteOffset, array.length); for (let q = 0; q < k; q++) for (let i = q, o = at + q; i < bits.length; i += k, o += stride) all[o] = bits[i]; at += k; }
  let size = 1; while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), first = new Uint32Array(n), index = new Uint32Array(n); let unique = 0;
  for (let i = 0, o = 0; i < n; i++, o += stride) {
    let h = 0; for (let q = 0; q < HASHED; q++) h = Math.imul(h ^ all[o + q], PRIME) ^ (h >>> 13); h ^= h >>> 16;
    let slot = h & (size - 1), found = -1;
    while ((found = table[slot]) >= 0) { const p = first[found] * stride; let q = 0; while (q < stride && all[p + q] === all[o + q]) q++; if (q === stride) break; slot = (slot + 1) & (size - 1); }
    if (found < 0) { found = table[slot] = unique; first[unique++] = i; }
    index[i] = found;
  }
  for (const [name, a] of Object.entries(geometry.attributes)) {
    const k = a.itemSize, out = new a.array.constructor(unique * k); for (let i = 0; i < unique; i++) for (let q = 0; q < k; q++) out[i * k + q] = a.array[first[i] * k + q];
    geometry.setAttribute(name, new THREE.BufferAttribute(out, k, a.normalized));
  }
  geometry.setIndex(new THREE.BufferAttribute(unique < 65536 ? new Uint16Array(index) : index, 1));
  return geometry;
}
