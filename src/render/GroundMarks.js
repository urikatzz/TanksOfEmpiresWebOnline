import * as THREE from 'three';
import { GROUND } from '../core/MapGenerator.js';

const RES = 2048, BATCH = 512;
/** Seconds between two rounds of stamping. Each makes the whole texture's smaller copies anew, and tracks are under the tank when they are made anyway. */
const ROUND = 0.12;

/**
 * A texture covering the whole map that remembers what happened to the ground.
 * Red = tyre ruts and scorch, green = bare earth around buildings, blue = how deep the ground is dented,
 * alpha = blood. Marks are stamped as
 * small quads into a render target, so thousands of them cost nothing to keep.
 */
export class GroundMarks {
  constructor(renderer, mapSize) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(RES, RES, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.target.texture.anisotropy = 4;
    this.camera = new THREE.OrthographicCamera(0, mapSize, mapSize, 0, -1, 1);
    this.scene = new THREE.Scene();
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4); // x, z, halfWidth, halfLength
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4); // angle, red, green, shape
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
      vertexShader: 'attribute vec4 iA; attribute vec4 iB; varying vec2 vP; varying vec4 vB; void main(){ vP=position.xy; vB=iB; vec2 p=position.xy*iA.zw; float s=sin(iB.x),c=cos(iB.x); vec2 q=vec2(p.x*c+p.y*s,-p.x*s+p.y*c)+iA.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(q,0.,1.); }',
      fragmentShader: `varying vec2 vP; varying vec4 vB;
        void main(){ float a, dent=0.;
          if(vB.w<.5){ float e=smoothstep(1.,.6,abs(vP.x)); float l=.55+.45*step(.0,sin(vP.y*9.)); a=e*l*smoothstep(1.,.7,abs(vP.y)); dent=a*.16; }
          else if(vB.w<1.5){ float r=length(vP); float w=.5+.5*sin(atan(vP.y,vP.x)*7.+vB.x*5.); a=smoothstep(1.,.15+.3*w,r); }
          else if(vB.w>4.5){ float s=smoothstep(1.,.55,abs(vP.x))*smoothstep(1.,.6,abs(vP.y)); gl_FragColor=vec4(0.,0.,0.,vB.y*s); return; }
          else if(vB.w>3.5){ float t=atan(vP.y,vP.x), w=.62+.16*sin(t*5.+vB.x)+.14*sin(t*9.+vB.x*3.); gl_FragColor=vec4(0.,0.,0.,vB.y*smoothstep(w+.2,w-.2,length(vP))); return; }
          else if(vB.w>2.5){ float r=length(vP)*(1.+.12*sin(atan(vP.y,vP.x)*5.+vB.x)); a=smoothstep(1.,.35,r); dent=smoothstep(.8,.1,r)*.85; }
          else { vec2 q=max(abs(vP)-.72,0.); a=smoothstep(.28,.0,length(q)); }
          gl_FragColor=vec4(vB.y*a,vB.z*a,dent,0.); }`,
    }));
    this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.n = 0; this.timer = 0; this.clear();
  }
  get texture() { return this.target.texture; }
  clear() { const r = this.renderer, old = r.getRenderTarget(), c = new THREE.Color(); r.getClearColor(c); const alpha = r.getClearAlpha(); r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear(); r.setClearColor(c, alpha); r.setRenderTarget(old); }
  stamp(x, z, hw, hl, angle, red, green, shape) { if (this.n >= BATCH) return; this.a.setXYZW(this.n, x, z, hw, hl); this.b.setXYZW(this.n, angle, red, green, shape); this.n++; }
  rut(x, z, w, len, heading) { this.stamp(x, z, w, len, heading, 0.16, 0, 0); }
  scorch(x, z, r) { this.stamp(x, z, r, r, x * 7 + z, 0.62, 0, 1); }
  /** A hole with loose earth thrown up around it. */
  crater(x, z, r) { this.stamp(x, z, r, r, x * 5 + z, 0.4, 0.75, 3); }
  blood(x, z, r) { this.stamp(x, z, r, r, x * 9 + z * 5, 1, 0, 4); }
  smear(x, z, w, len, heading, k) { this.stamp(x, z, w, len, heading, k, 0, 5); }
  apron(x, z, half) { this.stamp(x, z, half, half, 0, 0, 0.85, 2); }
  /** Worn earth wherever everybody has to drive: on ramps and in front of bridges. Streets are paved. */
  tracks(map) {
    map.lanes.forEach((v, i) => { const x = i % map.size, z = (i / map.size) | 0; if (!v || map.city || map.cell(x, z) !== GROUND || x % 2 || z % 2) return; this.apron(x + 0.5, z + 0.5, 1.5); if (this.n >= BATCH) this.flush(); });
    this.flush();
  }
  update(dt) { if ((this.timer -= dt) > 0 && this.n < BATCH / 2) return; this.timer = ROUND; this.flush(); }
  flush() {
    if (!this.n) return;
    this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true;
    const r = this.renderer, old = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.enabled;
    r.autoClear = false; r.shadowMap.enabled = false; r.setRenderTarget(this.target); r.render(this.scene, this.camera); r.setRenderTarget(old); r.autoClear = auto; r.shadowMap.enabled = sh;
    this.n = 0;
  }
  dispose() { this.target.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
