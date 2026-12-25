import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CLOUD_GLSL, NOISE_GLSL, FOG_GLSL, bindShared, shared } from './materials.js';

/** Height of the air that catches the light. */
const TOP = 17;
/** Room each beam has to itself, across the picture. */
const CELL = 4.6;
/** The way the camera looks at a middling zoom: see CameraRig. */
const LOOK = [-0.44, -0.783, -0.44];

/**
 * Beams of sunlight falling through gaps in the clouds. The camera looks down and never sees the sun,
 * so the beams stand in the world: every pixel walks through the air in front of it and adds up how
 * much of it is lit. A beam starts at the same clouds that cast the drifting shadows, and stops at
 * whatever is in the sun's shadow map, so trees, buildings and cliffs cut into it.
 *
 * Beams are soft, so they are worked out at half size.
 */
export class SunShafts {
  constructor(camera, sun, steps) {
    this.camera = camera; this.sun = sun; this.power = 0; this.color = new THREE.Vector3(1, 1, 1);
    this.target = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGFormat, type: THREE.HalfFloatType, depthBuffer: false }); // light in the air, light on the ground
    const m = this.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { STEPS: steps },
      uniforms: { tDepth: { value: null }, tSun: { value: null }, uUnproject: { value: new THREE.Matrix4() }, uSunView: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uSlit: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec2 vUv; uniform highp sampler2D tDepth; uniform highp sampler2DShadow tSun; uniform mat4 uUnproject,uSunView; uniform vec3 uEye,uSunDir; uniform vec2 uSlit;
        ${NOISE_GLSL}${FOG_GLSL}${CLOUD_GLSL}
        const float TOP=${TOP.toFixed(1)}, CELL=${CELL.toFixed(1)};
        // Follows the sunray through w down to the ground, so a beam is the same all along its length. Each cell of a
        // slowly drifting grid holds one beam or none. Beams are longer the way the camera looks, which makes them
        // brighter without making them wider; clouds overhead put them out, and they gather in groups.
        float beam(vec3 w){ vec2 p=w.xz-uSunDir.xz/uSunDir.y*w.y, drift=vec2(uTime*.0011,uTime*.0006);
          float cloud=texture2D(uCloudMap,p*.0021+drift).r, group=texture2D(uCloudMap,p*.0042+drift*2.+.37).r;
          p+=drift*476.; vec2 q=vec2(dot(p,uSlit.yx*vec2(-1.,1.)),dot(p,uSlit)*.34)/CELL; q.x+=hash12(vec2(floor(q.y),7.))*.6; vec2 c=floor(q); float h=hash12(c), k=hash12(c+31.7);
          float r=mix(.5,1.7,k*k), d=length(q-c-.5-(vec2(h,fract(h*57.))-.5)*.45)*CELL;
          group=smoothstep(.3,.5,group)*(1.-.9*smoothstep(.54,.68,cloud));
          return group*smoothstep(r,r*.35,d)*step(.3,h)*(.55+.45*sin(uTime*.35+h*40.))*mix(1.,.6,k); }
        float sunAt(vec3 w){ vec3 s=(uSunView*vec4(w,1.)).xyz; return any(greaterThan(abs(s.xy-.5),vec2(.495)))||s.z>1.?1.:texture(tSun,vec3(s.xy,s.z-.0008)); }
        void main(){
          vec4 e=uUnproject*vec4(vec3(vUv,texture2D(tDepth,vUv).r)*2.-1.,1.); vec3 end=e.xyz/e.w, ray=end-uEye; float far=length(ray); ray/=far;
          float from=max(0.,(uEye.y-TOP)/max(-ray.y,.05)), len=max(0.,far-from), lit=0.;
          float jump=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          // Air right in front of the camera is left out: zoomed in, the camera may stand inside a beam.
          for(int i=0;i<STEPS;i++){ float t=from+len*(float(i)+jump)/float(STEPS); vec3 w=uEye+ray*t; float b=beam(w); if(b>.01) lit+=b*sunAt(w)*smoothstep(TOP,TOP*.5,w.y)*smoothstep(-2.,6.,w.y)*smoothstep(3.,13.,t); }
          lit*=len/(TOP*float(STEPS)); lit/=1.+max(0.,lit-.07)*9.;
          // Nothing shines out of land nobody has seen.
          float seen=mix(1.,smoothstep(.3,.9,texture2D(uFog,end.xz/uMap).r),uFogOn);
          float pool=beam(end); if(pool>.01) pool*=sunAt(end+uSunDir*.25);
          gl_FragColor=vec4(lit*seen,pool*seen,0.,1.); }` });
    bindShared(m); this.quad = new FullScreenQuad(m);
  }
  get texture() { return this.target.texture; }
  setSize(w, h) { this.target.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  render(renderer, depth, unproject) {
    if (this.power <= 0.01 || !this.sun.shadow.map) return false;
    const u = this.material.uniforms; u.tDepth.value = depth; u.tSun.value = this.sun.shadow.map.depthTexture; u.uUnproject.value.copy(unproject); u.uSunView.value.copy(this.sun.shadow.matrix); u.uEye.value.setFromMatrixPosition(this.camera.matrixWorld);
    this.aim(u.uSlit.value, shared.uSunDir.value); renderer.setRenderTarget(this.target); this.quad.render(renderer); return true;
  }
  /** Where the line of sight runs once every point of it has slid down its sunray to the ground. Fixed, so beams do not turn while zooming. */
  aim(slit, sun) { slit.set(LOOK[0] - (sun.x / sun.y) * LOOK[1], LOOK[2] - (sun.z / sun.y) * LOOK[1]).normalize(); }
  dispose() { this.target.dispose(); this.material.dispose(); this.quad.dispose(); }
}
