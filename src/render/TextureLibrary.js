import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const at = (path) => new URL(`../../assets/${path}`, import.meta.url).href;

/** Pixels of one picture, exactly as stored: colours and normals must not be adjusted for the screen on the way. */
async function pixels(url, size) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${res.status} for ${url}`);
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true }); g.drawImage(bitmap, 0, 0, size, size); bitmap.close();
  return g.getImageData(0, 0, size, size).data;
}

/**
 * Several pictures of one size behind a single sampler. It can be used at once: until the files
 * arrive it is one flat texel, and `ready` is 0 so shaders keep their painted look. If a file
 * cannot be loaded, it simply stays that way.
 */
class TextureStack {
  constructor(files, size, { srgb = false, anisotropy = 4 } = {}) {
    this.ready = { value: 0 }; const n = files.length;
    const t = this.texture = new THREE.DataArrayTexture(new Uint8Array(n * 4).fill(128), 1, 1, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
    this.loaded = Promise.all(files.map((f) => pixels(at(f), size))).then((all) => {
      const data = new Uint8Array(size * size * 4 * n); all.forEach((d, i) => data.set(d, i * size * size * 4));
      t.dispose(); // its storage on the graphics card has a fixed size
      t.image = { data, width: size, height: size, depth: n }; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy; t.needsUpdate = true;
      this.ready.value = 1;
    }).catch((e) => console.warn('Playing without some textures:', e.message));
  }
}

/** Layers of the shared surface stack. The order is the order of the files below. */
export const SURFACE = { paint: 0, concrete: 1, planks: 2, corrugated: 3, rough: 4, rust: 5, brick: 6, tiles: 7 };

const grounds = new Map(), skies = new Map(); let surfaces = null;

/** Looks of vehicles and buildings: red and green = normal, blue = brightness. */
export const surfaceTextures = () => (surfaces ??= new TextureStack(Object.keys(SURFACE).map((n) => `surface/${n}.jpg`), 512));

/** Ground of one biome: `color`, and `shape` with red and green = normal, blue = height. `names` are main, second, dirt, rock and shore. */
export function groundTextures(names) {
  const key = names.join();
  if (!grounds.has(key)) {
    for (const old of grounds.values()) { old.color.texture.dispose(); old.shape.texture.dispose(); } grounds.clear(); // one battle at a time, and these are the largest things in memory
    grounds.set(key, { color: new TextureStack(names.map((n) => `ground/${n}.webp`), 1024, { srgb: true }), shape: new TextureStack(names.map((n) => `ground/${n}_n.webp`), 1024) });
  }
  return grounds.get(key);
}

/** A photographed sky as a panorama with its sun in the middle column, or null if it cannot be loaded. */
export function skyTexture(name) {
  if (!skies.has(name)) skies.set(name, new HDRLoader().loadAsync(at(`sky/${name}.hdr`)).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }).catch((e) => { console.warn('Playing with the painted sky:', e.message ?? e); return null; }));
  return skies.get(name);
}
