import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { NOISE_GLSL } from './materials.js';

const RES = 1024;

/**
 * The slow, wide noise that decides which soil lies where, worked out once per battle instead of for
 * every pixel of every frame. It covers the map and `pad` units of scenery around it.
 * Red = broad patches, green = middling ones, blue = bare earth, alpha = which way the texture is turned.
 */
export class GroundNoise {
  constructor(renderer, size, pad) {
    this.target = new THREE.WebGLRenderTarget(RES, RES, { depthBuffer: false }); this.area = new THREE.Vector2(pad, size + pad * 2); // world position to texture: (p + x) / y
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { uArea: { value: this.area } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec2 vUv; uniform vec2 uArea; ${NOISE_GLSL} void main(){ vec2 p=vUv*uArea.y-uArea.x; gl_FragColor=vec4(fbm2(p*.055),fbm2(p*.23+9.),fbm2(p*.16+31.),vnoise(p*.13+3.)); }` });
    const quad = new FullScreenQuad(m), old = renderer.getRenderTarget(); renderer.setRenderTarget(this.target); quad.render(renderer); renderer.setRenderTarget(old); m.dispose(); quad.dispose();
  }
  get texture() { return this.target.texture; }
  dispose() { this.target.dispose(); }
}
