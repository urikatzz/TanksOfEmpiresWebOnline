import * as THREE from 'three';
import { FlashLights } from './FlashLights.js';
import { Ripples } from './Ripples.js';
import { CLOUD_SPAN, FLASHES, FOG_GLSL, NOISE_GLSL, bindShared, cloudTexture } from './materials.js';

const MAX_P = 2600, MAX_B = 420;

/**
 * Camera-facing particles. One instance of this per blend mode. Fog of war is looked up once per
 * particle, in the vertex shader; what it hides is folded away before it costs any pixels.
 * Smoke is shaded as a lumpy ball: one more look at the noise, a step towards the sun, tells which
 * side of a lump is in shade. Lights from blasts are added per particle.
 */
class ParticlePool {
  constructor(additive, clouds) {
    this.list = []; this.spare = []; this.additive = additive;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 4), 4); this.r = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P * 3), 3);
    for (const x of [this.a, this.c, this.r]) x.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iC', this.c); g.setAttribute('iR', this.r);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uClouds: { value: clouds } },
      vertexShader: `attribute vec4 iA; attribute vec4 iC; attribute vec3 iR; uniform sampler2D uFog; uniform float uFogOn, uMap; uniform vec3 uSunDir; uniform vec4 uFlash[${FLASHES}]; uniform vec3 uFlashTint[${FLASHES}]; varying vec2 vP; varying vec4 vC; varying vec2 vS; varying vec3 vSun, vGlow;
        void main(){ vP=position.xy; vC=iC; vS=iR.yz; vC.a*=smoothstep(.55,.95,mix(1.,texture2D(uFog,iA.xz/uMap).r,uFogOn)); if(vC.a<.004){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float s=sin(iR.x),c=cos(iR.x); mat2 turn=mat2(c,s,-s,c); vec2 q=turn*position.xy*iA.w; vec4 mv=viewMatrix*vec4(iA.xyz,1.); mv.xy+=q; mv.z+=iA.w*.4; gl_Position=projectionMatrix*mv;
          vSun=mat3(viewMatrix)*uSunDir; vSun.xy=vSun.xy*turn; vGlow=vec3(0.);
          ${additive ? '' : `for(int i=0;i<${FLASHES};i++){ if(uFlash[i].w<=.01) break; vec3 d=uFlash[i].xyz-iA.xyz; vGlow+=uFlashTint[i]*uFlash[i].w*.22/(1.+dot(d,d)*.8); }`} }`,
      fragmentShader: `uniform sampler2D uClouds; uniform vec3 uSunTint; varying vec2 vP; varying vec4 vC; varying vec2 vS; varying vec3 vSun, vGlow;
        void main(){ float r=length(vP); if(r>1.) discard; float a; vec3 c=vC.rgb;
          if(vS.x<0.) a=step(max(abs(vP.x),abs(vP.y)),.62);
          else if(vS.x>50.) a=smoothstep(1.,.86,r)*smoothstep(.55,.9,r);
          else { vec2 uv=(vP*1.5+vS.x*7.)/${CLOUD_SPAN.toFixed(1)}; float n=texture2D(uClouds,uv).r, thick=(1.-r)*1.55+(n-.5)*1.5-vS.y*.3;
            ${additive
    ? 'a=smoothstep(.02,.8,thick); c*=mix(vec3(.5,.2,.08),vec3(1.2),smoothstep(.15,.95,thick));'
    : `a=smoothstep(.02,.62,thick); float m=texture2D(uClouds,uv+vSun.xy*.022).r, lit=clamp(dot(vec3(vP,sqrt(max(0.,1.-r*r))),vSun)*.5+.5+(n-m)*2.6,0.,1.2); c*=.42+uSunTint*lit*.85; c+=vGlow*(.12+vC.rgb)*(.4+.6*n);`} }
          a*=vC.a; if(a<.004) discard;
          gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    bindShared(m);
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 7 : 6;
  }
  /** A particle to fill in, or null when the pool is full. Used ones come back, as hundreds a second would keep the garbage collector busy. */
  take() { if (this.list.length >= MAX_P) return null; const p = this.spare.pop() ?? {}; this.list.push(p); return p; }
  update(dt) {
    let n = 0; const A = this.a.array, C = this.c.array, R = this.r.array, L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.life) continue;
      if (p.t >= 0) {
        p.vy += p.g * dt; const drag = p.drag ? Math.exp(-p.drag * dt) : 1; p.vx *= drag; p.vy *= drag; p.vz *= drag;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
        p.rot += p.spin * dt;
        const k = p.t / p.life, j = n * 4, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) ** 2), fade = p.fadeIn ? Math.min(1, k / p.fadeIn) : 1;
        A[j] = p.x; A[j + 1] = p.y; A[j + 2] = p.z; A[j + 3] = s;
        const e = p.c1 ? k : 0; C[j] = p.c0[0] + (e ? (p.c1[0] - p.c0[0]) * e : 0); C[j + 1] = p.c0[1] + (e ? (p.c1[1] - p.c0[1]) * e : 0); C[j + 2] = p.c0[2] + (e ? (p.c1[2] - p.c0[2]) * e : 0); C[j + 3] = p.a * (1 - k) ** p.fade * fade;
        R[n * 3] = p.rot; R[n * 3 + 1] = p.shape; R[n * 3 + 2] = k; n++;
      }
    }
    let w = 0; for (let i = 0; i < L.length; i++) if (L[i].t < L[i].life) L[w++] = L[i]; else this.spare.push(L[i]); L.length = w;
    const g = this.mesh.geometry; g.instanceCount = n;
    for (const [x, k] of [[this.a, 4], [this.c, 4], [this.r, 3]]) { x.clearUpdateRanges(); x.addUpdateRange(0, n * k); x.needsUpdate = true; }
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
/** Water lies here; below it shells throw spray instead of earth. */
const SEA = -0.24;
/** From the muzzle of a paratrooper's launcher back to its open rear end. */
const TUBE = 1.02;
const WARM = [1, 0.56, 0.24], COLD = [0.4, 0.7, 1.3];
const HOT = [4.2, 2.5, 0.9], FIRE = [2.5, 0.92, 0.2], EMBER = [1.2, 0.18, 0.03], SMOKE = [0.05, 0.047, 0.045], ARC = [1.6, 3.6, 6.5];

/** Vocabulary of battlefield effects, built on the pools above. */
export class Effects {
  constructor(map, marks, tone = [0.42, 0.33, 0.22]) {
    this.map = map; this.marks = marks; this.dustTone = tone;
    this.clouds = cloudTexture(); this.fire = new ParticlePool(true, this.clouds); this.smoke = new ParticlePool(false, this.clouds); this.beams = new BeamPool();
    this.group = new THREE.Group(); this.group.add(this.smoke.mesh, this.fire.mesh, this.beams.mesh);
    this.lights = new FlashLights(); this.ripples = new Ripples();
    /** Share of puffs to draw, set by BattleView. A crowded field thins them out further by itself. */
    this.density = 1;
    /** Set by BattleView. Puffs nobody can see would only crowd out the visible ones. */
    this.inView = () => true;
  }
  puff(pool, x, y, z, o) {
    const p = this.inView(x, y, z) && pool.take(); if (!p) return;
    p.t = -(o.delay ?? 0); p.life = o.life; p.x = x; p.y = y; p.z = z; p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0; p.s0 = o.s0; p.s1 = o.s1; p.c0 = o.c0; p.c1 = o.c1; p.a = o.a ?? 1;
    p.rot = Math.random() * 6.28; p.spin = o.spin ?? R(-0.8, 0.8); p.g = o.g ?? 0; p.drag = o.drag ?? 0; p.fade = o.fade ?? 1; p.fadeIn = o.fadeIn ?? 0; p.floor = o.floor ?? -Infinity; p.shape = o.shape ?? Math.random() * 40;
  }
  /** Share of an effect's puffs that is drawn right now. */
  get share() { return this.density * (1 - 0.65 * this.smoke.list.length / MAX_P); }
  n(k) { return Math.max(1, Math.round(k * this.share)); }
  /** Fire adds up to white, so blasts close together in time share their flames. */
  flames(k) { return Math.max(3, Math.round(this.n(k) / (1 + this.fire.list.length / 90))); }
  /** Light on everything around, if anyone can see it. */
  light(x, y, z, power, life, color = WARM) { if (this.inView(x, y, z)) this.lights.add(x, y, z, power, life, color); }
  wet(x, z) { return this.map.heightAt(x, z) < SEA; }

  muzzle(x, y, z, h, power = 1) {
    const dx = Math.sin(h), dz = Math.cos(h); this.light(x + dx * 0.4, y + 0.15, z + dz * 0.4, 5 * power, 0.13);
    // Big guns blow the dust off the ground in front of them.
    if (power >= 1 && y - this.map.heightAt(x, z) < 1.8 && !this.wet(x, z)) for (let i = 0; i < this.n(4 * power); i++) { const side = R(-1, 1), v = R(1.5, 3.5) * power; this.puff(this.smoke, x + dx * 0.3, this.map.heightAt(x, z) + 0.1, z + dz * 0.3, { life: R(0.7, 1.4), s0: 0.2 * power, s1: 0.75 * power, c0: this.dustTone, a: 0.3, vx: (dx * 0.6 + dz * side) * v, vy: R(0.1, 0.5), vz: (dz * 0.6 - dx * side) * v, drag: 3.2, fadeIn: 0.1 }); }
    this.puff(this.fire, x, y, z, { life: 0.09, s0: 0.32 * power, s1: 0.5 * power, c0: HOT, a: 1 });
    for (let i = 0; i < this.n(4); i++) this.puff(this.fire, x + dx * i * 0.12 * power, y, z + dz * i * 0.12 * power, { life: 0.12, s0: 0.2 * power, s1: 0.08, c0: FIRE, vx: dx * 3, vz: dz * 3 });
    for (let i = 0; i < this.n(4); i++) this.puff(this.smoke, x, y, z, { life: R(0.5, 1), s0: 0.12 * power, s1: 0.55 * power, c0: [0.42, 0.4, 0.38], a: 0.4, vx: dx * R(1, 3.4) + R(-0.4, 0.4), vy: R(0.1, 0.6), vz: dz * R(1, 3.4) + R(-0.4, 0.4), drag: 3 });
  }
  /** A rocket leaves its tube: a flash in front, and behind it the jet that keeps the launcher from flying off backwards. */
  launch(x, y, z, h) {
    const dx = Math.sin(h), dz = Math.cos(h), bx = x - dx * TUBE, bz = z - dz * TUBE, ground = this.map.heightAt(bx, bz); this.light(x, y + 0.2, z, 7, 0.2); this.light(bx, y + 0.1, bz, 6, 0.26);
    this.puff(this.fire, x, y, z, { life: 0.12, s0: 0.3, s1: 0.6, c0: HOT }); this.puff(this.fire, bx, y, bz, { life: 0.14, s0: 0.34, s1: 0.75, c0: HOT });
    for (let i = 0; i < this.n(7); i++) { const v = R(3, 7.5); this.puff(this.fire, bx, y, bz, { life: R(0.14, 0.3), s0: 0.2, s1: 0.42, c0: FIRE, c1: EMBER, a: 0.9, vx: -dx * v + R(-0.7, 0.7), vy: R(-0.4, 0.5), vz: -dz * v + R(-0.7, 0.7), drag: 3 }); }
    for (let i = 0; i < this.n(9); i++) { const v = R(1.5, 7); this.puff(this.smoke, bx, y, bz, { delay: R(0, 0.08), life: R(0.8, 1.7), s0: 0.16, s1: R(0.6, 1), c0: [0.56, 0.54, 0.51], c1: [0.4, 0.39, 0.37], a: 0.5, vx: -dx * v + R(-0.8, 0.8), vy: R(-0.1, 0.7), vz: -dz * v + R(-0.8, 0.8), drag: 3.2, fadeIn: 0.06 }); }
    for (let i = 0; i < this.n(4); i++) this.puff(this.smoke, x, y, z, { life: R(0.5, 1), s0: 0.12, s1: 0.5, c0: [0.5, 0.48, 0.46], a: 0.4, vx: dx * R(0.5, 2.5) + R(-0.5, 0.5), vy: R(0.1, 0.6), vz: dz * R(0.5, 2.5) + R(-0.5, 0.5), drag: 3 });
    if (!this.wet(bx, bz)) for (let i = 0; i < this.n(6); i++) { const a = h + Math.PI + R(-1, 1), v = R(1.5, 4); this.puff(this.smoke, bx, ground + 0.1, bz, { life: R(0.7, 1.4), s0: 0.2, s1: 0.8, c0: this.dustTone, a: 0.34, vx: Math.sin(a) * v, vy: R(0.1, 0.6), vz: Math.cos(a) * v, drag: 3, fadeIn: 0.1 }); }
    this.sparks(bx, y, bz, 6, HOT, 4);
  }
  /** One link of the trail behind a rocket: a lick of flame, and smoke that swells and hangs in the air. */
  rocketPuff(x, y, z) {
    this.puff(this.fire, x, y, z, { life: R(0.08, 0.16), s0: 0.13, s1: 0.04, c0: HOT, c1: FIRE, a: 0.9 });
    this.puff(this.smoke, x, y, z, { delay: 0.03, life: R(0.9, 1.7), s0: 0.08, s1: R(0.3, 0.44), c0: [0.66, 0.64, 0.61], c1: [0.42, 0.41, 0.4], a: 0.5, vx: R(-0.14, 0.2), vy: R(0.05, 0.3), vz: R(-0.14, 0.14), drag: 0.8, fadeIn: 0.05 });
  }
  /** The end of a rocket, at any height: a whole explosion for a small thing, with hot splinters flying wide. */
  rocketBlast(x, y, z) { const k = 0.8, ground = Math.max(this.map.heightAt(x, z), SEA); this.explosion(x, z, k, Math.max(0.3, (y - ground) / k)); this.puff(this.fire, x, y, z, { life: 0.1, s0: 0.7, s1: 1.1, c0: HOT }); this.sparks(x, y, z, 12, HOT, 8); }
  dust(x, z, size = 0.3, a = 0.26) { this.puff(this.smoke, x + R(-0.1, 0.1), this.map.heightAt(x, z) + 0.08, z + R(-0.1, 0.1), { life: R(0.6, 1.2), s0: size * 0.5, s1: size * 2, c0: this.dustTone, a, vx: R(-0.2, 0.2), vy: R(0.15, 0.4), vz: R(-0.2, 0.2), drag: 1.2, fadeIn: 0.15 }); }
  exhaust(x, y, z, k = 1) { this.puff(this.smoke, x, y, z, { life: R(0.7, 1.3), s0: 0.06 * k, s1: 0.32 * k, c0: [0.1, 0.1, 0.1], a: 0.26, vx: R(-0.1, 0.25), vy: R(0.5, 0.9), vz: R(-0.1, 0.1), drag: 0.6 }); }
  chimney(x, y, z, k = 1) { this.puff(this.smoke, x, y, z, { life: R(2.6, 4), s0: 0.16 * k, s1: 0.95 * k, c0: [0.3, 0.29, 0.28], c1: [0.5, 0.5, 0.5], a: 0.32, vx: R(0.15, 0.4), vy: R(0.55, 0.85), vz: R(-0.2, 0), drag: 0.1, fadeIn: 0.1 }); }
  flameTongue(x, y, z, k = 1) { this.puff(this.fire, x + R(-0.06, 0.06) * k, y, z + R(-0.06, 0.06) * k, { life: R(0.3, 0.6), s0: 0.16 * k, s1: 0.04, c0: FIRE, c1: EMBER, a: 0.9, vy: R(0.7, 1.4) * k }); }
  /** A blue jet out of a bike's exhaust. */
  nitro(x, y, z, h) { const v = R(1.5, 3); this.puff(this.fire, x, y, z, { life: R(0.14, 0.26), s0: 0.16, s1: 0.03, c0: [0.8, 2.2, 5], c1: [1.8, 0.5, 0.2], a: 0.95, vx: -Math.sin(h) * v, vy: R(0, 0.3), vz: -Math.cos(h) * v }); }
  burning(x, y, z, k = 1) { this.flameTongue(x, y, z, k); if (Math.random() < 0.4) this.light(x, y + 0.5 * k, z, R(1.5, 3) * k, 0.3); if (Math.random() < 0.5) this.puff(this.smoke, x, y + 0.3 * k, z, { life: R(1.6, 3.2), s0: 0.22 * k, s1: 1.15 * k, c0: SMOKE, c1: [0.13, 0.125, 0.12], a: 0.6, vx: R(0.2, 0.6), vy: R(0.9, 1.6), vz: R(-0.15, 0.1), fadeIn: 0.12 }); }

  sparks(x, y, z, n, c = HOT, speed = 5) { for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.28, s = R(0.3, 1) * speed; this.puff(this.fire, x, y, z, { life: R(0.2, 0.5), s0: R(0.03, 0.07), s1: 0.01, c0: c, vx: Math.cos(a) * s, vy: R(0.5, 1) * speed * 0.7, vz: Math.sin(a) * s, g: -12 }); } }
  chunks(x, y, z, n, c = [0.05, 0.048, 0.045], speed = 5) { const floor = this.map.heightAt(x, z) + 0.04; for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.28, s = R(0.2, 1) * speed; this.puff(this.smoke, x, y, z, { life: R(0.8, 1.7), s0: R(0.05, 0.14), s1: 0.04, c0: c, vx: Math.cos(a) * s, vy: R(0.5, 1.2) * speed, vz: Math.sin(a) * s, g: -14, floor, shape: -1, spin: R(-14, 14), fade: 0.25 }); } }

  /** What is left of a sheep, thrown the way `h` that hit it was going: a red burst, bits that bounce, and tufts of wool.
   * `side` is which side of the vehicle it was on, so that it sprays out from under there. */
  gore(x, z, h, speed = 2, side = 0, k = 1) {
    const y = this.map.heightAt(x, z), floor = y + 0.03, red = [0.34, 0.006, 0.008], dark = [0.15, 0.003, 0.004], out = Math.sign(side) * 1.7, dx = Math.sin(h) * speed * 0.6 + Math.cos(h) * out, dz = Math.cos(h) * speed * 0.6 - Math.sin(h) * out;
    const fling = (s) => { const a = Math.random() * 6.28, v = R(0.2, 1) * s; return { vx: Math.cos(a) * v + dx, vz: Math.sin(a) * v + dz }; };
    for (let i = 0; i < this.n(12); i++) this.puff(this.smoke, x, y + 0.16, z, { life: R(0.4, 0.95), s0: 0.1 * k, s1: 0.42 * k, c0: red, c1: dark, a: 0.85, ...fling(1.3), vy: R(1, 3.4), g: -5, drag: 1.2 });
    for (let i = 0; i < this.n(30); i++) this.puff(this.smoke, x, y + 0.15, z, { life: R(0.7, 1.4), s0: R(0.03, 0.07) * k, s1: 0.025, c0: i % 3 ? red : dark, ...fling(2.8), vy: R(1.8, 5.4), g: -11, floor, shape: -1, spin: R(-9, 9), fade: 0.3 });
    for (let i = 0; i < this.n(4); i++) this.puff(this.smoke, x, y + 0.15, z, { life: R(1.5, 2.6), s0: R(0.06, 0.09) * k, s1: 0.05, c0: [0.34, 0.03, 0.025], ...fling(1.6), vy: R(1.5, 3.2), g: -11, floor, shape: -1, spin: R(-7, 7), fade: 0.2 });
    for (let i = 0; i < this.n(7); i++) this.puff(this.smoke, x, y + 0.2, z, { life: R(1, 2.2), s0: 0.05 * k, s1: 0.1 * k, c0: [0.85, 0.8, 0.72], a: 0.9, ...fling(1.8), vy: R(0.8, 2.2), g: -1.6, drag: 1.8, floor });
  }

  /** Earth thrown up by a shell: a dirty fountain, clods that fall back, and a low cloud that hangs. Over water, spray. */
  dirt(x, z, k = 1) {
    const y = this.map.heightAt(x, z); if (this.wet(x, z)) { this.spray(x, z, k); return; }
    const d = this.dustTone, dark = [d[0] * 0.5, d[1] * 0.48, d[2] * 0.46];
    for (let i = 0; i < this.n(7 * k); i++) { const a = Math.random() * 6.28, s = R(0.1, 0.9) * k; this.puff(this.smoke, x + Math.cos(a) * 0.15 * k, y + 0.1, z + Math.sin(a) * 0.15 * k, { life: R(0.6, 1.2), s0: 0.16 * k, s1: 0.6 * k, c0: dark, c1: d, a: 0.75, vx: Math.cos(a) * s, vy: R(2, 5.2) * Math.sqrt(k), vz: Math.sin(a) * s, g: -7, drag: 0.8, fade: 0.8 }); }
    for (let i = 0; i < this.n(5 * k); i++) { const a = Math.random() * 6.28, s = R(1, 2.6) * k; this.puff(this.smoke, x, y + 0.12, z, { life: R(1, 2.2), s0: 0.25 * k, s1: 0.95 * k, c0: d, a: 0.34, vx: Math.cos(a) * s, vy: R(0.1, 0.5), vz: Math.sin(a) * s, drag: 2.4, fadeIn: 0.1 }); }
    this.chunks(x, y + 0.15, z, 7 * k, dark, 4.2 * Math.sqrt(k));
  }
  /** A column of water and the rings it leaves. */
  spray(x, z, k = 1) {
    for (let i = 0; i < this.n(12 * k); i++) { const a = Math.random() * 6.28, s = R(0.1, 1.1) * k; this.puff(this.smoke, x + Math.cos(a) * 0.12 * k, SEA + 0.05, z + Math.sin(a) * 0.12 * k, { life: R(0.6, 1.1), s0: 0.12 * k, s1: 0.48 * k, c0: [0.72, 0.8, 0.84], a: 0.6, vx: Math.cos(a) * s, vy: R(2.2, 5.5) * Math.sqrt(k), vz: Math.sin(a) * s, g: -10, fade: 0.8 }); }
    this.ripples.drop(x, z, 1.4 * k);
  }

  impact(x, y, z, big = false) {
    this.light(x, y + 0.2, z, big ? 9 : 2.5, big ? 0.22 : 0.12);
    this.puff(this.fire, x, y, z, { life: 0.12, s0: big ? 0.9 : 0.36, s1: big ? 1.4 : 0.6, c0: HOT });
    this.sparks(x, y, z, big ? 14 : 6);
    for (let i = 0; i < this.n(big ? 8 : 2); i++) this.puff(this.smoke, x + R(-0.2, 0.2), y, z + R(-0.2, 0.2), { life: R(0.5, 1.2), s0: big ? 0.35 : 0.14, s1: big ? 1.2 : 0.42, c0: [0.2, 0.18, 0.16], a: 0.45, vy: R(0.4, 1.4), vx: R(-0.8, 0.8), vz: R(-0.8, 0.8), drag: 2 });
  }
  explosion(x, z, k = 1, lift = 0.4) {
    const y0 = this.map.heightAt(x, z), y = Math.max(y0, SEA) + lift * k, wet = this.wet(x, z);
    this.light(x, y + 0.9 * k, z, 15 * k, 0.6 + 0.15 * k);
    this.puff(this.fire, x, y, z, { life: 0.16, s0: 0.9 * k, s1: 1.7 * k, c0: [3.4, 2.2, 0.95], a: 0.7 / (1 + this.fire.list.length / 120) });
    if (!wet) this.puff(this.fire, x, y0 + 0.2, z, { life: 0.22, s0: 0.5 * k, s1: 2.6 * k, c0: [0.8, 0.62, 0.42], a: 0.16, shape: 99, spin: 0 });
    // The fireball boils upwards and turns into the smoke that follows it.
    for (let i = 0; i < this.flames(12); i++) { const a = Math.random() * 6.28, s = R(0.3, 2.2) * k; this.puff(this.fire, x + Math.cos(a) * 0.2 * k, y + R(0, 0.3) * k, z + Math.sin(a) * 0.2 * k, { delay: R(0, 0.1), life: R(0.35, 0.85), s0: 0.4 * k, s1: 0.95 * k, c0: [1.9, 0.66, 0.14], c1: [0.9, 0.12, 0.02], a: 0.5, vx: Math.cos(a) * s, vy: R(0.8, 3.4) * k, vz: Math.sin(a) * s, drag: 2.4, fade: 1.4 }); }
    for (let i = 0; i < this.n(13); i++) { const a = Math.random() * 6.28, s = R(0.2, 1.5) * k, up = R(0, 1); this.puff(this.smoke, x, y + 0.2 * k, z, { delay: R(0.05, 0.3), life: R(2, 3) + up * 1.8, s0: 0.4 * k, s1: (1.1 + up * 0.7) * k, c0: SMOKE, c1: [0.17, 0.16, 0.15], a: 0.85, vx: Math.cos(a) * s + 0.35, vy: (0.8 + up * 2.4) * k, vz: Math.sin(a) * s, drag: 1.1, fadeIn: 0.1 }); }
    this.fragments(x, y, z, k); this.sparks(x, y, z, 16 * k, HOT, 6.5); this.chunks(x, y, z, 9 * k); this.dirt(x, z, 0.9 * k);
    if (!wet) { this.marks.scorch(x, z, 1.15 * k); this.marks.crater(x, z, 0.8 * k); }
  }
  /** A heavy bomb: a blast with a wall of dust racing outwards and a tall dark column that hangs over the field. */
  bomb(x, z) {
    const y = Math.max(this.map.heightAt(x, z), SEA), wet = this.wet(x, z); this.explosion(x, z, 1.55, 0.5); this.light(x, y + 2, z, 26, 0.5);
    this.puff(this.fire, x, y + 0.15, z, { life: 0.34, s0: 0.6, s1: 5, c0: [1.1, 0.85, 0.55], a: 0.3, shape: 99, spin: 0 });
    if (!wet) for (let i = 0; i < this.n(9); i++) { const a = Math.random() * 6.28, v = R(5, 8.5); this.puff(this.smoke, x, y + 0.2, z, { life: R(0.9, 1.7), s0: 0.35, s1: R(1.1, 1.8), c0: this.dustTone, a: 0.42, vx: Math.cos(a) * v, vy: R(0.2, 0.8), vz: Math.sin(a) * v, drag: 3, fadeIn: 0.08 }); }
    for (let i = 0; i < this.n(6); i++) this.puff(this.smoke, x + R(-0.4, 0.4), y + R(0.4, 1.6), z + R(-0.4, 0.4), { delay: R(0.1, 0.5), life: R(4, 6.5), s0: 0.7, s1: R(2, 2.9), c0: SMOKE, c1: [0.2, 0.19, 0.18], a: 0.55, vx: R(0.2, 0.6), vy: R(1, 2.1), vz: R(-0.2, 0.2), drag: 0.25, fadeIn: 0.12 });
  }
  /** Burning pieces that drag smoke behind them. The whole flight is known at the start, so each puff just waits its turn. */
  fragments(x, y, z, k) {
    for (let i = 0; i < this.n(3 + k); i++) {
      const a = Math.random() * 6.28, v = R(2, 4.5) * Math.sqrt(k), up = R(4, 7) * Math.sqrt(k);
      for (let j = 1; j < 9; j++) { const t = j * 0.09, py = y + up * t - 6 * t * t; if (py < y - 0.5) break; const px = x + Math.cos(a) * v * t, pz = z + Math.sin(a) * v * t; this.puff(this.fire, px, py, pz, { delay: t, life: 0.22, s0: 0.14 * k, s1: 0.04, c0: FIRE, c1: EMBER, a: 0.9 }); this.puff(this.smoke, px, py, pz, { delay: t, life: R(0.6, 1), s0: 0.1 * k, s1: 0.42 * k, c0: [0.12, 0.115, 0.11], c1: [0.25, 0.24, 0.23], a: 0.24, vy: 0.3, fade: 2 }); }
    }
  }
  /** A blast up in the air: no ring on the ground and no scorch mark. */
  airburst(x, y, z, k = 1) {
    this.light(x, y, z, 14 * k, 0.45); this.fragments(x, y, z, k);
    this.puff(this.fire, x, y, z, { life: 0.16, s0: 1.2 * k, s1: 2.1 * k, c0: [4.5, 3, 1.3], a: 0.8 });
    for (let i = 0; i < this.n(9); i++) this.puff(this.fire, x, y, z, { delay: R(0, 0.08), life: R(0.3, 0.6), s0: 0.4 * k, s1: 0.75 * k, c0: [1.9, 0.66, 0.14], c1: EMBER, a: 0.55, vx: R(-2, 2) * k, vy: R(-1, 2.2) * k, vz: R(-2, 2) * k, drag: 2.4, fade: 1.6 });
    for (let i = 0; i < this.n(8); i++) this.puff(this.smoke, x, y, z, { delay: R(0.04, 0.25), life: R(1, 2.2), s0: 0.35 * k, s1: 1.2 * k, c0: SMOKE, c1: [0.2, 0.19, 0.18], a: 0.55, vx: R(-1.3, 1.3) * k, vy: R(-0.3, 1.4) * k, vz: R(-1.3, 1.3) * k, drag: 1.4, fadeIn: 0.12 });
    this.sparks(x, y, z, 14 * k, HOT, 5.5); this.chunks(x, y, z, 6 * k);
  }
  /** The dark puff a flak shell leaves. */
  flak(x, y, z) {
    this.puff(this.fire, x, y, z, { life: 0.1, s0: 0.4, s1: 0.65, c0: HOT }); this.sparks(x, y, z, 5);
    for (let i = 0; i < this.n(4); i++) this.puff(this.smoke, x + R(-0.2, 0.2), y + R(-0.2, 0.2), z + R(-0.2, 0.2), { life: R(0.8, 1.5), s0: 0.22, s1: 0.6, c0: SMOKE, a: 0.6, vx: R(-0.3, 0.3), vy: R(-0.1, 0.3), vz: R(-0.3, 0.3), drag: 1.5 });
  }
  flame(x, y, z, tx, ty, tz) {
    this.light((x + tx) / 2, (y + ty) / 2 + 0.4, (z + tz) / 2, 6, 0.3);
    for (let i = 0; i < this.n(5); i++) { const k = R(0.75, 1.1), life = R(0.28, 0.42); this.puff(this.fire, x, y, z, { delay: i * 0.03, life, s0: 0.08, s1: 0.55, c0: [4.5, 2.2, 0.5], c1: EMBER, a: 0.85, vx: ((tx - x) / life) * k + R(-0.9, 0.9), vy: ((ty - y) / life) * k + R(0, 0.8), vz: ((tz - z) / life) * k + R(-0.9, 0.9), fade: 0.8 }); }
    if (Math.random() < 0.4) { this.puff(this.smoke, tx, ty + 0.3, tz, { life: 1.1, s0: 0.3, s1: 0.95, c0: SMOKE, a: 0.4, vy: 1.4 }); this.marks.scorch(tx + R(-0.4, 0.4), tz + R(-0.4, 0.4), 0.35); }
  }
  bolt(a, b) {
    for (let pass = 0; pass < 2; pass++) {
      const n = 7; let p = a;
      for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : 0.28; const q = [a[0] + (b[0] - a[0]) * t + R(-j, j), a[1] + (b[1] - a[1]) * t + R(-j, j) + Math.sin(t * 3.14) * 0.2, a[2] + (b[2] - a[2]) * t + R(-j, j)]; this.beams.hold({ a: p, b: q, w: pass ? 0.05 : 0.11, c: ARC, life: 0.2 + pass * 0.08, t: pass * 0.03 }); p = q; }
    }
    this.light((a[0] + b[0]) / 2, b[1] + 0.5, (a[2] + b[2]) / 2, 9, 0.28, COLD); this.puff(this.fire, ...b, { life: 0.18, s0: 0.5, s1: 0.9, c0: ARC, a: 0.8 }); this.sparks(...b, 8, ARC, 4);
  }
  splash(x, z) { this.ripples.drop(x, z, 0.8); for (let i = 0; i < 2; i++) this.puff(this.smoke, x + R(-0.2, 0.2), -0.2, z + R(-0.2, 0.2), { life: 0.5, s0: 0.06, s1: 0.28, c0: [0.8, 0.88, 0.9], a: 0.4, vy: R(0.5, 1.3), vx: R(-0.6, 0.6), vz: R(-0.6, 0.6), g: -4 }); }
  /** A sheet of dust or snow chased along the ground by the wind. */
  gust(x, z, wind, k) { this.puff(this.smoke, x, this.map.heightAt(x, z) + R(0.3, 1.2), z, { life: R(2.4, 3.6), s0: R(1.4, 2.2), s1: R(3, 4.5), c0: this.dustTone, a: 0.16 * k, vx: wind[0] * R(0.4, 0.6), vy: R(0, 0.2), vz: wind[2] * R(0.4, 0.6), fadeIn: 0.35, spin: R(-0.3, 0.3) }); }
  weld(x, y, z) { this.puff(this.fire, x, y, z, { life: 0.07, s0: 0.12, s1: 0.2, c0: [3, 5, 8] }); this.sparks(x, y, z, 3, [5, 3.6, 1.6], 2.6); }
  salvage(x, y, z, wood) { this.chunks(x, y, z, 2, wood ? [0.5, 0.34, 0.16] : [0.32, 0.33, 0.36], 2.2); if (!wood) this.sparks(x, y, z, 3, [5, 3.2, 1], 2.4); }
  /** Rising motes, for promotions, repairs and new ages. */
  celebrate(x, z, r, c, n = 14) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r; this.puff(this.fire, x + Math.cos(a) * q, this.map.heightAt(x, z) + 0.1, z + Math.sin(a) * q, { delay: R(0, 0.5), life: R(0.7, 1.4), s0: 0.09, s1: 0.03, c0: c, vy: R(1, 2.6) }); } }

  update(dt) { this.fire.update(dt); this.smoke.update(dt); this.beams.flush(dt); this.lights.update(dt); }
  dispose() { for (const p of [this.fire, this.smoke, this.beams]) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); } this.clouds.dispose(); this.lights.clear(); }
}
