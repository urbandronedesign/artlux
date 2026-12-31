// The author's own shader. A new code goes a way of its own: read, compiled beside the images, tried on a small picture, and only then shown. Until then, and with a fault, the old one is drawn.
import type * as THREE from 'three';
import { SHADER } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';
import type { Ctx, Maker } from '../api.ts';
import { bare, BIAS, build, explain, TEXTURES } from './code.ts';
import type { Built, Fault, Uniform } from './code.ts';
import { colour, empty, HEAD, material, nothing, num, point, program, read, run } from './pass.ts';
import type { Input, Uniforms } from './pass.ts';

/** ms for one picture: a new code above it is never drawn, the screens would stand still. What gets heavy later, by a pin, is stopped by the core. */
export const TOO_MUCH = 250;
/** Seconds go round after 8.7 hours, where every sine of a hundredth fits: a larger number is too coarse for smooth movement. */
export const ROUND = 10_000 * Math.PI;
export const seconds = (ctx: Ctx): number => Math.max(0, ctx.now.t - ctx.since) / 1000 % ROUND;

export function giveOwn(ctx: Ctx, none: THREE.Texture, u: Uniforms, list: Uniform[], input: Input): void {
  for (const { id, pin, type, size, count } of list) {
    const v = input[pin] as Value | undefined;
    if (size) { fill(ctx, u, id, pin, type, size, count, v); continue; }
    if (type === 'sampler2D') { (u[id] ??= { value: null }).value = read(ctx, v)?.texture ?? none; continue; }
    if (v === undefined && u[id]) continue; // a pin that the new code no longer has: the old picture keeps its last value
    const x = type === 'vec3' ? colour(v, null) : type === 'vec2' ? point(v, null) : type === 'bool' ? !!(Array.isArray(v) ? v[0] : v) : type === 'int' ? Math.round(num(v, { value: 0 })) : num(v, { value: 0 });
    (u[id] ??= { value: x }).value = x;
  }
}

/** Behind the last of a list a point is so far away that nothing of it is seen, also by a loop that does not ask how many there are. */
const FAR = 1e7;
/** A list into its places: the same memory in each image, so that walking people make none. Nothing is left of the image before: an empty list, and no wire, give 0. */
function fill(ctx: Ctx, u: Uniforms, id: string, pin: string, type: Uniform['type'], size: number, count: boolean | undefined, v: Value | undefined): void {
  const cell = type === 'vec3' ? 3 : type === 'vec2' ? 2 : 1, data = (u[id] ??= { value: new Float32Array(size * cell) }).value as Float32Array;
  // One wire that gives one thing arrives as it is.
  const list = Array.isArray(v) ? v as Value[] : null, many = list ? list.length : v === null || v === undefined ? 0 : 1, n = Math.min(many, size);
  data.fill(type === 'vec2' ? FAR : 0, n * cell);
  for (let i = 0; i < n; i++) {
    const x = (list ? list[i] : v) as { x?: number; y?: number; r?: number; g?: number; b?: number } | number | boolean | null;
    if (cell === 1) data[i] = Number(x) || 0;
    else if (cell === 2) { const p = x as { x: number; y: number } | null; data[i * 2] = Number.isFinite(p?.x) ? p!.x : FAR; data[i * 2 + 1] = Number.isFinite(p?.y) ? p!.y : FAR; }
    else { const c = x as { r: number; g: number; b: number } | null; data[i * 3] = c?.r || 0; data[i * 3 + 1] = c?.g || 0; data[i * 3 + 2] = c?.b || 0; }
  }
  if (count) (u[`${id}Count`] ??= { value: n }).value = n;
  if (many > size) ctx.problem(`${pin} got ${many}: the shader takes the first ${size}`);
}

// ── What a drawing costs, asked from the card itself; the answer comes some images later ──
const GPU = 0x88BF, READY = 0x8867, RESULT = 0x8866, NOW = 0x8865, BROKEN = 0x8FBB;
/** Null: it cannot be measured now (no such clock, or the core measures this image as a whole). */
function timed(gl: WebGL2RenderingContext, draw: () => void): WebGLQuery | null {
  const q = gl.getExtension('EXT_disjoint_timer_query_webgl2') && !gl.getQuery(GPU, NOW) ? gl.createQuery() : null;
  if (q) gl.beginQuery(GPU, q);
  try { draw(); } finally { if (q) gl.endQuery(GPU); }
  return q;
}
/** ms, or null while the card is still busy, or NaN when it could not say. */
function answer(gl: WebGL2RenderingContext, q: WebGLQuery): number | null {
  if (!gl.getQueryParameter(q, READY)) return null;
  const ms = gl.getParameter(BROKEN) ? NaN : (gl.getQueryParameter(q, RESULT) as number) / 1e6;
  gl.deleteQuery(q);
  return ms;
}

interface Own { m: THREE.RawShaderMaterial; built: Built; }
interface Next extends Own { linked: boolean; code: string; /** ms for a million pixels. */ cost: number; q: WebGLQuery | null; tries: number; /** Answers above the limit, one after the other, at this size. */ slow: number; waits: number; w: number; h: number }
interface State { none: THREE.Texture; code: string | null; live: Own | null; next: Next | null; fault: Fault | null; /** Set aside while the driver still made them. */ old: THREE.RawShaderMaterial[] }
const context = (ctx: Ctx) => ctx.renderer.getContext() as WebGL2RenderingContext;

const wrap = (b: Built): string => `${HEAD}${TEXTURES}${BIAS}uniform float time; vec4 fragColour = vec4(0.0, 0.0, 0.0, 1.0);\n${b.body}${b.end}`;
/** three.js makes one program of two equal texts, and it has the name of the first: so the name comes from the text. */
const nameOf = (text: string): string => { let a = 5381, b = 52711; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) + c | 0; } return `own ${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };
/** Compiles only the author's part, at once: a few ms, and the driver says the line. */
export function compile(gl: WebGL2RenderingContext, fragment: string): string | null {
  const s = gl.createShader(gl.FRAGMENT_SHADER);
  if (!s) return null; // the card is lost: nothing can be said about the code
  try { gl.shaderSource(s, `#version 300 es\n${fragment}`); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) || gl.isContextLost() ? null : gl.getShaderInfoLog(s) || ' '; } finally { gl.deleteShader(s); }
}

/** A program that is deleted while the browser still asks the driver if it is made gives errors in the console: it goes when it is made. */
const clear = (ctx: Ctx, s: State): void => { if (s.old.length) s.old = s.old.filter(m => { if (!program(ctx, m)) return true; m.dispose(); return false; }); };
function drop(ctx: Ctx, s: State): void { const n = s.next; if (!n) return; if (n.q) context(ctx).deleteQuery(n.q); if (n.linked) n.m.dispose(); else s.old.push(n.m); s.next = null; }
function start(ctx: Ctx, s: State, code: string): void {
  s.code = code; s.fault = null; drop(ctx, s);
  const built = build(code);
  if (built.fault) { s.fault = built.fault; return; }
  if (!built.body) { s.live?.m.dispose(); s.live = null; return; }
  const fragment = wrap(built), log = compile(context(ctx), fragment);
  if (log) { s.fault = explain(log, code); return; }
  s.next = { m: material(ctx, fragment, { time: { value: 0 } }, nameOf(fragment)), built, cost: 0, linked: false, code, q: null, tries: 0, slow: 0, waits: 0, w: 0, h: 0 };
}

const tooMuch = (ms: number) => `Too heavy: about ${ms > 2000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 10) * 10} ms`} for each picture. It is not drawn. Fewer rounds in the loops, or a smaller picture`;
const values = (ctx: Ctx, s: State, o: Own, input: Input) => { const u = o.m.uniforms as Uniforms; u.time!.value = seconds(ctx); giveOwn(ctx, s.none, u, o.built.uniforms, input); };
/** One step on the way of a new code. */
function go(ctx: Ctx, s: State, input: Input, w: number, h: number): void {
  const n = s.next!, gl = context(ctx), million = w * h / 1e6;
  const live = () => { s.live?.m.dispose(); s.live = n; s.next = null; };
  if (!n.linked) {
    const p = program(ctx, n.m);
    if (!p) return;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) { s.fault = explain(gl.getProgramInfoLog(p) ?? '', n.code); drop(ctx, s); return; }
    n.linked = true; const k = Math.min(1, Math.sqrt(9216 / (w * h))); n.w = Math.max(8, Math.round(w * k)); n.h = Math.max(8, Math.round(h * k));
  }
  if (n.q) {
    const ms = answer(gl, n.q);
    if (ms === null) { if (++n.waits > 600) { gl.deleteQuery(n.q); n.q = null; live(); } return; }
    n.q = null; n.cost = ms / (n.w * n.h / 1e6);
    // The first drawing of a program counts its loading too, and a very short one says little: only what is long enough to be sure is refused, and only when it is so again and again: on a busy PC one answer can be ten times too long.
    if (!(n.cost * million > TOO_MUCH)) { if (n.tries > 1 || Number.isNaN(ms)) return live(); }
    else if (n.tries > 1 && (ms > 4 || n.w >= w)) { if (++n.slow >= (ms > TOO_MUCH ? 2 : 4)) { s.fault = { line: 1, text: tooMuch(n.cost * million) }; drop(ctx, s); return; } }
    else if (n.tries > 1) { n.slow = 0; n.w = Math.min(w, n.w * 2); n.h = Math.min(h, n.h * 2); }
  }
  // The whole picture with few pixels: every part of it is tried.
  n.waits = 0; values(ctx, s, n, input);
  n.q = timed(gl, () => run(ctx, n.m, ctx.step(n.w, n.h), [w, h]));
  if (n.q) n.tries++; else if (++n.tries > 40) live();
}

export const shader: Maker<State> = {
  use: SHADER,
  moves: (_, set: Input = _) => /\b(time|iTime|iDate|iFrame)\b/.test(bare(String(set.Code ?? ''))),
  make: ctx => ({ none: nothing(ctx), code: null, live: null, next: null, fault: null, old: [] }),
  update(ctx, s, input) { const set = ctx.set ?? input, code = typeof set.Code === 'string' ? set.Code : ''; if (code !== s.code) start(ctx, s, code); },
  gives: () => null,
  draw(ctx, s, input, into) {
    clear(ctx, s);
    if (s.next) go(ctx, s, input, into.width, into.height);
    if (s.fault) ctx.problem(s.fault.text, s.fault.line);
    const o = s.live;
    // Asked again for the next image, also when nothing moves; the old picture stays by itself.
    if (s.next && !o?.built.moves) return ctx.wait();
    if (!o) return empty(ctx, into);
    values(ctx, s, o, input); run(ctx, o.m, into);
  },
  free(s) { for (const m of s.old) m.dispose(); s.live?.m.dispose(); s.next?.m.dispose(); },
};
