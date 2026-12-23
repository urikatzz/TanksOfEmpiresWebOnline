import * as THREE from 'three';
import { ROCK, WATER_LEVEL } from '../core/MapGenerator.js';
import { Noise, Rng, smooth } from '../core/math.js';
import { FOG_GLSL, NOISE_GLSL, bindShared } from './materials.js';

const PAD = 44; // scenery beyond the playable edge

/** Ground and water meshes. Colour is mixed per pixel from noise, height, slope and marks. */
export class TerrainView {
  constructor(map, biome, marks) {
    this.group = new THREE.Group();
    this.uGrid = { value: new THREE.Vector4(0, 0, 0, 0) }; // x, z, radius, strength of the build grid
    this.buildGround(map, biome, marks);
    this.buildWater(map, biome);
  }

  buildGround(map, biome, marks) {
    const S = map.size, n = S + PAD * 2, row = n + 1, noise = new Noise(new Rng(map.seed + 99));
    const h = new Float32Array(row * row), pos = new Float32Array(row * row * 3), nor = new Float32Array(row * row * 3), info = new Float32Array(row * row * 2);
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
      info[i * 2] = rocky; info[i * 2 + 1] = out ? 0 : Math.min(1, wood[wz * (S + 1) + wx]);
      pos[i * 3] = wx; pos[i * 3 + 1] = h[i]; pos[i * 3 + 2] = wz;
    }
    const v = new THREE.Vector3(), idx = [];
    for (let z = 0; z < row; z++) for (let x = 0; x < row; x++) {
      const at = (a, b) => h[Math.min(n, Math.max(0, b)) * row + Math.min(n, Math.max(0, a))], i = z * row + x;
      v.set(at(x - 1, z) - at(x + 1, z), 2, at(x, z - 1) - at(x, z + 1)).normalize();
      nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z;
      if (x < n && z < n) { const a = i, b = i + 1, c = i + row, d = c + 1; if ((x + z) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    }
    this.h = h; this.row = row;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2)); g.setIndex(idx);

    const c = (k) => ({ value: new THREE.Color(biome[k]) });
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    m.onBeforeCompile = (s) => {
      bindShared(s, { uMarks: { value: marks.texture }, uA: c('groundA'), uB: c('groundB'), uC: c('groundC'), uDirt: c('dirt'), uShore: c('shore'), uRockA: c('rockA'), uRockB: c('rockB'), uBed: c('bed'), uGrid: this.uGrid, uWater: { value: WATER_LEVEL }, uSnow: { value: biome.ice } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 aInfo; varying vec2 vInfo; varying vec3 vW; varying vec3 vN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vInfo=aInfo; vW=position; vN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vInfo; varying vec3 vW; varying vec3 vN; uniform sampler2D uMarks; uniform vec3 uA,uB,uC,uDirt,uShore,uRockA,uRockB,uBed; uniform vec4 uGrid; uniform float uWater,uSnow; float wet_=0.;
        ${NOISE_GLSL}${FOG_GLSL}`)
        .replace('#include <color_fragment>', `
        vec2 p=vW.xz; float big=fbm2(p*.055), mid=fbm2(p*.23+9.), fine=vnoise(p*2.3), grit=vnoise(p*8.5);
        vec3 g=mix(uC,uA,smoothstep(.28,.5,big*.55+mid*.45)); g=mix(g,uB,smoothstep(.5,.72,mid*.6+big*.4));
        g=mix(g,uDirt,smoothstep(.62,.74,fbm2(p*.16+31.))*.7);
        g=mix(g,g*mix(vec3(.62,.66,.5),vec3(.8,.84,.9),uSnow),vInfo.y*(.6+.5*fine));
        float blades=vnoise(vec2(p.x*21.+p.y*6.,p.y*21.-p.x*6.)); g*=.76+.2*fine+.16*grit+.15*blades;
        g=mix(g,g*vec3(1.12,1.06,.86),smoothstep(.55,.8,vnoise(p*.9+40.))*.5);
        vec2 mk=(p.x>0.&&p.y>0.&&p.x<uMap&&p.y<uMap)?texture2D(uMarks,p/uMap).rg:vec2(0.);
        g=mix(g,uDirt*(.72+.35*grit),mk.g*(.55+.6*mid));
        float hh=vW.y+(mid-.5)*.22;
        g=mix(g,uShore*(.9+.16*fine),smoothstep(uWater+.42,uWater+.1,hh));
        g=mix(g,uBed*(.6+.6*mid),smoothstep(uWater+.02,uWater-.35,vW.y));
        float steep=smoothstep(.86,.68,vN.y), rk=clamp(max(steep,smoothstep(.35,.75,vInfo.x+(fine-.5)*.5)),0.,1.);
        float strata=.5+.5*sin(vW.y*7.+mid*7.); vec3 rock=mix(uRockB,uRockA,strata*.55+fine*.45)*(.82+.32*grit);
        rock=mix(rock,uB,uSnow*smoothstep(.72,.9,vN.y)*.85);
        g=mix(g,rock,rk);
        g*=1.-mk.r*mix(.62,.5,uSnow);
        wet_=smoothstep(uWater+.16,uWater+.02,vW.y);
        g*=1.-.3*wet_;
        if(uGrid.w>0.){ vec2 q=abs(fract(p)-.5); float ln=smoothstep(.455,.49,max(q.x,q.y)); float fall=smoothstep(uGrid.z,uGrid.z*.3,distance(p,uGrid.xy)); g=mix(g,vec3(1.,.97,.86),ln*fall*uGrid.w*.55); }
        diffuseColor.rgb=g;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.35,wet_*.8);')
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
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uShallow: c('waterShallow'), uDeep: c('waterDeep'), uFoam: c('foam'), uIce: { value: biome.ice }, uSun: { value: new THREE.Vector3(...biome.sunDir).normalize() }, uSunCol: c('sun') },
      vertexShader: 'attribute float aDepth; varying float vD; varying vec3 vW; void main(){ vD=aDepth; vW=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying float vD; varying vec3 vW; uniform vec3 uShallow,uDeep,uFoam,uSun,uSunCol; uniform float uIce; ${NOISE_GLSL}${FOG_GLSL}
        float wave(vec2 p){ return vnoise(p*1.1+vec2(uTime*.35,uTime*.2))*.6+vnoise(p*2.7-vec2(uTime*.5,-uTime*.3))*.4; }
        void main(){ vec2 p=vW.xz; float e=.18; float w0=wave(p); vec3 n=normalize(vec3(w0-wave(p+vec2(e,0.)),.62,w0-wave(p+vec2(0.,e))));
          vec3 v=normalize(cameraPosition-vW); float d=clamp(vD,0.,2.);
          vec3 col=mix(uShallow,uDeep,smoothstep(.05,1.1,d+w0*.16-.08));
          float fres=pow(1.-max(dot(n,v),0.),4.); col=mix(col,vec3(.72,.84,.93),fres*.5);
          float sp=pow(max(dot(reflect(-uSun,n),v),0.),90.); col+=uSunCol*sp*.8; col+=.07*(w0-.5);
          float edge=d+vnoise(p*3.+uTime*.3)*.12; float foam=smoothstep(.2,.09,edge)+.7*smoothstep(.03,0.,abs(edge-.34-.06*sin(uTime*1.1+p.x*.6+p.y*.4)));
          col=mix(col,uFoam,clamp(foam,0.,1.)*.72);
          float a=mix(.5,.94,smoothstep(0.,.75,d)); a=max(a,clamp(foam,0.,1.)*.8)*smoothstep(-.02,.05,vD);
          if(uIce>.5){ float f=fbm2(p*.2+4.); vec2 cell=p*.55; float cr=abs(vnoise(cell*1.7)-.5); float sheet=smoothstep(.44,.5,f)*smoothstep(.015,.05,cr); vec3 ice=mix(vec3(.72,.86,.93),vec3(.95,.98,1.),vnoise(p*2.)); col=mix(col,ice,sheet*.92); a=max(a,sheet*.96*smoothstep(-.02,.05,vD)); }
          gl_FragColor=vec4(fogOfWar(col,vW),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    bindShared(m);
    this.water = new THREE.Mesh(g, m); this.water.renderOrder = 2; this.group.add(this.water);
  }

  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
