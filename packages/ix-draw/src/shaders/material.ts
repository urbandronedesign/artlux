// The author's own surface: their GLSL inside the material of the scene, so light, shadows, fog and copies go on working.
//
// It gives a `Surface` (api.ts): a MeshStandardMaterial, and those for its shadow when it is pushed. A new code is a new Surface, new values are not.
// `at` is the place on the shape in our units: the size that a copy has in its matrix is taken in, where it stands is not, so the pattern goes with the thing.
import type * as THREE from 'three';
import { SHADER_MATERIAL } from '@artlux/ix-contracts';
import type { Ctx, Maker, Surface } from '../api.ts';
import { bare, BIAS, build, explain, namesIn, TEXTURES } from './code.ts';
import type { Built, Fault } from './code.ts';
import { BASE } from './lib.ts';
import { inPixels } from '../core/pass.ts';
import { hidden, inputName, shown } from './names.ts';
import { HEAD, nothing } from './pass.ts';
import type { Input, Uniforms } from './pass.ts';
import { compile, giveOwn, seconds } from './shader.ts';

/** One code in the scene. Without `built`: a plain grey. */
interface One { surface: Surface; built: Built | null; u: Uniforms; code: string }
interface State { none: THREE.Texture; code: string | null; live: One; /** Its real programs are being made, apart. For the very first code it is `live` already. */ next: One | null; begun: boolean; /** For when the scene does not take the new one after all. */ before: One | null; fault: Fault | null; /** What a scene did not take, and what shone there. */ refused: { one: One; scene: unknown; shine: string } | null; /** Set aside while the driver still made them. */ old: One[] }

/** What the author's code finds. In the material they have names of our own, see names.ts. */
const GIVEN = 'vec3 at, normal, colour, glow; float roughness, metalness, opacity; int copy; const vec2 resolution = vec2(1000.0);\n';
const START = 'colour = vec3(1.0); glow = vec3(0.0); roughness = 0.5; metalness = 0.0; opacity = 1.0;';
const FLAT = 'int ixNever; float ixFlat(float x) { return 0.0; } vec2 ixFlat(vec2 x) { return vec2(0.0); } vec3 ixFlat(vec3 x) { return vec3(0.0); } vec4 ixFlat(vec4 x) { return vec4(0.0); }\nvec4 ixTexture(sampler2D t, vec2 p, float bias) { return ixSeen(texture(t, p)); }\n';

const text = (b: Built, vertex = false) => `${hidden(`${BASE}${TEXTURES}`)}${vertex ? FLAT : hidden(BIAS)}${hidden(GIVEN)}vec2 ixm_uv; uniform float ixm_time;\n${hidden(b.body, namesIn(b.uniforms), vertex)}`;
const SIZE = `vec3 ixSize = vec3(1.0);
#ifdef USE_INSTANCING
  ixSize = max(vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), 1e-6); ixm_copy = gl_InstanceID;
#endif
`;
/** The new normal comes from where two neighbours go: any `push` bends the light rightly, without the author's help. */
const PUSH = `vec3 ixN = normalize(normal / ixSize), ixAt = position * ixSize; ixm_at = ixAt; ixm_normal = ixN; ixm_uv = uv;
vec3 ixTo = ixPush(ixAt, ixN);
`;
const BEND = `{ vec3 a = normalize(abs(ixN.y) < 0.9 ? cross(ixN, vec3(0.0, 1.0, 0.0)) : cross(ixN, vec3(1.0, 0.0, 0.0))), b = cross(ixN, a); float e = 0.5; vec3 n = cross(ixPush(ixAt + a * e, ixN) - ixPush(ixAt - a * e, ixN), ixPush(ixAt + b * e, ixN) - ixPush(ixAt - b * e, ixN)); if (dot(n, n) > 1e-12) objectNormal = normalize(n) * ixSize; }
`;

function put(b: Built, u: Uniforms, kind: 'surface' | 'shadow') {
  return (s: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }) => {
    Object.assign(s.uniforms, u);
    if (b.push) {
      s.vertexShader = s.vertexShader.replace('void main() {', () => `${text(b, true)}\n#define ixPush ixapush\nvarying vec3 ixvAt; varying vec3 ixvNormal; varying vec2 ixvUv; flat varying int ixvCopy;\nvoid main() {\n${SIZE}${PUSH}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${BEND}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = ixTo / ixSize; ixvAt = ixAt; ixvNormal = ixN; ixvUv = uv; ixvCopy = ixm_copy;\n#ifdef USE_ALPHAHASH\nvPosition = transformed;\n#endif');
    } else s.vertexShader = s.vertexShader.replace('void main() {', `int ixm_copy = 0; varying vec3 ixvAt; varying vec3 ixvNormal; varying vec2 ixvUv; flat varying int ixvCopy;\nvoid main() {\n${SIZE}ixvAt = position * ixSize; ixvNormal = normalize(normal / ixSize); ixvUv = uv; ixvCopy = ixm_copy;\n`);
    if (kind === 'shadow') return;
    s.fragmentShader = s.fragmentShader.replace('void main() {', () => `varying vec3 ixvAt; varying vec3 ixvNormal; varying vec2 ixvUv; flat varying int ixvCopy;\n${text(b)}\nvoid main() {\nixm_uv = ixvUv; ixm_at = ixvAt; ixm_normal = normalize(ixvNormal); ixm_copy = ixvCopy; ${hidden(START)}\n${b.main ? 'ixMain();' : ''}\n`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= ixLight(ixm_colour); diffuseColor.a *= clamp(ixm_opacity, 0.0, 1.0);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(ixm_roughness, 0.0, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(ixm_metalness, 0.0, 1.0);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += ixLight(ixm_glow);');
  };
}

/** The author's text alone, in a small shader: the driver says the line, and nothing of three.js is in the way. */
const trial = (b: Built) => `${HEAD.replace('in vec2 uv;', 'in vec2 ixUv; vec2 uv;').replace('uniform vec2 resolution;', '')}${TEXTURES}${BIAS}uniform float time; ${GIVEN}${b.body}void main() { uv = ixUv; ${b.main ? 'ixMain();' : ''} ${b.push ? 'at = push(at, normal);' : ''} ixOut = vec4(colour + glow + at, roughness + metalness + opacity); }`;
let version = 0;

const plain = (ctx: Ctx): One => ({ surface: { material: new ctx.three.MeshStandardMaterial() }, built: null, u: {}, code: '' });
const all = (o: One): THREE.Material[] => [o.surface.material, o.surface.depth, o.surface.distance].filter(m => !!m);
const free = (o: One | null) => { if (o) for (const m of all(o)) m.dispose(); };
interface Program { program: WebGLProgram; vertexShader: WebGLShader; fragmentShader: WebGLShader; isReady(): boolean }
const programs = (ctx: Ctx, o: One): Program[] => all(o).flatMap(m => [...(ctx.renderer.properties.get(m) as { programs?: Map<string, Program> }).programs?.values() ?? []]);
/** What the driver says against a program that is made: null when nothing. three.js takes the two parts away when it is first drawn with. */
function refusal(gl: WebGL2RenderingContext, p: Pick<Program, 'program' | 'vertexShader' | 'fragmentShader'>): string | null {
  if (gl.getProgramParameter(p.program, gl.LINK_STATUS) || gl.isContextLost()) return null;
  return [p.fragmentShader, p.vertexShader].map(s => (gl.isShader(s) && !gl.getShaderParameter(s, gl.COMPILE_STATUS) ? gl.getShaderInfoLog(s) : '')).find(Boolean) || gl.getProgramInfoLog(p.program) || 'nothing';
}

function make(ctx: Ctx, s: State, b: Built, code: string): One {
  const T = ctx.three, see = b.sets.has('opacity'), m = new T.MeshStandardMaterial({ transparent: see, side: see ? T.DoubleSide : T.FrontSide, flatShading: b.push === 'uv' }), o: One = { surface: { material: m }, built: b, u: { ixm_time: { value: 0 } }, code }, key = `ix-own-${++version}`;
  m.userData.pixels = inPixels(b.body); m.onBeforeCompile = put(b, o.u, 'surface') as typeof m.onBeforeCompile; m.customProgramCacheKey = () => key;
  if (b.push) for (const [name, d] of [['depth', new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })], ['distance', new T.MeshDistanceMaterial()]] as const) { d.onBeforeCompile = put(b, o.u, 'shadow') as typeof d.onBeforeCompile; d.customProgramCacheKey = () => `${key}-${name}`; o.surface[name] = d; }
  // Together with the lights of a scene it can still be too much, for example with many pictures: the scene asks here.
  m.userData.takes = (p: Program, scene: unknown, shine: string): boolean => {
    const log = refusal(ctx.renderer.getContext() as WebGL2RenderingContext, p);
    if (log === null) return true;
    if (s.live !== o) return false;
    s.fault = explain(shown(log), code, 'material'); s.live = s.before ?? plain(ctx); s.before = null; if (s.next === o) s.next = null;
    if (s.refused) s.old.push(s.refused.one);
    s.refused = { one: o, scene, shine }; ctx.wait();
    // Asked by what stands there instead. Once for each change of the lamps: if it is refused again, that is noted with the new ones.
    s.live.surface.material.userData.again = (where: unknown, now: string): boolean => {
      const x = s.refused;
      if (!x || x.scene !== where || x.shine === now) return false;
      s.refused = null; s.fault = null; s.before = s.live; s.live = x.one; ctx.wait();
      return true;
    };
    return false;
  };
  return o;
}

function start(ctx: Ctx, s: State, code: string): void {
  s.code = code;
  if (s.next && s.next !== s.live) s.old.push(s.next);
  s.next = null; if (s.refused) { s.old.push(s.refused.one); s.refused = null; }
  const b = build(code, 'material'); s.fault = b.fault;
  if (b.fault) return;
  if (!b.body) { s.old.push(s.live); s.live = plain(ctx); return; }
  const log = compile(ctx.renderer.getContext() as WebGL2RenderingContext, trial(b));
  if (log) { s.fault = explain(log, code, 'material'); return; }
  s.next = make(ctx, s, b, code); s.begun = false;
  // Nothing of the author is seen yet: no need to hold it back.
  if (!s.live.built) { s.old.push(s.live); s.live = s.next; }
}

function fill(ctx: Ctx, s: State, o: One, input: Input): void {
  if (!o.built) return;
  const own: Uniforms = Object.fromEntries(namesIn(o.built.uniforms).flatMap(x => (o.u[inputName(x)] ? [[x, o.u[inputName(x)]!]] : [])));
  giveOwn(ctx, s.none, own, o.built.uniforms, input);
  for (const k in own) o.u[inputName(k)] ??= own[k]!;
  o.u.ixm_time!.value = seconds(ctx);
}

/** The real programs of the new code, before the scene gets it: what only they find is said, and the old surface stays. */
function go(ctx: Ctx, s: State): void {
  const n = s.next!, T = ctx.three;
  if (!s.begun) {
    const scene = new T.Scene(), shape = new T.BufferGeometry(); s.begun = true;
    scene.add(new T.DirectionalLight(), ...all(n).map(m => new T.InstancedMesh(shape, m, 1)));
    ctx.renderer.compile(scene, new T.PerspectiveCamera()); for (const o of scene.children) (o as THREE.InstancedMesh).dispose?.();
    return;
  }
  const made = programs(ctx, n);
  if (made.some(p => !p.isReady())) return;
  const gl = ctx.renderer.getContext() as WebGL2RenderingContext, log = made.map(p => refusal(gl, p)).find(x => x !== null);
  s.next = null;
  if (log !== undefined) { s.fault = explain(shown(log!), n.code, 'material'); s.old.push(n); if (s.live === n) s.live = plain(ctx); } else if (s.live !== n) { if (s.before) s.old.push(s.before); s.before = s.live; s.live = n; }
}

export const shaderMaterial: Maker<State> = {
  use: SHADER_MATERIAL, moves: (_, set: typeof _ = _) => /\b(time|sampler2D)\b/.test(bare(String(set.Code ?? ''))),
  make: ctx => ({ none: nothing(ctx), code: null, live: plain(ctx), next: null, begun: false, before: null, fault: null, refused: null, old: [] }),
  update(ctx, s, input) {
    const set = ctx.set ?? input, code = typeof set.Code === 'string' ? set.Code : '';
    if (code !== s.code) start(ctx, s, code);
    for (const o of new Set([s.live, s.next, s.before, s.refused?.one])) if (o) fill(ctx, s, o, input);
    if (s.next) go(ctx, s);
    // A program that is deleted while the browser still asks the driver for it gives errors in the console.
    s.old = s.old.filter(o => { if (programs(ctx, o).some(p => !p.isReady())) return true; free(o); return false; });
    // The very first code is given to the scene already, and the scene asks the driver itself, with its own lamps. To wait for the ones made apart first took twice as long.
    if (s.next && s.next !== s.live) ctx.wait(); else if (s.next || s.old.length) ctx.goOn();
    if (s.fault) ctx.problem(s.fault.text, s.fault.line);
  },
  gives: s => s.live.surface,
  free: s => { for (const o of new Set([s.live, s.next, s.before, s.refused?.one, ...s.old])) free(o ?? null); },
};
