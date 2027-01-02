import * as THREE from 'three';
import { DEPTH_FAR, DEPTH_PACK_COEFFS, DEPTH_PACK_GLSL } from './projectorDepth';
import { blankMap } from './blankMap';
import { nodes } from './renderer3d';
import { LIGHT_STOPS } from '../../services/lightView';

// THE LIGHT OF PLACED PROJECTORS, per pixel of the 3D view. Two materials: one projector's picture, added to what it falls on,
// and the lux of all of them together in false colours. Each exists twice, in nodes for WebGPU and in GLSL for the fallback.
//
// The arithmetic is packages/projection/src/light.ts put into a shader:  lux = perMetre · cos(incidence) · range / depth³  (its
// 1 / (range² · cos³) with cos = depth / range), and the matrix is its beamMatrix. Checked there and by test-projector-optics.
//
// SHADOWS come from the depth pass (projectorDepth.ts). Its four nearest texels are compared one by one and then blended by
// where the point lies between them: an edge is a texel soft instead of a stair. Never filter the map itself, its bytes are one
// number. The allowance grows with the angle, by what one texel covers on a surface that slants away.

/** One projector as the shaders want it. */
export interface BeamLight {
  matrix: THREE.Matrix4;
  eye: THREE.Vector3;
  /** Lumens per square metre at 1 m, or that over the picture's exposure. */
  perMetre: number;
  /** Soft edge: left, right, top, bottom, as shares of the picture. */
  edge: THREE.Vector4;
  /** Width of one depth texel per metre of depth. */
  texel: number;
  /** Radius of the blur as a share of the picture's width: blur.x · |depth − blur.y| / (blur.y · depth). 0: unknown, drawn sharp. */
  blur: THREE.Vector2;
  aspect: number;
  depth: THREE.Texture | null;
  /** The picture follows a model (wrapBake.ts): for each pixel its place in the picture, its share of the light, and whether it shows anything. */
  wrap?: THREE.Texture | null;
}
export interface PictureMaterial { material: THREE.Material; set(b: BeamLight, tex: THREE.Texture | null): void }
export interface LuxMaterial { material: THREE.Material; set(b: BeamLight[], max: number): void }

/** WebGPU gives a stage 16 textures; each projector needs its depth map, and one more when its picture follows a model. */
export const MAX_MAPS_PER_MESH = 14;
export const SHADOW_SIZE = 1024;
const TAPS = 12;
// A sunflower's seeds: an even disc whatever the count.
const DISC = Array.from({ length: TAPS }, (_, i) => { const r = Math.sqrt((i + 0.5) / TAPS), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a)] as const; });
const BASE_BIAS = 0.008;

let far: THREE.DataTexture | null = null;
let bare: THREE.DataTexture | null = null;
// Float and NEAREST like the real one: a material keeps the kind of reading that its first texture needed.
const noWrap = () => { if (!bare) { bare = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); bare.needsUpdate = true; } return bare; };
const noDepth = () => { if (!far) { far = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); far.needsUpdate = true; } return far; };

// Drawn over the very surface it lies on: pulled a hair towards the eye, or the two would flicker.
const OVER = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide, toneMapped: false } as const;
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;

// ── WebGPU ──────────────────────────────────────────────────────────────────────────────────
type Texel = ReturnType<ReturnType<NonNullable<ReturnType<typeof nodes>>['tsl']['texture']>['sample']>;
/** three's types forget that what sample() returns is still a texture node. */
const level0 = (t: Texel): Texel => (t as unknown as { level(n: number): Texel }).level(0);

function beamNodes(wrapped = false) {
  const mods = nodes();
  if (!mods) throw new Error('beamMaterial: node modules unavailable');
  const { uniform, texture, vec2, vec4, float, positionWorld, step, abs, dot, cross, dFdx, dFdy, normalize, length, max, min, clamp, floor, fract, mix, sqrt } = mods.tsl;
  const u = { matrix: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), perMetre: uniform(0), edge: uniform(new THREE.Vector4()), texel: uniform(0), hasDepth: uniform(0) };
  const base0 = texture(noDepth()), wrap0 = wrapped ? texture(noWrap()) : null;
  return {
    mods,
    /** What the pixel at a place of the picture (from its left and top) shows: place in the source, share of the light. */
    wrapAt: (p: unknown) => { const q = p as ReturnType<typeof vec2>, t = level0(wrap0!.sample(vec2(q.x, float(1).sub(q.y)))); return vec4(t.xy, t.z.mul(t.w).mul(step(float(0), q.x)).mul(step(q.x, float(1))).mul(step(float(0), q.y)).mul(step(q.y, float(1))), 0); },
    /** To be called inside an Fn: the variables it makes are written there, before the caller's branch. */
    at() {
      const clip = u.matrix.mul(vec4(positionWorld, float(1))).toVar(), w = max(clip.w, float(1e-4)).toVar();
      const at = vec2(clip.x.div(w).mul(0.5).add(0.5), float(0.5).sub(clip.y.div(w).mul(0.5))).toVar();   // from the picture's left and TOP
      const inside = step(float(0), clip.z).mul(step(float(0), at.x)).mul(step(at.x, float(1))).mul(step(float(0), at.y)).mul(step(at.y, float(1)));
      // Derivatives have to be taken outside the branch: here.
      const ray = u.eye.sub(positionWorld), range = length(ray).toVar();
      const face = abs(dot(normalize(cross(dFdx(positionWorld), dFdy(positionWorld))), ray.div(range))).toVar();
      const light = () => {
        const ramp = (d: typeof w, e: typeof w) => clamp(d.div(max(e, float(1e-5))), float(0), float(1));
        const share = ramp(at.x as never, u.edge.x as never).mul(ramp(float(1).sub(at.x) as never, u.edge.y as never)).mul(ramp(at.y as never, u.edge.z as never)).mul(ramp(float(1).sub(at.y) as never, u.edge.w as never));
        const lux = u.perMetre.mul(face).mul(range).div(w.mul(w).mul(w));
        // The node renderer's targets have their first row on top, as the picture has. Level 0 by name: inside a branch WebGPU
        // allows no reading that has to work out its own level.
        const t = at.mul(SHADOW_SIZE).sub(0.5), f = fract(t), q = floor(t).add(0.5).div(SHADOW_SIZE), one = 1 / SHADOW_SIZE;
        const slant = min(sqrt(max(float(1).sub(face.mul(face)), float(0))).div(max(face, float(0.02))), float(30));
        const limit = w.sub(u.texel.mul(w).mul(slant).mul(1.5).add(BASE_BIAS)).div(DEPTH_FAR);
        const [a, b, c, d] = DEPTH_PACK_COEFFS;
        const open = (x: number, y: number) => step(limit, dot(level0(base0.sample(q.add(vec2(x * one, y * one)))), vec4(1 / a, 1 / b, 1 / c, 1 / d)));
        const lit = mix(float(1), mix(mix(open(0, 0), open(1, 0), f.x), mix(open(0, 1), open(1, 1), f.x), f.y), u.hasDepth);
        return lux.mul(share).mul(lit);
      };
      return { at, w, inside, light };
    },
    set(b: BeamLight) {
      u.matrix.value.copy(b.matrix); u.eye.value.copy(b.eye); u.perMetre.value = b.perMetre; u.edge.value.copy(b.edge); u.texel.value = b.texel;
      // Only the binding changes here. Flagging the material too would rebuild it each time the pass swaps its two targets.
      base0.value = b.depth ?? noDepth(); if (wrap0) wrap0.value = b.wrap ?? noWrap(); u.hasDepth.value = b.depth ? 1 : 0;
    },
  };
}

// Most of a wall lies outside most projectors, so every beam is worked out behind a branch: 14 of them on a full screen are
// the difference between a view that turns and one that stutters.
function pictureNodes(sharp: boolean, wrapped: boolean): PictureMaterial {
  const n = beamNodes(wrapped), { uniform, texture, vec2, vec3, float, abs, Fn, If } = n.mods.tsl;
  const blur = uniform(new THREE.Vector2()), aspect = uniform(1), repeat = uniform(new THREE.Vector2(1, 1)), offset = uniform(new THREE.Vector2()), on = uniform(0);
  const map = texture(blankMap());
  const mat = new n.mods.webgpu.MeshBasicNodeMaterial();
  Object.assign(mat, OVER, ADD);
  mat.map = blankMap();   // the observer watches `map`: blankMap.ts
  mat.colorNode = Fn(() => {
    const b = n.at(), out = vec3(0, 0, 0).toVar();
    If(b.inside.mul(on).greaterThan(0.5), () => {
      const uv = vec2(b.at.x, float(1).sub(b.at.y)), r = blur.x.mul(abs(b.w.sub(blur.y))).div(blur.y.mul(b.w)), disc = vec2(r, r.mul(aspect));
      const taps = sharp ? [[0, 0] as const] : DISC;
      // Out of focus, a point gets the light of several pixels of the projector: each shows its own place of the source.
      if (wrapped) for (const [x, y] of taps) { const m = n.wrapAt(sharp ? b.at : b.at.add(disc.mul(vec2(x, y)))).toVar(); out.addAssign(level0(map.sample(m.xy.mul(repeat).add(offset))).rgb.mul(m.z)); }
      else for (const [x, y] of taps) out.addAssign(level0(map.sample((sharp ? uv : uv.add(disc.mul(vec2(x, y)))).mul(repeat).add(offset))).rgb);
      // Linear light is added here, so a share of the light is that share.
      out.assign(out.div(taps.length).mul(b.light()));
    });
    return out;
  })();
  return {
    material: mat as unknown as THREE.Material,
    set(b, tex) {
      n.set(b); blur.value.copy(b.blur); aspect.value = b.aspect; on.value = tex && (!wrapped || b.wrap) ? 1 : 0;
      const t = tex ?? blankMap();
      if (map.value !== t) { map.value = t; mat.map = t; mat.needsUpdate = true; }
      repeat.value.copy(t.repeat); offset.value.copy(t.offset);
    },
  };
}

function luxNodes(wrapped: boolean[]): LuxMaterial {
  const mods = nodes()!, { uniform, vec3, float, clamp, mix, Fn, If } = mods.tsl;
  const beams = wrapped.map((w) => beamNodes(w)), top = uniform(1);
  const mat = new mods.webgpu.MeshBasicNodeMaterial();
  Object.assign(mat, OVER);
  mat.colorNode = Fn(() => {
    const sum = float(0).toVar();
    beams.forEach((n, i) => { const b = n.at(); If(b.inside.greaterThan(0.5), () => { sum.addAssign(wrapped[i] ? b.light().mul(n.wrapAt(b.at).z) : b.light()); }); });
    const t = clamp(sum.div(top), float(0), float(1)).mul(LIGHT_STOPS.length - 1), stop = LIGHT_STOPS.map((h) => new THREE.Color(h)).map((c) => vec3(c.r, c.g, c.b));
    let col = stop[0];
    for (let i = 1; i < stop.length; i++) col = mix(col, stop[i], clamp(t.sub(i - 1), float(0), float(1))) as never;
    return col;
  })();
  return { material: mat as unknown as THREE.Material, set(list, max) { top.value = max; beams.forEach((b, i) => b.set(list[i])); } };
}

// ── WebGL, the fallback ─────────────────────────────────────────────────────────────────────
const VERT = /* glsl */`
varying vec3 vAt;
void main() { vec4 q = modelMatrix * vec4(position, 1.0); vAt = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`;
const FRAG = /* glsl */`
varying vec3 vAt;
${DEPTH_PACK_GLSL}
struct Beam { mat4 matrix; vec3 eye; float perMetre; vec4 edge; float texel; float hasDepth; };
vec2 placeOf(Beam b, out float w) { vec4 c = b.matrix * vec4(vAt, 1.0); w = max(c.w, 1e-4); return vec2(c.x / w * 0.5 + 0.5, 0.5 - c.y / w * 0.5); }
float ramp(float d, float e) { return clamp(d / max(e, 1e-5), 0.0, 1.0); }
float shareOf(Beam b, vec2 p) { return ramp(p.x, b.edge.x) * ramp(1.0 - p.x, b.edge.y) * ramp(p.y, b.edge.z) * ramp(1.0 - p.y, b.edge.w); }
float openAt(sampler2D map, vec2 p, float limit) { return step(limit, artluxUnpackDepth(texture2D(map, vec2(p.x, 1.0 - p.y)))); }
float lightOf(Beam b, sampler2D map) {
  float w; vec2 p = placeOf(b, w); vec4 c = b.matrix * vec4(vAt, 1.0);
  vec3 ray = b.eye - vAt; float range = length(ray);
  float face = abs(dot(normalize(cross(dFdx(vAt), dFdy(vAt))), ray / range));
  float slant = min(sqrt(max(1.0 - face * face, 0.0)) / max(face, 0.02), 30.0);
  float limit = (w - (b.texel * w * slant * 1.5 + ${BASE_BIAS.toFixed(4)})) / ${DEPTH_FAR.toFixed(1)}, one = 1.0 / ${SHADOW_SIZE.toFixed(1)};
  vec2 t = p * ${SHADOW_SIZE.toFixed(1)} - 0.5, f = fract(t), q = (floor(t) + 0.5) * one;
  float lit = mix(mix(openAt(map, q, limit), openAt(map, q + vec2(one, 0.0), limit), f.x), mix(openAt(map, q + vec2(0.0, one), limit), openAt(map, q + vec2(one), limit), f.x), f.y);
  // Outside the picture, or nearer than the matrix allows: no light.
  if (c.z < -c.w || p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 0.0;
  return b.perMetre * face * range / (w * w * w) * mix(1.0, lit, b.hasDepth);
}
vec4 wrapAt(sampler2D map, vec2 p) { vec4 t = texture2D(map, vec2(p.x, 1.0 - p.y)); return p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ? vec4(0.0) : vec4(t.xy, t.z * t.w, 0.0); }
vec3 encoded(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }`;
const glBeam = () => ({ value: { matrix: new THREE.Matrix4(), eye: new THREE.Vector3(), perMetre: 0, edge: new THREE.Vector4(), texel: 0, hasDepth: 0 } });
const fill = (u: ReturnType<typeof glBeam>, map: { value: THREE.Texture }, b: BeamLight) => {
  Object.assign(u.value, { matrix: b.matrix, eye: b.eye, perMetre: b.perMetre, edge: b.edge, texel: b.texel, hasDepth: b.depth ? 1 : 0 });
  map.value = b.depth ?? noDepth();
};

function pictureGlsl(sharp: boolean, wrapped: boolean): PictureMaterial {
  const uniforms = { uBeam: glBeam(), uDepth: { value: noDepth() as THREE.Texture }, uMap: { value: blankMap() as THREE.Texture }, uBlur: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uRepeat: { value: new THREE.Vector2(1, 1) }, uOffset: { value: new THREE.Vector2() }, uOn: { value: 0 }, uWrap: { value: noWrap() as THREE.Texture } };
  const taps = sharp ? [[0, 0]] : DISC;
  const material = new THREE.ShaderMaterial({
    ...OVER, ...ADD, uniforms, vertexShader: VERT,
    fragmentShader: `uniform sampler2D uDepth, uMap, uWrap; uniform vec2 uBlur, uRepeat, uOffset; uniform float uAspect, uOn;${FRAG}
uniform Beam uBeam;
void main() {
  float w; vec2 p = placeOf(uBeam, w); p.y = 1.0 - p.y;
  float r = uBlur.x * abs(w - uBlur.y) / max(uBlur.y * w, 1e-5); vec3 sum = vec3(0.0); vec4 m; float share = 0.0;
  ${wrapped ? taps.map(([x, y]) => `m = wrapAt(uWrap, vec2(p.x + ${x.toFixed(4)} * r, 1.0 - p.y + ${y.toFixed(4)} * r * uAspect)); share += m.z; sum += texture2D(uMap, m.xy * uRepeat + uOffset).rgb * step(1e-4, m.z);`).join('\n  ')
    : taps.map(([x, y]) => `sum += texture2D(uMap, (p + vec2(${x.toFixed(4)} * r, ${y.toFixed(4)} * r * uAspect)) * uRepeat + uOffset).rgb;`).join('\n  ')}
  p.y = 1.0 - p.y;
  // This canvas adds ENCODED values: the share of the soft edge goes on after encoding, so that two halves make one whole.
  gl_FragColor = vec4(encoded(sum / ${taps.length.toFixed(1)} * lightOf(uBeam, uDepth)) * shareOf(uBeam, p) * ${wrapped ? `share / ${taps.length.toFixed(1)}` : '1.0'} * uOn, 1.0);
}`,
  });
  return {
    material,
    set(b, tex) {
      fill(uniforms.uBeam, uniforms.uDepth, b);
      const t = tex ?? blankMap();
      uniforms.uMap.value = t; uniforms.uOn.value = tex && (!wrapped || b.wrap) ? 1 : 0; uniforms.uWrap.value = b.wrap ?? noWrap(); uniforms.uBlur.value.copy(b.blur); uniforms.uAspect.value = b.aspect;
      uniforms.uRepeat.value.copy(t.repeat); uniforms.uOffset.value.copy(t.offset);
    },
  };
}

function luxGlsl(wrapped: boolean[]): LuxMaterial {
  const at = wrapped.map((_, i) => i), uniforms: Record<string, { value: unknown }> = { uTop: { value: 1 } };
  const beams = at.map(glBeam), maps = at.map(() => ({ value: noDepth() as THREE.Texture })), wraps = at.map(() => ({ value: noWrap() as THREE.Texture }));
  at.forEach((i) => { uniforms[`uBeam${i}`] = beams[i]; uniforms[`uDepth${i}`] = maps[i]; if (wrapped[i]) uniforms[`uWrap${i}`] = wraps[i]; });
  const hex = LIGHT_STOPS.map((h) => new THREE.Color(h)).map((c) => `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`);
  const material = new THREE.ShaderMaterial({
    ...OVER, uniforms, vertexShader: VERT,
    fragmentShader: `uniform float uTop;${FRAG}
${at.map((i) => `uniform Beam uBeam${i}; uniform sampler2D uDepth${i};${wrapped[i] ? ` uniform sampler2D uWrap${i};` : ''}`).join('\n')}
void main() {
  float sum = 0.0, w; vec2 p;
  ${at.map((i) => `p = placeOf(uBeam${i}, w); sum += lightOf(uBeam${i}, uDepth${i}) * shareOf(uBeam${i}, p)${wrapped[i] ? ` * wrapAt(uWrap${i}, p).z` : ''};`).join('\n  ')}
  float t = clamp(sum / uTop, 0.0, 1.0) * ${(hex.length - 1).toFixed(1)}; vec3 c = ${hex[0]};
  ${hex.slice(1).map((h, i) => `c = mix(c, ${h}, clamp(t - ${i.toFixed(1)}, 0.0, 1.0));`).join('\n  ')}
  gl_FragColor = vec4(encoded(c), 1.0);
}`,
  });
  return { material, set(list, max) { uniforms.uTop.value = max; list.forEach((b, i) => { fill(beams[i], maps[i], b); wraps[i].value = b.wrap ?? noWrap(); }); } };
}

// The choice comes from the renderer that will draw it, never from "are the node modules loaded" (projectedMapping.ts has the story).
/** `sharp`: the sheet cannot say how blurred it is, so the picture is read once instead of over a disc. */
export const makePictureMaterial = (gpu: boolean, sharp: boolean, wrapped: boolean): PictureMaterial => (gpu ? pictureNodes(sharp, wrapped) : pictureGlsl(sharp, wrapped));
/** One entry per projector: does its picture follow a model? */
export const makeLuxMaterial = (gpu: boolean, wrapped: boolean[]): LuxMaterial => (gpu ? luxNodes(wrapped) : luxGlsl(wrapped));
