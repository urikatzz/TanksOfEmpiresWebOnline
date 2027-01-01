import * as THREE from 'three';
import { ROCK, WATER_LEVEL } from '../core/MapGenerator.js';
import { Noise, Rng, smooth } from '../core/math.js';
import { CLOUD_GLSL, CLOUD_LIGHTS, FOG_GLSL, NOISE_GLSL, RAIN_GLSL, RIPPLES, SKIP_UNSEEN, bindShared } from './materials.js';
import { GroundNoise } from './GroundNoise.js';
import { LAY_STREETS, STREET_GLSL, streetTexture } from './StreetPlan.js';
import { groundTextures } from './TextureLibrary.js';

const PAD = 44; // scenery beyond the playable edge

/**
 * Real ground, laid over the painted one once its textures are here. Every pixel weighs up to five
 * layers, and only those that show are looked up. Where two meet, the higher one wins, so stones
 * stick out of the grass instead of fading into it. Cliffs are textured from their sides as well.
 */
const GROUND_GLSL = /* glsl */`
uniform highp sampler2DArray uGround, uShape; uniform float uGroundOn;
struct Soil { vec3 c; vec3 n; float h; };
void lay(inout Soil s, inout float top, float layer, float w, vec2 uv, vec2 dx, vec2 dy, vec3 U, vec3 V){
  vec3 q=textureGrad(uShape,vec3(uv,layer),dx,dy).rgb; float h=w+q.b*.55, k=clamp((h-top)/.22+.5,0.,1.);
  s.c=mix(s.c,textureGrad(uGround,vec3(uv,layer),dx,dy).rgb,k); vec2 b=q.rg*2.-1.; s.n=mix(s.n,U*b.x+V*b.y,k); s.h=mix(s.h,q.b,k); top=max(top,h);
}
const mat2 TURN=mat2(.809,.588,-.588,.809);
Soil soilAt(vec3 p, vec3 N, float second, float dirt, float rock, float shore, float patches){
  Soil s=Soil(vec3(.2),vec3(0.),.5); float top=-1.; vec2 uv=p.xz*.15, dx=dFdx(uv), dy=dFdy(uv); vec3 px=dFdx(p)*.17, py=dFdy(p)*.17;
  const vec3 X=vec3(1.,0.,0.), Z=vec3(0.,0.,-1.);
  if(rock<.97){
    float a=1.-second; vec2 tu=TURN*uv*.61+.37; vec3 TX=vec3(TURN[0][0],0.,TURN[1][0]), TZ=-vec3(TURN[0][1],0.,TURN[1][1]);
    // The same picture again, turned and larger, in alternating patches: hides that it repeats.
    if(a>.02){ float t0=smoothstep(.66,.46,patches), t1=smoothstep(.34,.54,patches); if(t0>0.) lay(s,top,0.,a*t0,uv,dx,dy,X,Z); if(t1>0.) lay(s,top,0.,a*t1,tu,TURN*dx*.61,TURN*dy*.61,TX,TZ); }
    if(second>.02) lay(s,top,1.,second,uv*.83+.21,dx*.83,dy*.83,X,Z);
    if(dirt>.02) lay(s,top,2.,dirt*1.5-.15,uv*.9+.53,dx*.9,dy*.9,X,Z);
    if(shore>.02) lay(s,top,4.,shore*1.6-.15,tu*1.5,TURN*dx*.915,TURN*dy*.915,TX,TZ);
  }
  if(rock>.02){
    vec3 a=pow(abs(N),vec3(5.)); a/=a.x+a.y+a.z; vec3 q=p*.17; float w=rock*1.7-.15, sx=N.x<0.?-1.:1., sz=N.z<0.?-1.:1.; Soil r=Soil(vec3(0.),vec3(0.),0.);
    for(int i=0;i<3;i++){ if(a[i]<.06) continue; vec2 ruv,rx,ry; vec3 U,V;
      if(i==0){ ruv=vec2(-sx*q.z,-q.y); rx=vec2(-sx*px.z,-px.y); ry=vec2(-sx*py.z,-py.y); U=vec3(0.,0.,-sx); V=vec3(0.,1.,0.); } else if(i==1){ ruv=q.xz; rx=px.xz; ry=py.xz; U=X; V=Z; } else { ruv=vec2(sz*q.x,-q.y); rx=vec2(sz*px.x,-px.y); ry=vec2(sz*py.x,-py.y); U=vec3(sz,0.,0.); V=vec3(0.,1.,0.); }
      vec3 g=textureGrad(uShape,vec3(ruv,3.),rx,ry).rgb; vec2 b=g.rg*2.-1.; r.c+=a[i]*textureGrad(uGround,vec3(ruv,3.),rx,ry).rgb; r.n+=a[i]*(U*b.x+V*b.y); r.h+=a[i]*g.b; }
    float h=w+r.h*.55, k=clamp((h-top)/.22+.5,0.,1.); s.c=mix(s.c,r.c,k); s.n=mix(s.n,r.n*1.5,k); s.h=mix(s.h,r.h,k);
  }
  return s;
}
`;

/** The look of the ground until its textures are here, or if they never come. */
const PAINTED_GLSL = /* glsl */`
float bladesAt(vec2 p){ return vnoise(vec2(p.x*21.+p.y*6.,p.y*21.-p.x*6.)); }
vec3 painted(vec2 p, float big, float mid, float fine, float bare, float apron, float hh, float rk){
  float grit=vnoise(p*8.5); vec3 g=mix(uC,uA,smoothstep(.28,.5,big*.55+mid*.45)); g=mix(g,uB,smoothstep(.5,.72,mid*.6+big*.4));
  g=mix(g,uDirt,smoothstep(.62,.74,bare)*.7);
  g=mix(g,g*mix(vec3(.62,.66,.5),vec3(.8,.84,.9),uSnow),vInfo.y*(.6+.5*fine));
  g*=.76+.2*fine+.16*grit+.15*bladesAt(p);
  g=mix(g,g*vec3(1.12,1.06,.86),smoothstep(.55,.8,vnoise(p*.9+40.))*.5);
  g=mix(g,uDirt*(.72+.35*grit),apron*(.55+.6*mid));
  g=mix(g,uShore*(.9+.16*fine),smoothstep(uWater+.42,uWater+.1,hh));
  g=mix(g,uBed*(.6+.6*mid),smoothstep(uWater+.02,uWater-.35,vW.y));
  float strata=.5+.5*sin(vW.y*7.+mid*7.); vec3 rock=mix(uRockB,uRockA,strata*.55+fine*.45)*(.82+.32*grit);
  rock=mix(rock,uB,uSnow*smoothstep(.72,.9,vN.y)*.85);
  return mix(g,rock,rk);
}
`;

/** Ground and water meshes. Colour is mixed per pixel from noise, height, slope and marks. */
export class TerrainView {
  constructor(map, biome, marks, renderer) {
    this.noise = new GroundNoise(renderer, map.size, PAD);
    this.group = new THREE.Group();
    this.uGrid = { value: new THREE.Vector4(0, 0, 0, 0) }; // x, z, radius, strength of the build grid
    this.buildGround(map, biome, marks);
    this.buildWater(map, biome);
  }

  buildGround(map, biome, marks) {
    const S = map.size, n = S + PAD * 2, row = n + 1, noise = new Noise(new Rng(map.seed + 99));
    const h = new Float32Array(row * row), pos = new Float32Array(row * row * 3), nor = new Float32Array(row * row * 3), info = new Float32Array(row * row * 3);
    const wood = new Float32Array((S + 1) * (S + 1));
    for (const r of map.resources) if (r.kind === 'tree') for (let z = -2; z <= 3; z++) for (let x = -2; x <= 3; x++) { const a = r.cx + x, b = r.cz + z; if (a >= 0 && b >= 0 && a <= S && b <= S) wood[b * (S + 1) + a] += Math.max(0, 1 - Math.hypot(x - 0.5, z - 0.5) / 3) * 0.3; }
    for (let z = 0; z < row; z++) for (let x = 0; x < row; x++) {
      const wx = x - PAD, wz = z - PAD, ox = Math.max(-wx, 0, wx - S), oz = Math.max(-wz, 0, wz - S), out = Math.hypot(ox, oz);
      const base = map.vertex(Math.min(S, Math.max(0, wx)), Math.min(S, Math.max(0, wz)));
      // Outside the map the land climbs into a ring of hills.
      const rim = smooth(3, 26, out), hill = rim * (3 + noise.fbm(wx / 9 + 50, wz / 9 + 50, 4) * 9);
      h[z * row + x] = (base < -0.4 ? base * (1 - rim * 0.8) + hill * 0.35 : base * (1 - rim) + hill);
      const i = z * row + x;
      const rocky = out ? rim * 0.7 : (map.cell(Math.min(S - 1, wx), Math.min(S - 1, wz)) === ROCK || map.cell(Math.max(0, wx - 1), Math.max(0, wz - 1)) === ROCK ? 1 : 0);
      info[i * 3] = rocky; info[i * 3 + 1] = out ? 0 : Math.min(1, wood[wz * (S + 1) + wx]);
      pos[i * 3] = wx; pos[i * 3 + 1] = h[i]; pos[i * 3 + 2] = wz;
    }
    const v = new THREE.Vector3(), idx = [];
    for (let z = 0; z < row; z++) for (let x = 0; x < row; x++) {
      const at = (a, b) => h[Math.min(n, Math.max(0, b)) * row + Math.min(n, Math.max(0, a))], i = z * row + x;
      // How much higher the ground is a few steps away in every direction: gullies lie in shade.
      info[i * 3 + 2] = Math.max(-1, Math.min(1, ((at(x - 2, z) + at(x + 2, z) + at(x, z - 2) + at(x, z + 2)) / 4 - h[i]) * 0.9));
      v.set(at(x - 1, z) - at(x + 1, z), 2, at(x, z - 1) - at(x, z + 1)).normalize();
      nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z;
      if (x < n && z < n) { const a = i, b = i + 1, c = i + row, d = c + 1; if ((x + z) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    }
    this.h = h; this.row = row;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3)); g.setIndex(idx);

    const c = (k) => ({ value: new THREE.Color(biome[k]) }), soil = groundTextures(biome.ground);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }); this.streets = map.city ? streetTexture(map.city) : null; if (map.city) m.defines.CITY = 1;
    m.onBeforeCompile = (s) => {
      bindShared(s, { uMarks: { value: marks.texture }, uBroad: { value: this.noise.texture }, uArea: { value: this.noise.area }, uA: c('groundA'), uB: c('groundB'), uC: c('groundC'), uDirt: c('dirt'), uShore: c('shore'), uRockA: c('rockA'), uRockB: c('rockB'), uBed: c('bed'), uGrid: this.uGrid, uWater: { value: WATER_LEVEL }, uSnow: { value: biome.ice }, uSnowline: { value: map.def.snowline ?? 999 }, uStreets: { value: this.streets }, uGround: { value: soil.color.texture }, uShape: { value: soil.shape.texture }, uGroundOn: { get value() { return soil.color.ready.value * soil.shape.ready.value; } } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec3 aInfo; varying vec3 vInfo; varying vec3 vW; varying vec3 vN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vInfo=aInfo; vW=position; vN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vInfo; varying vec3 vW; varying vec3 vN; uniform sampler2D uMarks; uniform vec3 uA,uB,uC,uDirt,uShore,uRockA,uRockB,uBed; uniform vec4 uGrid; uniform float uWater,uSnow,uSnowline; uniform sampler2D uBroad; uniform vec2 uArea; float wet_=0., pool_=0.; vec3 bump_=vec3(0.); float rough_=.95;
        ${NOISE_GLSL}${FOG_GLSL}${CLOUD_GLSL}${RAIN_GLSL}${GROUND_GLSL}${PAINTED_GLSL}
        #ifdef CITY
        ${STREET_GLSL}
        #endif`)
        .replace('#include <color_fragment>', `
        ${SKIP_UNSEEN}
        vec2 p=vW.xz, px_=dFdx(p), py_=dFdy(p); vec4 broad=texture2D(uBroad,(p+uArea.x)/uArea.y); float big=broad.r, mid=broad.g; vec3 g;
        // Only the seam between rock and soil is frayed by finer noise.
        float fine=vInfo.x>.1&&vInfo.x<1.||uGroundOn<=.5?vnoise(p*2.3):.5;
        bool inside=p.x>0.&&p.y>0.&&p.x<uMap&&p.y<uMap; vec2 muv=p/uMap; vec4 mk=inside?texture2D(uMarks,muv):vec4(0.);
        // Craters and ruts are dents: their slope comes from how the mark deepens to either side. A coarse look tells whether there are any.
        vec2 dent=vec2(0.); if(inside&&textureLod(uMarks,muv,2.).b>0.){ float e=.09; dent=vec2(texture2D(uMarks,(p+vec2(e,0.))/uMap).b-texture2D(uMarks,(p-vec2(e,0.))/uMap).b,texture2D(uMarks,(p+vec2(0.,e))/uMap).b-texture2D(uMarks,(p-vec2(0.,e))/uMap).b)/(2.*e); }
        float hh=vW.y+(mid-.5)*.22, steep=smoothstep(.86,.68,vN.y), rk=clamp(max(steep,smoothstep(.35,.75,vInfo.x+(fine-.5)*.5)),0.,1.);
        if(uGroundOn>.5){
          float second=clamp(smoothstep(.45,.7,mid*.6+big*.4)*.8+vInfo.y*.35,0.,1.), dirt=clamp(max(smoothstep(.6,.74,broad.b)*.75,mk.g*(.7+.5*mid)),0.,1.), shore=smoothstep(uWater+.5,uWater+.08,hh);
          Soil s=soilAt(vW,normalize(vN),second,dirt,rk,shore,broad.a);
          g=s.c*(.72+.56*big)*mix(vec3(1.),vec3(1.06,1.,.9),smoothstep(.35,.7,mid)*.6)*(.62+.5*smoothstep(0.,.55,s.h)); bump_=s.n; rough_=.98-.16*s.h;
          g*=1.-.42*vInfo.y*(1.-uSnow*.6);
          g=mix(g,uB*.95,rk*uSnow*smoothstep(.72,.9,vN.y+(s.h-.5)*.3)*.85);
          g=mix(g,uBed*(.45+.8*s.h),smoothstep(uWater+.02,uWater-.4,vW.y)*.75);
          bump_*=1.-.5*mk.r;
          // Rain darkens the soil and collects where it is flat and low, first of all in craters and ruts.
          if(uWet>.01){ g*=1.-.34*uWet; rough_=mix(rough_,.52,uWet); pool_=smoothstep(.01,.3,uWet)*(1.-rk)*(1.-uSnow)*smoothstep(.955,.985,vN.y)*smoothstep(.93-.4*uWet,1.-.4*uWet,vnoise(p*.42+5.)*.62+(1.-s.h)*.24+mk.b*.55+mk.g*.1); g=mix(g,g*.42,pool_); rough_=mix(rough_,.05,pool_); bump_*=1.-.96*pool_; }
        } else g=painted(p,big,mid,fine,broad.b,mk.g,hh,rk);
        #ifdef CITY
        ${LAY_STREETS}
        #endif
        // A peak is white from its snowline up, except where it is too steep to hold any; near the top it sticks to steeper rock.
        if(uSnowline<99.) g*=mix(1.,clamp(1.-vInfo.z*.75,.35,1.3),smoothstep(.6,2.,vW.y));
        if(vW.y>uSnowline-2.){ float cap=smoothstep(-.9,1.3,vW.y-uSnowline+(mid-.5)*3.+(vnoise(p*1.9)-.5)*1.4)*smoothstep(.56,.74,vN.y+.34*smoothstep(1.,7.,vW.y-uSnowline)+vInfo.z*.3+(vnoise(p*3.7)-.5)*.2); g=mix(g,uSnowTint*(1.05+.16*mid)*clamp(1.-vInfo.z*.45,.6,1.15),cap); rough_=mix(rough_,.85,cap); bump_*=1.-.65*cap; }
        // Fallen snow fills in patch by patch. Cliffs, wheel tracks and the water's edge stay bare the longest.
        if(uCover>.01){ float lie=smoothstep(.9-uCover,1.3-uCover,vnoise(p*1.7)*.35+vnoise(p*6.)*.15+big*.5+.3)*smoothstep(0.,.12,uCover)*smoothstep(.62,.86,vN.y)*(1.-.65*mk.g)*smoothstep(uWater+.04,uWater+.3,hh)*.9;
          g=mix(g,uSnowTint*(.9+.2*mid),lie); rough_=mix(rough_,.9,lie); bump_*=1.-.6*lie; pool_*=1.-lie; }
        bump_+=vec3(dent.x,0.,dent.y)*.34*(1.-pool_); if(pool_>.1){ vec2 rr=rainRings(p)*.35*pool_; bump_+=vec3(rr.x,0.,rr.y); }
        g*=1.-.3*mk.b;
        g*=1.-mk.r*mix(.62,.5,uSnow);
        wet_=smoothstep(uWater+.16,uWater+.02,vW.y);
        g*=1.-.3*wet_;
        // Blood: noise frays the edges, thick stains are darker and shine a little.
        if(mk.a>.02){ float grit=vnoise(p*8.5), blades=bladesAt(p), gore=smoothstep(.22,.6,mk.a+(grit-.5)*.35+(blades-.5)*.15); g=mix(g,mix(vec3(.2,.004,.005),vec3(.085,.002,.003),smoothstep(.5,1.,mk.a)),gore*.93); rough_=mix(rough_,.34,gore); bump_*=1.-.5*gore; }
        if(uGrid.w>0.){ vec2 q=abs(fract(p)-.5); float ln=smoothstep(.455,.49,max(q.x,q.y)); float fall=smoothstep(uGrid.z,uGrid.z*.3,distance(p,uGrid.xy)); g=mix(g,vec3(1.,.97,.86),ln*fall*uGrid.w*.55); }
        diffuseColor.rgb=g;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(rough_,.35,wet_*.8);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+mat3(viewMatrix)*bump_*1.15);')
        .replace('#include <lights_fragment_begin>', CLOUD_LIGHTS)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=fogOfWar(gl_FragColor.rgb,vW);');
    };
    this.ground = new THREE.Mesh(g, m);
    this.ground.receiveShadow = true; this.ground.renderOrder = -3; this.ground.matrixAutoUpdate = false;
    this.group.add(this.ground);
  }

  buildWater(map, biome) {
    const { h, row } = this, pos = [], depth = [], idx = [], remap = new Map();
    const vert = (x, z) => { const k = z * row + x; if (!remap.has(k)) { remap.set(k, pos.length / 3); pos.push(x - PAD, WATER_LEVEL, z - PAD); depth.push(WATER_LEVEL - h[k]); } return remap.get(k); };
    for (let z = 0; z < row - 1; z++) for (let x = 0; x < row - 1; x++) {
      if (Math.min(h[z * row + x], h[z * row + x + 1], h[(z + 1) * row + x], h[(z + 1) * row + x + 1]) > WATER_LEVEL + 0.02) continue;
      const a = vert(x, z), b = vert(x + 1, z), c = vert(x, z + 1), d = vert(x + 1, z + 1);
      if ((x + z) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1)); g.setIndex(idx);
    const c = (k) => ({ value: new THREE.Color(biome[k]) });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uShallow: c('waterShallow'), uDeep: c('waterDeep'), uFoam: c('foam'), uIce: { value: biome.ice }, uSun: { value: new THREE.Vector3(...biome.sunDir).normalize() }, uSunCol: c('sun'), uSky: c('sky') },
      vertexShader: 'attribute float aDepth; varying float vD; varying vec3 vW; void main(){ vD=aDepth; vW=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying float vD; varying vec3 vW; uniform vec4 uRipple[${RIPPLES}]; uniform vec3 uShallow,uDeep,uFoam,uSun,uSunCol,uSky; uniform float uIce; ${NOISE_GLSL}${FOG_GLSL}${CLOUD_GLSL}${RAIN_GLSL}
        // Rings left by tracks and shells: slope, and the foam on the leading crest.
        vec3 rings(vec2 p){ vec3 s=vec3(0.); for(int i=0;i<${RIPPLES};i++){ float t=uTime-uRipple[i].z; if(t>2.6) continue; vec2 d=p-uRipple[i].xy; float l=length(d), k=l-t*1.35-.15; if(abs(k)>.7) continue; float a=uRipple[i].w*(1.-t/2.6)*(1.-t/2.6)*smoothstep(.7,0.,abs(k)); s.xy+=d/(l+.02)*cos(k*11.)*a; s.z+=a*(smoothstep(.13,.0,abs(k))+.5*smoothstep(.09,.0,abs(k+.32))); } return s; }
        float wave(vec2 p){ return vnoise(p*1.3+vec2(uTime*.35,uTime*.2))*.5+vnoise(p*3.1-vec2(uTime*.5,-uTime*.3))*.3+vnoise(p*7.3+vec2(-uTime*.7,uTime*.6))*.2; }
        void main(){ vec2 p=vW.xz; float e=.09; float w0=wave(p); vec3 rg=rings(p); vec2 rr=rg.xy*.5+rainRings(p)*.22; vec3 n=normalize(vec3(w0-wave(p+vec2(e,0.))+rr.x,.34,w0-wave(p+vec2(0.,e))+rr.y)), big=normalize(n+vec3(0.,1.2,0.));
          vec3 v=normalize(cameraPosition-vW), r=reflect(-v,n); float d=clamp(vD,0.,2.), sun=cloudShade(p);
          // Light is lost on its way down and back, red first, so the water darkens and turns green-blue with depth.
          vec3 col=mix(uShallow,uDeep,1.-exp(-d*2.6))*(.55+.45*sun);
          float fres=.02+.98*pow(1.-max(dot(big,v),0.),5.); vec3 sky=mix(uSky*1.15,uSky*vec3(.55,.68,.9),smoothstep(0.,.8,r.y))*(.8+.5*texture2D(uCloudMap,p*.004+r.xz*.12).r);
          col+=sky*(fres*1.6+.035); float hot=max(dot(r,uSun),0.); col+=uSunCol*(pow(hot,700.)*.7+pow(hot,70.)*.12)*sun;
          // Broken foam where it runs out on the shore.
          float lace=vnoise(p*9.+uTime*.4)*.6+vnoise(p*21.-uTime*.3)*.4, wash=.05*sin(uTime*.9+p.x*.7+p.y*.5); float foam=smoothstep(.17+wash,.02,d)*smoothstep(.34,.66,lace);
          foam=max(foam,min(rg.z*(.55+.6*lace),.9)); col+=uSky*max(dot(rr,vec2(-.6,-.6)),0.)*.55; col=mix(col,uFoam*(.4+.4*sun),foam*.6);
          float a=mix(.35,.97,1.-exp(-d*3.4)); a=max(a,foam*.6)*smoothstep(-.02,.05,vD);
          if(uIce>.5){ // Old ice: clouded, dusted with snow, crossed by fine cracks.
            float f=fbm2(p*.2+4.), sheet=smoothstep(.43,.47,f+(vnoise(p*3.)-.5)*.05); vec2 q=p+vec2(vnoise(p*1.1),vnoise(p*1.1+9.))*1.4; float c1=abs(vnoise(q*.55+3.)-.5), c2=abs(vnoise(q*1.5+17.)-.5), crack=max(smoothstep(.012,.0,c1),smoothstep(.012,.0,c2)*.6);
            float dust=smoothstep(.42,.68,fbm2(p*.45+20.)+(vnoise(p*6.)-.5)*.2); vec3 ice=mix(vec3(.17,.29,.35),vec3(.36,.47,.52),vnoise(p*1.4)); ice=mix(ice,vec3(.62,.7,.74),crack*.7); ice=mix(ice,vec3(.74,.79,.84),dust*.92)*(.5+.5*sun);
            float gl=pow(max(dot(reflect(-v,normalize(n+vec3(0.,5.,0.))),uSun),0.),200.)*(1.-dust); ice+=uSunCol*gl*1.2+uSky*.1*(1.-dust); float rim=smoothstep(.0,.5,sheet)*smoothstep(1.,.5,sheet); col=mix(col,ice+rim*.12,sheet); a=max(a,sheet*smoothstep(-.02,.05,vD)); }
          gl_FragColor=vec4(fogOfWar(col,vW),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    bindShared(m);
    this.water = new THREE.Mesh(g, m); this.water.renderOrder = 2; this.group.add(this.water);
  }

  dispose() { this.noise.dispose(); this.streets?.dispose(); this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
