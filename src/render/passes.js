import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AmbientOcclusion } from './AmbientOcclusion.js';
import { SunShafts } from './SunShafts.js';

/**
 * Some graphics chips, mostly in phones, now and then work out a colour that is not a number or is
 * endless. Bloom would smear that one pixel into a black block as large as the screen. The bits are
 * tested, because compilers may drop a plain isnan().
 */
const BROKEN_GLSL = 'bool broken(vec3 c){ return any(equal(floatBitsToUint(c)&uvec3(0x7f800000u),uvec3(0x7f800000u))); }';

/**
 * Draws the scene with smooth edges into a target of its own and hands on a plain copy. Only the
 * scene has edges to smooth: if the composer's own buffers were multisampled, every later
 * full-screen step would pay for it too, which cost more than drawing two hundred tanks.
 *
 * The copy is also where what depends on distance is added: ambient occlusion, haze lying in
 * the low ground, and beams of sunlight.
 */
export class SmoothScenePass extends Pass {
  constructor(scene, camera, samples, { occlusion = false, shafts = 0, sun = null, format = { type: THREE.HalfFloatType } } = {}) {
    super(); this.needsSwap = false; this.camera = camera; this.inner = new RenderPass(scene, camera);
    this.target = new THREE.WebGLRenderTarget(4, 4, { ...format, samples, depthTexture: new THREE.DepthTexture(4, 4) });
    this.occlusion = occlusion ? new AmbientOcclusion(camera) : null;
    this.shafts = shafts ? new SunShafts(camera, sun, shafts) : null;
    this.haze = new THREE.Color(0xffffff); this.thick = { value: 1 };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { ...(occlusion && { OCCLUSION: '' }), ...(shafts && { SHAFTS: '' }) },
      uniforms: { tMap: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, tDark: { value: this.occlusion?.texture ?? null }, tShafts: { value: this.shafts?.texture ?? null }, uShafts: { value: new THREE.Vector3() }, uHaze: { value: this.haze }, uThick: this.thick, uUnproject: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uAhead: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap, tDark, tShafts; uniform vec3 uShafts; uniform highp sampler2D tDepth; uniform vec3 uHaze, uEye; uniform mat4 uUnproject;
        uniform vec3 uAhead; uniform float uThick; ${BROKEN_GLSL}
        // A broken pixel borrows its colour from the first sound one nearby.
        vec3 sceneAt(vec2 uv){ vec3 c=texture2D(tMap,uv).rgb; if(!broken(c)) return c; vec2 e=1.5/vec2(textureSize(tMap,0));
          for(int i=0;i<8;i++){ float a=float(i)*.785398; c=texture2D(tMap,uv+e*(i<4?1.:2.)*vec2(cos(a*2.),sin(a*2.))).rgb; if(!broken(c)) return c; } return uHaze; }
        #ifdef OCCLUSION
          // The shade is coarser than the picture. Of the four nearest values, lean on those from the same distance, or outlines get teeth.
          float darkAt(vec2 uv, float z){ vec2 n=vec2(textureSize(tDark,0)), q=uv*n-.5, f=fract(q); ivec2 b=ivec2(floor(q)), m=ivec2(n)-1; float s=0., t=0.;
            for(int i=0;i<4;i++){ ivec2 o=ivec2(i&1,i>>1); vec2 d=texelFetch(tDark,clamp(b+o,ivec2(0),m),0).rg; vec2 k=mix(1.-f,f,vec2(o)); float x=(k.x*k.y+.001)/(.02+abs(d.g-z)); s+=d.r*x; t+=x; } return s/t; }
        #endif
        void main(){ vec3 c=sceneAt(vUv), plain=c;
          vec4 w=uUnproject*vec4(vec3(vUv,texture2D(tDepth,vUv).r)*2.-1.,1.); w.xyz/=w.w; float far=length(w.xyz-uEye);
          #ifdef OCCLUSION
            // Bright spots are lit by the sun or burn themselves, and lose little when the sky is hidden.
            float a=darkAt(vUv,dot(w.xyz-uEye,uAhead)), l=dot(c,vec3(.3,.59,.11)); a=pow(clamp(a,0.,1.),1.35); c*=mix(a,1.,smoothstep(.35,2.2,l)*.75);
          #endif
          float air=1.-exp((-far*.0016-far*.0022*exp(-max(w.y,-1.)*.9))*uThick); c=mix(c,uHaze,air*(.35+.65*smoothstep(0.,.12,dot(c,vec3(.33)))));
          #ifdef SHAFTS
            // Four blurred looks hide the grain. Light mostly strengthens what is there, as a plain veil would wash out dark
            // units. Sand and snow have no room to get brighter, so there the ground between beams steps back a little.
            if(uShafts.x>0.){ vec2 e=1.2/vec2(textureSize(tShafts,0)); vec2 s=.25*(texture2D(tShafts,vUv+e*vec2(.5,1.)).rg+texture2D(tShafts,vUv+e*vec2(-1.,.5)).rg+texture2D(tShafts,vUv+e*vec2(-.5,-1.)).rg+texture2D(tShafts,vUv+e*vec2(1.,-.5)).rg);
              vec3 ray=uShafts*s.r; float l=dot(c,vec3(.3,.59,.11)); c*=1.-.24*(1.-smoothstep(0.,.07,s.r))*min(uShafts.x*.5,1.)*smoothstep(.2,.75,l)*(1.-smoothstep(1.1,1.8,l)); // but not lamps and fire
              c*=1.+ray*3.2+uShafts*s.g*.16; c+=ray*.42; }
          #endif
          gl_FragColor=vec4(broken(c)?plain:c,1.); }` }));
  }
  setSize(w, h) { this.target.setSize(w, h); }
  /** What has to be compiled before the first picture. */
  get materials() { return [this.quad.material, ...(this.occlusion?.materials ?? []), ...(this.shafts ? [this.shafts.material] : [])]; }
  /** Occlusion and beams are soft, so on dense screens they are worked out at the size of a plain one. */
  setSoftSize(w, h) { this.occlusion?.setSize(w, h); this.shafts?.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer, dt, masked) {
    this.inner.render(renderer, null, this.target, dt, masked); this.occlusion?.render(renderer, this.target.depthTexture);
    const u = this.quad.material.uniforms, c = this.camera; u.uUnproject.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); u.uEye.value.setFromMatrixPosition(c.matrixWorld); c.getWorldDirection(u.uAhead.value);
    const s = this.shafts; if (s) { if (s.render(renderer, this.target.depthTexture, u.uUnproject.value)) u.uShafts.value.copy(s.color).multiplyScalar(s.power); else u.uShafts.value.set(0, 0, 0); }
    renderer.setRenderTarget(readBuffer); this.quad.render(renderer);
  }
  dispose() { this.target.depthTexture.dispose(); this.target.dispose(); this.occlusion?.dispose(); this.shafts?.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
}

/** Works out the glow around bright things and keeps it in `glow`, for FinalPass to add. */
export class GlowPass extends UnrealBloomPass {
  constructor(strength, radius, threshold, format) {
    super(new THREE.Vector2(4, 4), strength, radius, threshold); this.blendMaterial.visible = false; // or it would be laid over the whole picture in a step of its own
    for (const t of [this.renderTargetBright, ...this.renderTargetsHorizontal, ...this.renderTargetsVertical]) Object.assign(t.texture, format);
  }
  get materials() { return [this.materialHighPassFilter, ...this.separableBlurMaterials, this.compositeMaterial]; }
  get glow() { return this.renderTargetsHorizontal[0].texture; }
}

/**
 * The last step: glow, tone mapping, screen colours and the colour grade (gentle contrast, warm
 * highlights, soft vignette) in one go. Each full-screen step more would read and write every pixel again.
 */
export class FinalPass extends Pass {
  constructor(glow = null) {
    super(); this.needsSwap = false;
    this.uniforms = { tDiffuse: { value: null }, tGlow: { value: glow }, toneMappingExposure: { value: 1 }, uHurt: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } };
    this.quad = new FullScreenQuad(new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: this.uniforms, defines: glow ? { GLOW: '' } : {},
      vertexShader: 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `precision highp float; uniform sampler2D tDiffuse, tGlow; uniform float uHurt; uniform vec3 uTint; varying vec2 vUv;
        #include <tonemapping_pars_fragment>
        #include <colorspace_pars_fragment>
        void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb;
          #ifdef GLOW
            c+=texture2D(tGlow,vUv).rgb;
          #endif
          c=sRGBTransferOETF(vec4(ACESFilmicToneMapping(c),1.)).rgb; float l=dot(c,vec3(.3,.59,.11));
          c=mix(vec3(l),c,1.1); c=mix(c,c*c*(3.-2.*c),.22); c*=mix(vec3(.96,.99,1.04),vec3(1.03,1.,.96),smoothstep(.15,.8,l))*uTint;
          vec2 q=vUv-.5; float v=smoothstep(.95,.35,length(q*vec2(1.05,1.15))); c*=mix(.76,1.,v); c=mix(c,vec3(.75,.1,.05),uHurt*(1.-v)*.5);
          gl_FragColor=vec4(c,1.); }` }));
  }
  get materials() { return [this.quad.material]; }
  render(renderer, writeBuffer, readBuffer) { this.uniforms.tDiffuse.value = readBuffer.texture; this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure; renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer); }
  dispose() { this.quad.material.dispose(); this.quad.dispose(); }
}
