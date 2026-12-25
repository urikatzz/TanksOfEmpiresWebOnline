import * as THREE from 'three';
import { CLOUD_SPAN, FOG_GLSL, NOISE_GLSL, bindShared, cloudTexture } from './materials.js';

const MAX_P = 2600, MAX_B = 420;

/**
 * Camera-facing particles. One instance of this per blend mode. Fog of war is looked up once per
 * particle, in the vertex shader; what it hides is folded away before it costs any pixels.
 */
class ParticlePool {
  constructor(additive, clouds) {
    this.list = []; this.additive = additive;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4); this.r = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 2), 2);
    for (const x of [this.a, this.c, this.r]) x.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iC', this.c); g.setAttribute('iR', this.r);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uClouds: { value: clouds } },
      vertexShader: 'attribute vec4 iA; attribute vec4 iC; attribute vec2 iR; uniform sampler2D uFog; uniform float uFogOn; uniform float uMap; varying vec2 vP; varying vec4 vC; varying float vS; void main(){ vP=position.xy; vC=iC; vS=iR.y; vC.a*=smoothstep(.55,.95,mix(1.,texture2D(uFog,iA.xz/uMap).r,uFogOn)); if(vC.a<.004){ gl_Position=vec4(2.,2.,2.,1.); return; } float s=sin(iR.x),c=cos(iR.x); vec2 q=mat2(c,s,-s,c)*position.xy*iA.w; vec4 mv=viewMatrix*vec4(iA.xyz,1.); mv.xy+=q; mv.z+=iA.w*.4; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `uniform sampler2D uClouds; varying vec2 vP; varying vec4 vC; varying float vS;
        void main(){ float r=length(vP); if(r>1.) discard; float a;
          if(vS<0.) a=step(max(abs(vP.x),abs(vP.y)),.62);
          else if(vS>50.) a=smoothstep(1.,.86,r)*smoothstep(.55,.9,r);
          else { float n=texture2D(uClouds,(vP*1.6+vS*7.)/${CLOUD_SPAN.toFixed(1)}).r; a=smoothstep(1.,.1,r+(n-.5)*.9); }
          vec3 c=vC.rgb; ${additive ? '' : 'if(vS>=0.) c*=.72+.5*smoothstep(-.8,.8,vP.y-vP.x*.4);'}
          a*=vC.a; if(a<.004) discard;
          gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    bindShared(m);
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 7 : 6;
  }
  add(p) { if (this.list.length < MAX_P) this.list.push(p); }
  update(dt) {
    let n = 0; const A = this.a.array, C = this.c.array, R = this.r.array, L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) continue;
      if (p.t >= 0) {
        p.vy += (p.g ?? 0) * dt; const drag = Math.exp(-(p.drag ?? 0) * dt); p.vx *= drag; p.vy *= drag; p.vz *= drag;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
        p.rot += (p.spin ?? 0) * dt;
        const k = p.t / p.life, j = n * 4, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) ** 2), fade = p.fadeIn ? Math.min(1, k / p.fadeIn) : 1;
        A[j] = p.x; A[j + 1] = p.y; A[j + 2] = p.z; A[j + 3] = s;
        const e = p.c1 ? k : 0; C[j] = p.c0[0] + (e ? (p.c1[0] - p.c0[0]) * e : 0); C[j + 1] = p.c0[1] + (e ? (p.c1[1] - p.c0[1]) * e : 0); C[j + 2] = p.c0[2] + (e ? (p.c1[2] - p.c0[2]) * e : 0); C[j + 3] = p.a * (1 - k) ** (p.fade ?? 1) * fade;
        R[n * 2] = p.rot; R[n * 2 + 1] = p.shape ?? p.seed;
      } else { L[i] = p; }
      L[i] = p; p.keep = true; if (p.t >= 0) n++;
    }
    let w = 0; for (let i = 0; i < L.length; i++) if (L[i].t < L[i].life) L[w++] = L[i]; L.length = w;
    const g = this.mesh.geometry; g.instanceCount = n;
    for (const [x, k] of [[this.a, 4], [this.c, 4], [this.r, 2]]) { x.clearUpdateRanges(); x.addUpdateRange(0, n * k); x.needsUpdate = true; }
    this.mesh.visible = n > 0;
  }
}

/** Glowing streaks between two points: tracers, sparks and lightning. */
class BeamPool {
  constructor() {
    this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(MAX_B * 3), 3); this.q = new THREE.InstancedBufferAttribute(new Float32Array(MAX_B * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX_B * 4), 4);
    g.setAttribute('iP', this.p); g.setAttribute('iQ', this.q); g.setAttribute('iC', this.c);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: {},
      vertexShader: 'attribute vec3 iP; attribute vec4 iQ; attribute vec4 iC; varying vec4 vC; varying vec2 vP; varying vec3 vW; void main(){ vC=iC; vP=position.xy; vec3 w=mix(iP,iQ.xyz,position.x); vW=w; vec4 a=viewMatrix*vec4(iP,1.),b=viewMatrix*vec4(iQ.xyz,1.); vec2 d=normalize(b.xy-a.xy+1e-5); vec4 mv=mix(a,b,position.x); mv.xy+=vec2(-d.y,d.x)*position.y*iQ.w; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `varying vec4 vC; varying vec2 vP; varying vec3 vW; ${NOISE_GLSL}${FOG_GLSL} void main(){ float e=1.-abs(vP.y); float a=vC.a*(e*e+.6*smoothstep(.55,.95,e)); float f=mix(1.,texture2D(uFog,vW.xz/uMap).r,uFogOn); gl_FragColor=vec4(vC.rgb,a*smoothstep(.55,.95,f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    bindShared(m);
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.n = 0;
  }
  /** Draw for this frame only. */
  draw(ax, ay, az, bx, by, bz, w, c, a) { if (this.n >= MAX_B) return; this.p.setXYZ(this.n, ax, ay, az); this.q.setXYZW(this.n, bx, by, bz, w); this.c.setXYZW(this.n, c[0], c[1], c[2], a); this.n++; }
  hold(seg) { this.list.push(seg); }
  flush(dt) {
    for (const s of this.list) { s.t += dt; if (s.t < s.life) this.draw(...s.a, ...s.b, s.w * (1 - s.t / s.life * 0.6), s.c, (1 - s.t / s.life) * (0.7 + Math.random() * 0.5)); }
    this.list = this.list.filter((s) => s.t < s.life);
    this.mesh.geometry.instanceCount = this.n; this.p.needsUpdate = this.q.needsUpdate = this.c.needsUpdate = true; this.mesh.visible = this.n > 0; this.n = 0;
  }
}

const R = (a, b) => a + Math.random() * (b - a);
const HOT = [4.2, 2.5, 0.9], FIRE = [2.5, 0.92, 0.2], EMBER = [1.2, 0.18, 0.03], SMOKE = [0.05, 0.047, 0.045], ARC = [1.6, 3.6, 6.5];

/** Vocabulary of battlefield effects, built on the pools above. */
export class Effects {
  constructor(map, marks, tone = [0.42, 0.33, 0.22]) {
    this.map = map; this.marks = marks; this.dustTone = tone;
    this.clouds = cloudTexture(); this.fire = new ParticlePool(true, this.clouds); this.smoke = new ParticlePool(false, this.clouds); this.beams = new BeamPool();
    this.group = new THREE.Group(); this.group.add(this.smoke.mesh, this.fire.mesh, this.beams.mesh);
    this.density = 1;
    /** Set by BattleView. Puffs nobody can see would only crowd out the visible ones. */
    this.inView = () => true;
  }
  puff(pool, x, y, z, o) { if (this.inView(x, y, z)) pool.add({ t: -(o.delay ?? 0), life: o.life, x, y, z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, s0: o.s0, s1: o.s1, c0: o.c0, c1: o.c1, a: o.a ?? 1, rot: Math.random() * 6.28, spin: o.spin ?? R(-0.8, 0.8), g: o.g, drag: o.drag, fade: o.fade, fadeIn: o.fadeIn, floor: o.floor, shape: o.shape, seed: Math.random() * 40 }); }
  n(k) { return Math.max(1, Math.round(k * this.density)); }

  muzzle(x, y, z, h, power = 1) {
    const dx = Math.sin(h), dz = Math.cos(h);
    this.puff(this.fire, x, y, z, { life: 0.09, s0: 0.32 * power, s1: 0.5 * power, c0: HOT, a: 1 });
    for (let i = 0; i < this.n(4); i++) this.puff(this.fire, x + dx * i * 0.12 * power, y, z + dz * i * 0.12 * power, { life: 0.12, s0: 0.2 * power, s1: 0.08, c0: FIRE, vx: dx * 3, vz: dz * 3 });
    for (let i = 0; i < this.n(4); i++) this.puff(this.smoke, x, y, z, { life: R(0.5, 1), s0: 0.12 * power, s1: 0.55 * power, c0: [0.42, 0.4, 0.38], a: 0.4, vx: dx * R(1, 3.4) + R(-0.4, 0.4), vy: R(0.1, 0.6), vz: dz * R(1, 3.4) + R(-0.4, 0.4), drag: 3 });
  }
  dust(x, z, size = 0.3, a = 0.26) { this.puff(this.smoke, x + R(-0.1, 0.1), this.map.heightAt(x, z) + 0.08, z + R(-0.1, 0.1), { life: R(0.6, 1.2), s0: size * 0.5, s1: size * 2, c0: this.dustTone, a, vx: R(-0.2, 0.2), vy: R(0.15, 0.4), vz: R(-0.2, 0.2), drag: 1.2, fadeIn: 0.15 }); }
  exhaust(x, y, z, k = 1) { this.puff(this.smoke, x, y, z, { life: R(0.7, 1.3), s0: 0.06 * k, s1: 0.32 * k, c0: [0.1, 0.1, 0.1], a: 0.26, vx: R(-0.1, 0.25), vy: R(0.5, 0.9), vz: R(-0.1, 0.1), drag: 0.6 }); }
  chimney(x, y, z, k = 1) { this.puff(this.smoke, x, y, z, { life: R(2.6, 4), s0: 0.16 * k, s1: 0.95 * k, c0: [0.3, 0.29, 0.28], c1: [0.5, 0.5, 0.5], a: 0.32, vx: R(0.15, 0.4), vy: R(0.55, 0.85), vz: R(-0.2, 0), drag: 0.1, fadeIn: 0.1 }); }
  flameTongue(x, y, z, k = 1) { this.puff(this.fire, x + R(-0.06, 0.06) * k, y, z + R(-0.06, 0.06) * k, { life: R(0.3, 0.6), s0: 0.16 * k, s1: 0.04, c0: FIRE, c1: EMBER, a: 0.9, vy: R(0.7, 1.4) * k }); }
  /** A blue jet out of a bike's exhaust. */
  nitro(x, y, z, h) { const v = R(1.5, 3); this.puff(this.fire, x, y, z, { life: R(0.14, 0.26), s0: 0.16, s1: 0.03, c0: [0.8, 2.2, 5], c1: [1.8, 0.5, 0.2], a: 0.95, vx: -Math.sin(h) * v, vy: R(0, 0.3), vz: -Math.cos(h) * v }); }
  burning(x, y, z, k = 1) { this.flameTongue(x, y, z, k); if (Math.random() < 0.5) this.puff(this.smoke, x, y + 0.3 * k, z, { life: R(1.2, 2.4), s0: 0.2 * k, s1: 0.95 * k, c0: SMOKE, a: 0.5, vx: R(0.1, 0.4), vy: R(0.8, 1.4), vz: R(-0.15, 0.1), fadeIn: 0.12 }); }

  sparks(x, y, z, n, c = HOT, speed = 5) { for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.28, s = R(0.3, 1) * speed; this.puff(this.fire, x, y, z, { life: R(0.2, 0.5), s0: R(0.03, 0.07), s1: 0.01, c0: c, vx: Math.cos(a) * s, vy: R(0.5, 1) * speed * 0.7, vz: Math.sin(a) * s, g: -12 }); } }
  chunks(x, y, z, n, c = [0.05, 0.048, 0.045], speed = 5) { const floor = this.map.heightAt(x, z) + 0.04; for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.28, s = R(0.2, 1) * speed; this.puff(this.smoke, x, y, z, { life: R(0.8, 1.7), s0: R(0.05, 0.14), s1: 0.04, c0: c, vx: Math.cos(a) * s, vy: R(0.5, 1.2) * speed, vz: Math.sin(a) * s, g: -14, floor, shape: -1, spin: R(-14, 14), fade: 0.25 }); } }

  impact(x, y, z, big = false) {
    this.puff(this.fire, x, y, z, { life: 0.12, s0: big ? 0.9 : 0.36, s1: big ? 1.4 : 0.6, c0: HOT });
    this.sparks(x, y, z, big ? 14 : 6);
    for (let i = 0; i < this.n(big ? 8 : 2); i++) this.puff(this.smoke, x + R(-0.2, 0.2), y, z + R(-0.2, 0.2), { life: R(0.5, 1.2), s0: big ? 0.35 : 0.14, s1: big ? 1.2 : 0.42, c0: [0.2, 0.18, 0.16], a: 0.45, vy: R(0.4, 1.4), vx: R(-0.8, 0.8), vz: R(-0.8, 0.8), drag: 2 });
  }
  explosion(x, z, k = 1, lift = 0.4) {
    const y = this.map.heightAt(x, z) + lift * k;
    this.puff(this.fire, x, y, z, { life: 0.16, s0: 1.3 * k, s1: 2.3 * k, c0: [4.5, 3, 1.3], a: 0.8 });
    this.puff(this.fire, x, this.map.heightAt(x, z) + 0.2, z, { life: 0.22, s0: 0.5 * k, s1: 2.6 * k, c0: [0.8, 0.62, 0.42], a: 0.16, shape: 99, spin: 0 });
    for (let i = 0; i < this.n(12); i++) { const a = Math.random() * 6.28, s = R(0.3, 2.2) * k; this.puff(this.fire, x + Math.cos(a) * 0.2 * k, y + R(0, 0.3) * k, z + Math.sin(a) * 0.2 * k, { delay: R(0, 0.08), life: R(0.3, 0.7), s0: 0.45 * k, s1: 0.85 * k, c0: FIRE, c1: EMBER, a: 0.95, vx: Math.cos(a) * s, vy: R(0.8, 3) * k, vz: Math.sin(a) * s, drag: 2.6, fade: 1.6 }); }
    for (let i = 0; i < this.n(12); i++) { const a = Math.random() * 6.28, s = R(0.2, 1.7) * k; this.puff(this.smoke, x, y + 0.2 * k, z, { delay: R(0.05, 0.3), life: R(1.2, 2.8), s0: 0.4 * k, s1: 1.5 * k, c0: SMOKE, c1: [0.2, 0.19, 0.18], a: 0.62, vx: Math.cos(a) * s + 0.2, vy: R(0.8, 2.3) * k, vz: Math.sin(a) * s, drag: 1.3, fadeIn: 0.12 }); }
    this.sparks(x, y, z, 16 * k, HOT, 6.5); this.chunks(x, y, z, 9 * k); this.marks.scorch(x, z, 1.15 * k);
  }
  /** A blast up in the air: no ring on the ground and no scorch mark. */
  airburst(x, y, z, k = 1) {
    this.puff(this.fire, x, y, z, { life: 0.16, s0: 1.2 * k, s1: 2.1 * k, c0: [4.5, 3, 1.3], a: 0.8 });
    for (let i = 0; i < this.n(9); i++) this.puff(this.fire, x, y, z, { delay: R(0, 0.08), life: R(0.3, 0.6), s0: 0.4 * k, s1: 0.75 * k, c0: FIRE, c1: EMBER, a: 0.95, vx: R(-2, 2) * k, vy: R(-1, 2.2) * k, vz: R(-2, 2) * k, drag: 2.4, fade: 1.6 });
    for (let i = 0; i < this.n(8); i++) this.puff(this.smoke, x, y, z, { delay: R(0.04, 0.25), life: R(1, 2.2), s0: 0.35 * k, s1: 1.2 * k, c0: SMOKE, c1: [0.2, 0.19, 0.18], a: 0.55, vx: R(-1.3, 1.3) * k, vy: R(-0.3, 1.4) * k, vz: R(-1.3, 1.3) * k, drag: 1.4, fadeIn: 0.12 });
    this.sparks(x, y, z, 14 * k, HOT, 5.5); this.chunks(x, y, z, 6 * k);
  }
  /** The dark puff a flak shell leaves. */
  flak(x, y, z) {
    this.puff(this.fire, x, y, z, { life: 0.1, s0: 0.4, s1: 0.65, c0: HOT }); this.sparks(x, y, z, 5);
    for (let i = 0; i < this.n(4); i++) this.puff(this.smoke, x + R(-0.2, 0.2), y + R(-0.2, 0.2), z + R(-0.2, 0.2), { life: R(0.8, 1.5), s0: 0.22, s1: 0.6, c0: SMOKE, a: 0.6, vx: R(-0.3, 0.3), vy: R(-0.1, 0.3), vz: R(-0.3, 0.3), drag: 1.5 });
  }
  flame(x, y, z, tx, ty, tz) {
    for (let i = 0; i < this.n(5); i++) { const k = R(0.75, 1.1), life = R(0.28, 0.42); this.puff(this.fire, x, y, z, { delay: i * 0.03, life, s0: 0.08, s1: 0.55, c0: [4.5, 2.2, 0.5], c1: EMBER, a: 0.85, vx: ((tx - x) / life) * k + R(-0.9, 0.9), vy: ((ty - y) / life) * k + R(0, 0.8), vz: ((tz - z) / life) * k + R(-0.9, 0.9), fade: 0.8 }); }
    if (Math.random() < 0.4) { this.puff(this.smoke, tx, ty + 0.3, tz, { life: 1.1, s0: 0.3, s1: 0.95, c0: SMOKE, a: 0.4, vy: 1.4 }); this.marks.scorch(tx + R(-0.4, 0.4), tz + R(-0.4, 0.4), 0.35); }
  }
  bolt(a, b) {
    for (let pass = 0; pass < 2; pass++) {
      const n = 7; let p = a;
      for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : 0.28; const q = [a[0] + (b[0] - a[0]) * t + R(-j, j), a[1] + (b[1] - a[1]) * t + R(-j, j) + Math.sin(t * 3.14) * 0.2, a[2] + (b[2] - a[2]) * t + R(-j, j)]; this.beams.hold({ a: p, b: q, w: pass ? 0.05 : 0.11, c: ARC, life: 0.2 + pass * 0.08, t: pass * 0.03 }); p = q; }
    }
    this.puff(this.fire, ...b, { life: 0.18, s0: 0.5, s1: 0.9, c0: ARC, a: 0.8 }); this.sparks(...b, 8, ARC, 4);
  }
  splash(x, z) { for (let i = 0; i < 2; i++) this.puff(this.smoke, x + R(-0.2, 0.2), -0.2, z + R(-0.2, 0.2), { life: 0.5, s0: 0.06, s1: 0.28, c0: [0.8, 0.88, 0.9], a: 0.4, vy: R(0.5, 1.3), vx: R(-0.6, 0.6), vz: R(-0.6, 0.6), g: -4 }); }
  weld(x, y, z) { this.puff(this.fire, x, y, z, { life: 0.07, s0: 0.12, s1: 0.2, c0: [3, 5, 8] }); this.sparks(x, y, z, 3, [5, 3.6, 1.6], 2.6); }
  salvage(x, y, z, wood) { this.chunks(x, y, z, 2, wood ? [0.5, 0.34, 0.16] : [0.32, 0.33, 0.36], 2.2); if (!wood) this.sparks(x, y, z, 3, [5, 3.2, 1], 2.4); }
  /** Rising motes, for promotions, repairs and new ages. */
  celebrate(x, z, r, c, n = 14) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r; this.puff(this.fire, x + Math.cos(a) * q, this.map.heightAt(x, z) + 0.1, z + Math.sin(a) * q, { delay: R(0, 0.5), life: R(0.7, 1.4), s0: 0.09, s1: 0.03, c0: c, vy: R(1, 2.6) }); } }

  update(dt) { this.fire.update(dt); this.smoke.update(dt); this.beams.flush(dt); }
  dispose() { for (const p of [this.fire, this.smoke, this.beams]) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); } this.clouds.dispose(); }
}
