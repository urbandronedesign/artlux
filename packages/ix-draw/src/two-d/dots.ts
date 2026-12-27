// Many simple shapes or pictures in one call: each is a square on the graphics card, and every pixel counts how far it is from the edge.
// The canvas needs 10 to 20 ms for 10,000 of them; this about 1. It has to look the same, for a list that grows by one changes the way it is drawn.
import * as THREE from 'three';
import { slice, stand, times, type Mat } from './flat.ts';
import type { Leaf } from './layer.ts';
import { span } from './paint.ts';

const EACH = 24;
// a: the four numbers of the matrix; b: its place, the kind, the width of the line (-1: filled); c: the numbers of the kind; d: colour and opacity; e: second colour and kind of gradient; f: the line of the gradient.
const VERTEX = `precision highp float; in vec2 position; in vec4 a, b, c, d, e, f; uniform vec2 page; out vec2 p; flat out vec4 A, B, C, D, E, F;
void main() {
  A = a; B = b; C = c; D = d; E = e; F = f; int kind = int(b.z);
  vec2 far = kind == 0 || kind == 5 ? c.xy : kind == 2 ? abs(c.xy) : kind == 6 ? c.xx + 3.5 * c.y : c.xx; far += max(b.w, 0.0) * 0.5;
  float k = abs(a.x * a.w - a.y * a.z); far += vec2(length(a.zw), length(a.xy)) / max(k, 1e-9);
  p = position * far; vec2 q = mat2(a.xy, a.zw) * p + b.xy; gl_Position = vec4(q.x / page.x * 2.0 - 1.0, 1.0 - q.y / page.y * 2.0, 0.0, 1.0);
}`;
const FRAGMENT = `precision highp float; precision highp int; in vec2 p; flat in vec4 A, B, C, D, E, F; uniform sampler2D map; out vec4 colour;
// Pixels for one unit in the direction n.
float grow(vec2 n) { return abs(A.x * A.w - A.y * A.z) / max(length(vec2(A.w * n.x - A.y * n.y, A.x * n.y - A.z * n.x)), 1e-9); }
// How much of a pixel at x lies between -h and h. Right also for what is thinner than a pixel.
float over(float x, float h) { return clamp(min(x + 0.5, h) - max(x - 0.5, -h), 0.0, 1.0); }
float edge(float d, vec2 n) { float k = grow(n); return B.w < 0.0 ? clamp(0.5 - d * k, 0.0, 1.0) : over(d * k, B.w * 0.5 * k); }
float square(vec2 h) { vec2 k = vec2(grow(vec2(1.0, 0.0)), grow(vec2(0.0, 1.0))); return h.x <= 0.0 || h.y <= 0.0 ? 0.0 : over(p.x * k.x, h.x * k.x) * over(p.y * k.y, h.y * k.y); }
vec4 look() {
  vec2 size = vec2(textureSize(map, 0)), half_ = 0.5 / size, uv = p / (2.0 * C.xy) + 0.5, unit = size / (2.0 * C.xy) / (A.x * A.w - A.y * A.z), x = vec2(A.w, -A.y) * unit, y = vec2(-A.z, A.x) * unit;
  // A large picture shown small: enough places are read for each pixel, or it would glitter when it moves.
  int nx = clamp(int(ceil(length(x) * 0.5)), 1, 6), ny = clamp(int(ceil(length(y) * 0.5)), 1, 6); vec4 sum = vec4(0.0);
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { vec2 q = uv + (((float(i) + 0.5) / float(nx) - 0.5) * x + ((float(j) + 0.5) / float(ny) - 0.5) * y) / size; q = clamp(q, half_, 1.0 - half_); sum += textureLod(map, vec2(q.x, 1.0 - q.y), 0.0); }
  return sum / float(nx * ny);
}
float below(float x) { float t = 1.0 / (1.0 + 0.3275911 * abs(x) * 0.70710678), e = 1.0 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-0.5 * x * x); return 0.5 + 0.5 * sign(x) * e; }
// A disc under a blur, at x from its middle, all in widths of the blur: in one direction the sum is known, in the other it is counted.
float haze(float x, float r) { float h = min(r, 3.5), sum = 0.0; for (int i = 0; i < 16; i++) { float y = ((float(i) + 0.5) / 8.0 - 1.0) * h, s = sqrt(max(r * r - y * y, 0.0)); sum += exp(-0.5 * y * y) * (below(x + s) - below(x - s)); } return sum * h * 0.04986779; }
void main() {
  int kind = int(B.z); float much = 0.0, l = length(p); vec2 n = l > 0.0 ? p / l : vec2(1.0, 0.0);
  if (kind == 5) { colour = look() * square(C.xy) * D.a; return; }
  if (kind == 0) {
    if (C.z <= 0.0) much = B.w < 0.0 ? square(C.xy) : square(C.xy + B.w * 0.5) - square(C.xy - B.w * 0.5);
    else { vec2 q = abs(p) - C.xy + C.z; float d; if (q.x > 0.0 && q.y > 0.0) { d = length(q); n = q / d * sign(p); } else if (q.x > q.y) { d = q.x; n = vec2(1.0, 0.0); } else { d = q.y; n = vec2(0.0, 1.0); } much = edge(d - C.z, n); if (B.w < 0.0) much = min(much, square(C.xy)); }
  } else if (kind == 1) {
    if (B.w < 0.0) { float r = max(C.x, 0.5 / grow(n)); much = edge(l - r, n) * min(1.0, C.x * C.x / (r * r)); } else much = edge(l - C.x, n);
  } else if (kind == 6) {
    float k = grow(n), w = length(vec2(C.y, 0.29 / k)); much = haze(l / w, C.x / w);
  } else if (kind == 2) {
    float h = length(C.xy);
    if (C.z > 0.5) { vec2 u = h > 0.0 ? C.xy / h : vec2(1.0, 0.0), v = vec2(-u.y, u.x); much = h > 0.0 ? over(dot(p, u) * grow(u), h * grow(u)) * over(dot(p, v) * grow(v), B.w * 0.5 * grow(v)) : 0.0; }
    else { vec2 d = p - C.xy * (h > 0.0 ? clamp(dot(p, C.xy) / (h * h), -1.0, 1.0) : 0.0); l = length(d); much = edge(l, l > 0.0 ? d / l : vec2(1.0, 0.0)); }
  } else if (kind == 3) {
    float k = grow(n); much = C.y > 0.0 ? over((l - (C.x + C.y) * 0.5) * k, (C.x - C.y) * 0.5 * k) : clamp(0.5 - (l - C.x) * k, 0.0, 1.0);
    if (C.w < 3.14159) { vec2 u = vec2(sin(C.z), -cos(C.z)), v = vec2(-u.y, u.x); float x = dot(p, v), s = x < 0.0 ? -1.0 : 1.0; vec2 e = cos(C.w) * v * s - sin(C.w) * u; much *= C.w > 0.0 ? clamp(0.5 - dot(p, e) * grow(e), 0.0, 1.0) : 0.0; }
  } else {
    float s = 3.14159265 / C.z, t = atan(p.x, -p.y), a = mod(t + s, 2.0 * s) - s, m = t - a; vec2 q = l * vec2(sin(abs(a)), cos(a)) - vec2(0.0, C.x), g = C.y * vec2(sin(s), cos(s)) - vec2(0.0, C.x), w = q - g * clamp(dot(q, g) / dot(g, g), 0.0, 1.0);
    float side = q.x * g.y - q.y * g.x < 0.0 ? 1.0 : -1.0, d = length(w); vec2 v = d > 0.0 ? w / d : vec2(1.0, 0.0); v.x *= a < 0.0 ? -1.0 : 1.0; much = edge(d * side, v.x * vec2(cos(m), sin(m)) + v.y * vec2(sin(m), -cos(m)));
  }
  vec3 c = D.rgb; int way = int(E.w);
  if (way > 0) { vec2 q = p - F.xy; float t = way == 1 ? dot(q, F.zw) / dot(F.zw, F.zw) : way == 2 ? length(q) / F.z : fract((atan(q.y, q.x) - F.z) / 6.28318531); c = mix(c, E.rgb, clamp(t, 0.0, 1.0)); }
  colour = vec4(c, 1.0) * D.a * much;
}`;

const WAY = { Linear: 1, Radial: 2, Around: 3 } as const;
export interface Placed { leaf: Leaf; m: Mat; n: number }
/** One call: its numbers are kept, and sent again only when something in it changed. */
export class Batch {
  private data = new Float32Array(EACH * 64); private buffer = new THREE.InstancedInterleavedBuffer(this.data, EACH, 1);
  geometry = new THREE.InstancedBufferGeometry(); size = 0; private sign: number[] = [];
  constructor() { this.wire(); }
  private wire(): void {
    this.geometry.dispose(); this.geometry = new THREE.InstancedBufferGeometry(); this.buffer = new THREE.InstancedInterleavedBuffer(this.data, EACH, 1); this.buffer.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); this.geometry.setIndex([0, 2, 1, 0, 3, 2]); this.geometry.boundingSphere = new THREE.Sphere(); // Two numbers for a corner: three.js cannot count one.
    ['a', 'b', 'c', 'd', 'e', 'f'].forEach((n, i) => this.geometry.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
  }
  private room(n: number): void { if (n * EACH <= this.data.length) return; this.data = new Float32Array(EACH * Math.ceil(n * 1.5)); this.wire(); }
  private same(sign: number[]): boolean { const s = this.sign; if (s.length === sign.length && s.every((v, i) => v === sign[i])) return true; this.sign = sign; return false; }
  private sent(n: number): void { this.size = n; this.geometry.instanceCount = n; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * EACH); this.buffer.needsUpdate = true; }
  shapes(items: Placed[], view: Mat, sign: number[]): void {
    if (this.same(sign)) return;
    let k = 0; this.room(items.reduce((s, i) => s + i.leaf.count * i.leaf.paints.length, 0)); const d = this.data;
    for (const { leaf, m, n } of items) {
      const v = times(view, m), body = leaf.body!, inks = leaf.paints;
      for (let i = 0; i < leaf.count; i++) {
        const t = times(v, stand(leaf.place, i)), c = n * leaf.count + i;
        for (const ink of inks) {
          const line = ink.kind === 'stroke' || body.line, w = line ? slice(ink.width, c) : -1, o = slice(ink.opacity, c); if (o <= 0 || w === 0) continue;
          const s = body.simple!(i, ink); if (!s) continue;
          const col = slice(ink.colour, c), g = ink.gradient, at = k++ * EACH;
          d[at] = t[0]; d[at + 1] = t[1]; d[at + 2] = t[2]; d[at + 3] = t[3]; d[at + 4] = t[0] * s.x + t[2] * s.y + t[4]; d[at + 5] = t[1] * s.x + t[3] * s.y + t[5]; d[at + 6] = s.kind; d[at + 7] = w;
          d[at + 8] = s.p[0]; d[at + 9] = s.p[1]; d[at + 10] = s.p[2]; d[at + 11] = s.p[3]; d[at + 12] = col.r; d[at + 13] = col.g; d[at + 14] = col.b; d[at + 15] = o; d[at + 19] = 0;
          if (g) { const to = slice(g.to, c), [x, y, u, z] = span(g, body.box(i)); d[at + 16] = to.r; d[at + 17] = to.g; d[at + 18] = to.b; d[at + 19] = WAY[g.how]; d[at + 20] = x - s.x; d[at + 21] = y - s.y; d[at + 22] = u; d[at + 23] = z; }
        }
      }
    }
    this.sent(k);
  }
  pictures(all: { m: Mat; w: number; h: number; opacity: number }[]): void {
    this.room(all.length); this.sign = []; const d = this.data;
    all.forEach((q, i) => { d.fill(0, i * EACH, (i + 1) * EACH); d.set([...q.m, 5, -1, q.w / 2, q.h / 2, 0, 0, 0, 0, 0, q.opacity], i * EACH); }); this.sent(all.length);
  }
  dispose(): void { this.geometry.dispose(); }
}
export class Dots {
  private readonly scene = new THREE.Scene(); private readonly eye = new THREE.Camera(); private readonly mesh: THREE.Mesh;
  private readonly material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { page: { value: new THREE.Vector2() }, map: { value: null } }, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide });
  constructor() { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false; }
  draw(r: THREE.WebGLRenderer, b: Batch, map: THREE.Texture | null, into: THREE.WebGLRenderTarget): void {
    if (!b.size) return; const was = r.getRenderTarget(), auto = r.autoClear, u = this.material.uniforms;
    (u.page!.value as THREE.Vector2).set(into.width, into.height); u.map!.value = map; this.mesh.geometry = b.geometry; r.autoClear = false; r.setRenderTarget(into);
    try { r.render(this.scene, this.eye); } finally { r.setRenderTarget(was); r.autoClear = auto; u.map!.value = null; }
  }
  dispose(): void { this.material.dispose(); }
}
