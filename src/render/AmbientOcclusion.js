import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }';
const DEPTH = `uniform highp sampler2D tDepth; uniform vec2 uClip; float linear(float d){ return uClip.x*uClip.y/(uClip.y-d*(uClip.y-uClip.x)); }`;

/**
 * Darkens creases and the ground right under things, where little of the sky can be seen. For every
 * pixel it walks outwards in a few directions, measures how high the horizon rises on both sides,
 * and keeps the share of sky left between (GTAO). Works from the depth of the finished scene, so
 * nothing has to be drawn twice.
 */
export class AmbientOcclusion {
  constructor(camera) {
    this.camera = camera; const target = () => new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGFormat, type: THREE.HalfFloatType, depthBuffer: false }); // occlusion, distance
    this.a = target(); this.b = target();
    this.trace = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tDepth: { value: null }, uClip: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() } }, vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform vec2 uTan; uniform vec2 uSize; ${DEPTH}
        const float REACH=1.15; const int WAYS=3, STEPS=4;
        vec3 at(vec2 uv){ float z=linear(texture2D(tDepth,uv).r); return vec3((uv*2.-1.)*uTan*z,-z); }
        void main(){
          vec3 p=at(vUv); vec2 e=1./uSize; if(-p.z>uClip.y*.95){ gl_FragColor=vec4(1.,-p.z,0.,1.); return; }
          // Of the two neighbours on each side, trust the one on the same surface.
          vec3 r=at(vUv+vec2(e.x,0.))-p, l=p-at(vUv-vec2(e.x,0.)), u=at(vUv+vec2(0.,e.y))-p, d=p-at(vUv-vec2(0.,e.y));
          vec3 n=cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d), v=normalize(-p); float size=length(n); n=size>0.?n/size:v;
          float spin=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), jump=fract(spin*7.13+.37), sum=0., px=REACH/(-p.z*2.*uTan.y);
          for(int i=0;i<WAYS;i++){
            float a=(float(i)+spin)*3.14159265/float(WAYS); vec2 w=vec2(cos(a),sin(a)); vec3 dir=vec3(w,0.), ax=normalize(cross(dir,v)), t=cross(v,ax), np=n-ax*dot(n,ax); float ln=max(length(np),1e-4);
            float g=ln>1e-4?atan(dot(np,t),dot(np,v)):0.; vec2 hz=vec2(-1.);
            for(int j=0;j<STEPS;j++){ float q=(float(j)+jump)/float(STEPS); vec2 o=w*vec2(uTan.y/uTan.x,1.)*px*(q*q+.02);
              vec3 f=at(vUv+o)-p, k=at(vUv-o)-p; float lf=length(f), lk=length(k);
              hz.x=max(hz.x,mix(-1.,dot(f,v)/lf,smoothstep(REACH*1.6,REACH*.5,lf))); hz.y=max(hz.y,mix(-1.,dot(k,v)/lk,smoothstep(REACH*1.6,REACH*.5,lk))); }
            float h1=g+min(acos(clamp(hz.x,-1.,1.))-g,1.5708), h2=g+max(-acos(clamp(hz.y,-1.,1.))-g,-1.5708);
            sum+=ln*.25*(-cos(2.*h1-g)+cos(g)+2.*h1*sin(g)-cos(2.*h2-g)+cos(g)+2.*h2*sin(g)); }
          gl_FragColor=vec4(clamp(sum/float(WAYS),0.,1.),-p.z,0.,1.); }` });
    // Averages out the grain, but never across the outline of something nearer or further.
    this.soften = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tMap: { value: null }, uStep: { value: new THREE.Vector2() } }, vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep;
        void main(){ vec2 c=texture2D(tMap,vUv).rg; float s=c.r, w=1.;
          for(int i=1;i<=3;i++) for(int k=-1;k<=1;k+=2){ vec2 q=texture2D(tMap,vUv+uStep*float(i*k)).rg; float x=max(0.,1.-abs(q.g-c.g)*3.)*(1.-float(i)*.2); s+=q.r*x; w+=x; }
          gl_FragColor=vec4(s/w,c.g,0.,1.); }` });
    this.quad = new FullScreenQuad(this.trace);
  }
  get texture() { return this.a.texture; }
  get materials() { return [this.trace, this.soften]; }
  setSize(w, h) { this.a.setSize(w, h); this.b.setSize(w, h); }

  render(renderer, depth) {
    const c = this.camera, u = this.trace.uniforms, { width: w, height: h } = this.a, tan = Math.tan((c.fov * Math.PI) / 360);
    u.tDepth.value = depth; u.uClip.value.set(c.near, c.far); u.uTan.value.set(tan * c.aspect, tan); u.uSize.value.set(w, h);
    this.draw(renderer, this.trace, this.a);
    const s = this.soften.uniforms; s.tMap.value = this.a.texture; s.uStep.value.set(1 / w, 0); this.draw(renderer, this.soften, this.b);
    s.tMap.value = this.b.texture; s.uStep.value.set(0, 1 / h); this.draw(renderer, this.soften, this.a);
  }
  draw(renderer, material, target) { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); }
  dispose() { this.a.dispose(); this.b.dispose(); this.trace.dispose(); this.soften.dispose(); this.quad.dispose(); }
}
