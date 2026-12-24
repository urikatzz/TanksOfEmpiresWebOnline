import * as THREE from 'three';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

/**
 * Draws the scene with smooth edges into a target of its own and hands on a plain copy. Only the
 * scene has edges to smooth: if the composer's own buffers were multisampled, every later
 * full-screen step would pay for it too, which cost more than drawing two hundred tanks.
 */
export class SmoothScenePass extends Pass {
  constructor(scene, camera, samples) {
    super(); this.needsSwap = false; this.inner = new RenderPass(scene, camera);
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ ...CopyShader, uniforms: { tDiffuse: { value: this.target.texture }, opacity: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  }
  setSize(w, h) { this.target.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer, dt, masked) {
    this.inner.render(renderer, null, this.target, dt, masked);
    renderer.setRenderTarget(readBuffer); this.quad.render(renderer);
  }
  dispose() { this.target.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
}
