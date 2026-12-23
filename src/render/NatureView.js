import * as THREE from 'three';
import { GROUND, WATER_LEVEL } from '../core/MapGenerator.js';
import { Rng } from '../core/math.js';
import { FOG_GLSL, NOISE_GLSL, bindShared } from './materials.js';
import { oreModel, rockModel, treeModels, tuftModel, ventModel } from './models/nature.js';

/** Material for plants and rocks: vertex colours, optional wind, fog of war. */
function natureMaterial({ sway = 0, metal = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: sway > 1 ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    bindShared(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uTime; attribute vec4 aFx; varying vec3 vW; varying float vM;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vM=aFx.y; vec3 io=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        float sw=${sway.toFixed(2)}*max(0.,position.y)*max(0.,position.y); transformed.x+=sin(uTime*1.7+io.x*.6+io.z*.35)*sw*.028; transformed.z+=cos(uTime*1.3+io.z*.7)*sw*.02;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vW=(instanceMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vW; varying float vM; ${NOISE_GLSL}${FOG_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=.8+.4*vnoise(vW.xz*3.+vW.y*4.);')
      .replace('#include <metalnessmap_fragment>', metal ? '#include <metalnessmap_fragment>\n metalnessFactor=vM; roughnessFactor=mix(.92,.28,vM);' : '#include <metalnessmap_fragment>')
      .replace('#include <normal_fragment_begin>', sway > 1 ? '#include <normal_fragment_begin>\n normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);' : '#include <normal_fragment_begin>') // grass is lit like the ground it grows on
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=fogOfWar(gl_FragColor.rgb,vW);');
  };
  m.customProgramCacheKey = () => `nature${sway}${metal}`;
  return m;
}

/** Instanced forests, ore, seeps, boulders and grass. Reacts when a node is used up. */
export class NatureView {
  constructor(world, biomeName, biome) {
    this.world = world; this.group = new THREE.Group(); this.where = new Map(); this.falling = [];
    this.o = new THREE.Object3D();
    const rng = new Rng(world.map.seed + 5), by = { tree: [], ore: [], vent: [] };
    for (const n of world.nodes) by[n.type].push(n);
    const treeMat = natureMaterial({ sway: 1 }), rockMat = natureMaterial({ metal: true }), models = treeModels(biomeName);
    const sorted = models.map(() => []);
    for (const n of by.tree) sorted[(rng.next() ** 1.4 * models.length) | 0].push(n);
    models.forEach((g, i) => this.scatter(g, treeMat, sorted[i], () => ({ s: rng.range(0.92, 1.38), j: 0.24, lean: 0.07 }), rng));
    this.scatter(oreModel(biomeName), rockMat, by.ore, () => ({ s: rng.range(1.05, 1.4), j: 0.1, lean: 0.1 }), rng);
    this.scatter(ventModel(), rockMat, by.vent, () => ({ s: 1, j: 0, lean: 0 }), rng);
    this.boulders(world.map, biome, rockMat, rng);
    this.grass(world.map, biome, rng);
    for (const v of by.vent) this.flatten(v.cx, v.cz, v.size);
    world.events.on('depleted', ({ node }) => this.onDepleted(node));
  }

  scatter(geo, mat, nodes, look, rng) {
    if (!nodes.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, nodes.length);
    nodes.forEach((n, i) => {
      const { s, j, lean } = look(), x = n.x + rng.range(-j, j), z = n.z + rng.range(-j, j);
      const t = { mesh, i, x, y: this.world.map.heightAt(x, z) - 0.03, z, s, ry: rng.range(0, 6.28), rx: rng.range(-lean, lean), rz: rng.range(-lean, lean) };
      this.where.set(n.id, t); this.place(t);
    });
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
  }
  place(t, fall = 0, sink = 0, shrink = 1) {
    const o = this.o; o.position.set(t.x, t.y - sink, t.z); o.rotation.set(t.rx + fall, t.ry, t.rz, 'YXZ'); o.scale.setScalar(t.s * shrink); o.updateMatrix();
    t.mesh.setMatrixAt(t.i, o.matrix); t.mesh.instanceMatrix.needsUpdate = true;
  }

  boulders(map, biome, mat, rng) {
    const spots = [];
    for (let i = 0; i < 900 && spots.length < 200; i++) { const x = rng.range(1, map.size - 1), z = rng.range(1, map.size - 1); if (map.cell(x | 0, z | 0) === 2 || (map.heightAt(x, z) < WATER_LEVEL + 0.15 && map.heightAt(x, z) > WATER_LEVEL - 0.7)) spots.push([x, z]); }
    if (!spots.length) return;
    const mesh = new THREE.InstancedMesh(rockModel(), mat, spots.length), c = new THREE.Color(), o = this.o;
    spots.forEach(([x, z], i) => { o.position.set(x, map.heightAt(x, z) - 0.05, z); o.rotation.set(rng.range(-0.3, 0.3), rng.range(0, 6), rng.range(-0.3, 0.3)); o.scale.setScalar(rng.range(0.25, 0.95)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(biome.rockA).lerp(new THREE.Color(biome.rockB), rng.next())); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
  }

  grass(map, biome, rng) {
    const mesh = new THREE.InstancedMesh(tuftModel(biome.tuftTip, biome.tuftRoot), natureMaterial({ sway: 9 }), biome.tufts), o = this.o;
    let n = 0;
    for (let i = 0; i < biome.tufts * 3 && n < biome.tufts; i++) {
      const cx = rng.range(1, map.size - 1), cz = rng.range(1, map.size - 1), k = 2 + ((rng.next() * 9) | 0);
      for (let q = 0; q < k && n < biome.tufts; q++) {
        const x = cx + rng.range(-0.6, 0.6), z = cz + rng.range(-0.6, 0.6);
        if (map.cell(x | 0, z | 0) !== GROUND || map.heightAt(x, z) < WATER_LEVEL + 0.3) continue;
        o.position.set(x, map.heightAt(x, z) - 0.02, z); o.rotation.set(0, rng.range(0, 6), 0); o.scale.setScalar(rng.range(0.55, 1.15)); o.updateMatrix(); mesh.setMatrixAt(n++, o.matrix);
      }
    }
    mesh.count = n; mesh.receiveShadow = true; mesh.frustumCulled = false; this.tufts = mesh; this.group.add(mesh);
  }

  onDepleted(node) { const t = this.where.get(node.id); if (t) { this.falling.push({ t, age: 0, tree: node.type === 'tree' }); this.where.delete(node.id); } }

  /** Grass is flattened permanently wherever something is built. */
  flatten(cx, cz, size) {
    const m = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0), e = m.elements; let hit = false;
    for (let i = 0; i < this.tufts.count; i++) { this.tufts.getMatrixAt(i, m); if (e[12] > cx - 0.2 && e[12] < cx + size + 0.2 && e[14] > cz - 0.2 && e[14] < cz + size + 0.2) { this.tufts.setMatrixAt(i, zero); hit = true; } }
    if (hit) this.tufts.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    for (const f of this.falling) {
      f.age += dt;
      if (f.tree) { const k = Math.min(1, f.age / 0.75); this.place(f.t, k * k * 1.5, Math.max(0, f.age - 1.2) * 0.5, f.age > 2 ? 0 : 1); } else this.place(f.t, 0, 0, Math.max(0, 1 - f.age * 3));
    }
    this.falling = this.falling.filter((f) => f.age < 2.1);
  }
  dispose() { this.group.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.material.dispose(); o.dispose(); } }); }
}
