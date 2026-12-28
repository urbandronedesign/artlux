// The drawing: what the shaders of the native engine do (comp.rs, projector.rs, pieces.rs), in WebGL2, for the same picture. The places in the engine's code are named at each part; the soft edge is the one text
// that ArtLux Show has of it. It knows textures and numbers, no document (main.ts).
// Pictures lie with their first row at v = 0, as `texImage2D` puts them. A projector's picture is drawn y up, as Show draws it, and the canvas shows it upright.
import { coverage, sizeOn } from '../mask.ts';
import { cornerQs, SOFT_EDGE_GLSL, tessellateBezier, toClip } from '../show.js';
import type { Lay, Machine, Mask, Piece, Spot } from '../wire.ts';

export interface Tex { t: WebGLTexture; w: number; h: number; /** How many sizes of it there may be: 1 or up to 5. */ levels: number; /** The smaller ones are made. */ small: boolean }
export interface Layer { tex: Tex; alpha: number; blend: string; place: Place | null }
/** [a, b, c, d, e, f]: x' = ax + cy + e, y' = bx + dy + f, in pixels of the canvas from its middle, y down. */
export type Place = readonly [number, number, number, number, number, number];
export interface BakedMap { map: WebGLTexture; alpha: WebGLTexture | null; covers: boolean; w: number; h: number }

const TESS = 24, SAMPLES = 4, LEVELS = 5, MOST_TAPS = 16;
/** What stands still beside layers that may move, and is more than twice the canvas, is read as a moving one is: else its look would change when it starts (comp.rs `AT_REST`). */
export const AT_REST: Place = [1, 0, 0, 1, 0, 0];
export const tooLarge = (t: Tex, w: number, h: number) => t.w > 2 * w || t.h > 2 * h;
export function placeOf(v: unknown): Place | null {
  if (!Array.isArray(v) || v.length !== 6 || !v.every(x => typeof x === 'number' && Number.isFinite(x))) return null;
  return v.every((x, i) => x === AT_REST[i]) ? null : v as unknown as Place;
}
/** comp.rs `placed`. Null: nothing of it is seen. */
export function placed([a, b, c, d, e, f]: Place, alpha: number, w: number, h: number, tex: { w: number; h: number; levels: number }) {
  const det = a * d - b * c;
  if (alpha <= 0 || !Number.isFinite(det) || Math.abs(det) < 1e-9) return null;
  if (Math.abs(e) - (Math.abs(a) * w + Math.abs(c) * h) / 2 > w / 2 + 1 || Math.abs(f) - (Math.abs(b) * w + Math.abs(d) * h) / 2 > h / 2 + 1) return null;
  const inv = [d / det, -b / det, -c / det, a / det] as const, foot = [Math.hypot(inv[0], inv[1]), Math.hypot(inv[2], inv[3])] as const;
  const taps = foot.map(l => Math.min(MOST_TAPS, Math.max(1, Math.ceil(l - 1e-3)))) as [number, number], spread = foot.map(l => Math.max(0, 1 - 1 / l)) as [number, number], edge = [1 / Math.hypot(inv[0], inv[2]), 1 / Math.hypot(inv[1], inv[3])] as const;
  const gap = Math.max(foot[0] / taps[0] * tex.w / w, foot[1] / taps[1] * tex.h / h), level = Math.min(Math.max(0, tex.levels - 1), Math.max(0, Math.ceil(Math.log2(Math.max(1, gap - 1e-3))) - 1));
  return { inv, move: [e, f] as const, taps, spread, edge, level };
}

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n';
/** One triangle over everything. */
const FULL = `${HEAD}void main() { gl_Position = vec4(vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0, 0.0, 1.0); }`;
const FULL_AT = `${HEAD}out vec2 at; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); at = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
/** Held in 8 bits before it is blended, as Chromium's own drawImage does and the engine after it. */
const LAY = `${HEAD}uniform sampler2D src; uniform vec2 size; uniform float alpha; out vec4 o;
void main() { o = roundEven(textureLod(src, gl_FragCoord.xy / size, 0.0) * alpha * 255.0) / 255.0; }`;
const PLACED = `${HEAD}uniform sampler2D src; uniform vec2 size, move, taps, spread, edge; uniform vec4 inv; uniform float alpha, level; out vec4 o;
vec2 local(vec2 q) { return vec2(inv.x * q.x + inv.z * q.y, inv.y * q.x + inv.w * q.y); }
void main() {
  vec2 q = gl_FragCoord.xy - 0.5 * size - move, l = local(q);
  vec2 near = clamp((l + 0.5 * size) * edge + 0.5, 0.0, 1.0), far = clamp((0.5 * size - l) * edge + 0.5, 0.0, 1.0), c = max(near + far - 1.0, 0.0);
  float cover = c.x * c.y;
  if (cover <= 0.0) discard;
  ivec2 n = ivec2(taps); vec4 sum = vec4(0.0);
  for (int j = 0; j < n.y; j++) for (int i = 0; i < n.x; i++) {
    vec2 at = (vec2(float(i), float(j)) / max(taps - 1.0, vec2(1.0)) - 0.5 * step(vec2(1.5), taps)) * spread;
    sum += textureLod(src, local(q + at) / size + 0.5, level);
  }
  o = roundEven(sum / (taps.x * taps.y) * cover * alpha * 255.0) / 255.0;
}`;
/** Each size from the one above, one bilinear look at its middle (projector.rs `mip_down`). */
const SMALLER = `${HEAD}uniform sampler2D src; uniform vec2 size; uniform float level; out vec4 o; void main() { o = textureLod(src, gl_FragCoord.xy / size, level); }`;
const COPY = `${HEAD}uniform sampler2D src; uniform float down; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); o = vec4(texelFetch(src, ivec2(p.x, p.y - int(down)), 0).rgb, 1.0); }`;
const BENT = `${HEAD}layout(location=0) in vec2 pos; layout(location=1) in vec3 q; out vec3 uvq; void main() { uvq = q; gl_Position = vec4(pos, 0.0, 1.0); }`;
const END = 'vec3 finish(vec3 c) { return pow(max(c * light, vec3(0.0)), vec3(1.0 / gamma)); }\n';
const WARP = `${HEAD}uniform sampler2D tex, mask; uniform vec4 soft; uniform vec3 gain, lift; uniform float blend, gamma, light; in vec3 uvq; out vec4 o;
${SOFT_EDGE_GLSL}${END}void main() { vec2 uv = uvq.xy / uvq.z; vec3 c = texture(tex, uv).rgb; float a = blendSignal(softEdgeShare(uv, soft), blend) * textureLod(mask, uv, 0.0).r; o = vec4(finish(c * a * gain + lift * (1.0 - a)), 1.0); }`;
/** pieces.rs: light and how opaque all is, and beside it how much of a pixel lies in any shape. */
const PIECE = `${HEAD}uniform sampler2D tex, mask; uniform vec4 soft, crop; uniform float blend, opacity; in vec3 uvq; layout(location=0) out vec4 c; layout(location=1) out vec4 g;
${SOFT_EDGE_GLSL}void main() { vec2 uv = uvq.xy / uvq.z; vec3 p = texture(tex, crop.xy + uv * crop.zw).rgb; float a = blendSignal(softEdgeShare(uv, soft), blend) * textureLod(mask, uv, 0.0).r * opacity; c = vec4(p * a, a); g = vec4(1.0); }`;
const LAST = `${HEAD}uniform sampler2D seen, shape; uniform vec3 gain, lift; uniform float gamma, light; out vec4 o;
${END}void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(seen, p, 0); o = vec4(finish(c.rgb * gain + lift * max(0.0, texelFetch(shape, p, 0).r - c.a)), 1.0); }`;
/** projector.rs `BAKED_WGSL`: for each pixel the file says which point of the picture it shows. */
const BAKED = `${HEAD}uniform sampler2D tex, map, rig, mask; uniform vec4 soft; uniform vec3 gain, lift; uniform float blend, gamma, light; uniform bool covers, rigged; in vec2 at; out vec4 o;
${SOFT_EDGE_GLSL}${END}float hit(float x, float y) { return textureLod(map, at + vec2(x, y) / vec2(textureSize(map, 0)), 0.0).a; }
void main() {
  vec4 m = textureLod(map, at, 0.0);
  float cov = covers ? clamp(m.b, 0.0, 1.0) : (4.0 * m.a + 2.0 * (hit(1.0, 0.0) + hit(-1.0, 0.0) + hit(0.0, 1.0) + hit(0.0, -1.0)) + hit(1.0, 1.0) + hit(-1.0, 1.0) + hit(1.0, -1.0) + hit(-1.0, -1.0)) / 16.0;
  vec2 p = vec2(m.r, 1.0 - m.g); vec3 c = texture(tex, p).rgb; float r = texture(rig, vec2(at.x, 1.0 - at.y)).r;
  if (cov <= 0.0) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float a = blendSignal(softEdgeShare(at, soft) * (rigged ? r : 1.0), blend) * textureLod(mask, p, 0.0).r;
  o = vec4(finish(c * a * gain + lift * (1.0 - a)) * cov, 1.0);
}`;
/** compose.rs `HAP_WGSL`: the blocks of the card, or brightness and two colours, to a picture whose colour carries its transparency. */
const HAP = `${HEAD}uniform sampler2D src; uniform int how; out vec4 o;
void main() {
  vec4 c = texelFetch(src, ivec2(gl_FragCoord.xy), 0);
  if (how == 1) { float s = c.b * 255.0 / 8.0 + 1.0, co = (c.r - 128.0 / 255.0) / s, cg = (c.g - 128.0 / 255.0) / s; c = vec4(clamp(vec3(c.a + co - cg, c.a + cg, c.a - co - cg), 0.0, 1.0), 1.0); }
  else if (how == 2) c.a = 1.0;
  c = floor(c * 255.0 + 0.5) / 255.0; o = vec4(floor(c.rgb * c.a * 255.0 + 0.5) / 255.0, c.a);
}`;

type Uniform = number | readonly number[];
class Program {
  private readonly gl: WebGL2RenderingContext; private readonly at = new Map<string, WebGLUniformLocation | null>(); readonly p: WebGLProgram;
  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.gl = gl; const p = this.p = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`shader: ${gl.getShaderInfoLog(s)}`);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`program: ${gl.getProgramInfoLog(p)}`);
  }
  use(u: Record<string, Uniform>, units: readonly string[] = []): void {
    const { gl } = this; gl.useProgram(this.p);
    const at = (k: string) => { let l = this.at.get(k); if (l === undefined) this.at.set(k, l = gl.getUniformLocation(this.p, k)); return l; };
    units.forEach((k, i) => gl.uniform1i(at(k), i));
    for (const [k, v] of Object.entries(u)) if (typeof v === 'number') (INTS.has(k) ? gl.uniform1i(at(k), v) : gl.uniform1f(at(k), v)); else if (v.length === 2) gl.uniform2fv(at(k), v); else if (v.length === 3) gl.uniform3fv(at(k), v); else gl.uniform4fv(at(k), v);
  }
}
const INTS = new Set(['how', 'covers', 'rigged']);

/** The mesh of a picture on the projector: place, and the place in the picture with its q (projector.rs `geometry`). */
export function mesh(l: Lay): Float32Array<ArrayBuffer> {
  const out: number[] = [], put = (p: Spot, u: number, v: number, q: number) => { const c = toClip(p); out.push(c[0], c[1], u * q, v * q, q); };
  if (l.bezier) {
    const n = TESS, pts = tessellateBezier({ points: l.bezier }, n).points, at = (i: number, j: number) => pts[j * (n + 1) + i]!, corner = (i: number, j: number) => put(at(i, j), i / n, j / n, 1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) corner(i + x, j + y);
  } else {
    const { tl, tr, br, bl } = l.pin, [qa, qb, qc, qd] = cornerQs(l.pin);
    put(tl, 0, 0, qa); put(tr, 1, 0, qb); put(br, 1, 1, qc); put(tl, 0, 0, qa); put(br, 1, 1, qc); put(bl, 0, 1, qd);
  }
  return new Float32Array(out);
}
/** Nothing that the plain way cannot draw. */
export const plain = (p: Piece) => !p.mask && p.opacity === 1 && p.crop.every((v, i) => v === [0, 0, 1, 1][i]);

/** (u, v, spare) for each point, none where the projector shows nothing → u, v, how much it shows, whether it does. A point beside the edge gets the mean of its neighbours, or the corner of the picture would shine there (projector.rs `pack_baked`). */
export function packBaked(w: number, h: number, uv: Float32Array): { map: Float32Array<ArrayBuffer>; covers: boolean } {
  const map = new Float32Array(w * h * 4); let covers = false;
  for (let i = 0; i < w * h; i++) {
    const u = uv[i * 3]!, v = uv[i * 3 + 1]!, c = uv[i * 3 + 2]!;
    if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
    map[i * 4] = u; map[i * 4 + 1] = v; map[i * 4 + 2] = Number.isFinite(c) ? c : 1; map[i * 4 + 3] = 1;
    covers ||= map[i * 4 + 2]! > 0 && map[i * 4 + 2]! < 0.999;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (map[i + 3]) continue;
    let su = 0, sv = 0, n = 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { const j = (yy * w + xx) * 4; if (map[j + 3]) { su += map[j]!; sv += map[j + 1]!; n++; } }
    if (n) { map[i] = su / n; map[i + 1] = sv / n; }
  }
  return { map, covers };
}

interface Smooth { w: number; h: number; many: WebGLFramebuffer; bufs: WebGLRenderbuffer[]; one: WebGLFramebuffer; tex: WebGLTexture[] }

export class Painter {
  readonly gl: WebGL2RenderingContext;
  private readonly programs = new Map<string, Program>();
  private readonly near: WebGLSampler; private readonly flat: WebGLSampler; private readonly moved: WebGLSampler; private readonly content: WebGLSampler;
  private readonly white: WebGLTexture; private readonly fbo: WebGLFramebuffer; private readonly vbo: WebGLBuffer; private readonly bent: WebGLVertexArrayObject; private readonly empty: WebGLVertexArrayObject;
  private readonly smooth = new Map<string, Smooth>();
  private readonly masks = new Map<string, { is: string; tex: WebGLTexture }>();

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    // Without it a card may not draw into 16 bits, nor read the points of a calibration file.
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This graphics card cannot draw with 16 bits for each colour.');
    const turned = gl.getExtension('EXT_texture_filter_anisotropic'), sampler = (min: number, mag: number, more?: (s: WebGLSampler) => void) => { const s = gl.createSampler()!; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.samplerParameteri(s, k, v); more?.(s); return s; };
    this.near = sampler(gl.NEAREST, gl.NEAREST); this.flat = sampler(gl.LINEAR, gl.LINEAR); this.moved = sampler(gl.LINEAR_MIPMAP_NEAREST, gl.LINEAR);
    this.content = sampler(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, s => { gl.samplerParameterf(s, gl.TEXTURE_MAX_LOD, LEVELS - 1); if (turned) gl.samplerParameterf(s, turned.TEXTURE_MAX_ANISOTROPY_EXT, 8); });
    // Rounding is ours: Chromium would add a pattern to 8 bits.
    gl.disable(gl.DITHER); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.PACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.fbo = gl.createFramebuffer()!; this.vbo = gl.createBuffer()!; this.empty = gl.createVertexArray()!; this.bent = gl.createVertexArray()!;
    gl.bindVertexArray(this.bent); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    this.white = this.bytes(1, 1, new Uint8Array([255]));
    // Now, not in the middle of a piece: a card takes some ms for each.
    for (const k of Object.keys(TEXTS)) this.program(k as keyof typeof TEXTS);
  }
  private program(k: keyof typeof TEXTS): Program { let p = this.programs.get(k); if (!p) this.programs.set(k, p = new Program(this.gl, TEXTS[k][0], TEXTS[k][1])); return p; }
  private bind(unit: number, t: WebGLTexture, s: WebGLSampler): void { const { gl } = this; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.bindSampler(unit, s); }
  /** For work on a texture itself: unit 7 is never drawn from. */
  hold(t: WebGLTexture): void { const { gl } = this; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); }
  /** One byte for each point. */
  private bytes(w: number, h: number, px: Uint8Array<ArrayBuffer>): WebGLTexture { const { gl } = this, t = gl.createTexture()!; this.hold(t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, px); return t; }

  texture(w: number, h: number, levels = Math.min(LEVELS, Math.floor(Math.log2(Math.max(w, h))) + 1)): Tex { const { gl } = this, t = gl.createTexture()!; this.hold(t); gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h); return { t, w, h, levels, small: false }; }
  drop(t: Tex | null | undefined): void { if (t) this.gl.deleteTexture(t.t); }
  /** A new picture into it. */
  put(tex: Tex, from: ImageBitmap | HTMLVideoElement | Uint8Array): void {
    const { gl } = this; this.hold(tex.t); tex.small = false;
    if (from instanceof Uint8Array) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tex.w, tex.h, gl.RGBA, gl.UNSIGNED_BYTE, from); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, from);
  }
  /** A place of one picture as a picture of its own. */
  cut(from: Tex, x: number, y: number, to: Tex): void { const { gl } = this; this.into(from.t); this.hold(to.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, x, y, to.w, to.h); to.small = false; }
  private into(t: WebGLTexture, level = 0): void { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, level); }
  private all(): void { const { gl } = this; gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  /** The smaller sizes of it, for whoever needs them. */
  shrink(t: Tex): void {
    if (t.small || t.levels < 2) return;
    const { gl } = this; t.small = true; gl.disable(gl.BLEND); this.bind(0, t.t, this.moved);
    for (let l = 1; l < t.levels; l++) {
      const w = Math.max(1, t.w >> l), h = Math.max(1, t.h >> l);
      // Read one size, write the next: both of one texture, so the card must know that they are never the same.
      gl.activeTexture(gl.TEXTURE0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, l - 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, l - 1);
      this.into(t.t, l); gl.viewport(0, 0, w, h); this.program('smaller').use({ size: [w, h], level: 0 }, ['src']); this.all();
    }
    gl.activeTexture(gl.TEXTURE0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 1000);
  }

  /** A HAP image: blocks of the card (`format` of its extension), or colours when `format` is 0. */
  hap(to: Tex, blocks: Uint8Array, format: number, how: 0 | 1 | 2): void {
    const { gl } = this, t = gl.createTexture()!, w = (to.w + 3) & ~3, h = (to.h + 3) & ~3; this.hold(t);
    if (format) gl.compressedTexImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, blocks); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, to.w, to.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, blocks);
    gl.disable(gl.BLEND); this.bind(0, t, this.near); this.into(to.t); gl.viewport(0, 0, to.w, to.h); this.program('hap').use({ how }, ['src']); this.all(); gl.deleteTexture(t); to.small = false;
  }

  /** The layers of a screen, the bottom first, each over the whole of it or at its place (comp.rs). See-through where nothing is. */
  compose(to: Tex, layers: readonly Layer[]): void {
    const { gl } = this, { w, h } = to;
    // First: the smaller sizes are drawn too.
    const all = layers.flatMap(l => { const p = l.place && placed(l.place, l.alpha, w, h, l.tex); if (l.place ? !p : l.alpha <= 0) return []; if (p && p.level > 0) this.shrink(l.tex); return [{ l, p }]; });
    this.into(to.t); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    for (const { l, p } of all) {
      if (l.blend === 'add') gl.blendFunc(gl.ONE, gl.ONE); else if (l.blend === 'screen') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const size = [w, h];
      if (p) { this.bind(0, l.tex.t, this.moved); if (!l.tex.small) this.alone(l.tex, true); this.program('placed').use({ size, alpha: l.alpha, level: p.level, inv: p.inv, move: p.move, taps: p.taps, spread: p.spread, edge: p.edge }, ['src']); this.all(); if (!l.tex.small) this.alone(l.tex, false); }
      else { this.bind(0, l.tex.t, this.flat); this.program('lay').use({ size, alpha: l.alpha }, ['src']); this.all(); }
    }
    gl.disable(gl.BLEND); to.small = false;
  }
  /** Its smaller sizes are old, and must not be looked at. */
  private alone(t: Tex, on: boolean): void { const { gl } = this; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, on ? 0 : 1000); }

  /** Edges are drawn with four points for each pixel, then made one. */
  private edges(w: number, h: number, kinds: readonly number[]): Smooth {
    // One for each size: with one for all, two projectors of different sizes would throw it away and make it new at every picture.
    const { gl } = this, key = `${w} ${h} ${kinds.length}`, had = this.smooth.get(key);
    if (had) return had;
    const s: Smooth = { w, h, many: gl.createFramebuffer()!, one: gl.createFramebuffer()!, bufs: [], tex: [] };
    kinds.forEach((kind, i) => {
      const b = gl.createRenderbuffer()!, t = gl.createTexture()!; s.bufs.push(b); s.tex.push(t);
      gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, kind, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.many); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, b);
      this.hold(t); gl.texStorage2D(gl.TEXTURE_2D, 1, kind, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.one); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    for (const f of [s.many, s.one]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('This graphics card cannot draw smooth edges.'); }
    this.smooth.set(key, s); return s;
  }
  private resolve(s: Smooth): void {
    const { gl } = this, on = (i: number) => s.bufs.map((_, k) => (k === i ? gl.COLOR_ATTACHMENT0 + k : gl.NONE));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.many); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.one);
    s.bufs.forEach((_, i) => { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.drawBuffers(on(i)); gl.blitFramebuffer(0, 0, s.w, s.h, 0, 0, s.w, s.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); });
  }
  private shape(l: Lay): number { const { gl } = this, m = mesh(l); gl.bindVertexArray(this.bent); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, m, gl.STREAM_DRAW); return m.length / 5; }
  /** `key`: whose mask, so that it is made again only when it changes. */
  private masked(key: string, m: Mask | null, size: () => [number, number]): WebGLTexture {
    if (!m) return this.white;
    const [w, h] = size(), is = `${w} ${h} ${JSON.stringify(m)}`, had = this.masks.get(key);
    if (had?.is === is) return had.tex;
    if (had) this.gl.deleteTexture(had.tex);
    const tex = this.bytes(w, h, coverage(m, w, h)); this.masks.set(key, { is, tex }); return tex;
  }
  /** Masks of windows and objects that are gone. */
  forget(keep: (key: string) => boolean): void { for (const [k, m] of this.masks) if (!keep(k)) { this.gl.deleteTexture(m.tex); this.masks.delete(k); } }

  /** One picture on the projector `id`, bent, with its edges and the machine's colours (projector.rs `draw_masked`). In `last` afterwards. */
  warp(id: string, tex: Tex, l: Lay, m: Machine, mask: Mask | null, w: number, h: number): void {
    const { gl } = this; this.shrink(tex); const s = this.edges(w, h, [gl.RGBA8]), over = this.masked(`${id}/`, mask, () => sizeOn(l.pin, l.bezier, w, h)), n = this.shape(l);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.many); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    this.bind(0, tex.t, this.content); this.bind(1, over, this.flat);
    this.program('warp').use({ soft: l.soft, gain: m.gain, lift: m.lift, blend: l.blendGamma, gamma: m.gamma, light: 1 }, ['tex', 'mask']); gl.drawArrays(gl.TRIANGLES, 0, n);
    this.resolve(s); this.last = { t: s.tex[0]!, w, h };
  }
  /** Several objects, the hindmost first, or one that the plain way cannot draw (pieces.rs `Stack`). */
  stack(id: string, all: readonly { p: Piece; tex: Tex }[], m: Machine, w: number, h: number): void {
    const { gl } = this; for (const { tex } of all) this.shrink(tex);
    const s = this.edges(w, h, [gl.RGBA16F, gl.R8]), masks = all.map(({ p }) => this.masked(`${id}/${p.id}`, p.mask, () => sizeOn(p.pin, p.bezier, w, h)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.many); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    all.forEach(({ p, tex }, i) => { const n = this.shape(p); this.bind(0, tex.t, this.content); this.bind(1, masks[i]!, this.flat); this.program('piece').use({ soft: p.soft, crop: p.crop, blend: p.blendGamma, opacity: p.opacity }, ['tex', 'mask']); gl.drawArrays(gl.TRIANGLES, 0, n); });
    gl.disable(gl.BLEND); this.resolve(s);
    const out = this.single(w, h); this.into(out.t); gl.viewport(0, 0, w, h); this.bind(0, s.tex[0]!, this.near); this.bind(1, s.tex[1]!, this.near);
    this.program('last').use({ gain: m.gain, lift: m.lift, gamma: m.gamma, light: 1 }, ['seen', 'shape']); this.all(); this.last = out;
  }
  /** Through a calibration file (projector.rs `draw_baked_masked`). Without smoothed edges: the file has its own. */
  baked(id: string, tex: Tex, b: BakedMap, l: Lay, m: Machine, mask: Mask | null, w: number, h: number): void {
    const { gl } = this; this.shrink(tex);
    const over = this.masked(`${id}/`, mask, () => sizeOn({ tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, null, w, h)), out = this.single(w, h);
    this.into(out.t); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
    this.bind(0, tex.t, this.content); this.bind(1, b.map, this.near); this.bind(2, b.alpha ?? this.white, this.flat); this.bind(3, over, this.flat);
    this.program('baked').use({ soft: l.soft, gain: m.gain, lift: m.lift, blend: l.blendGamma, gamma: m.gamma, light: 1, covers: b.covers ? 1 : 0, rigged: b.alpha ? 1 : 0 }, ['tex', 'map', 'rig', 'mask']); this.all(); this.last = out;
  }
  bakedMap(w: number, h: number, uv: Float32Array, alpha: { w: number; h: number; px: Uint8Array<ArrayBuffer> } | null): BakedMap {
    const { gl } = this, { map, covers } = packBaked(w, h, uv), t = gl.createTexture()!; this.hold(t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, map);
    return { map: t, covers, w, h, alpha: alpha ? this.bytes(alpha.w, alpha.h, alpha.px) : null };
  }
  dropBaked(b: BakedMap): void { this.gl.deleteTexture(b.map); if (b.alpha) this.gl.deleteTexture(b.alpha); }

  private readonly ones = new Map<string, Tex>();
  private single(w: number, h: number): Tex { const key = `${w} ${h}`; let t = this.ones.get(key); if (!t) this.ones.set(key, t = this.texture(w, h, 1)); return t; }
  /** The windows that there are now: what was made for another size goes. */
  sizes(all: readonly { w: number; h: number }[]): void {
    const { gl } = this, used = (x: { w: number; h: number }) => all.some(a => a.w === x.w && a.h === x.h);
    for (const [k, s] of this.smooth) if (!used(s)) { this.smooth.delete(k); gl.deleteFramebuffer(s.many); gl.deleteFramebuffer(s.one); for (const b of s.bufs) gl.deleteRenderbuffer(b); for (const t of s.tex) gl.deleteTexture(t); }
    for (const [k, t] of this.ones) if (!used(t)) { this.ones.delete(k); this.drop(t); }
  }
  private last: { t: WebGLTexture; w: number; h: number } | null = null;
  /** What was drawn last onto the canvas, at its top left; nothing: black. */
  show(canvas: { height: number }, w: number, h: number): void {
    const { gl } = this, down = canvas.height - h; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 1); gl.viewport(0, down, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.last) { this.bind(0, this.last.t, this.near); this.program('copy').use({ down }, ['src']); this.all(); }
  }
  dark(): void { this.last = null; }
  /** For whoever knows no transparency: on black. Its colours are already less where it is see-through. */
  solid(t: Tex): void { const { gl } = this; this.into(t.t); gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); }
  /** For the tests: what was drawn last, the first row on top. */
  read(w: number, h: number): Uint8Array {
    const { gl } = this, px = new Uint8Array(w * h * 4), out = new Uint8Array(px.length); if (!this.last) { for (let i = 3; i < out.length; i += 4) out[i] = 255; return out; }
    this.into(this.last.t); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let y = 0; y < h; y++) out.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    return out;
  }
  /** Rows of a composite, on their way to the processor. */
  ask(t: Tex, y: number, rows: number): WebGLBuffer { const { gl } = this, b = gl.createBuffer()!; this.into(t.t); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, t.w * rows * 4, gl.STREAM_READ); gl.readPixels(0, y, t.w, rows, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return b; }
  take(b: WebGLBuffer, bytes: number): Uint8Array { const { gl } = this, px = new Uint8Array(bytes); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b); return px; }
}
const TEXTS = { lay: [FULL, LAY], placed: [FULL, PLACED], smaller: [FULL, SMALLER], copy: [FULL, COPY], warp: [BENT, WARP], piece: [BENT, PIECE], last: [FULL, LAST], baked: [FULL_AT, BAKED], hap: [FULL, HAP] } as const;
