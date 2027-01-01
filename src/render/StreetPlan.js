import * as THREE from 'three';
import { PAVING, STREET } from '../core/City.js';

/**
 * The streets of a city as a small picture for the ground's shader, one pixel per tile. Red = paving.
 * On a road, green tells which way it runs (1 along z, 2 along x, 3 a crossing), blue the lane, and alpha
 * whether there is a zebra crossing. On a pavement, green has one bit for each side where there is a
 * kerb (-x, +x, -z, +z), and blue one for each corner.
 */
export function streetTexture(city) {
  const S = city.size, data = new Uint8Array(S * S * 4), road = (x, z) => x >= 0 && z >= 0 && x < S && z < S && city.paved(x, z) === PAVING.road, lane = (l, v) => { const c = l.find((q) => v >= q - STREET && v < q + STREET); return c === undefined ? -1 : v - c + STREET; };
  /** Does the street really go on past the one that it meets here, or does it only line up with it? */
  const along = (x, z, dx, dz, at) => road(x - dx * (at + 1), z - dz * (at + 1)) || road(x + dx * (2 * STREET - at), z + dz * (2 * STREET - at));
  const way = (x, z) => { if (!road(x, z)) return 0; const i = lane(city.x, x), j = lane(city.z, z), a = i >= 0 && (j < 0 || along(x, z, 0, 1, j)), b = j >= 0 && (i < 0 || along(x, z, 1, 0, i)); return a && b ? 3 : a ? 1 : b ? 2 : 0; };
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const kind = city.paved(x, z), o = (z * S + x) * 4; data[o] = kind;
    if (kind === PAVING.road) { const w = way(x, z); data[o + 1] = w; data[o + 2] = w === 1 ? lane(city.x, x) : w === 2 ? lane(city.z, z) : 0; data[o + 3] = (w === 1 && (way(x, z - 1) === 3 || way(x, z + 1) === 3)) || (w === 2 && (way(x - 1, z) === 3 || way(x + 1, z) === 3)) ? 1 : 0; }
    else if (kind === PAVING.walk) { data[o + 1] = road(x - 1, z) | (road(x + 1, z) << 1) | (road(x, z - 1) << 2) | (road(x, z + 1) << 3); data[o + 2] = road(x - 1, z - 1) | (road(x + 1, z - 1) << 1) | (road(x - 1, z + 1) << 2) | (road(x + 1, z + 1) << 3); }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

/** `street` returns the colour of the paving at a point, and whether there is any. */
export const STREET_GLSL = /* glsl */`
uniform highp sampler2D uStreets;
bool bit(float v, int n){ return (int(v+.5)>>n&1)==1; }
vec4 street(vec2 p){
  vec2 t=floor(p), f=p-t; vec4 q=texelFetch(uStreets,ivec2(t),0)*255.; if(q.r<.5) return vec4(0.);
  if(q.r<1.5){
    vec3 c=vec3(.066,.068,.074); float across=(q.g<1.5?f.x:f.y)+q.b, along=q.g<1.5?p.y:p.x; if(q.g<.5||q.g>2.5) return vec4(c,1.);
    float m=abs(across-2.), paint=q.a>.5?step(fract(across*2.+.25),.5)*step(abs(fract(along)-.5),.4)*step(m,1.8):step(m,.05)*step(fract(along*.37),.55);
    return vec4(mix(c*(1.-.35*smoothstep(1.7,2.,m)),vec3(.52,.5,.44),paint*.85),1.);
  }
  if(q.r<2.5){
    float k=0.; const float W=.13; if(bit(q.g,0)&&f.x<W||bit(q.g,1)&&f.x>1.-W||bit(q.g,2)&&f.y<W||bit(q.g,3)&&f.y>1.-W) k=1.;
    if(bit(q.b,0)&&f.x<W&&f.y<W||bit(q.b,1)&&f.x>1.-W&&f.y<W||bit(q.b,2)&&f.x<W&&f.y>1.-W||bit(q.b,3)&&f.x>1.-W&&f.y>1.-W) k=1.;
    vec2 j=abs(fract(p*2.)-.5); return vec4(k>.5?vec3(.42,.41,.38):vec3(.27,.26,.235)*(.92+.16*hash12(floor(p*2.)))*(1.-.4*step(.465,max(j.x,j.y))),1.);
  }
  if(q.r<3.5){ vec2 s=p*1.25; s.x+=.5*mod(floor(s.y),2.); vec2 j=abs(fract(s)-.5); return vec4(mix(vec3(.37,.3,.21),vec3(.3,.25,.19),hash12(floor(s)))*(1.-.45*step(.468,max(j.x,j.y))),1.); }
  vec2 j=abs(fract(p*.5)-.5); return vec4(vec3(.155,.147,.132)*(.9+.2*hash12(floor(p*.5)))*(1.-.45*step(.488,max(j.x,j.y))),1.);
}
`;
/** Goes where the soil is done. Bombs and building sites break the paving open, and the soil shows again. */
export const LAY_STREETS = /* glsl */`
  if(inside){
    vec4 laid=(street(p+px_*.25+py_*.09)+street(p-px_*.09+py_*.25)+street(p-px_*.25-py_*.09)+street(p+px_*.09-py_*.25))*.25;
    if(laid.a>0.){ float grit=vnoise(p*14.), worn=vnoise(p*1.9+11.), torn=smoothstep(.42,.72,mk.g+(vnoise(p*4.3)-.5)*.35), on=laid.a*(1.-torn); vec3 c=laid.rgb/laid.a*(.72+.24*grit+.34*worn);
      float vein=abs(vnoise(p*.85+vec2(vnoise(p*2.7),vnoise(p*2.7+9.))*.9)-.5); c*=1.-.45*smoothstep(.014,.0,vein)*smoothstep(.5,.62,big+.1*worn); // cracks
      float puddle=smoothstep(.25,.9,uWet)*smoothstep(.58,.68,vnoise(p*.55+3.)); c*=(1.-.38*uWet)*(1.-.35*puddle);
      g=mix(g,c,on); rough_=mix(rough_,mix(mix(.9,.42,uWet),.06,puddle),on); bump_*=1.-.92*on; pool_=mix(pool_,puddle,on); }
  }`;
