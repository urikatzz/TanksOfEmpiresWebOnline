import * as THREE from 'three';
import { GROUND, WATER_LEVEL } from '../core/MapGenerator.js';
import { Rng } from '../core/math.js';
import { CLOUD_GLSL, CLOUD_LIGHTS, FOG_GLSL, NOISE_GLSL, RAIN_GLSL, SKIP_UNSEEN, bindShared } from './materials.js';
import { leafTexture, treeModels } from './models/foliage.js';
import { oreModel, rockModel, tuftModel, ventModel } from './models/nature.js';
import { groundTextures } from './TextureLibrary.js';

/**
 * Material for plants and rocks: vertex colours, optional wind, fog of war. `leaves` cuts cards out
 * of the leaf picture, `stone` lays the biome's own rock texture (a set from groundTextures) over the model.
 */
export function natureMaterial({ sway = 0, stone = null, leaves = false, snow = 0 } = {}) {
  const grass = sway > 1, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: grass || leaves ? THREE.DoubleSide : THREE.FrontSide, ...(leaves ? { map: leafTexture(), alphaTest: 0.42 } : {}) });
  m.onBeforeCompile = (s) => {
    bindShared(s, stone ? { uGround: { value: stone.color.texture }, uShape: { value: stone.shape.texture }, uGroundOn: { get value() { return stone.color.ready.value * stone.shape.ready.value; } } } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n uniform float uTime, uStorm; attribute vec4 aFx; varying vec3 vW; varying vec3 vWN; varying float vM;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vM=aFx.y; vec3 io=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vWN=mat3(instanceMatrix)*normal;
        float sw=${sway.toFixed(2)}*max(0.,position.y)*max(0.,position.y)*(1.+1.6*uStorm); transformed.x+=sin(uTime*1.7+io.x*.6+io.z*.35)*sw*.028; transformed.z+=cos(uTime*1.3+io.z*.7)*sw*.02;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vW=(instanceMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vWN; varying float vM; ${stone ? 'uniform highp sampler2DArray uGround, uShape; uniform float uGroundOn; vec3 bump_=vec3(0.);' : ''} ${NOISE_GLSL}${FOG_GLSL}${CLOUD_GLSL}${RAIN_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb*=${leaves ? '1.7+.8*vnoise(vW.xz*.9)' : '.8+.4*vnoise(vW.xz*3.+vW.y*4.)'};
        ${stone ? `if(uGroundOn>.5&&vM<.5){
          vec3 n=normalize(vWN), a=pow(abs(n),vec3(4.)), q=vW*.42; a/=a.x+a.y+a.z; float sx=n.x<0.?-1.:1., sz=n.z<0.?-1.:1.; vec2 ux=vec2(-sx*q.z,-q.y), uz=vec2(sz*q.x,-q.y);
          vec3 c=a.x*texture(uGround,vec3(ux,3.)).rgb+a.y*texture(uGround,vec3(q.xz,3.)).rgb+a.z*texture(uGround,vec3(uz,3.)).rgb, hx=texture(uShape,vec3(ux,3.)).rgb, hy=texture(uShape,vec3(q.xz,3.)).rgb, hz=texture(uShape,vec3(uz,3.)).rgb; vec2 bx=hx.rg*2.-1., by=hy.rg*2.-1., bz=hz.rg*2.-1.;
          bump_=a.x*vec3(0.,bx.y,-sx*bx.x)+a.y*vec3(by.x,0.,-by.y)+a.z*vec3(sz*bz.x,bz.y,0.); float h=dot(a,vec3(hx.b,hy.b,hz.b));
          float own=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb=c*mix(1.,own*4.,.35)*(.55+.6*h); }` : ''}
        ${snow ? `diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.79,.85),${snow.toFixed(2)}*smoothstep(.45,.85,normalize(vWN).y+(vnoise(vW.xz*5.+vW.y*3.)-.5)*.5)*(1.-vM));` : ''}
        if(uCover>.01) diffuseColor.rgb=mix(diffuseColor.rgb,uSnowTint,uCover*${grass ? '.6' : 'smoothstep(.15,.8,normalize(vWN).y+(vnoise(vW.xz*5.+vW.y*3.)-.5)*.6)*.85'}*(1.-vM));`)
      .replace('#include <roughnessmap_fragment>', `${SKIP_UNSEEN}#include <roughnessmap_fragment>\n diffuseColor.rgb*=1.-.25*uWet;`)
      .replace('#include <metalnessmap_fragment>', stone ? '#include <metalnessmap_fragment>\n metalnessFactor=vM; roughnessFactor=mix(.9-.4*uWet,.3,vM);' : '#include <metalnessmap_fragment>')
      // Grass is lit like the ground it grows on, leaves like the round crown they belong to, whichever side is seen.
      .replace('#include <normal_fragment_begin>', grass ? '#include <normal_fragment_begin>\n normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);' : leaves ? '#include <normal_fragment_begin>\n normal=normalize(vNormal);' : '#include <normal_fragment_begin>')
      .replace('#include <normal_fragment_maps>', stone ? '#include <normal_fragment_maps>\n normal=normalize(normal+mat3(viewMatrix)*bump_*1.3);' : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_begin>', CLOUD_LIGHTS)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=fogOfWar(gl_FragColor.rgb,vW);');
  };
  m.customProgramCacheKey = () => `nature${sway}${!!stone}${leaves}${snow}`;
  return m;
}

/** Side of the squares that plants and rocks are grouped by. Squares outside the picture are not drawn. */
const PLOT = 44;
/** What is left of a mined-out deposit, as a share of its full size, and how often deposits are resized. */
const STUMP = 0.32, RESIZE_EVERY = 0.25;
/** How far a felled tree may reach out of its square. */
const FALL_ROOM = 2.5;
/** Where a bird can sit, as a share of a tree's height: the highest leaves are thin. */
const PERCH = 0.98;

/** Instanced forests, ore, seeps, boulders and grass. Reacts when a node is used up or grows back. */
export class NatureView {
  constructor(world, biomeName, biome) {
    this.world = world; this.group = new THREE.Group(); this.where = new Map(); this.falling = [];
    this.o = new THREE.Object3D();
    const rng = new Rng(world.map.seed + 5), by = { tree: [], ore: [], vent: [] };
    for (const n of world.nodes) by[n.type].push(n);
    const treeMat = natureMaterial({ sway: 1, leaves: true }), rockMat = natureMaterial({ stone: groundTextures(biome.ground), snow: biome.ice ? 0.85 : 0 }), models = treeModels(biomeName);
    const sorted = models.map(() => []);
    for (const n of by.tree) sorted[(rng.next() ** 1.4 * models.length) | 0].push(n);
    models.forEach((g, i) => this.scatter(g, treeMat, sorted[i], () => ({ s: rng.range(0.92, 1.38), j: 0.24, lean: 0.07 }), rng));
    this.scatter(oreModel(biomeName), rockMat, by.ore, () => ({ s: rng.range(1.05, 1.4), j: 0.1, lean: 0.1 }), rng);
    this.scatter(ventModel(), natureMaterial({ stone: groundTextures(biome.ground) }), by.vent, () => ({ s: 1, j: 0, lean: 0 }), rng);
    this.ore = by.ore.map((n) => ({ n, t: this.where.get(n.id), size: 1 })); this.resizeIn = 0;
    this.boulders(world.map, biome, rockMat, rng);
    this.grass(world.map, biome, rng);
    for (const v of by.vent) this.flatten(v.cx, v.cz, v.size);
    world.events.on('depleted', ({ node }) => this.onDepleted(node));
  }

  scatter(geo, mat, nodes, look, rng) {
    if (!nodes.length) return;
    const spots = nodes.map((n) => {
      const { s, j, lean } = look(), x = n.x + rng.range(-j, j), z = n.z + rng.range(-j, j);
      return { n, x, y: this.world.map.heightAt(x, z) - 0.03, z, s, ry: rng.range(0, 6.28), rx: rng.range(-lean, lean), rz: rng.range(-lean, lean) };
    });
    this.plots(geo, mat, spots, (mesh, i, t) => { t.mesh = mesh; t.i = i; this.where.set(t.n.id, t); this.place(t); });
  }
  /** One InstancedMesh for every square of the map that has any of `spots` in it; `put(mesh, i, spot)` places each. */
  plots(geo, mat, spots, put, shadows = true) {
    const squares = new Map(); for (const s of spots) { const k = `${(s.x / PLOT) | 0},${(s.z / PLOT) | 0}`; if (!squares.has(k)) squares.set(k, []); squares.get(k).push(s); }
    return [...squares.values()].map((list) => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((s, i) => put(mesh, i, s));
      mesh.computeBoundingSphere(); mesh.boundingSphere.radius += FALL_ROOM; mesh.castShadow = shadows; mesh.receiveShadow = true; this.group.add(mesh); return mesh;
    });
  }
  place(t, fall = 0, sink = 0, shrink = 1) {
    const o = this.o; o.position.set(t.x, t.y - sink, t.z); o.rotation.set(t.rx + fall, t.ry, t.rz, 'YXZ'); o.scale.setScalar(t.s * shrink); o.updateMatrix();
    t.mesh.setMatrixAt(t.i, o.matrix); t.mesh.instanceMatrix.needsUpdate = true;
  }

  boulders(map, biome, mat, rng) {
    const spots = [];
    for (let i = 0; i < 900 && spots.length < 200; i++) { const x = rng.range(1, map.size - 1), z = rng.range(1, map.size - 1); if (map.cell(x | 0, z | 0) === 2 || (map.heightAt(x, z) < WATER_LEVEL + 0.15 && map.heightAt(x, z) > WATER_LEVEL - 0.7)) spots.push({ x, z }); }
    if (!spots.length) return;
    const o = this.o;
    for (const s of spots) { o.position.set(s.x, map.heightAt(s.x, s.z) - 0.05, s.z); o.rotation.set(rng.range(-0.3, 0.3), rng.range(0, 6), rng.range(-0.3, 0.3)); o.scale.setScalar(rng.range(0.25, 0.95)); o.updateMatrix(); s.matrix = o.matrix.clone(); s.color = new THREE.Color(biome.rockA).lerp(new THREE.Color(biome.rockB), rng.next()); }
    this.plots(rockModel(), mat, spots, (mesh, i, s) => { mesh.setMatrixAt(i, s.matrix); mesh.setColorAt(i, s.color); });
  }

  grass(map, biome, rng) {
    const o = this.o, spots = []; let n = 0;
    for (let i = 0; i < biome.tufts * 3 && n < biome.tufts; i++) {
      const cx = rng.range(1, map.size - 1), cz = rng.range(1, map.size - 1), k = 2 + ((rng.next() * 9) | 0);
      for (let q = 0; q < k && n < biome.tufts; q++) {
        const x = cx + rng.range(-0.6, 0.6), z = cz + rng.range(-0.6, 0.6);
        if (map.cell(x | 0, z | 0) !== GROUND || map.city?.covered(x | 0, z | 0) || map.heightAt(x, z) < WATER_LEVEL + 0.3 || map.heightAt(x, z) > (map.def.snowline ?? Infinity) - 1) continue;
        o.position.set(x, map.heightAt(x, z) - 0.02, z); o.rotation.set(0, rng.range(0, 6), 0); o.scale.setScalar(rng.range(0.55, 1.15)); o.updateMatrix(); spots.push({ x, z, matrix: o.matrix.clone() }); n++;
      }
    }
    this.tufts = this.plots(tuftModel(biome.tuftTip, biome.tuftRoot), natureMaterial({ sway: 9 }), spots, (mesh, i, s) => mesh.setMatrixAt(i, s.matrix), false);
  }

  /** The top of every tree, for birds to sit on. */
  treetops() {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), tops = [];
    for (const { n, mesh, i } of this.where.values()) { if (n.type !== 'tree') continue; mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox(); mesh.getMatrixAt(i, m); p.set(0, mesh.geometry.boundingBox.max.y * PERCH, 0).applyMatrix4(m); tops.push({ node: n, x: p.x, y: p.y, z: p.z }); }
    return tops;
  }

  onDepleted(node) { const t = this.where.get(node.id); if (t) { this.falling.push({ t, age: 0, tree: node.type === 'tree' }); this.where.delete(node.id); } }

  /** Grass is flattened permanently wherever something is built. */
  flatten(cx, cz, size) {
    const m = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0), e = m.elements, half = size / 2;
    for (const mesh of this.tufts) {
      const { center, radius } = mesh.boundingSphere; if (Math.hypot(center.x - cx - half, center.z - cz - half) > radius + size) continue; let hit = false;
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); if (e[12] > cx - 0.2 && e[12] < cx + size + 0.2 && e[14] > cz - 0.2 && e[14] < cz + size + 0.2) { mesh.setMatrixAt(i, zero); hit = true; } }
      if (hit) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Deposits shrink while they are mined and swell again as they grow back. */
  resize() {
    for (const o of this.ore) {
      const size = STUMP + (1 - STUMP) * Math.sqrt(o.n.amount / o.n.full); if (Math.abs(size - o.size) < 0.012) continue;
      o.size = size; this.place(o.t, 0, 0, size);
    }
  }

  update(dt) {
    if ((this.resizeIn -= dt) <= 0) { this.resizeIn = RESIZE_EVERY; this.resize(); }
    for (const f of this.falling) {
      f.age += dt;
      if (f.tree) { const k = Math.min(1, f.age / 0.75); this.place(f.t, k * k * 1.5, Math.max(0, f.age - 1.2) * 0.5, f.age > 2 ? 0 : 1); } else this.place(f.t, 0, 0, Math.max(0, 1 - f.age * 3));
    }
    this.falling = this.falling.filter((f) => f.age < 2.1);
  }
  dispose() { this.group.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.material.dispose(); o.dispose(); } }); }
}
