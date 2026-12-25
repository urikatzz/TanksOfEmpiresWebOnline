import * as THREE from 'three';
import { SURFACE, surfaceTextures } from './TextureLibrary.js';

/** Uniforms every world shader shares, so fog of war and time stay in step everywhere. */
export const shared = {
  uTime: { value: 0 },
  uFog: { value: null },
  uFogOn: { value: 1 },
  uFogTint: { value: new THREE.Color(0x16201f) },
  uMap: { value: 112 },
  uCloudMap: { value: null },
  uCloudShade: { value: 0 }, // how dark the shadows of passing clouds are
  uDust: { value: new THREE.Color(0x6b5a42) }, // what settles on vehicles and walls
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

shared.uCloudMap.value = cloudTexture();

/** Sunlight left at a place after the clouds drifting overhead have taken their share. */
export const CLOUD_GLSL = /* glsl */`
uniform sampler2D uCloudMap; uniform float uCloudShade;
float cloudShade(vec2 p){ vec2 q=p*.0021+vec2(uTime*.0011,uTime*.0006); float n=texture2D(uCloudMap,q).r; return 1.-uCloudShade*smoothstep(.5,.66,n); }
`;
/** Goes after three's own lights, where sunlight and skylight are still separate. Needs `vW`. */
export const CLOUD_LIGHTS = `#include <lights_fragment_begin>
  { float cs_=cloudShade(vW.xz); reflectedLight.directDiffuse*=cs_; reflectedLight.directSpecular*=cs_; }`;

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

/** Texture repeats per world unit for each surface, in SURFACE order. */
const SURFACE_SCALE = [0.62, 0.5, 0.95, 0.9, 1.5, 0.8];

/**
 * The one material used for every machine and building. Per-vertex data picks the look:
 * color = paint, aFx = (glow, metal, track distance or flag length, track side / 2 = flag),
 * aMat = (surface, bare edge, how close to the mud). Textures are laid on along the model's own
 * axes, whichever a face looks along most, so models need no texture coordinates.
 */
export function createArmyMaterial({ clip = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.05 }), skin = surfaceTextures();
  m.userData.uClip = { value: 99 };
  m.onBeforeCompile = (s) => {
    bindShared(s, { uClip: m.userData.uClip, uSkin: { value: skin.texture }, uSkinOn: skin.ready });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFx; attribute vec4 aInst; attribute vec3 aMat; uniform float uTime;
        varying vec4 vFx; varying vec3 vW; varying vec3 vL; varying vec3 vI; varying vec3 vMat; varying vec3 vO; flat varying vec3 vAx; flat varying vec3 vAy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFx=aFx; vL=position; vI=vec3(0.); vMat=aMat; vO=normal; vAx=vec3(1.,0.,0.); vAy=vec3(0.,1.,0.);
        if(aFx.w>1.5){ transformed.z+=sin(uTime*7.-aFx.z*5.)*aFx.z*.16; transformed.y+=sin(uTime*5.-aFx.z*4.)*aFx.z*.05; }
        #ifdef USE_INSTANCING
          vI=vec3(aFx.w<0.?aInst.x:aInst.y,aInst.z,aInst.w); vAx=mat3(instanceMatrix)*vAx; vAy=mat3(instanceMatrix)*vAy;
        #endif
        vAx=normalMatrix*vAx; vAy=normalMatrix*vAy;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp_=instanceMatrix*wp_;
        #endif
        vW=(modelMatrix*wp_).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vFx; varying vec3 vW; varying vec3 vL; varying vec3 vI; varying vec3 vMat; varying vec3 vO; flat varying vec3 vAx; flat varying vec3 vAy; uniform float uClip;
        uniform highp sampler2DArray uSkin; uniform float uSkinOn; uniform vec3 uDust;
        const float SCALE[6]=float[6](${SURFACE_SCALE.map((v) => v.toFixed(2)).join(',')});
        ${NOISE_GLSL}${FOG_GLSL}${CLOUD_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${clip ? 'if(vL.y>uClip) discard;' : ''}
        float grime=vnoise(vL.xz*5.+vL.y*3.7)*.55+vnoise(vL.zy*13.+vL.x*9.)*.45;
        diffuseColor.rgb*=.86+.26*grime; if(vFx.w>1.5) diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.8)*.8; // sun-bleached flags
        // Lay the surface on along the axis this face looks along most. Slopes come first, before the jump between axes.
        int surf=int(vMat.x+.5); vec3 dLx=dFdx(vL), dLy=dFdy(vL), an=abs(vO), sg=vec3(vO.x<0.?-1.:1.,vO.y<0.?-1.:1.,vO.z<0.?-1.:1.); vec2 suv,sdx,sdy; vec3 tU,tV;
        if(an.y>an.x&&an.y>an.z){ suv=vL.zx; sdx=dLx.zx; sdy=dLy.zx; tU=vec3(0.,0.,1.); tV=vec3(-1.,0.,0.); }
        else if(an.x>an.z){ suv=vec2(-sg.x*vL.z,-vL.y); sdx=vec2(-sg.x*dLx.z,-dLx.y); sdy=vec2(-sg.x*dLy.z,-dLy.y); tU=vec3(0.,0.,-sg.x); tV=vec3(0.,1.,0.); }
        else { suv=vec2(sg.z*vL.x,-vL.y); sdx=vec2(sg.z*dLx.x,-dLx.y); sdy=vec2(sg.z*dLy.x,-dLy.y); tU=vec3(sg.z,0.,0.); tV=vec3(0.,1.,0.); }
        float sc=SCALE[surf], plain=step(.01,vFx.x)+step(1.5,vFx.w); plain=min(plain,1.); // lamps and flags stay clean
        vec3 skin=mix(vec3(.5),textureGrad(uSkin,vec3(suv*sc,float(surf)),sdx*sc,sdy*sc).rgb,uSkinOn*(1.-plain));
        float rusty=textureGrad(uSkin,vec3(suv*.8+.37,${SURFACE.rust}.),sdx*.8,sdy*.8).b*uSkinOn*(1.-plain);
        diffuseColor.rgb*=mix(1.,skin.b*2.,surf==${SURFACE.paint}?.55:.85);
        // Paint chips off edges first, and what is under it rusts near the ground.
        bool steel=surf==${SURFACE.paint}||surf==${SURFACE.corrugated};
        float bare=steel?smoothstep(.5,.62,vMat.y*(.42+.5*grime)+rusty*.22)*uSkinOn:0., rot=steel?smoothstep(.55,.85,rusty*(.5+.45*vMat.z+.3*grime))*(1.-.5*vFx.y):0.;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.29,.27),bare*.75); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.065,.026),rot*.8);
        // Mud splashed up from the ground, and dust lying on whatever faces the sky.
        float mud=smoothstep(.25,.95,vMat.z*(.55+.8*grime)+.12*rusty)*(steel?1.:.6), lying=smoothstep(.5,1.,vO.y)*(.05+.24*grime);
        float dusty=(1.-plain)*max(mud*.8,lying*(1.-.5*vFx.y)); diffuseColor.rgb=mix(diffuseColor.rgb,uDust*(.7+.6*grime),dusty);
        if(vFx.z>0.&&abs(vFx.w)<1.5){ float k=fract((vFx.z+vI.x)*5.5); diffuseColor.rgb*=.4+1.15*smoothstep(.08,.24,k)*smoothstep(.96,.8,k); }
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.022,.02,.019),vec3(.075,.036,.02),rusty*uSkinOn)*(.6+.9*grime),vI.y);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        float worn=max(bare*.8,vFx.y)*(1.-dusty)*(1.-rot);
        metalnessFactor=mix(metalnessFactor,.9,worn); roughnessFactor=mix(roughnessFactor-(steel?.2:-.14)+(grime-.5)*.3+(.5-skin.b)*.5,.36+.2*grime,worn);
        roughnessFactor=clamp(mix(roughnessFactor,.95,max(max(dusty,rot),vI.y*.8)),.2,1.);
        roughnessFactor=mix(roughnessFactor,.12,step(.01,vFx.x)*step(vFx.w,1.5)); // lamps and window panes are glass`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 b=(skin.rg*2.-1.)*(surf==${SURFACE.paint}?.8:1.)*(1.-.6*mud); vec3 d=tU*b.x+tV*b.y, ax=normalize(vAx), ay=normalize(vAy), az=cross(ax,ay); normal=normalize(normal+ax*d.x+ay*d.y+az*d.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*vFx.x*1.9*(1.-vI.y)+vec3(1.,.85,.65)*vI.z*.55;
        ${clip ? 'totalEmissiveRadiance+=vec3(1.,.62,.2)*smoothstep(.16,0.,uClip-vL.y)*1.4;' : ''}`)
      .replace('#include <lights_fragment_begin>', CLOUD_LIGHTS)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=fogOfWar(gl_FragColor.rgb,vW);');
  };
  m.customProgramCacheKey = () => `army${clip}`;
  return m;
}
