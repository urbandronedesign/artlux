// *TrackingPicture*: a dot for each one the sensor sees, with a tail, an arrow for the way and a number. The look is that of the content
// *Tracking* of ArtLux Show. The graph tells who is there (`#people`, only when somebody moved); the tails are kept here, by time and not by
// images, so they are as long at 30 a second as at 60. Drawn with three lots of triangles of its own: nothing is painted on a canvas and
// sent in each image, only the signs of the numbers, once.
import * as THREE from 'three';
import { ARROW_FULL, MOST_TAIL, personColour, TRACKING_PICTURE, type Colour, type TrackedDot, type Value } from '@artlux/ix-contracts';
import type { Ctx, Maker, Texture } from '../api.ts';
import { colours, number, slice } from './flat.ts';

/** Ms in which the dot of somebody who left fades. */
const FADE = 300;
/** The tail is half as wide at the dot as this part of the radius. */
const WIDE = 0.6;
/** Units of the way over which the direction of a tail is taken. */
const STRETCH = 12;
/** How high a number is, in units. */
const DIGITS = 40;

export interface Spot { t: number; x: number; y: number }
export interface Walker { id: number; x: number; y: number; direction: number; speed: number; trail: Spot[]; /** When it was last told of, or looked at while there. */ seen: number; left: number | null }

/** Takes who is there into the tails, at the moment `now` (ms). True: something still changes by itself, so look again in the next image. */
export function walk(all: Map<number, Walker>, told: readonly TrackedDot[], now: number, seconds: number): boolean {
  const win = seconds * 1000, apart = Math.max(24, win / (MOST_TAIL - 2)), there = new Set<number>();
  for (const [id, x, y, direction, speed] of told) {
    there.add(id);
    let w = all.get(id);
    if (!w || w.left !== null) { all.set(id, w = { id, x, y, direction, speed, trail: [{ t: now, x, y }], seen: now, left: null }); continue; }
    // Nothing was asked for a while, since all stood: they were at the old place until a moment ago.
    if (now - w.seen > 100) w.trail.push({ t: now - 16, x: w.x, y: w.y });
    w.x = x; w.y = y; w.direction = direction; w.speed = speed; w.seen = now;
    if (now - w.trail.at(-1)!.t >= apart - 0.5) w.trail.push({ t: now, x, y });
  }
  let moving = false;
  for (const [id, w] of all) {
    if (w.left === null && !there.has(id)) { w.left = now; w.trail.push({ t: now, x: w.x, y: w.y }); }
    // One spot older than the tail stays: the end of the tail lies between it and the next.
    while (w.trail.length > 1 && w.trail[1]!.t <= now - win) w.trail.shift();
    while (w.trail.length > MOST_TAIL) w.trail.shift();
    if (w.left !== null) { if (now - w.left >= Math.max(FADE, win)) all.delete(id); else moving = true; }
    else moving ||= win > 0 && w.trail.some(s => s.x !== w.x || s.y !== w.y);
  }
  return moving;
}

/** The tail at `now`, from its end to the dot. */
export function tail(w: Walker, now: number, seconds: number): Spot[] {
  const win = seconds * 1000, from = now - win, end = w.left ?? now, head = { t: end, x: w.x, y: w.y };
  if (!(win > 0) || end <= from) return [];
  let i = 0; while (i + 1 < w.trail.length && w.trail[i + 1]!.t <= from) i++;
  const out: Spot[] = [], first = w.trail[i]!, next = w.trail[i + 1] ?? head;
  if (first.t >= from) out.push(first);
  else { const k = next.t > first.t ? Math.min(1, (from - first.t) / (next.t - first.t)) : 1; out.push({ t: from, x: first.x + (next.x - first.x) * k, y: first.y + (next.y - first.y) * k }); }
  for (i++; i < w.trail.length; i++) { const s = w.trail[i]!; if (s.t > from && s.t < end) out.push(s); }
  if (end > out.at(-1)!.t) out.push(head);
  return out;
}

/** x, y, place across, half width, red, green, blue, alpha. */
export const RIBBON = 8;
/** The corners of one tail, while it is being written. It has at most one spot more than a tail keeps at each end. */
const edge = new Float64Array((MOST_TAIL + 2) * 2 * 8);
/** Writes the triangles of one tail into `d` from `at`, and gives where it ends. `px`: one pixel, in units. */
export function ribbon(d: Float32Array, at: number, spots: Spot[], now: number, seconds: number, radius: number, c: Colour, px: number): number {
  const n = spots.length;
  if (n < 2) return at;
  // How far from the end of the tail: 0 there, 1 now. A tail younger than its time (somebody who just came) ends in a point too.
  const from = Math.max(now - seconds * 1000, spots[0]!.t), span = now - from || 1;
  // Across each spot, taken over a stretch of the way: between places that lie very close, the small shaking of a sensor would turn the
  // ribbon back and forth into itself. Where somebody stood, the last way there was; before the first way there was, that one.
  const side = (i: number): boolean => {
    let lo = i, hi = i, l = 0, dx = 0, dy = 0;
    while (l < STRETCH && (lo > 0 || hi < n - 1)) { if (lo > 0) lo--; if (hi < n - 1) hi++; dx = spots[hi]!.x - spots[lo]!.x; dy = spots[hi]!.y - spots[lo]!.y; l = Math.sqrt(dx * dx + dy * dy); }
    if (l < STRETCH && (found || l <= 1e-6)) return false;
    ax = -dy / l; ay = dx / l; return true;
  };
  let ax = 0, ay = 1, found = false;
  for (let i = 0; i < n && !found; i++) found = side(i);
  // The two corners of each spot, worked out once: each stands in up to three triangles.
  for (let i = 0; i < n; i++) {
    side(i);
    const s = spots[i]!, f = Math.max(0, Math.min(1, (s.t - from) / span)), half = WIDE * radius * f, out = half + px, a = f * f;
    for (let k = 0, o = i * 2 * RIBBON; k < 2; k++, o += RIBBON) {
      const way = k ? -out : out;
      edge[o] = s.x + ax * way; edge[o + 1] = s.y + ay * way; edge[o + 2] = way; edge[o + 3] = half; edge[o + 4] = c.r * a; edge[o + 5] = c.g * a; edge[o + 6] = c.b * a; edge[o + 7] = a;
    }
  }
  const put = (from_: number): void => { for (let k = 0; k < RIBBON; k++) d[at + k] = edge[from_ + k]!; at += RIBBON; };
  for (let i = 0; i < n - 1; i++) {
    if (spots[i]!.x === spots[i + 1]!.x && spots[i]!.y === spots[i + 1]!.y) continue;
    const l = i * 2 * RIBBON, r = l + RIBBON, nl = r + RIBBON, nr = nl + RIBBON;
    put(l); put(r); put(nr); put(l); put(nr); put(nl);
  }
  return at;
}

// ── On the card ── `page`: half of the picture, in units. 0, 0 is the middle, y down.
const HEAD = 'precision highp float; uniform vec2 page; uniform float opacity;';
const PLACE = 'vec4 place(vec2 q) { return vec4(q.x / page.x, -q.y / page.y, 0.0, 1.0); }';
const TAILS = [`${HEAD} in vec2 position; in vec2 side; in vec4 ink; out vec2 v; out vec4 c; ${PLACE} void main() { v = side; c = ink; gl_Position = place(position); }`,
  `${HEAD} uniform float px; in vec2 v; in vec4 c; out vec4 colour; void main() { colour = c * clamp((v.y - abs(v.x)) / px + 0.5, 0.0, 1.0) * opacity; }`];
const DOTS = [`${HEAD} uniform float radius; in vec2 position; in vec4 a, b; out vec2 p; flat out vec4 A, B; ${PLACE} void main() { p = position; A = a; B = b; gl_Position = place(a.xy + position * radius); }`,
  `${HEAD} in vec2 p; flat in vec4 A, B; out vec4 colour;
float edge(vec2 q, vec2 a, vec2 b) { vec2 e = b - a; return dot(q - a, normalize(vec2(-e.y, e.x))); }
void main() {
  float disc = 1.0 - smoothstep(0.9, 1.0, length(p));
  // The arrow looks along +x of q; B.w: 0 is up, clockwise, and y is down.
  vec2 h = vec2(sin(B.w), -cos(B.w)), q = vec2(dot(p, h), dot(p, vec2(-h.y, h.x)));
  vec2 ta = vec2(0.62, 0.0), tb = vec2(-0.32, 0.42), tc = vec2(-0.32, -0.42);
  float arrow = smoothstep(-0.05, 0.05, min(edge(q, ta, tb), min(edge(q, tb, tc), edge(q, tc, ta))));
  float much = disc * A.z * opacity; colour = vec4(mix(B.rgb, vec3(1.0), arrow * A.w) * much, much);
}`];
const SIGNS = [`${HEAD} in vec2 position; in vec4 a, b; out vec2 uv; out float alpha; ${PLACE} void main() { uv = vec2(mix(b.x, b.y, position.x * 0.5 + 0.5), 0.5 - position.y * 0.5); alpha = b.z; gl_Position = place(a.xy + position * a.zw); }`,
  `${HEAD} uniform sampler2D map; in vec2 uv; in float alpha; out vec4 colour; void main() { colour = texture(map, uv) * alpha * opacity; }`];
const BEHIND = [`${HEAD} uniform float wide; in vec2 position; out vec2 uv; void main() { uv = position * 0.5 + 0.5; gl_Position = vec4(position.x * wide, position.y, 0.0, 1.0); }`,
  `${HEAD} uniform sampler2D map; in vec2 uv; out vec4 colour; void main() { colour = texture(map, uv) * opacity; }`];

const material = ([vertexShader, fragmentShader]: string[], uniforms: Record<string, THREE.IUniform>): THREE.RawShaderMaterial =>
  new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertexShader!, fragmentShader: fragmentShader!, uniforms, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide });
const SQUARE = [-1, -1, 1, -1, 1, 1, -1, 1];
/** Triangles whose numbers are written again for each image. `each`: numbers of one corner of a tail, or of one copy of a square. */
class Lot {
  data = new Float32Array(0); geometry!: THREE.BufferGeometry; private buffer!: THREE.InterleavedBuffer; private most = 0;
  readonly mesh: THREE.Mesh; private readonly each: number; private readonly parts: [string, number][]; private readonly copies: boolean;
  constructor(each: number, parts: [string, number][], m: THREE.Material, order: number, copies: boolean) {
    this.each = each; this.parts = parts; this.copies = copies;
    this.mesh = new THREE.Mesh(undefined, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.room(64);
  }
  room(n: number): void {
    if (n <= this.most) return;
    this.most = Math.ceil(n * 1.5); this.data = new Float32Array(this.each * this.most); this.geometry?.dispose();
    const g = this.copies ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    this.buffer = this.copies ? new THREE.InstancedInterleavedBuffer(this.data, this.each, 1) : new THREE.InterleavedBuffer(this.data, this.each); this.buffer.setUsage(THREE.DynamicDrawUsage);
    if (this.copies) { g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SQUARE), 2)); g.setIndex([0, 2, 1, 0, 3, 2]); }
    let at = 0; for (const [name, size] of this.parts) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, size, at)); at += size; }
    g.boundingSphere = new THREE.Sphere(); this.geometry = this.mesh.geometry = g;
  }
  /** `n`: corners of the tails, or copies. */
  send(n: number): void {
    this.mesh.visible = n > 0;
    if (this.copies) (this.geometry as THREE.InstancedBufferGeometry).instanceCount = n; else this.geometry.setDrawRange(0, n);
    this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * this.each); this.buffer.needsUpdate = true;
  }
}

/** The signs of the numbers, painted once for each height in pixels. */
const SET = '#0123456789';
class Signs {
  texture: THREE.CanvasTexture | null = null; px = 0; wide: number[] = []; cell = 1; high = 1;
  private readonly canvas = new OffscreenCanvas(1, 1);
  paint(px: number): THREE.CanvasTexture {
    if (this.texture && px === this.px) return this.texture;
    const c = this.canvas, g = c.getContext('2d')!, font = `600 ${px}px system-ui, "Segoe UI", sans-serif`; g.font = font; this.wide = [...SET].map(s => g.measureText(s).width);
    this.px = px; this.cell = Math.ceil(Math.max(...this.wide)) + 4; this.high = Math.ceil(px * 1.4); c.width = this.cell * SET.length; c.height = this.high;
    g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; [...SET].forEach((s, i) => g.fillText(s, this.cell * (i + 0.5), px * 1.05));
    this.texture?.dispose(); const t = this.texture = new THREE.CanvasTexture(c as unknown as HTMLCanvasElement);
    t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.flipY = true; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t;
  }
}

export class Picture {
  readonly walkers = new Map<number, Walker>(); at = -Infinity;
  private readonly scene = new THREE.Scene(); private readonly eye = new THREE.Camera(); private readonly page = { value: new THREE.Vector2() }; private readonly opacity = { value: 1 };
  private readonly px = { value: 1 }; private readonly radius = { value: 40 }; private readonly signs = new Signs();
  private readonly materials: THREE.RawShaderMaterial[];
  private readonly tails: Lot; private readonly dots: Lot; private readonly numbers: Lot; private readonly behind: THREE.Mesh;
  constructor() {
    const own = { page: this.page, opacity: this.opacity };
    this.materials = [material(BEHIND, { ...own, wide: { value: 1 }, map: { value: null } }), material(TAILS, { ...own, px: this.px }), material(DOTS, { ...own, radius: this.radius }), material(SIGNS, { ...own, map: { value: null } })];
    const flat = new THREE.BufferGeometry(); flat.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SQUARE), 2)); flat.setIndex([0, 1, 2, 0, 2, 3]); flat.boundingSphere = new THREE.Sphere();
    this.behind = new THREE.Mesh(flat, this.materials[0]); this.behind.frustumCulled = false;
    this.tails = new Lot(RIBBON, [['position', 2], ['side', 2], ['ink', 4]], this.materials[1]!, 1, false);
    this.dots = new Lot(8, [['a', 4], ['b', 4]], this.materials[2]!, 2, true);
    this.numbers = new Lot(8, [['a', 4], ['b', 4]], this.materials[3]!, 3, true);
    this.scene.add(this.behind, this.tails.mesh, this.dots.mesh, this.numbers.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  draw(r: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget, i: Record<string, Value>, set: Record<string, Value>, now: number, behind: Texture | null): void {
    const w = into.width, h = into.height, px = 1000 / h, radius = number(i.Radius, 40, 0), seconds = number(i.Seconds, 1.2, 0, 60), one = set.Colours === 'One for all', given = colours(i.Colour, { r: 1, g: 1, b: 1 });
    this.page.value.set(500 * w / h, 500); this.opacity.value = number(i.Opacity, 1, 0, 1); this.px.value = px; this.radius.value = radius;
    this.behind.visible = !!behind;
    const under = this.materials[0]!.uniforms; under.map!.value = behind?.texture ?? null; if (behind) under.wide!.value = behind.width / behind.height * h / w;
    const all = [...this.walkers.values()].sort((a, b) => a.id - b.id), tails = all.map(x => tail(x, now, seconds)), ink = all.map(x => one ? slice(given, x.id - 1) ?? { r: 1, g: 1, b: 1 } : personColour(x.id));
    this.tails.room(tails.reduce((s, t) => s + Math.max(0, t.length - 1) * 6, 0));
    let k = 0; if (radius > 0) all.forEach((_, n) => { k = ribbon(this.tails.data, k, tails[n]!, now, seconds, radius, ink[n]!, px); }); this.tails.send(k / RIBBON);
    const fade = (x: Walker): number => x.left === null ? 1 : Math.max(0, 1 - (now - x.left) / FADE);
    this.dots.room(all.length); let d = 0;
    all.forEach((x, n) => { const a = fade(x); if (a <= 0 || !(radius > 0)) return; const c = ink[n]!; this.dots.data.set([x.x, x.y, a, set.Arrow === false ? 0 : Math.min(1, Math.max(0, x.speed / ARROW_FULL)), c.r, c.g, c.b, x.direction * Math.PI / 180], d++ * 8); });
    this.dots.send(d);
    let g = 0;
    if (set.Numbers === true) {
      const map = this.signs.paint(Math.max(8, Math.round(DIGITS / px))), s = this.signs, hw = s.cell / 2 * px, hh = s.high / 2 * px; this.materials[3]!.uniforms.map!.value = map;
      this.numbers.room(all.length * 7);
      for (const x of all) {
        const a = fade(x); if (a <= 0) continue;
        const at = [...`#${x.id}`].map(c => SET.indexOf(c)).filter(c => c >= 0); let left = x.x - at.reduce((sum, c) => sum + s.wide[c]!, 0) * px / 2;
        // Its line of writing lies a little above the dot.
        const y = x.y - radius - 6 - (s.px * 1.05 - s.high / 2) * px;
        for (const c of at) { this.numbers.data.set([left + s.wide[c]! * px / 2, y, hw, hh, c / SET.length, (c + 1) / SET.length, a, 0], g++ * 8); left += s.wide[c]! * px; }
      }
    }
    this.numbers.send(g);
    const was = r.getRenderTarget(), auto = r.autoClear; r.setRenderTarget(into); r.setClearColor(0, 0); r.clear(); r.autoClear = false;
    try { r.render(this.scene, this.eye); } finally { r.setRenderTarget(was); r.autoClear = auto; under.map!.value = null; }
  }
  dispose(): void { for (const m of this.materials) m.dispose(); for (const x of [this.behind, this.tails, this.dots, this.numbers]) x.geometry.dispose(); this.signs.texture?.dispose(); }
}

export const tracking: Maker<Picture> = {
  use: TRACKING_PICTURE, make: () => new Picture(), gives: () => null,
  update(ctx: Ctx, s, i) {
    const now = ctx.now.t, told = (Array.isArray(i['#people']) ? i['#people'] : []) as unknown as TrackedDot[];
    if (now < s.at) s.walkers.clear();
    s.at = now; ctx.copies(told.length);
    // The page is told only when somebody moves: while a tail shrinks or a dot fades, it looks by itself.
    if (walk(s.walkers, told, now, number(i.Seconds, 1.2, 0, 60))) ctx.goOn();
  },
  draw(ctx, s, i, into) { s.draw(ctx.renderer, into, i, ctx.set, ctx.now.t, ctx.picture(i.Behind)); },
  free: s => s.dispose(),
};
