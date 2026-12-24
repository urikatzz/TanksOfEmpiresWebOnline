import * as THREE from 'three';

/** Uniforms every world shader shares, so fog of war and time stay in step everywhere. */
export const shared = {
  uTime: { value: 0 },
  uFog: { value: null },
  uFogOn: { value: 1 },
  uFogTint: { value: new THREE.Color(0x16201f) },
  uMap: { value: 112 },
};

export const NOISE_GLSL = /* glsl */`
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float fbm2(vec2 p){ return vnoise(p)*.55+vnoise(p*2.1+7.3)*.28+vnoise(p*4.3+3.1)*.17; }
`;

/**
 * The same clouds as fbm2, painted once into a small repeating texture. Smoke covers the screen many
 * times over in a big fight, and one lookup is far cheaper than twelve hashes for every pixel.
 */
export const CLOUD_SPAN = 16; // noise units before the texture repeats
export function cloudTexture(res = 256) {
  const data = new Uint8Array(res * res), hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const layer = (u, v, n) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (p, q) => hash(p % n + n, q % n + n * 3);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) { const u = x / res, v = y / res; data[y * res + x] = 255 * (layer(u, v, CLOUD_SPAN) * 0.55 + layer(u, v, CLOUD_SPAN * 2) * 0.28 + layer(u, v, CLOUD_SPAN * 4) * 0.17); }
  const t = new THREE.DataTexture(data, res, res, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

export const FOG_GLSL = /* glsl */`
uniform sampler2D uFog; uniform float uFogOn; uniform float uMap; uniform vec3 uFogTint; uniform float uTime;
vec3 fogOfWar(vec3 c, vec3 w){
  vec2 uv=w.xz/uMap;
  float f=mix(1.,texture2D(uFog,uv).r,uFogOn);
  vec2 o=max(max(-uv,uv-1.),0.)*uMap;
  float out_=smoothstep(0.,26.,length(o));
  float lum=dot(c,vec3(.3,.59,.11));
  vec3 memory=mix(vec3(lum),c,.4)*vec3(.40,.44,.47);
  float drift=fbm2(w.xz*.07+uTime*.018)*.7+fbm2(w.xz*.21-uTime*.03)*.3;
  vec3 cloud=uFogTint*(.45+1.1*drift);
  vec3 r=mix(cloud,memory,smoothstep(.02,.48,f));
  r=mix(r,c,smoothstep(.55,.98,f));
  return mix(r,uFogTint*(.5+.7*drift),out_*.92);
}
`;

export function bindShared(shader, extra = {}) { Object.assign(shader.uniforms, shared, extra); }

/**
 * The one material used for every machine and building. Per-vertex data does the work of textures:
 * color = paint, aFx = (glow, metal, track distance or flag length, track side / 2 = flag).
 */
export function createArmyMaterial({ clip = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.05 });
  m.userData.uClip = { value: 99 };
  m.onBeforeCompile = (s) => {
    bindShared(s, { uClip: m.userData.uClip });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFx; attribute vec4 aInst; uniform float uTime;
        varying vec4 vFx; varying vec3 vW; varying vec3 vL; varying vec3 vI;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFx=aFx; vL=position; vI=vec3(0.);
        if(aFx.w>1.5){ transformed.z+=sin(uTime*7.-aFx.z*5.)*aFx.z*.16; transformed.y+=sin(uTime*5.-aFx.z*4.)*aFx.z*.05; }
        #ifdef USE_INSTANCING
          vI=vec3(aFx.w<0.?aInst.x:aInst.y,aInst.z,aInst.w);
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp_=instanceMatrix*wp_;
        #endif
        vW=(modelMatrix*wp_).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vFx; varying vec3 vW; varying vec3 vL; varying vec3 vI; uniform float uClip;
        ${NOISE_GLSL}${FOG_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${clip ? 'if(vL.y>uClip) discard;' : ''}
        float grime=vnoise(vL.xz*5.+vL.y*3.7)*.55+vnoise(vL.zy*13.+vL.x*9.)*.45;
        diffuseColor.rgb*=.82+.34*grime;
        if(vFx.z>0.&&abs(vFx.w)<1.5){ float k=fract((vFx.z+vI.x)*5.5); diffuseColor.rgb*=.4+1.15*smoothstep(.08,.24,k)*smoothstep(.96,.8,k); }
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.02,.019)*(.6+.9*grime),vI.y);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor=mix(metalnessFactor,.9,vFx.y); roughnessFactor=mix(roughnessFactor+(grime-.5)*.2,.34,vFx.y);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*vFx.x*1.9*(1.-vI.y)+vec3(1.,.85,.65)*vI.z*.55;
        ${clip ? 'totalEmissiveRadiance+=vec3(1.,.62,.2)*smoothstep(.16,0.,uClip-vL.y)*1.4;' : ''}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=fogOfWar(gl_FragColor.rgb,vW);');
  };
  m.customProgramCacheKey = () => `army${clip}`;
  return m;
}
