// The materials. All stand on those of three.js, with a few lines changed: our pictures are coded for a screen and premultiplied, and lists on
// the pins of a material give each copy its own colour, opacity, metalness, roughness and glow.
import * as THREE from 'three';
import type { Colour, Value } from '@artlux/ix-contracts';
import type { Ctx, Maker, Surface, Texture } from '../api.ts';
import { num, tint } from '../core/copies.ts';
import { light } from './entity.ts';

type Input = Record<string, Value>;
/** Light becomes what a screen can show: neutral, so colours stay those that were chosen. What is brighter keeps a sign of how much (for the
 * bloom) and is brought back at the end (finish.ts). A flat colour (`IX_FLAT`) is no light: it stays exactly itself. */
export function tones(): void {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
#ifdef IX_FLAT
  return color * abs( toneMappingExposure );
#else
  // The curve of a film comes at the very end (finish.ts): until then light stays light.
  if ( toneMappingExposure < 0.0 ) return color * -toneMappingExposure;
  return NeutralToneMapping( color ) * max( 1.0, max( color.r, max( color.g, color.b ) ) * toneMappingExposure - 1.0 );
#endif
}`);
}

const chunk = (name: keyof typeof THREE.ShaderChunk) => `#include <${name}>`;
/** Repeated without a seam: the size of the pixel is taken before the picture begins again. */
const again = (map: string, uv: string) => `textureGrad(${map}, fract(${uv} * ixRepeat), dFdx(${uv} * ixRepeat) * ixFine.y, dFdy(${uv} * ixRepeat) * ixFine.y)`;
const MAP = `#ifdef USE_MAP
  vec4 ixT = ${again('map', 'vMapUv')};
  vec3 ixS = ixT.a > 0.0 ? sRGBTransferEOTF(vec4(min(ixT.rgb / ixT.a, 1.0), 1.0)).rgb : vec3(0.0);
  #ifdef IX_CUT
    diffuseColor *= vec4(ixS, ixT.a);
  #else
    diffuseColor.rgb *= mix(vec3(1.0), ixS, ixT.a);
  #endif
#endif`;
const seen = (name: 'normal_fragment_maps' | 'roughnessmap_fragment' | 'metalnessmap_fragment' | 'aomap_fragment', map: string, uv: string) => THREE.ShaderChunk[name].replaceAll(`texture2D( ${map}, ${uv} )`, again(map, uv));

/** Behind glass three.js puts a half white wherever the picture is empty. It is taken away again. */
export const EMPTY = { value: false };
/** A picture that is drawn smaller and enlarged (core/fit.ts): `x` how large, of each side, for what counts in pixels; `y` for its textures, half way between the detail of the small picture and that of the whole one, because all of it would glitter. */
export const FINE = { value: new THREE.Vector2(1, 1) };
export const fine = (scale: number): void => { FINE.value.set(scale, Math.sqrt(scale)); };
const behind = THREE.ShaderChunk.transmission_pars_fragment.replace('return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );', 'lod = max( 0.0, lod - log2( ixFine.x ) * ( applyIorToRoughness( roughness, ior ) - 1.0 ) ); vec4 ixB = textureBicubic( transmissionSamplerMap, fragCoord.xy, lod ); if (ixEmpty) { float c = clamp(ixB.a * 2.0 - 1.0, 0.0, 1.0); ixB = vec4(max(ixB.rgb - 0.5 * (1.0 - c), 0.0), c); } return ixB;');

function patch(this: THREE.Material, s: THREE.WebGLProgramParametersWithUniforms): void {
  s.uniforms.ixRepeat = (this.userData as { repeat: THREE.IUniform }).repeat;
  s.uniforms.ixEmpty = EMPTY; s.uniforms.ixFine = FINE;
  s.vertexShader = s.vertexShader.replace('void main() {', `#ifdef IX_EACH
attribute vec4 ixEach; attribute vec3 ixGlow; varying vec4 ixvEach; varying vec3 ixvGlow;
#endif
void main() {
#ifdef IX_EACH
  ixvEach = ixEach; ixvGlow = ixGlow;
#endif`);
  s.fragmentShader = `uniform vec2 ixFine;
${s.fragmentShader}`.replace('void main() {', `uniform float ixRepeat;
#ifdef IX_EACH
varying vec4 ixvEach; varying vec3 ixvGlow;
#endif
void main() {`)
    .replace(chunk('transmission_pars_fragment'), `uniform bool ixEmpty;\n${behind}`)
    .replace(chunk('map_fragment'), MAP)
    .replace(chunk('color_fragment'), `${chunk('color_fragment')}
#ifdef IX_EACH
  diffuseColor.a *= ixvEach.x;
#endif`)
    .replace(chunk('roughnessmap_fragment'), `${seen('roughnessmap_fragment', 'roughnessMap', 'vRoughnessMapUv')}
#ifdef IX_EACH
  roughnessFactor *= ixvEach.z;
#endif`)
    .replace(chunk('metalnessmap_fragment'), `${seen('metalnessmap_fragment', 'metalnessMap', 'vMetalnessMapUv')}
#ifdef IX_EACH
  metalnessFactor *= ixvEach.y;
#endif`)
    .replace(chunk('normal_fragment_maps'), seen('normal_fragment_maps', 'normalMap', 'vNormalMapUv'))
    .replace(chunk('aomap_fragment'), seen('aomap_fragment', 'aoMap', 'vAoMapUv'))
    .replace(chunk('emissivemap_fragment'), `${chunk('emissivemap_fragment')}
#ifdef IX_EACH
  totalEmissiveRadiance *= ixvGlow;
#endif`)
    // Glass where nothing stands behind it: only what shines on it is seen, and a breath of the glass itself. Not a black shape.
    .replace(chunk('opaque_fragment'), `${chunk('opaque_fragment')}
#ifdef USE_TRANSMISSION
  { vec3 ixShine = totalSpecular + totalEmissiveRadiance; gl_FragColor.a = clamp(max(material.transmissionAlpha, max(max(ixShine.r, ixShine.g), ixShine.b) + 0.06 * (1.0 - material.transmissionAlpha)), 0.0, 1.0); }
#endif`);
}
/** Ours, on any material of three.js. */
export function ready<M extends THREE.Material>(m: M, flat = false): M {
  m.userData.repeat = { value: 1 }; m.defines = { ...m.defines, ...(flat && { IX_FLAT: '' }) };
  m.onBeforeCompile = patch; m.customProgramCacheKey = () => 'ix';
  return m;
}
/** Something that is in the shader, or not: only then it is written again. */
export function define(m: THREE.Material, name: string, on: boolean): void { const d = m.defines ??= {}; if (on !== name in d) { if (on) d[name] = ''; else delete d[name]; m.needsUpdate = true; } }
export function put(m: THREE.Material, key: string, t: Texture | null): void { const x = m as unknown as Record<string, THREE.Texture | null>, was = x[key]; x[key] = t?.texture ?? null; if (!was !== !t) m.needsUpdate = true; }
function set(m: THREE.Material, key: 'side' | 'transparent' | 'wireframe', v: unknown): void { const x = m as unknown as Record<string, unknown>; if (x[key] !== v) { x[key] = v; m.needsUpdate = true; } }

const colours = (v: Value | undefined, or: Colour): Colour[] | undefined => Array.isArray(v) && v.length ? v.map((_, i) => tint(v, i, or)) : undefined;
const numbers = (v: Value | undefined, or: number): number[] | undefined => Array.isArray(v) && v.length ? v.map((_, i) => num(v, i, or)) : undefined;
/** An empty list gives no copy, on whichever pin it is. */
const none = (i: Input, ...pins: string[]): boolean => pins.some(p => { const v = i[p]; return Array.isArray(v) && !v.length; });
const WHITE = { r: 1, g: 1, b: 1 }, BLACK = { r: 0, g: 0, b: 0 }, GREY = { r: 0.8, g: 0.8, b: 0.8 }, unit = (v: number) => Math.min(1, Math.max(0, v));

/** What colour and opacity do, the same for all. */
function common(m: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial, s: Surface, i: Input, or: Colour): void {
  s.none = none(i, 'Colour', 'Opacity', 'Metalness', 'Roughness', 'Glow', 'Glow Amount');
  const c = colours(i.Colour, or), o = numbers(i.Opacity, 1);
  light(c ? WHITE : tint(i.Colour, 0, or), m.color);
  m.opacity = o ? 1 : unit(num(i.Opacity, 0, 1));
  const clear = o ? o.some(x => x < 1) : m.opacity < 1;
  set(m, 'transparent', clear); m.depthWrite = !clear; s.clear = o ? false : m.opacity < 0.4;
  set(m, 'wireframe', i.Wireframe === true);
  if (c || o) s.each = { ...(c && { colour: c }), ...(o && { opacity: o.map(unit) }) }; else delete s.each;
}

export const colourMaterial: Maker<Surface> = {
  use: 'artlux/colour-material@1', make: ctx => ({ material: ctx.own(ready(new THREE.MeshBasicMaterial(), true)) }), gives: s => s,
  update(_, s, i) { common(s.material as THREE.MeshBasicMaterial, s, i, WHITE); define(s.material, 'IX_EACH', !!s.each?.opacity); },
};
export const pbrMaterial: Maker<Surface> = {
  use: 'artlux/pbr-material@1', make: ctx => ({ material: ctx.own(ready(new THREE.MeshStandardMaterial())) }), gives: s => s,
  update(ctx: Ctx, s, i) {
    const [map, normal, rougher, metals, shade] = ['Picture', 'Normal Map', 'Roughness Map', 'Metalness Map', 'Shade Map'].map(k => ctx.picture(i[k], { mips: true })) as (Texture | null)[];
    // Until its pictures are open it stays as it was, and at first it is not there, as a model whose file is not there yet: never for a moment in its plain colour.
    if (ctx.coming) { s.none ??= true; return; }
    const m = s.material as THREE.MeshStandardMaterial, metal = numbers(i.Metalness, 0), rough = numbers(i.Roughness, 0.5), glow = colours(i.Glow, BLACK), much = numbers(i['Glow Amount'], 1);
    common(m, s, i, GREY);
    m.metalness = metal ? 1 : unit(num(i.Metalness, 0, 0)); m.roughness = rough ? 1 : unit(num(i.Roughness, 0, 0.5));
    const list = glow || much ? Array.from({ length: Math.max(glow?.length ?? 1, much?.length ?? 1) }, (_, k) => { const c = tint(i.Glow, k, BLACK), a = Math.max(0, num(i['Glow Amount'], k, 1)), l = light(c); return { r: l.r * a, g: l.g * a, b: l.b * a }; }) : undefined;
    if (list) { m.emissive.set(0xffffff); m.emissiveIntensity = 1; } else { light(tint(i.Glow, 0, BLACK), m.emissive); m.emissiveIntensity = Math.max(0, num(i['Glow Amount'], 0, 1)); }
    if (metal || rough || list) s.each = { ...s.each, ...(metal && { metalness: metal.map(unit) }), ...(rough && { roughness: rough.map(unit) }), ...(list && { glow: list }) };
    define(m, 'IX_EACH', !!(s.each && (s.each.opacity || metal || rough || list)));
    set(m, 'side', i['Both Sides'] === true ? THREE.DoubleSide : THREE.FrontSide);
    put(m, 'map', map!); put(m, 'normalMap', normal!); put(m, 'roughnessMap', rougher!); put(m, 'metalnessMap', metals!); put(m, 'aoMap', shade!);
    m.normalScale.setScalar(Math.max(0, num(i.Relief, 0, 1)));
    (m.userData.repeat as THREE.IUniform).value = Math.max(0.01, num(i.Repeat, 0, 1));
  },
};
export const glassMaterial: Maker<Surface> = {
  use: 'artlux/glass-material@1', make: ctx => ({ material: ctx.own(ready(new THREE.MeshPhysicalMaterial({ transmission: 1, metalness: 0, specularIntensity: 1 }))), clear: true }), gives: s => s,
  update(_, s, i) {
    const m = s.material as THREE.MeshPhysicalMaterial, c = colours(i.Colour, WHITE), r = numbers(i.Roughness, 0); s.none = none(i, 'Colour', 'Roughness');
    // The colour is that of light which went through its thickness: thin glass has less of it.
    light(c ? WHITE : tint(i.Colour, 0, WHITE), m.color);
    m.roughness = r ? 1 : unit(num(i.Roughness, 0, 0)); m.ior = Math.min(2.33, Math.max(1, num(i.Bend, 0, 1.5))); m.thickness = Math.max(0, num(i.Thickness, 0, 50));
    if (c || r) s.each = { ...(c && { colour: c }), ...(r && { roughness: r.map(unit) }) }; else delete s.each;
    define(m, 'IX_EACH', !!r);
  },
};
/** Without a wire on Material. */
export const usual = (both = false): Surface => ({ material: ready(new THREE.MeshStandardMaterial({ color: light({ r: 0.8, g: 0.8, b: 0.81 }), roughness: 0.5, side: both ? THREE.DoubleSide : THREE.FrontSide })) });
