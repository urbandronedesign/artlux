// What the graphics card does with the list: the distance at a place, and the walk along a ray inside the material of a box. One text for all SDF things of the app.
import * as THREE from 'three';
import { GROUP, GROUPS_AT, LEAF, MOST_CHAIN, OP, OPS_AT, WIDE } from './list.ts';
import { sdfGlsl } from './formulas/index.ts';

/** The cells of a thing: so many along each side. */
export const CELLS = 48;
/** The formulas, and how one shape of the list is asked. */
const ROWS = `uniform highp sampler2D ixsList;
vec4 ixsRow(int i) { return texelFetch(ixsList, ivec2(i & ${WIDE - 1}, i >> ${Math.log2(WIDE)}), 0); }
vec3 ixsTurn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
export const shapesText = (): string => `${sdfGlsl()}${ROWS}/** Into the space of a shape or a group. \`s\`: its size there. \`ixsSway\`: how much its bends lie at most as far as \`ixsPad\` around. */
float ixsPad = 0.0, ixsSway = 1.0;
vec3 ixsInto(vec3 p, int at, int ops, out float s) {
  s = 1.0; ixsSway = 1.0; int o = ${OPS_AT} + (ops >> 6) * ${OP}, n = ops & 63;
  for (int k = 0; k < ${MOST_CHAIN} && k < n; k++) { vec4 m = ixsRow(o + 1); p = ixsTurn(ixsRow(o + 2), p - m.xyz) / m.w; s *= abs(m.w); vec4 h = ixsRow(o); ixsSway *= 1.0 + h.y * (length(p) + ixsPad * ixsSway / s); p = sdfSpace(int(h.x), p, ixsRow(o + 3), ixsRow(o + 4)); o += ${OP}; }
  vec4 m = ixsRow(at); s *= abs(m.w); return ixsTurn(ixsRow(at + 1), p - m.xyz) / m.w;
}
float ixsSkins(float d, vec3 q, int skins) {
  int o = ${OPS_AT} + (skins >> 6) * ${OP}, n = skins & 63;
  for (int k = 0; k < ${MOST_CHAIN} && k < n; k++) { d = sdfSkin(int(ixsRow(o).x), d, q, ixsRow(o + 3), ixsRow(o + 4)); o += ${OP}; }
  return d;
}
/** Shape \`i\`, in the size of the thing. \`h\`: its first row. */
float ixsOne(int i, vec4 h, vec3 p) {
  int at = i * ${LEAF}, bits = int(h.x); float s; vec3 q = ixsInto(p, at + 1, int(h.y), s);
  float d = sdfShape(bits & 255, q, ixsRow(at + 3), (bits & 1024) != 0 ? ixsRow(at + 4) : vec4(0.0));
  if ((bits & 2048) != 0) d = ixsSkins(d, q, int(ixsRow(at + 6).y));
  return d * s;
}
/** By how much what ixsOne just said is too much at most, near here. */
float ixsToo(int i) { vec4 r = ixsRow(i * ${LEAF} + 6); return min(r.x, r.z * ixsSway * 1.0001); }
/** The skins of a whole group. */
float ixsWhole(int id, float d, vec3 p) {
  int at = ${GROUPS_AT} + id * ${GROUP}; vec4 r = ixsRow(at + 3); int skins = int(r.y); if (skins == 0) return d;
  float s; vec3 q = ixsInto(p, at + 1, int(r.x), s); return ixsSkins(d / s, q, skins) * s;
}
uint ixsPath(int id) { if (id == 0) return 0u; vec4 r = ixsRow(${GROUPS_AT} + id * ${GROUP}); return (uint(r.x) << 16) | uint(r.y); }
/** How many groups lie around both. */
int ixsBoth(uint a, uint b) { uint x = a ^ b, m = a & b; int n = 0; for (int k = 0; k < 4; k++) { int s = 24 - 8 * k; if (((x >> s) & 255u) != 0u || ((m >> s) & 255u) == 0u) break; n++; } return n; }
int ixsLow(uint x) { return int(floatBitsToUint(float(x & (~x + 1u))) >> 23) - 127; }
`;

/** The distance at a place, and with \`ixsInk\` its colour too. */
const DISTANCE = `uniform highp usampler2D ixsCellA; uniform highp usampler2D ixsCellB; uniform highp sampler2D ixsAir; uniform int ixsMany; uniform vec3 ixsMid; uniform vec3 ixsHalf; uniform float ixsLies;
bool ixsInk = false; vec3 ixsColour = vec3(1.0); /* By how much the distance here says too much at most. */ float ixsLie = 1.0;
void ixsJoin(inout float d, inout vec3 ink, inout bool has, float k, vec3 c, int how, float soft) {
  if (how == 1 && !has) k = -k; // All before it was left out: the cutter alone is the wall here.
  if (!has) { d = k; ink = c; has = true; return; }
  vec2 r = sdfJoin(how, d, k, soft); d = r.x; if (ixsInk) ink = mix(ink, c, r.y);
}
float ixsMap(vec3 p) {
  ivec3 c = clamp(ivec3((p - ixsMid + ixsHalf) / ixsHalf * ${(CELLS / 2).toFixed(1)}), 0, ${CELLS - 1}); ivec2 at = ivec2(c.x + c.z * ${CELLS}, c.y);
  uvec4 a = texelFetch(ixsCellA, at, 0), b = ixsMany > 128 ? texelFetch(ixsCellB, at, 0) : uvec4(0u);
  // What lies around the group that is open waits in a pile. Nothing here is found by a number that changes: on the card that would go through its memory.
  float d = 1e9; vec4 pd = vec4(0.0), pr = pd, pg = pd, pb = pd; bvec4 pa = bvec4(false); vec3 ink = vec3(1.0); bool has = false; int group = 0, level = 0, w = 0; uint path = 0u; ixsLie = 1.0; ixsPad = length(ixsHalf) * ${(2 / CELLS).toFixed(6)};
  for (int n = 0; n <= ${256}; n++) {
    for (int k = 0; k < 8 && a.x == 0u && w < 7; k++) { w++; a = uvec4(a.yzw, b.x); b = uvec4(b.yzw, 0u); }
    bool end = a.x == 0u; int i = 0; vec4 h = vec4(0.0);
    if (!end) { i = w * 32 + ixsLow(a.x); a.x &= a.x - 1u; h = ixsRow(i * ${LEAF}); }
    int g = int(h.z);
    if (g != group) {
      uint next = ixsPath(g); int keep = ixsBoth(path, next);
      for (int k = 0; k < 4 && level > keep; k++) {
        int id = int((path >> (24 - 8 * (level - 1))) & 255u); float v = ixsWhole(id, d, p); vec3 c = ink; vec4 r = ixsRow(${GROUPS_AT} + id * ${GROUP}); level--;
        d = pd.x; ink = vec3(pr.x, pg.x, pb.x); has = pa.x; pd = pd.yzwx; pr = pr.yzwx; pg = pg.yzwx; pb = pb.yzwx; pa = pa.yzwx; ixsJoin(d, ink, has, v, c, int(r.z) & 3, r.w);
      }
      for (int k = 0; k < 4 && level < 4 && ((next >> (24 - 8 * level)) & 255u) != 0u; k++) { pd = vec4(d, pd.xyz); pr = vec4(ink.r, pr.xyz); pg = vec4(ink.g, pg.xyz); pb = vec4(ink.b, pb.xyz); pa = bvec4(has, pa.xyz); level++; has = false; }
      group = g; path = next;
    }
    if (end) break;
    float v = ixsOne(i, h, p); if (ixsLies > 1.0) ixsLie = max(ixsLie, ixsToo(i));
    ixsJoin(d, ink, has, v, ixsInk ? ixsRow(i * ${LEAF} + 5).rgb : ink, (int(h.x) >> 8) & 3, h.w);
  }
  ixsColour = ink; return d;
}
`;

/** The same for a list that is `plain` (list.ts): only common shapes side by side. What is not in the text costs nothing, and on the card a question that is always answered with no is not free. */
const plainText = (): string => `${sdfGlsl(true)}${ROWS}
float ixsOne(int i, vec4 h, vec3 p) { int at = i * ${LEAF}; vec4 m = ixsRow(at + 1); return sdfShape(int(h.x) & 255, ixsTurn(ixsRow(at + 2), p - m.xyz) / m.w, ixsRow(at + 3), vec4(0.0)) * abs(m.w); }
int ixsLow(uint x) { return int(floatBitsToUint(float(x & (~x + 1u))) >> 23) - 127; }
${DISTANCE.replace(/ {4}int g = int\(h\.z\);[^]*?(?= {4}if \(end\) break;)/, '').replace(/ if \(ixsLies > 1\.0\) ixsLie = [^\n]*/, '').replace(/ ixsPad = [^;]*;/, '')}`;

/** Steps of the walk to the eye, and in the picture of a shadow. */
export const STEPS = 160, SHADOW_STEPS = 72;
/** The ray through this pixel, for every camera: also shifted, flat, or that of a lamp. `t` goes from who looks (0) to the back of the box (1). In the space of the unit box (B), of the scene (W), and what it adds to the depth (Z). */
const RAY_VERTEX = `varying vec3 ixsBo; varying vec3 ixsBd; varying vec3 ixsWo; varying vec3 ixsWd; varying vec4 ixsZ; flat varying mat3 ixsOut;
void ixsRay() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
#endif
  mat4 back = inverse(m), eye = inverse(viewMatrix); vec3 w = (m * vec4(position, 1.0)).xyz, o = eye[3].xyz;
  if (projectionMatrix[2][3] == 0.0) o = w + normalize(eye[2].xyz) * 2.2 * (length(m[0]) + length(m[1]) + length(m[2]));
  vec3 d = w - o; ixsWo = o; ixsWd = d; ixsBo = (back * vec4(o, 1.0)).xyz; ixsBd = mat3(back) * d; ixsOut = transpose(mat3(back));
  mat4 p = projectionMatrix * viewMatrix; ixsZ = vec4((p * vec4(o, 1.0)).zw, (p * vec4(d, 0.0)).zw);
}
`;
const RAY = `varying vec3 ixsBo; varying vec3 ixsBd; varying vec3 ixsWo; varying vec3 ixsWd; varying vec4 ixsZ; flat varying mat3 ixsOut;
vec3 ixsO, ixsD, ixsSide; float ixsT0, ixsT1, ixsLong, ixsW0, ixsW1; bool ixsNear;
void ixsBegin() {
  ixsO = ixsMid + ixsHalf * ixsBo; ixsD = ixsHalf * ixsBd; ixsLong = length(ixsD);
  // How wide a pixel is at t: what the next ray is away from this one, across it.
  vec3 r = ixsD / ixsLong, a = dFdx(ixsO), b = dFdx(ixsD), c = dFdy(ixsO), e = dFdy(ixsD); a -= r * dot(a, r); b -= r * dot(b, r); c -= r * dot(c, r); e -= r * dot(e, r);
  ixsW0 = min(length(a), length(c)); ixsW1 = min(length(a + b), length(c + e)) - ixsW0;
  vec3 way = mix(ixsBd, vec3(1e-9), lessThan(abs(ixsBd), vec3(1e-9))), n = (-1.0 - ixsBo) / way, f = (1.0 - ixsBo) / way, lo = min(n, f), hi = max(n, f);
  float open = ixsZ.z + ixsZ.w, near = abs(open) > 1e-12 ? -(ixsZ.x + ixsZ.y) / open : 0.0, into = max(lo.x, max(lo.y, lo.z));
  ixsT0 = max(max(into, near), 0.0); ixsT1 = min(hi.x, min(hi.y, hi.z)); ixsNear = into < ixsT0; ixsSide = ixsNear ? vec3(0.0) : -sign(ixsBd) * vec3(equal(lo, vec3(into)));
}
float ixsWide(float t) { return max(ixsW0 + ixsW1 * t, ixsLong * 1e-7); }
/** One step: as far as the distance allows. Where only shapes stand that say little too much, it may be longer, but not out of their cell. */
float ixsStep(vec3 p, float d) {
  if (ixsLie >= ixsLies) return d / ixsLies;
  vec3 r = ixsD / ixsLong, cell = ixsHalf * ${(2 / CELLS).toFixed(6)}, q = (p - ixsMid + ixsHalf) / cell, k = (floor(q) + step(0.0, r) - q) * cell / mix(r, vec3(1e-9), lessThan(abs(r), vec3(1e-9)));
  return max(d / ixsLies, min(d / ixsLie, max(min(k.x, min(k.y, k.z)), 0.0) + 1e-4 * cell.x));
}
/** Through cells with nothing but air: one look at each, no shape is asked. */
float ixsPass(float t) {
  vec3 r = ixsD / ixsLong, cell = ixsHalf * ${(2 / CELLS).toFixed(6)}, way = 1.0 / mix(r, vec3(1e-9), lessThan(abs(r), vec3(1e-9)));
  for (int k = 0; k < 24; k++) {
    vec3 p = ixsO + ixsD * t, q = (p - ixsMid + ixsHalf) / cell; ivec3 c = clamp(ivec3(q), 0, ${CELLS - 1}); vec2 air = texelFetch(ixsAir, ivec2(c.x + c.z * ${CELLS}, c.y), 0).xy;
    if (t > ixsT1 || air.x < 2.0 * ixsWide(t)) break;
    vec3 out_ = (vec3(c) + step(0.0, r) - q) * cell * way; t += max(max(min(out_.x, min(out_.y, out_.z)), 0.0) + 1e-3 * cell.x, air.y - length((q - vec3(c) - 0.5) * cell)) / ixsLong;
  }
  return t;
}
float ixsDeep(float t) { return 0.5 * (ixsZ.x + ixsZ.z * t) / (ixsZ.y + ixsZ.w * t) + 0.5; }
`;
/** For the shadow: where the light meets it, coarser. The distance is written once in each program: the driver copies its whole text to every place that asks, and needs minutes for ten of them. */
const SHADOW = `float ixsFall() {
  ixsBegin(); float t = ixsT0, last = 1e9; if (ixsT0 >= ixsT1) return -1.0;
  bool in_ = false;
  for (int i = 0; i < ${SHADOW_STEPS}; i++) {
    t = ixsPass(t); if (t > ixsT1) return -1.0; vec3 p = ixsO + ixsD * t; float d = ixsMap(p), w = ixsWide(t); if (i == 0) in_ = ixsNear && d < 0.0;
    if (in_) { if (d > 0.0) in_ = false; d = abs(d) + w; } else if (d < 0.4 * w) return t;
    last = d / w; t += max(ixsStep(p, d), 0.5 * w) / ixsLong; if (t > ixsT1) return -1.0;
  }
  return last < 3.0 ? t : -1.0;
}
`;
/**
 * For the eye, all in one loop: first the walk to the first wall, and past an edge that the ray only grazes; then what the light needs to know of that place: the way out, how closed in it is, its colour.
 * With both an edge and something behind it, it looks at both.
 */
const WALK = `uniform vec2 ixsShade; uniform bool ixsSamples;
/** Where it meets; -1 is nowhere. Where it goes by an edge before that, and how much of the pixel this covers. */ float ixsHit, ixsEdge, ixsCover;
/** Of the first place and the second: */ vec3 ixsOutward[2], ixsInks[2]; float ixsDark[2], ixsAt[2]; int ixsPlaces;
void ixsWalk(bool look) {
  ixsBegin(); ixsHit = -1.0; ixsEdge = -1.0; ixsCover = 0.0; ixsPlaces = 0; if (ixsT0 >= ixsT1) return;
  float t = ixsT0, last = 1e9, was = t, near = t, over = t, high = 0.0, w = 1.0, e = 0.0, sum = 0.0, all = 0.0; bool in_ = false, walks = true; int k = 0, which = 0; vec3 n = vec3(0.0), p, o = vec3(0.0);
  for (int i = 0; i < ${STEPS + 18}; i++) {
    float g = 0.0; ixsInk = false;
    if (walks) { float on = ixsPass(t); if (on != t) { if (last < 1.0 && 1.0 - last > ixsCover) { ixsCover = 1.0 - last; ixsEdge = near; } last = 1e9; high = 0.0; t = on; } p = ixsO + ixsD * t; }
    else {
      o = ixsO + ixsD * ixsAt[which]; ixsInk = k == 8;
      if (k < 4) o += (2.0 * vec3(((k + 3) >> 1) & 1, (k >> 1) & 1, k & 1) - 1.0) * e; else if (k < 8) { g = ixsShade.y * float((k - 3) * (k - 3)) / 16.0; o += n * g; }
      p = o;
    }
    float d = ixsMap(p);
    if (walks) {
      bool end = t > ixsT1; w = ixsWide(t); if (i == 0) in_ = ixsNear && d < 0.0; float r = 1e9;
      d += 0.5 * w; // Half a pixel thinner: so a ray through the middle of an edge has half the cover, and it is as wide as that of a mesh.
      if (end) {} else if (in_) { if (d > 0.5 * w) in_ = false; d = abs(d) + w; }
      else if (d < 0.25 * w) { float deep = max(0.5 * w - d, 1e-12); ixsHit = high > 0.0 ? mix(over, t, high / (high + deep)) : max(t - deep / ixsLong, ixsT0); end = true; } // The true wall lies between the last place outside and this one.
      if (!end) {
        if (d > 0.5 * w) { over = t; high = d - 0.5 * w; }
        r = d / w; if (r > last && last < 1.0 && 1.0 - last > ixsCover) { ixsCover = 1.0 - last; ixsEdge = near; }
        if (r < 1.0 && last >= 1.0) near = t; // Where it comes close, not where it is closest: that would be half behind the edge, and dark there now and then.
        last = r; was = t; t += max(ixsStep(p, d), 0.5 * w) / ixsLong; // A ray along an edge would need a hundred small steps: it is already known how much of the pixel is covered there.
        if (t > ixsT1 || i == ${STEPS - 1}) { end = true; if (last < 1.0 && 1.0 - last > ixsCover) { ixsCover = 1.0 - last; ixsEdge = near; } if (t <= ixsT1 && last < 2.0) ixsHit = was; }
      }
      if (!end) continue;
      // Without samples an edge is there or not: the pass of the Renderer makes it soft.
      if (!look || ixsHit < 0.0 && ixsCover < (ixsSamples ? 0.1 : 0.5)) break;
      ixsAt[0] = ixsHit < 0.0 ? ixsEdge : ixsHit; ixsAt[1] = ixsEdge; ixsPlaces = ixsHit >= 0.0 && ixsCover > 0.02 ? 2 : 1; walks = false; e = max(0.6 * ixsWide(ixsAt[0]), ixsLong * 2e-6);
    } else {
      if (k < 4) n += (2.0 * vec3(((k + 3) >> 1) & 1, (k >> 1) & 1, k & 1) - 1.0) * d; else if (k < 8) { float c = 1.0 / float(k - 2); sum += c * clamp(1.0 - d / g, 0.0, 1.0); all += c; }
      if (k == 3) { if (ixsAt[which] <= ixsT0 && !ixsNear) n = ixsSide / ixsHalf; n = normalize(n + vec3(0.0, 1e-12, 0.0)); if (ixsShade.x <= 0.0) k = 7; }
      if (k == 8) {
        float c = all > 0.0 ? sum / all : 0.0; ixsDark[which] = 1.0 - ixsShade.x * c * c * (3.0 - 2.0 * c); ixsOutward[which] = n; ixsInks[which] = ixsColour;
        which++; if (which >= ixsPlaces) break;
        k = -1; n = vec3(0.0); sum = all = 0.0; e = max(0.6 * ixsWide(ixsAt[1]), ixsLong * 2e-6);
      }
      k++;
    }
  }
}
float ixsShut; vec3 ixsPaint;
`;

/** All that a thing hands to the shader. */
export interface Walk { ixsList: THREE.IUniform; ixsCellA: THREE.IUniform; ixsCellB: THREE.IUniform; ixsAir: THREE.IUniform; ixsMany: THREE.IUniform<number>; ixsMid: THREE.IUniform<THREE.Vector3>; ixsHalf: THREE.IUniform<THREE.Vector3>; ixsLies: THREE.IUniform<number>; /** How dark corners are, and how far around they look. */ ixsShade: THREE.IUniform<THREE.Vector2>; /** The target has samples: they make the outer edge soft. */ ixsSamples: THREE.IUniform<boolean> }

type Shader = THREE.WebGLProgramParametersWithUniforms;
/** three.js asks a shadow five times, turned by noise: on a smooth round thing that is grain. Sixteen that stand still give a clean edge; only a very wide one keeps the noise. */
const calm = (t: string): string => {
  const asks = (at: string) => `float phi = shadowRadius > 4.0 ? interleavedGradientNoise( gl_FragCoord.xy ) * PI2 : 0.0; shadow = 0.0; for ( int k = 0; k < 16; k ++ ) { vec2 o = vogelDiskSample( k, 16, phi ); shadow += textureLod( shadowMap, ${at}, 0.0 ) / 16.0; }`;
  return t.replace(/float phi = [^;]+;\s*shadow = \([^;]+;/, asks('vec3( shadowCoord.xy + o * radius, shadowCoord.z )')).replace(/float phi = interleaved[^;]+;\s*vec2 sample0[\s\S]+?shadow = \([^;]+;/, asks('vec4( bd3D + ( tangent * o.x + bitangent * o.y ) * texelSize, dp )').replace('textureLod(', 'texture(').replace(', 0.0 ) / 16', ' ) / 16'));
};
const start = /void main ?\(\) \{/, chunk = (n: string) => `#include <${n}>`;
const own = (s: Shader, u: Walk): void => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace(start, `${RAY_VERTEX}void main() {\n  ixsRay();`); };
/** The shadow of a thing: for a sun, a spot (MeshDepthMaterial) and a point lamp (MeshDistanceMaterial). */
export const shadowPatch = (distance: string) => (s: Shader, u: Walk): void => {
  own(s, u);
  s.fragmentShader = s.fragmentShader.replace(start, `${distance}${RAY}${SHADOW}void main() {\n  float ixsT = ixsFall(); if (ixsT < 0.0) discard; gl_FragDepth = ixsDeep(ixsT);`);
};
/**
 * The surface inside the material of three.js. What it knows of the back of the box is replaced by what lies in it: place, normal, colour, and where the light of each lamp comes from.
 * Its `main` becomes a function: at an edge before something else of the same thing it runs a second time, and the two are mixed.
 */
export const surfacePatch = (distance: string) => (s: Shader, u: Walk): void => {
  own(s, u);
  s.fragmentShader = s.fragmentShader
    .replace('varying vec3 vViewPosition;', 'varying vec3 vViewPosition; vec3 ixsView, ixsWay; float ixsFar;\n#define vViewPosition ixsView')
    .replace(chunk('normal_pars_fragment'), `${chunk('normal_pars_fragment')}\n#define vNormal ixsWay`)
    .replace(chunk('fog_pars_fragment'), `${chunk('fog_pars_fragment')}\n#define vFogDepth ixsFar`)
    .replace(chunk('shadowmap_pars_fragment'), () => `${calm(THREE.ShaderChunk.shadowmap_pars_fragment)}
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ]; vec4 ixsSun[ NUM_DIR_LIGHT_SHADOWS ];
  #define vDirectionalShadowCoord ixsSun
#endif
#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
  uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ]; vec4 ixsPoint[ NUM_POINT_LIGHT_SHADOWS ];
  #define vPointShadowCoord ixsPoint
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
  uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ]; vec4 ixsSpot[ NUM_SPOT_LIGHT_COORDS ];
  #define vSpotLightCoord ixsSpot
#endif
void ixsLamps(vec3 p, vec3 n) {
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) { ixsSun[ i ] = directionalShadowMatrix[ i ] * vec4( p + n * directionalLightShadows[ i ].shadowNormalBias, 1.0 ); }
  #pragma unroll_loop_end
#endif
#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) { ixsPoint[ i ] = pointShadowMatrix[ i ] * vec4( p + n * pointLightShadows[ i ].shadowNormalBias, 1.0 ); }
  #pragma unroll_loop_end
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
    ixsSpot[ i ] = spotLightMatrix[ i ] * vec4( p, 1.0 );
    #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
    ixsSpot[ i ] = spotLightMatrix[ i ] * vec4( p + n * spotLightShadows[ i ].shadowNormalBias, 1.0 );
    #endif
  }
  #pragma unroll_loop_end
#endif
}
${distance}${RAY}${WALK}`)
    .replace(start, 'void ixsLit() {')
    .replace(chunk('color_fragment'), `${chunk('color_fragment')}\n  diffuseColor.rgb *= ixsPaint;`)
    // Between two pixels of a ray the normal can jump: that is no rough surface.
    .replace(chunk('lights_physical_fragment'), THREE.ShaderChunk.lights_physical_fragment.replace(/vec3 dxy = [^;]+;/, 'vec3 dxy = vec3( 0.0 );'))
    .replace(chunk('aomap_fragment'), `${chunk('aomap_fragment')}\n  reflectedLight.indirectDiffuse *= ixsShut; reflectedLight.indirectSpecular *= ixsShut;`)
    + `
void ixsLight(int k) { ixsShut = ixsDark[k]; ixsPaint = ixsInks[k]; vec3 p = ixsWo + ixsWd * ixsAt[k], n = normalize(ixsOut * (ixsOutward[k] * ixsHalf)); /* From the box to the scene. */ ixsWay = normalize((viewMatrix * vec4(n, 0.0)).xyz); vec3 v = (viewMatrix * vec4(p, 1.0)).xyz; ixsView = -v; ixsFar = -v.z; ixsLamps(p, n); ixsLit(); }
void main() {
  ixsWalk(true); if (ixsPlaces == 0) discard;
  ixsLight(0); float first = ixsAt[0];
  if (ixsPlaces == 2) { vec4 c = gl_FragColor; ixsLight(1); gl_FragColor = mix(c, gl_FragColor, ixsCover); if (ixsCover > 0.5) first = ixsEdge; } else if (ixsHit < 0.0 && ixsSamples) gl_FragColor.a *= ixsCover;
  gl_FragDepth = clamp(ixsDeep(first), 0.0, 1.0);
}
`;
};
/** The same walk and the same distance, alone: for the tests. */
/** `plain`: that of a plain list. */
export const distanceText = (plain = false): string => (plain ? plainText() : `${shapesText()}${DISTANCE}`);
export const bareText = (plain = false): { vertex: string; distance: string; walk: string } => ({ vertex: RAY_VERTEX, distance: distanceText(plain), walk: `${RAY}${WALK}${SHADOW}` });
