import * as THREE from 'three';
import { fallAt } from './climate.js';
import { bindShared, shared } from './materials.js';

/**
 * What can fall, how it moves (units per second), how long and wide a drop or flake is, how much the
 * sun loses, how far the air closes in, and whether it wets the ground, leaves dust on machines or
 * covers everything in snow. `tone` colours the gusts.
 */
const KINDS = {
  rain: { count: 9000, speed: [3.2, -26, 1.4], long: 0.9, wide: 0.012, color: [0.62, 0.7, 0.78], alpha: 0.5, flutter: 0, dim: 0.38, thick: 1.5, haze: 0x8d9aa3, wet: 1, settle: 0, cover: 0, gusts: 0 },
  snow: { count: 7000, speed: [7.5, -3.6, 2.6], long: 0, wide: 0.032, color: [0.95, 0.97, 1], alpha: 0.85, flutter: 0.7, dim: 0.22, thick: 3.2, haze: 0xc9d4df, wet: 0, settle: 0, cover: 1, gusts: 9, tone: [0.86, 0.9, 0.95] },
  dust: { count: 7000, speed: [15, -0.6, 5], long: 0.6, wide: 0.014, color: [0.86, 0.62, 0.4], alpha: 0.5, flutter: 0.5, dim: 0.3, thick: 4.5, haze: 0xc79c6d, wet: 0, settle: 0.7, cover: 0, gusts: 14, tone: [0.72, 0.45, 0.27] },
};
/** The air that is filled, around a point between the camera and what it looks at. */
const BOX = [46, 28, 46];

/** One kind of drops or flakes in the air around the camera. */
class Downfall {
  constructor(k) { this.k = k; this.haze = new THREE.Color(k.haze).multiplyScalar(0.55); this.mesh = this.build(); this.mesh.visible = false; }
  build() {
    const { k } = this, g = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(k.count * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uAt: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...BOX) }, uSpeed: { value: new THREE.Vector3(...k.speed) }, uColor: { value: new THREE.Vector3(...k.color) }, uSize: { value: new THREE.Vector4(k.long, k.wide, k.flutter, k.alpha) } },
      // Drops keep their place in the world: the box only decides which of the endless copies is shown.
      vertexShader: `attribute vec4 iSeed; uniform vec3 uAt,uBox,uSpeed; uniform vec4 uSize; uniform float uTime; varying vec2 vP; varying float vA;
        void main(){ vP=position.xy; vec3 f=fract(iSeed.xyz+(uSpeed*(.8+.4*iSeed.w)*uTime-uAt)/uBox), w=uAt+(f-.5)*uBox; w+=uSize.z*vec3(sin(uTime*2.1+iSeed.x*40.),sin(uTime*1.7+iSeed.y*40.)*.4,cos(uTime*1.9+iSeed.z*40.));
          vec3 e=abs(f-.5); vA=uSize.w*smoothstep(.5,.4,max(e.x,max(e.y,e.z)))*(.5+.5*iSeed.w);
          vec4 a=viewMatrix*vec4(w,1.); float near=-a.z, wide=max(uSize.y*(.6+.8*iSeed.w),near*.00042); vA*=smoothstep(2.,6.,near);
          vec4 q=a; if(uSize.x>0.){ vec4 b=viewMatrix*vec4(w-normalize(uSpeed)*uSize.x,1.); vec2 d=normalize(b.xy-a.xy+1e-5); q=mix(a,b,position.y*.5+.5); q.xy+=vec2(-d.y,d.x)*position.x*wide; } else q.xy+=position.xy*wide;
          gl_Position=projectionMatrix*q; }`,
      fragmentShader: `uniform vec3 uColor,uSunTint; uniform vec4 uSize; varying vec2 vP; varying float vA;
        void main(){ float a=vA*(uSize.x>0.?(1.-abs(vP.x))*(1.-vP.y*vP.y):smoothstep(1.,.3,length(vP))); if(a<.004) discard; gl_FragColor=vec4(uColor*(.55+.45*uSunTint),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    bindShared(m); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; return mesh;
  }
  /** `fall` from 0 to 1 is how thick it comes down, `density` the share of it that is drawn. */
  update(fall, density, rig) {
    const { mesh, k } = this; mesh.visible = fall > 0.001; if (!mesh.visible) return;
    const cam = rig.camera.position, back = Math.min(0.55, 20 / rig.d); mesh.geometry.instanceCount = Math.round(k.count * fall * density);
    mesh.material.uniforms.uAt.value.set(cam.x + (rig.x - cam.x) * back, cam.y + (rig.y - cam.y) * back, cam.z + (rig.z - cam.z) * back);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Moves toward a goal, with one speed for rising and one for falling. */
const toward = (now, goal, up, down, dt) => now + (goal - now) * (1 - Math.exp(-dt * (goal > now ? up : down)));

/** The weather of one battle: what falls, and what it does to light, ground and machines. `kinds` are names from KINDS. */
export class Weather {
  constructor(kinds, fx, stage) {
    this.fx = fx; this.stage = stage; this.soaked = this.settled = this.covered = this.gust = 0; this.group = new THREE.Group();
    this.falls = new Map(kinds.map((kind) => [kind, new Downfall(KINDS[kind])])); for (const f of this.falls.values()) this.group.add(f.mesh);
    this.apply(this.falls.get(kinds[0]), 0);
  }
  /** `kind` is what falls, `amount` the storm's strength from 0 to 1; `rig` is the camera rig. */
  update({ kind, amount }, rig, dt) {
    const { fx } = this, now = this.falls.get(kind), { k } = now, fall = fallAt(amount);
    for (const f of this.falls.values()) f.update(f === now ? fall : 0, fx.density, rig);
    // Ground soaks quickly and dries slowly; the same goes for dust on machines, and for snow until rain washes it away.
    this.soaked = toward(this.soaked, fall * k.wet, 0.09, 0.022, dt); this.settled = toward(this.settled, fall * k.settle, 0.05, 0.02, dt);
    this.covered = toward(this.covered, fall * k.cover, 0.05, 0.015 + 0.06 * fall * k.wet, dt); this.apply(now, amount);
    if (k.gusts && fall > 0.05 && (this.gust -= dt) < 0) { this.gust = 1 / (k.gusts * fall); const reach = rig.d * 0.55; fx.gust(rig.x + (Math.random() - 0.65) * reach * 2, rig.z + (Math.random() - 0.5) * reach * 2, k.speed, fall, k.tone); }
  }
  apply({ k, haze }, amount) {
    shared.uRain.value = fallAt(amount) * k.wet; shared.uWet.value = this.soaked; shared.uSettle.value = this.settled; shared.uCover.value = this.covered; shared.uStorm.value = amount;
    this.stage.overcast(1 - amount * k.dim, haze, amount, k.thick);
  }
  dispose() { this.soaked = this.settled = this.covered = 0; const [first] = this.falls.values(); this.apply(first, 0); for (const f of this.falls.values()) f.dispose(); }
}
