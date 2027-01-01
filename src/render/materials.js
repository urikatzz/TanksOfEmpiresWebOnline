import * as THREE from 'three';
import { SURFACE, surfaceTextures } from './TextureLibrary.js';

/** Lengths of the lists in the shaders: lights from blasts, and rings on water. */
export const FLASHES = 6, RIPPLES = 16;

/** Uniforms every world shader shares, so fog of war and time stay in step everywhere. */
export const shared = {
  uTime: { value: 0 },
  uFog: { value: null },
  uFogOn: { value: 1 },
  uFogTint: { value: new THREE.Color(0x16201f) },
  uMap: { value: 112 },
  uCloudMap: { value: null },
  uCloudShade: { value: 0 }, // how dark the shadows of passing clouds are
  uFlash: { value: Array.from({ length: FLASHES }, () => new THREE.Vector4()) }, // x, y, z, power: see FlashLights.js
  uFlashTint: { value: Array.from({ length: FLASHES }, () => new THREE.Vector3(1, 1, 1)) },
  uRipple: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) }, // x, z, start time, strength
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunTint: { value: new THREE.Vector3(1, 1, 1) }, // sunlight on smoke and rain, about 1 at noon
  uLamps: { value: 1 }, // how brightly windows and lamps stand out
  uRain: { value: 0 }, uWet: { value: 0 }, uSettle: { value: 0 }, uCover: { value: 0 }, uStorm: { value: 0 }, // set by Weather.js, all from 0 to 1
  uSnowTint: { value: new THREE.Color(0.74, 0.79, 0.85) }, // fresh snow, darker where the sun is strong so it does not dazzle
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
uniform float uCloudShade; uniform vec4 uFlash[${FLASHES}]; uniform vec3 uFlashTint[${FLASHES}];
float cloudShade(vec2 p){ vec2 q=p*.0021+vec2(uTime*.0011,uTime*.0006); float n=texture2D(uCloudMap,q).r; return 1.-uCloudShade*smoothstep(.5,.66,n); }
`;
/** Rings where raindrops hit standing water, as a slope. */
export const RAIN_GLSL = /* glsl */`
uniform float uRain, uWet, uSettle, uCover; uniform vec3 uSnowTint;
vec2 rainRings(vec2 p){ vec2 s=vec2(0.); if(uRain<.01) return s; for(int i=0;i<2;i++){ vec2 q=p*(2.3+float(i)*1.1)+float(i)*17.3, c=floor(q), f=q-c-.5; float h=hash12(c), t=fract(uTime*1.25+h*7.), k=hash12(c+floor(uTime*1.25+h*7.)*3.7); if(k>uRain) continue;
  vec2 d=f-(vec2(h,fract(h*57.))-.5)*.4; float l=length(d), r=l-t*.42; s+=d/(l+.01)*sin(r*55.)*smoothstep(.07,0.,abs(r))*(1.-t); } return s; }
`;
/** Goes after three's own lights, where sunlight and skylight are still separate. Needs `vW`. */
export const CLOUD_LIGHTS = `#include <lights_fragment_begin>
  { float cs_=cloudShade(vW.xz); reflectedLight.directDiffuse*=cs_; reflectedLight.directSpecular=min(reflectedLight.directSpecular*cs_,vec3(1.4)); // flat armour must not dazzle
    if(uFlash[0].w>0.){ vec3 wn_=inverseTransformDirection(normal,viewMatrix); for(int i=0;i<${FLASHES};i++){ float p_=uFlash[i].w; if(p_<=.01) break; vec3 d_=uFlash[i].xyz-vW; float q_=dot(d_,d_); if(q_>140.) continue;
      reflectedLight.directDiffuse+=BRDF_Lambert(material.diffuseContribution)*uFlashTint[i]*p_*max(dot(wn_,d_)/sqrt(q_+.01)*.8+.2,0.)*smoothstep(140.,40.,q_)/(1.+q_*.55); } } }`;

export const FOG_GLSL = /* glsl */`
uniform sampler2D uCloudMap; uniform sampler2D uFog; uniform float uFogOn; uniform float uMap; uniform vec3 uFogTint; uniform float uTime;
// True where nobody has been: whatever stands there, fogOfWar shows only fog.
bool unseen(vec3 w){ return uFogOn>.5&&texture2D(uFog,w.xz/uMap).r<=.02; }
vec3 fogOfWar(vec3 c, vec3 w){
  vec2 uv=w.xz/uMap;
  float f=mix(1.,texture2D(uFog,uv).r,uFogOn);
  vec2 o=max(max(-uv,uv-1.),0.)*uMap;
  float out_=smoothstep(0.,26.,length(o));
  if(f>=.98&&out_<=0.) return c; // in plain sight, as most of the picture is
  float lum=dot(c,vec3(.3,.59,.11));
  vec3 memory=mix(vec3(lum),c,.4)*vec3(.40,.44,.47);
  float drift=texture2D(uCloudMap,(w.xz*.07+uTime*.018)/${CLOUD_SPAN.toFixed(1)}).r*.7+texture2D(uCloudMap,(w.xz*.21-uTime*.03)/${CLOUD_SPAN.toFixed(1)}).r*.3;
  vec3 cloud=uFogTint*(.45+1.1*drift);
  vec3 r=mix(cloud,memory,smoothstep(.02,.48,f));
  r=mix(r,c,smoothstep(.55,.98,f));
  return mix(r,uFogTint*(.5+.7*drift),out_*.92);
}
`;
/** Goes where a material has settled whether a pixel exists at all: spares unseen land its textures and lights. Needs `vW`. */
export const SKIP_UNSEEN = 'if(unseen(vW)){ gl_FragColor=vec4(fogOfWar(vec3(0.),vW),1.); return; }\n';

export function bindShared(shader, extra = {}) { Object.assign(shader.uniforms, shared, extra); }

/** Texture repeats per world unit for each surface, in SURFACE order. */
const SURFACE_SCALE = [0.62, 0.5, 0.95, 0.9, 1.5, 0.8, 0.55, 0.62];

/**
 * The one material used for every machine and building. Per-vertex data picks the look:
 * color = paint, aFx = (glow, metal, track distance or flag length, track side / 2 = flag),
 * aMat = (surface, bare edge, how close to the mud). Textures are laid on along the model's own
 * axes, whichever a face looks along most, so models need no texture coordinates. `clip` cuts off
 * what is above `uClip`; `hurt` adds soot, broken walls and embers by `uHurt`, from 0 to 1. `sheer` is for
 * houses, which are all instances: the first number of `aInst` makes one see-through by leaving out pixels,
 * and the last one is how badly it is hurt.
 */
export function createArmyMaterial({ clip = false, hurt = false, sheer = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.05 }), skin = surfaceTextures();
  m.userData.uClip = { value: 99 }; m.userData.uHurt = { value: 0 };
  m.onBeforeCompile = (s) => {
    bindShared(s, { uClip: m.userData.uClip, uHurt: m.userData.uHurt, uSkin: { value: skin.texture }, uSkinOn: skin.ready });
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
        varying vec4 vFx; varying vec3 vW; varying vec3 vL; varying vec3 vI; varying vec3 vMat; varying vec3 vO; flat varying vec3 vAx; flat varying vec3 vAy; uniform float uClip, uHurt; float hole_=0., ember_=0.;
        uniform highp sampler2DArray uSkin; uniform float uSkinOn, uLamps; uniform vec3 uDust;
        float link_=0.;
        const float SCALE[${SURFACE_SCALE.length}]=float[${SURFACE_SCALE.length}](${SURFACE_SCALE.map((v) => v.toFixed(2)).join(',')});
        ${NOISE_GLSL}${FOG_GLSL}${CLOUD_GLSL}${RAIN_GLSL}
        ${hurt ? 'float vnoise3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 z=vec2(37.,17.)*i.z; vec2 a=i.xy+z, b=a+vec2(37.,17.); return mix(mix(mix(hash12(a),hash12(a+vec2(1,0)),f.x),mix(hash12(a+vec2(0,1)),hash12(a+vec2(1,1)),f.x),f.y),mix(mix(hash12(b),hash12(b+vec2(1,0)),f.x),mix(hash12(b+vec2(0,1)),hash12(b+vec2(1,1)),f.x),f.y),f.z); }' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${clip ? 'if(vL.y>uClip) discard;' : ''}
        ${sheer ? 'float sheer_=vI.x; if(sheer_>.01){ vec2 g_=floor(mod(gl_FragCoord.xy,4.)); float b_=mod(g_.x*5.+g_.y*9.+mod(g_.x*g_.y,2.)*6.,16.); if((b_+.5)/16.<sheer_) discard; }' : ''}
        ${SKIP_UNSEEN}        float grime=vnoise(vL.xz*5.+vL.y*3.7)*.55+vnoise(vL.zy*13.+vL.x*9.)*.45;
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
        float mud=(1.-.35*uWet)*smoothstep(.25,.95,vMat.z*(.55+.8*grime)+.12*rusty)*(steel?1.:.6), lying=smoothstep(.5,1.,vO.y)*(.05+.24*grime); lying=max(lying,uSettle*smoothstep(.35,.9,vO.y+(grime-.5)*.5)*.8);
        float dusty=(1.-plain)*max(mud*.8,lying*(1.-.5*vFx.y)); diffuseColor.rgb=mix(diffuseColor.rgb,uDust*(.7+.6*grime),dusty);
        if(vFx.z>0.&&abs(vFx.w)<1.5){ float k=fract((vFx.z+vI.x)*5.5); link_=smoothstep(.06,.2,k)*smoothstep(.98,.84,k); diffuseColor.rgb*=.3+1.05*link_; }
        diffuseColor.rgb*=1.-.22*uWet*(1.-plain);
        // Snow lies on roofs and decks, but thinly enough to tell whose they are.
        float snowy=uCover*smoothstep(.45,.95,vO.y+(grime-.5)*.5)*(1.-plain); diffuseColor.rgb=mix(diffuseColor.rgb,uSnowTint,snowy*.34); dusty=max(dusty,snowy*.34);
        ${hurt ? `{ float hurt=${sheer ? 'vI.z' : 'uHurt'}; // Soot spreads first; then the walls break open, darkest inside, with a pale torn rim.
          float big=vnoise3(vL*1.5+vec3(3.,1.7,8.)), mid=vnoise3(vL*4.6+5.), fine=vnoise3(vL*13.), n=big*.6+mid*.28+fine*.12, up=smoothstep(.12,.45,vL.y);
          diffuseColor.rgb*=1.-.72*smoothstep(.78-hurt*.5,1.-hurt*.42,n+.12)*up; float d=n-(.86-hurt*.25); hole_=smoothstep(0.,.012,d)*up*(1.-step(1.5,vFx.w)); float rimmed=smoothstep(-.03,-.008,d)*(1.-hole_)*up;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.235,.21)*(.5+.9*fine),rimmed*.85); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.012,.011)*(.5+1.5*mid),hole_); ember_=hole_*smoothstep(.45,.9,hurt)*smoothstep(.68,.8,vnoise3(vL*9.+vec3(0.,uTime*.15,0.)))*.55; }` : ''}
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.022,.02,.019),vec3(.075,.036,.02),rusty*uSkinOn)*(.6+.9*grime),vI.y);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        float worn=max(bare*.8,vFx.y)*(1.-dusty)*(1.-rot);
        metalnessFactor=mix(metalnessFactor,.9,worn); roughnessFactor=mix(roughnessFactor-(steel?.2:-.14)+(grime-.5)*.3+(.5-skin.b)*.5,.36+.2*grime,worn);
        roughnessFactor=clamp(mix(roughnessFactor,.95,max(max(dusty,rot),vI.y*.8)),.2,1.);
        roughnessFactor=mix(roughnessFactor,max(.4,roughnessFactor*.72),uWet);
        roughnessFactor=mix(roughnessFactor,.12,step(.01,vFx.x)*step(vFx.w,1.5)); // lamps and window panes are glass`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 b=(skin.rg*2.-1.)*(surf==${SURFACE.paint}?.8:1.)*(1.-.6*mud); vec3 d=tU*b.x+tV*b.y, ax=normalize(vAx), ay=normalize(vAy), az=cross(ax,ay); normal=normalize(normal+ax*d.x+ay*d.y+az*d.z);
          if(vFx.z>0.&&abs(vFx.w)<1.5){ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec3 gr=sign(dt)*(dFdx(link_)*r1+dFdy(link_)*r2)*.02; vec3 bent=abs(dt)*normal-gr; float len=length(bent); if(len>1e-12) normal=bent/len; } }`) // a sliver of a tyre has no slope to go by
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=vec3(2.6,.62,.08)*ember_*(.7+.3*sin(uTime*5.+vL.x*9.))+diffuseColor.rgb*vFx.x*1.9*uLamps*(1.-vI.y)*(1.-hole_)${sheer ? '' : '+vec3(1.,.85,.65)*vI.z*.55'};
        ${clip ? 'totalEmissiveRadiance+=vec3(1.,.62,.2)*smoothstep(.16,0.,uClip-vL.y)*1.4;' : ''}`)
      .replace('#include <lights_fragment_begin>', CLOUD_LIGHTS)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=fogOfWar(gl_FragColor.rgb,vW);');
  };
  m.customProgramCacheKey = () => `army${clip}${hurt}${sheer}`;
  return m;
}
