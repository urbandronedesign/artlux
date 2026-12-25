// One drawing over a whole picture, and the pins of a node as uniforms.
// On the wires a picture is what a canvas holds: colours as on a screen, premultiplied, 8 bit. Inside a shader they are not premultiplied (`ixSeen`, `ixSent` in lib.ts).
// Blur and glow count in light and in half floats, and come back with a grain of half a step, so that soft things have no steps.
import type * as THREE from 'three';
import { DRAW } from '@artlux/ix-contracts';
import type { Colour, PinSpec, Point, Value } from '@artlux/ix-contracts';
import type { Ctx, Texture } from '../api.ts';
import { BASE } from './lib.ts';

export type Uniforms = Record<string, { value: unknown }>;
export type Input = Record<string, Value>;
export const VERTEX = 'precision highp float; in vec3 position; out vec2 uv; void main() { uv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const HEAD = `precision highp float; precision highp int; precision highp sampler2D;
in vec2 uv; layout(location = 0) out vec4 ixOut; uniform vec2 resolution;
${BASE}
// Half a step of an 8 bit picture, in a pattern that the eye does not find. What is exactly one of the 256 steps stays it.
void ixGive(vec4 c) { c.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.98 / 255.0; ixOut = vec4(clamp(c.rgb, 0.0, c.a), c.a); }
`;
export const MIDDLE = 'vec2 middle(vec2 uv) { return (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0); }\n';

const one = <T>(v: T | T[] | undefined): T | undefined => (Array.isArray(v) ? v[0] : v);
export const num = (v: Value | undefined, p: Pick<PinSpec, 'value' | 'min' | 'max'>): number => { const n = one(v as number), x = typeof n === 'number' && Number.isFinite(n) ? n : typeof p.value === 'number' ? p.value : 0; return Math.min(p.max ?? 1e9, Math.max(p.min ?? -1e9, x)); };
export const colour = (v: Value | undefined, or: Value): [number, number, number] => { const c = (one(v as Colour) ?? or) as Colour | null; return [c?.r, c?.g, c?.b].map(x => (Number.isFinite(x) ? x! : 0)) as [number, number, number]; };
export const point = (v: Value | undefined, or: Value): [number, number] => { const p = (one(v as Point) ?? or) as Point | null; return [Number.isFinite(p?.x) ? p!.x : 0, Number.isFinite(p?.y) ? p!.y : 0]; };
/** A name on a pin as a name in GLSL. */
export const id = (pin: string): string => pin.replaceAll(' ', '_');

/** Time in cells: the whole number and the rest apart, so that nothing gets coarse after days. */
export const split = (x: number): [number, number] => { const i = Math.floor(x); return [i | 0, x - i]; };
/** An angle that grows with time, as a small number. */
export const turning = (x: number): number => { const t = Math.PI * 2; return ((x % t) + t) % t; };

// ── Drawing ──
/** `name`: the same for the same text only. The driver's work is found by it. */
export function material(ctx: Ctx, fragment: string, uniforms: Uniforms, name: string): THREE.RawShaderMaterial {
  const T = ctx.three;
  return new T.RawShaderMaterial({ name: `ix ${name}`, glslVersion: T.GLSL3, vertexShader: VERTEX, fragmentShader: fragment, uniforms: { resolution: { value: [1, 1] }, ...uniforms }, depthTest: false, depthWrite: false, blending: T.NoBlending });
}
export function run(ctx: Ctx, m: THREE.RawShaderMaterial, into: THREE.WebGLRenderTarget, size?: [number, number]): void { m.uniforms.resolution!.value = size ?? [into.width, into.height]; ctx.pass(m, into); }
export function empty(ctx: Ctx, into: THREE.WebGLRenderTarget): void {
  const r = ctx.renderer, before = r.getRenderTarget(), c = r.getClearColor(new ctx.three.Color()), a = r.getClearAlpha();
  try { r.setRenderTarget(into); r.setClearColor(0, 0); r.clear(true, true, true); } finally { r.setClearColor(c, a); r.setRenderTarget(before); }
}

const begun = new WeakSet<THREE.Material>(), done = new WeakSet<THREE.Material>();
/** The program of a material: null while the driver makes it, beside the images. */
export function program(ctx: Ctx, m: THREE.RawShaderMaterial): WebGLProgram | null {
  const gl = ctx.renderer.getContext() as WebGL2RenderingContext;
  if (!begun.has(m)) { const { Mesh, Camera, Scene } = ctx.three, scene = new Scene(); scene.add(new Mesh(undefined, m)); ctx.renderer.compile(scene, new Camera()); begun.add(m); }
  const p = (ctx.renderer.info.programs as unknown as { name: string; program: WebGLProgram }[] | null)?.find(p => p.name === m.name)?.program;
  return p && (!gl.getExtension('KHR_parallel_shader_compile') || gl.getProgramParameter(p, 0x91B1)) ? p : null;
}
/** All of them can be drawn with. If not: `ctx.wait()`, and nothing is drawn in this image. */
export function ready(ctx: Ctx, ...all: THREE.RawShaderMaterial[]): boolean {
  let ok = true;
  for (const m of all) if (!done.has(m)) { if (program(ctx, m)) done.add(m); else ok = false; }
  if (!ok) ctx.wait();
  return ok;
}
export const read = (ctx: Ctx, v: Value | undefined): Texture | null => ctx.picture(one(v));

// ── The pins of a node as uniforms: `Colour A` is `Colour_A`, a choice is its number, a picture has `<name>_size` (0 without one) ──
export const pinsOf = (use: string): PinSpec[] => [...DRAW[use]!.in, ...(DRAW[use]!.set ?? []).filter(p => p.name !== 'Width' && p.name !== 'Height')];
const TYPE: Partial<Record<PinSpec['kind'], string>> = { number: 'float', colour: 'vec3', choice: 'int', switch: 'bool', point: 'vec2', picture: 'sampler2D' };
export const declare = (pins: PinSpec[]): string => pins.map(p => `uniform ${TYPE[p.kind]} ${id(p.name)};${p.kind === 'picture' ? ` uniform vec2 ${id(p.name)}_size;` : ''}`).join('\n');
export const nothing = (ctx: Ctx): THREE.Texture => { const t = ctx.own(new ctx.three.DataTexture(new Uint8Array(4), 1, 1)); t.needsUpdate = true; return t; };
export function give(ctx: Ctx, none: THREE.Texture, u: Uniforms, pins: PinSpec[], input: Input): void {
  const set = (name: string, value: unknown) => { (u[name] ??= { value }).value = value; };
  for (const p of pins) {
    const v = input[p.name], name = id(p.name);
    if (p.kind === 'number') set(name, num(v, p));
    else if (p.kind === 'colour') set(name, colour(v, p.value ?? null));
    else if (p.kind === 'choice') set(name, Math.max(0, p.choices!.indexOf(String(one(v) ?? p.value))));
    else if (p.kind === 'switch') { const x = one(v); set(name, typeof x === 'boolean' ? x : p.value); }
    else if (p.kind === 'point') set(name, point(v, p.value ?? null));
    else if (p.kind === 'picture') { const t = read(ctx, v); set(name, t?.texture ?? none); set(`${name}_size`, t ? [t.width, t.height] : [0, 0]); }
  }
}
