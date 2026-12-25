import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { clamp } from '../core/math.js';
import { SmoothScenePass } from './passes.js';
import { groundTextures, skyTexture, surfaceTextures } from './TextureLibrary.js';
import { shared } from './materials.js';
import { BIOMES } from './biomes.js';

/** `detail` is how far away the camera may be before small parts of models are left out, `effects` the share of smoke, sparks and rain that is drawn. */
const QUALITY = {
  high: { ratio: 2, shadow: 3072, bloom: true, samples: 4, occlusion: true, shafts: 20, detail: 44, effects: 1 },
  medium: { ratio: 1.25, shadow: 2048, bloom: true, samples: 2, occlusion: true, shafts: 12, detail: 30, effects: 0.75 },
  low: { ratio: 1, shadow: 1024, bloom: false, samples: 0, occlusion: false, shafts: 0, detail: 0, effects: 0.5 },
};

/** Final colour grade: gentle contrast, warm highlights, soft vignette. */
const Grade = {
  uniforms: { tDiffuse: { value: null }, uHurt: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uHurt; uniform vec3 uTint; varying vec2 vUv;
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(.3,.59,.11));
      c=mix(vec3(l),c,1.1); c=mix(c,c*c*(3.-2.*c),.22); c*=mix(vec3(.96,.99,1.04),vec3(1.03,1.,.96),smoothstep(.15,.8,l))*uTint;
      vec2 q=vUv-.5; float v=smoothstep(.95,.35,length(q*vec2(1.05,1.15))); c*=mix(.76,1.,v); c=mix(c,vec3(.75,.1,.05),uHurt*(1.-v)*.5);
      gl_FragColor=vec4(c,1.); }`,
};

/** Renderer, lights and post-processing. Knows nothing about tanks. */
export class Stage {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 260);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = 2.2;
    this.sky = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    this.scene.add(this.sun, this.sun.target, this.sky);
    this.dir = new THREE.Vector3(-0.6, 0.85, 0.3).normalize();
    this.makeEnvironment();
    this.setQuality('high');
  }

  /** A tiny painted sky, prefiltered so metal has something to reflect. Used until a photographed one has loaded. */
  makeEnvironment() {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
      vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 p; void main(){ vec3 d=normalize(p); vec3 c=mix(vec3(.30,.27,.22),vec3(.95,.86,.72),smoothstep(-.25,.08,d.y)); c=mix(c,vec3(.28,.46,.75),smoothstep(.05,.8,d.y)); c+=vec3(6.,4.8,3.2)*pow(max(dot(d,normalize(vec3(-.6,.75,.3))),0.),60.); gl_FragColor=vec4(c,1.); }' })));
    const pm = new THREE.PMREMGenerator(this.renderer); this.painted = pm.fromScene(s, 0.03).texture; this.scene.environment = this.painted; this.scene.environmentIntensity = 0.42; pm.dispose();
  }

  /** Light from a photographed sky, turned so that its sun stands where ours does. */
  async useSky(b) {
    this.mood = b; const panorama = await skyTexture(b.panorama); if (!panorama || this.mood !== b) return;
    this.skies ??= new Map(); const key = b.panorama; if (!this.skies.has(key)) { const pm = new THREE.PMREMGenerator(this.renderer); this.skies.set(key, pm.fromEquirectangular(panorama).texture); pm.dispose(); }
    this.scene.environment = this.skies.get(key); this.scene.environmentIntensity = b.ambient; this.scene.environmentRotation.set(0, Math.atan2(this.dir.x, this.dir.z) - Math.PI / 2, 0);
  }
  /** Settles once everything a biome is drawn with has loaded. The game never waits for it. */
  ready(name) { const b = BIOMES[name], g = groundTextures(b.ground); return Promise.all([surfaceTextures().loaded, g.color.loaded, g.shape.loaded, this.useSky(this.mood ?? b)]); }

  /** `b` is a biome from biomes.js, possibly changed by the hour. */
  setMood(b) {
    this.sun.color.set(b.sun); this.sun.intensity = b.sunPower; this.sky.color.set(b.sky); this.sky.groundColor.set(b.bounce); this.sky.intensity = b.fill;
    this.dir.set(...b.sunDir).normalize(); this.scene.background = new THREE.Color(b.fog);
    this.clearHaze = new THREE.Color(b.haze).multiplyScalar(0.55); this.haze = this.clearHaze.clone(); shared.uDust.value.set(b.dust); shared.uCloudShade.value = b.clouds; this.useSky(b);
    shared.uSunDir.value.copy(this.dir); shared.uLamps.value = b.lamps ?? 1; this.tint = new THREE.Vector3(...(b.tint ?? [1, 1, 1])); this.grade.uniforms.uTint.value.copy(this.tint); this.overcast(1, this.haze, 0, 0);
  }
  /** Bad weather: `light` is the share of the sun that still gets through, `amount` how far the air has turned to `haze`. */
  overcast(light, haze, amount, thick) {
    this.sun.intensity = this.mood.sunPower * light; const c = this.sun.color, k = light * 1.05; shared.uSunTint.value.set(c.r * k, c.g * k, c.b * k);
    this.haze.copy(this.clearHaze).lerp(haze, amount); this.thick = 1 + amount * thick;
    this.rays = (this.mood.rays ?? 0) * Math.max(0, 1 - amount * 1.6); this.fogScene(); // sunbeams belong to fair weather
  }
  /** Hands haze and sunbeams to the pass that draws them. */
  fogScene() { if (!this.scenePass || !this.haze) return; this.scenePass.haze.copy(this.haze); this.scenePass.thick.value = this.thick ?? 1; const s = this.scenePass.shafts; if (s) { s.power = this.rays ?? 0; s.color.set(this.sun.color.r, this.sun.color.g, this.sun.color.b); } }

  setQuality(name) {
    this.quality = name; const q = QUALITY[name]; this.detailRange = q.detail; this.effects = q.effects;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.ratio));
    this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    for (const p of this.composer?.passes ?? []) p.dispose(); this.composer?.dispose();
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: !q.samples }); // SmoothScenePass brings its own depth
    this.composer = new EffectComposer(this.renderer, rt); this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.scenePass = q.samples ? new SmoothScenePass(this.scene, this.camera, q.samples, { ...q, sun: this.sun }) : null; this.fogScene();
    this.composer.addPass(this.scenePass ?? new RenderPass(this.scene, this.camera));
    if (q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.5, 1.0); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass()); this.grade = new ShaderPass(Grade); if (this.tint) this.grade.uniforms.uTint.value.copy(this.tint); this.composer.addPass(this.grade);
    if (this.w) this.resize(this.w, this.h);
  }

  resize(w, h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.composer.setSize(w, h); this.scenePass?.setSoftSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  /** Keeps the shadow frustum tight around what the camera can see, snapped to whole texels. */
  aimSun(x, z, reach) {
    const s = this.sun.shadow, c = s.camera, r = clamp(reach, 14, 60);
    if (Math.abs((this.reach ?? 0) - r) > 1.5) { this.reach = r; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 150; c.updateProjectionMatrix(); }
    const step = (this.reach * 2) / s.mapSize.x * 8; x = Math.round(x / step) * step; z = Math.round(z / step) * step;
    this.sun.target.position.set(x, 0, z); this.sun.position.set(x, 0, z).addScaledVector(this.dir, 75); this.sun.target.updateMatrixWorld();
  }
  render(hurt = 0) { this.grade.uniforms.uHurt.value = hurt; this.composer.render(); }
}

/** RTS camera: fixed diagonal heading, smooth pan and zoom, light shake. */
export class CameraRig {
  constructor(camera, map) { this.camera = camera; this.map = map; this.x = this.gx = map.size / 2; this.z = this.gz = map.size / 2; this.d = this.gd = 34; this.shake = 0; this.y = 0; this.yaw = Math.PI / 4; this.min = 13; this.max = 62; this.frustum = new THREE.Frustum(); this.clip = new THREE.Matrix4(); this.ball = new THREE.Sphere(); }
  jump(x, z, d = this.gd) { this.x = this.gx = x; this.z = this.gz = z; this.d = this.gd = d; this.clampGoal(); }
  /** Show a place at once. Unlike a drag, the height over hills must not ease in either. */
  cut(x, z) { this.jump(x, z); this.y = Math.max(0, this.map.heightAt(this.x, this.z)); }
  glide(x, z) { this.gx = x; this.gz = z; this.clampGoal(); }
  /** Pan in screen space: right and up. */
  pan(r, u) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.gx += r * c - u * s; this.gz += -r * s - u * c; this.clampGoal(); }
  zoom(f) { this.gd = clamp(this.gd * f, this.min, this.max); }
  clampGoal() { const S = this.map.size; this.gx = clamp(this.gx, 1, S - 1); this.gz = clamp(this.gz, 1, S - 1); }
  get pitch() { return 0.8 + 0.2 * clamp((this.d - this.min) / (this.max - this.min), 0, 1); }
  update(dt) {
    const k = 1 - Math.exp(-dt * 11); this.x += (this.gx - this.x) * k; this.z += (this.gz - this.z) * k; this.d += (this.gd - this.d) * (1 - Math.exp(-dt * 8));
    this.y += (Math.max(0, this.map.heightAt(this.x, this.z)) - this.y) * (1 - Math.exp(-dt * 4));
    const p = this.pitch, h = Math.cos(p) * this.d; this.shake = Math.max(0, this.shake - dt * 1.6);
    const q = this.shake ** 2 * 0.55, sx = (Math.random() - 0.5) * q, sy = (Math.random() - 0.5) * q;
    this.camera.position.set(this.x + Math.sin(this.yaw) * h + sx, this.y + Math.sin(p) * this.d + sy, this.z + Math.cos(this.yaw) * h - sx);
    this.camera.lookAt(this.x + sx, this.y + sy, this.z - sx);
    this.camera.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
  }
  /** Could any part of a ball at this point be in the picture? */
  inView(x, y, z, r) { this.ball.center.set(x, y, z); this.ball.radius = r; return this.frustum.intersectsSphere(this.ball); }
}
