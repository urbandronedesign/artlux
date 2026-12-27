// The renderer of the 2D sheet. It never reads the graphics card back: what the canvas draws goes up as pictures, cut where a picture of another node lies in between,
// and everything is joined on the card. What did not change is not drawn again: only its picture is laid down.
import * as THREE from 'three';
import { HAND, UNITS_PER_MM, type Colour, type Point, type Value } from '@artlux/ix-contracts';
import type { Ctx, Finger, Maker, Texture } from '../api.ts';
import { pass } from '../core/pass.ts';
import { Batch, Dots, type Placed } from './dots.ts';
import { colours, cut, grown, grows, inverse, joined, meets, SAME, seen, slice, stand, times, type Box, type Mat } from './flat.ts';
import { comes, Flat, layersOf, Leaf, type Found, type Pen, type Sprite, type Visitor } from './layer.ts';
import { pen, reach, stamp, style, type Ink } from './paint.ts';

/** On one sheet; a group with a list of copies multiplies. */
export const MOST = 100_000, SHEETS = 64;

interface Item extends Placed { box: Box }
/** `boxes`: what it covers, for the order; `all`: around them. A thing may go back over a step that it does not touch. */
interface Lies { all: Box | null; boxes: Box[] }
type Step = Lies & ({ is: 'ink'; items: Item[] } | { is: 'dots'; items: Placed[]; many: number } | { is: 'picture'; look: Texture; at: { m: Mat; w: number; h: number; opacity: number }[] }
  | { is: 'group'; steps: Step[]; opacity: number; mix: string } | { is: 'mask'; steps: Step[]; mask: Step[]; invert: boolean });
const NAMED = 64;
const lies = (s: Lies, b: Box): void => { s.all = joined(s.all, b); if (s.boxes.length <= NAMED) s.boxes.push(b); };
const touches = (s: Lies, b: Box): boolean => !!s.all && meets(s.all, b) && (s.boxes.length > NAMED || s.boxes.some(q => meets(q, b)));
const area = (b: Box): number => (b.x1 - b.x0) * (b.y1 - b.y0);
/** One thing on the sheet, from one image to the next. */
const nameOf = (p: Placed): string => `${p.leaf.name} ${p.n}`;

/** All that a shape may touch, in pixels. */
function covers(l: Leaf, m: Mat, n: number): Box | null {
  const b = l.body!, inks = l.paints; let all: Box | null = null, out = 0;
  for (const i of inks) if (i.soft) out = Math.max(out, reach(i.soft));
  for (let i = 0; i < l.count; i++) {
    const t = times(m, stand(l.place, i)); let w = b.spill?.(i) ?? 0;
    for (const k of inks) if (k.kind === 'stroke' || b.line) w = Math.max(w, slice(k.width, n * l.count + i) * (k.flat ? 2 : 0.75) + (b.spill?.(i) ?? 0));
    const s = seen(t, grown(b.box(i), w)); all = joined(all, grown(s, out * grows(t) + 1.5));
  }
  return all;
}
/** Shapes that the card can draw by itself go to it. The rest is painted on canvases as small as what stands on them: what moves together lies on one, so a move paints nothing. */
class Plan implements Visitor {
  whole = false;
  steps: Step[] = []; copies = 0; sheets = 0; over = false; crowded = false;
  private readonly view: Mat; private readonly page: Box; private readonly alone: ReadonlySet<string>;
  constructor(view: Mat, page: Box, alone: ReadonlySet<string> = new Set()) { this.view = view; this.page = page; this.alone = alone; }
  leaf(l: Leaf, m: Mat, n: number): void {
    if ((this.copies += l.count) > MOST) { this.over = true; return; }
    const b = l.body!, dots = !!b.simple && l.paints.every(k => b.simple!(0, k)), whole = dots && l.count > 256 ? this.page : covers(l, times(this.view, m), n), seen = whole && cut(whole, this.page); if (!seen) return;
    if (dots) return this.dot({ leaf: l, m, n }, seen);
    // Whole when it can be: what comes in from the side is there already.
    this.ink({ leaf: l, m, n, box: whole.x1 - whole.x0 <= this.page.x1 && whole.y1 - whole.y0 <= this.page.y1 ? whole : seen });
  }
  private dot(p: Placed, box: Box): void {
    const s = this.steps, many = p.leaf.count; for (let k = s.length - 1; k >= 0; k--) { const t = s[k]!; if (t.is === 'dots' && t.many + many <= 2000) { t.items.push(p); t.many += many; lies(t, box); return; } if (t.is === 'group' || t.is === 'mask' || touches(t, box)) break; }
    s.push({ is: 'dots', items: [p], many, all: box, boxes: [box] });
  }
  private ink(p: Item): void {
    const s = this.steps, full = this.sheets >= SHEETS / 2, own = !full && this.alone.has(nameOf(p));
    for (let k = s.length - 1; k >= 0 && !own; k--) {
      const t = s[k]!, f = t.is === 'ink' ? t.items[0]! : null;
      if (t.is === 'ink' && (full || f!.m === p.m && !this.alone.has(nameOf(f!)) && area(joined(t.all, p.box)) < 1.5 * (area(t.all!) + area(p.box)) + 16e3)) { t.items.push(p); lies(t, p.box); return; }
      if (t.is === 'group' || t.is === 'mask' || touches(t, p.box)) break;
    }
    if (this.sheets >= SHEETS) { this.crowded = true; const t = s.findLast(t => t.is === 'ink'); if (t) { t.items.push(p); lies(t, p.box); } return; }
    this.sheets++; s.push({ is: 'ink', items: [p], all: p.box, boxes: [p.box] });
  }
  picture(l: Sprite, m: Mat): void {
    const look = l.look; if (!look || !(look.width > 0) || !(look.height > 0)) return;
    if ((this.copies += l.count) > MOST) { this.over = true; return; }
    const at: { m: Mat; w: number; h: number; opacity: number }[] = [], own: Lies = { all: null, boxes: [] }, v = times(this.view, m);
    for (let i = 0; i < l.count; i++) { const h = slice(l.height, i), w = h * look.width / look.height, t = times(v, stand(l.place, i)), opacity = slice(l.opacity, i), b = cut(seen(t, { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 }), this.page); if (b && opacity > 0 && inverse(t)) { at.push({ m: t, w, h, opacity }); lies(own, b); } }
    if (!at.length) return;
    const s = this.steps; for (let k = s.length - 1; k >= 0; k--) { const t = s[k]!; if (t.is === 'picture' && t.look.texture === look.texture) { t.at.push(...at); for (const b of own.boxes) lies(t, b); t.all = joined(t.all, own.all!); return; } if (t.is === 'group' || t.is === 'mask' || t.is === 'picture' || touches(t, own.all!)) break; }
    s.push({ is: 'picture', look, at, ...own });
  }
  private inner(f: () => void): Step[] { const was = this.steps, own: Step[] = this.steps = []; f(); this.steps = was; return own; }
  group(opacity: number, mix: string, inner: () => void): void { const steps = this.inner(inner); if (steps.length) this.steps.push({ is: 'group', steps, opacity, mix, ...around(steps) }); }
  mask(inner: () => void, mask: () => void, invert: boolean): void { const steps = this.inner(inner), m = this.inner(mask); if (steps.length && (m.length || invert)) this.steps.push({ is: 'mask', steps, mask: m, invert, ...around(steps) }); }
}
const around = (steps: Step[]): Lies => { let all: Box | null = null; for (const s of steps) if (s.all) all = joined(all, s.all); return { all, boxes: all ? [all] : [] }; };

// ── On the canvas ──
let scratch: Pen | null = null;
let turn: { g: Pen | null; a: number; b: number; c: number; d: number } = { g: null, a: 0, b: 0, c: 0, d: 0 };
function one(g: Pen, l: Leaf, m: Mat, i: number, n: number, ink: Ink): void {
  const b = l.body!, line = ink.kind === 'stroke' || b.line; if (slice(ink.opacity, n) <= 0 || line && slice(ink.width, n) <= 0) return;
  const t = times(m, stand(l.place, i)); if (b.art) { turn.g = null; b.art(g, i, t, slice(ink.opacity, n)); return; }
  if (b.write && !ink.gradient) {
    // The canvas prepares its letters again for each new matrix, which costs 7 times the writing. So the matrix stays while only the place changes.
    const k = t[0] * t[3] - t[1] * t[2]; if (Math.abs(k) < 1e-9) return;
    if (turn.g !== g || turn.a !== t[0] || turn.b !== t[1] || turn.c !== t[2] || turn.d !== t[3]) { g.setTransform(t[0], t[1], t[2], t[3], 0, 0); turn = { g, a: t[0], b: t[1], c: t[2], d: t[3] }; }
    if (line) { pen(g, ink, n); g.strokeStyle = style(g, ink, n, () => b.box(i)); } else g.fillStyle = style(g, ink, n, () => b.box(i));
    b.write(g, i, !line, (t[3] * t[4] - t[2] * t[5]) / k, (t[0] * t[5] - t[1] * t[4]) / k); return;
  }
  turn.g = null; g.setTransform(...t);
  if (line) { pen(g, ink, n); g.strokeStyle = style(g, ink, n, () => b.box(i)); } else g.fillStyle = style(g, ink, n, () => b.box(i));
  if (b.write) { b.write(g, i, !line, 0, 0); return; }
  g.beginPath(); b.trace!(g, i); if (line) g.stroke(); else g.fill();
}
/** `w`, `h`: the part of the canvas in use. */
export function paint(g: Pen, l: Leaf, m: Mat, n: number, w: number, h: number): void {
  const inks = l.paints, at = n * l.count, begin = (): void => { turn.g = null; l.body!.begin?.(); }; begin();
  if (!inks.some(k => k.soft)) { for (let i = 0; i < l.count; i++) for (const ink of inks) one(g, l, m, i, at + i, ink); return; }
  // With a soft paint it goes paint by paint, not copy by copy: one blur for all copies instead of thousands.
  for (const ink of inks) {
    const s = ink.soft; begin(); if (!s) { for (let i = 0; i < l.count; i++) one(g, l, m, i, at + i, ink); continue; }
    scratch ??= new OffscreenCanvas(w, h).getContext('2d')!; const c = scratch.canvas; if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    scratch.resetTransform(); scratch.clearRect(0, 0, c.width, c.height); for (let i = 0; i < l.count; i++) one(scratch, l, m, i, at + i, ink);
    const px = grows(times(m, stand(l.place, 0))), lay = (filter: string, x = 0, y = 0): void => { g.filter = filter || 'none'; g.drawImage(c, 0, 0, w, h, x, y, w, h); }, blur = (v: number): string => v * px > 0.05 ? `blur(${(v * px).toFixed(2)}px)` : '';
    g.resetTransform();
    if (s.shadow > 0) lay(`brightness(0) opacity(0.6) ${blur(Math.hypot(s.shadow, s.blur))}`, s.at.x * px, s.at.y * px);
    if (s.glow > 0) { lay(blur(s.glow)); lay(blur(s.glow)); lay(blur(s.glow / 3)); }
    lay(blur(s.blur)); g.filter = 'none';
  }
}
/** `view` too: a part of the sheet may be asked for in the same size as all of it. */
const sign = (items: Placed[], view: Mat): number[] => { const s: number[] = [...view]; for (const { leaf, m, n } of items) s.push(leaf.name, leaf.latest(), n, m[0], m[1], m[2], m[3], m[4], m[5]); return s; };
/** What it shows, without where it stands; and where each of its things stands, in pixels. A list of copies counts as one thing with its places. */
function content(items: Item[], view: Mat): { sign: number[]; at: Mat[]; round: boolean } {
  const sign: number[] = [], at: Mat[] = []; let round = true;
  for (const { leaf: l, m, n } of items) { const one = !Array.isArray(l.place[0]); let look = one && l.look || l.stamp; for (const i of l.inks) { if (i.stamp > look) look = i.stamp; if (i.soft) round = false; } sign.push(l.name, look, n); const p = times(view, m); at.push(one ? times(p, l.place as Mat) : p); }
  return { sign, at, round };
}
const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const near = (a: Mat, b: Mat): boolean => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]) < 1e-3 * (Math.abs(b[0]) + Math.abs(b[1]) + 1e-6) && Math.abs(a[4] - b[4]) < 0.05 && Math.abs(a[5] - b[5]) < 0.05;
/** A canvas and its picture on the card, as large as what stands on it. */
class Cel {
  private readonly g = new OffscreenCanvas(64, 64).getContext('2d')!; texture = this.fresh(); private sign: number[] = []; private at: Mat[] = []; private last: Mat[] = []; x = 0; y = 0; w = 0; h = 0; used = 0;
  /** From where it was painted to where it stands now. */ to: Mat = SAME;
  private fresh(): THREE.CanvasTexture { const t = new THREE.CanvasTexture(this.g.canvas as unknown as HTMLCanvasElement); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; return t; }
  /** 'laid': it only moved, and is painted sharp for its place when it rests. `alone`: gets the names of those that go another way than the first. */
  draw(items: Item[], view: Mat, width: number, height: number, rest: () => boolean, exact: boolean, alone: (name: string) => void): 'right' | 'laid' | 'painted' {
    const { sign, at, round } = content(items, view), known = same(sign, this.sign) && this.w > 0; this.sign = sign;
    if (known) {
      const back = inverse(this.at[0]!), d = back && times(at[0]!, back), still = at.every((m, i) => same(m, this.last[i]!)), big = d ? grows(d) : 0; this.last = at;
      if (d && big > 0.75 && big < 1.34 && (round || Math.abs(d[1]) + Math.abs(d[2]) < 1e-4)) {
        const off = at.map((m, i) => !near(times(d, this.at[i]!), m));
        if (!off.includes(true)) {
          const x = Math.round(d[4]), y = Math.round(d[5]);
          // By whole pixels nothing is lost.
          if (near(d, [1, 0, 0, 1, x, y]) && Math.abs(d[4] - x) + Math.abs(d[5] - y) < 0.02) { this.to = [1, 0, 0, 1, x, y]; return 'right'; }
          if (!exact && (!still || !rest())) { this.to = d; return 'laid'; }
        } else if (items.length > 1) off.forEach((yes, i) => { if (yes) alone(nameOf(items[i]!)); });
      }
    } else this.last = at;
    this.at = at; this.to = SAME;
    let b: Box = items[0]!.box; for (const i of items) b = joined(b, i.box);
    this.x = Math.floor(b.x0); this.y = Math.floor(b.y0); this.w = Math.min(width, Math.ceil(b.x1) - this.x); this.h = Math.min(height, Math.ceil(b.y1) - this.y);
    const g = this.g, c = g.canvas, step = this.w * this.h > 256e3 ? 128 : 32, fit = (v: number, max: number): number => Math.min(max, Math.ceil(v / step) * step);
    // Grows in steps, and is made smaller only when most of it is empty: a new size costs a new picture on the card.
    if (c.width < this.w || c.height < this.h || c.width * c.height > 4 * (this.w + 128) * (this.h + 128)) { c.width = fit(this.w, width); c.height = fit(this.h, height); this.texture.dispose(); this.texture = this.fresh(); } else { g.resetTransform(); g.clearRect(0, 0, c.width, c.height); }
    const v: Mat = [view[0], 0, 0, view[3], view[4] - this.x, view[5] - this.y];
    for (const { leaf, m, n } of items) paint(g, leaf, times(v, m), n, this.w, this.h);
    this.texture.needsUpdate = true; return 'painted';
  }
  dispose(): void { this.texture.dispose(); this.g.canvas.width = this.g.canvas.height = 1; }
}

// ── On the card ──
const LAY = { vertexShader: 'uniform vec4 at; uniform vec2 page; uniform mat3 to; varying vec2 vPx; void main() { vPx = (position.xy * 0.5 + 0.5) * (at.zw + 2.0) - 1.0; vec2 q = (to * vec3(vPx + at.xy, 1.0)).xy / page; gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0); }', blending: THREE.NormalBlending, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide } as const;
/** Between two pixels by a curve and not by a line (Catmull-Rom): words stay sharp while they move. */
const LAID = `varying vec2 vPx; uniform sampler2D map; uniform vec4 at; uniform bool between;
vec4 px(ivec2 p) { return p.x < 0 || p.y < 0 || p.x >= int(at.z) || p.y >= int(at.w) ? vec4(0.0) : texelFetch(map, p, 0); }
vec4 w(float t) { return vec4(((2.0 - t) * t - 1.0) * t, (3.0 * t - 5.0) * t * t + 2.0, ((4.0 - 3.0 * t) * t + 1.0) * t, (t - 1.0) * t * t) * 0.5; }
vec4 row(ivec2 i, int y, vec4 a) { return px(i + ivec2(-1, y)) * a.x + px(i + ivec2(0, y)) * a.y + px(i + ivec2(1, y)) * a.z + px(i + ivec2(2, y)) * a.w; }
void main() {
  if (!between) { gl_FragColor = px(ivec2(floor(vPx))); return; }
  vec2 q = vPx - 0.5; ivec2 i = ivec2(floor(q)); vec4 a = w(fract(q.x)), b = w(fract(q.y)), c = row(i, -1, a) * b.x + row(i, 0, a) * b.y + row(i, 1, a) * b.z + row(i, 2, a) * b.w;
  c.a = clamp(c.a, 0.0, 1.0); gl_FragColor = vec4(clamp(c.rgb, 0.0, c.a), c.a);
}`;
const MIX = ['Over', 'Add', 'Multiply', 'Screen', 'Difference'];
class Kit {
  private readonly dots = new Dots(); private readonly cels = new Map<string, Cel>(); private readonly batches: Batch[] = []; private batch = 0; private image = 0; private rests = 0; private readonly loose = new Map<string, number>(); private ctx!: Ctx; /** Sheets to draw a group on, free again; the core takes them back after this image. */ private free: THREE.WebGLRenderTarget[] = [];
  /** Canvases that were painted for the last image. */ drawn = 0;
  private readonly filled = pass('uniform vec4 fill; void main() { gl_FragColor = fill; }', { fill: { value: new THREE.Vector4() } });
  private readonly laid = pass(LAID, { map: { value: null }, at: { value: new THREE.Vector4() }, page: { value: new THREE.Vector2() }, to: { value: new THREE.Matrix3() }, between: { value: false } }, LAY);
  private readonly over = pass('varying vec2 vUv; uniform sampler2D map; uniform float opacity; void main() { gl_FragColor = texture2D(map, vUv) * opacity; }', { map: { value: null }, opacity: { value: 1 } }, { blending: THREE.NormalBlending, transparent: true, premultipliedAlpha: true });
  private readonly mixed = pass(`varying vec2 vUv; uniform sampler2D map, under; uniform float opacity; uniform int mode; void main() { vec4 s = texture2D(map, vUv) * opacity, b = texture2D(under, vUv); vec3 c = mode == 1 ? s.rgb + b.rgb : mode == 2 ? s.rgb * b.rgb + s.rgb * (1.0 - b.a) + b.rgb * (1.0 - s.a) : mode == 3 ? s.rgb + b.rgb - s.rgb * b.rgb : s.rgb + b.rgb - 2.0 * min(s.rgb * b.a, b.rgb * s.a);
    float a = mode == 1 ? min(1.0, s.a + b.a) : s.a + b.a - s.a * b.a; gl_FragColor = vec4(min(c, vec3(a)), a); }`, { map: { value: null }, under: { value: null }, opacity: { value: 1 }, mode: { value: 0 } });
  private readonly masked = pass('varying vec2 vUv; uniform sampler2D map, mask; uniform bool invert; void main() { float a = texture2D(mask, vUv).a; gl_FragColor = texture2D(map, vUv) * (invert ? 1.0 - a : a); }', { map: { value: null }, mask: { value: null }, invert: { value: false } }, { blending: THREE.NormalBlending, transparent: true, premultipliedAlpha: true });
  private set(m: THREE.ShaderMaterial, v: Record<string, unknown>): THREE.ShaderMaterial { for (const [k, x] of Object.entries(v)) m.uniforms[k]!.value = x; return m; }
  /** `ground`: what the sheet is before; undefined: what is on it stays. */
  exact = false;
  sheet(ctx: Ctx, steps: Step[], view: Mat, into: THREE.WebGLRenderTarget, ground?: Colour | null): void {
    this.ctx = ctx; this.free = []; this.batch = this.drawn = 0; this.rests = 4; this.image++; if (ground !== undefined) this.fill(ground, into);
    const was = into.scissorTest; try { this.steps(steps, view, into); } finally { into.scissorTest = was; }
    for (const [k, c] of this.cels) if (this.image - c.used > 30) { c.dispose(); this.cels.delete(k); } for (const b of this.batches.splice(this.batch)) b.dispose();
    for (const [k, i] of this.loose) if (this.image - i > 600) this.loose.delete(k);
  }
  /** What went another way than the things beside it: it has a canvas of its own for a while. */ get alone(): ReadonlySet<string> { return new Set(this.loose.keys()); }
  private fill(c: Colour | null, into: THREE.WebGLRenderTarget): void { (this.filled.uniforms.fill!.value as THREE.Vector4).set(c?.r ?? 0, c?.g ?? 0, c?.b ?? 0, c ? 1 : 0); this.ctx.pass(this.filled, into); }
  private steps(steps: Step[], view: Mat, into: THREE.WebGLRenderTarget): void {
    const w = into.width, h = into.height, take = (): THREE.WebGLRenderTarget => this.free.pop() ?? this.ctx.step(w, h);
    for (const s of steps) {
      if (s.is === 'ink') this.ink(s.items, view, into);
      else if (s.is === 'dots') { const b = this.batches[this.batch++] ??= new Batch(), k = sign(s.items, view); k.push(w, h); b.shapes(s.items, view, k); this.dots.draw(this.ctx.renderer, b, null, into); }
      else if (s.is === 'picture') { const b = this.batches[this.batch++] ??= new Batch(); b.pictures(s.at); this.dots.draw(this.ctx.renderer, b, s.look.texture, into); }
      else {
        // Only where something is: a button that fades must not cost a pass over the whole table.
        const b = s.all && cut(s.all, { x0: 0, y0: 0, x1: w, y1: h }); if (!b) continue;
        const only = (t: THREE.WebGLRenderTarget): THREE.WebGLRenderTarget => { const x = Math.floor(b.x0), y = Math.floor(h - b.y1); t.scissor.set(x, y, Math.ceil(b.x1) - x, Math.ceil(h - b.y0) - y); t.scissorTest = true; return t; };
        const part = (l: Step[]): THREE.WebGLRenderTarget => { const t = only(take()); this.fill(null, t); this.steps(l, view, t); return only(t); }, a = part(s.steps), before = { on: into.scissorTest, at: into.scissor.clone() }; only(into);
        // In a group too: beside its own place the sheet of a part still holds what somebody drew there before.
        if (before.on) { const o = before.at, s = into.scissor, l = Math.max(o.x, s.x), d = Math.max(o.y, s.y); s.set(l, d, Math.max(0, Math.min(o.x + o.z, s.x + s.z) - l), Math.max(0, Math.min(o.y + o.w, s.y + s.w) - d)); }
        if (s.is === 'mask') { const m = part(s.mask); this.ctx.pass(this.set(this.masked, { map: a.texture, mask: m.texture, invert: s.invert }), into); this.give(m); }
        else if (s.mix === 'Over') this.ctx.pass(this.set(this.over, { map: a.texture, opacity: s.opacity }), into);
        // These need what is below: a picture cannot be read while one draws into it.
        else { const u = only(take()); this.ctx.copy(into.texture, u); this.ctx.pass(this.set(this.mixed, { map: a.texture, under: u.texture, opacity: s.opacity, mode: Math.max(1, MIX.indexOf(s.mix)) }), into); this.give(u); }
        into.scissorTest = before.on; into.scissor.copy(before.at); this.give(a);
      }
    }
    for (const m of [this.laid, this.over, this.mixed, this.masked]) for (const k of ['map', 'under', 'mask']) if (m.uniforms[k]) m.uniforms[k].value = null;
  }
  private give(t: THREE.WebGLRenderTarget): void { t.scissorTest = false; this.free.push(t); }
  private ink(items: Item[], view: Mat, into: THREE.WebGLRenderTarget): void {
    const name = nameOf(items[0]!), w = into.width, h = into.height, u = this.laid.uniforms; let c = this.cels.get(name); if (!c) this.cels.set(name, c = new Cel());
    const how = c.used === this.image ? 'right' : c.draw(items, view, w, h, () => this.rests-- > 0, this.exact, k => this.loose.set(k, this.image)); c.used = this.image;
    if (how === 'painted') this.drawn++; else if (how === 'laid') this.ctx.goOn();
    const [a, b, d, e, x, y] = c.to; (u.to!.value as THREE.Matrix3).set(a, d, x, b, e, y, 0, 0, 1); (u.at!.value as THREE.Vector4).set(c.x, c.y, c.w, c.h); (u.page!.value as THREE.Vector2).set(w, h); this.ctx.pass(this.set(this.laid, { map: c.texture, between: how === 'laid' }), into);
  }
  /** Its own shaders, drawn once in a corner. */
  warm(ctx: Ctx): void { const t = ctx.step(16, 16); for (const m of [this.filled, this.laid, this.over, this.mixed, this.masked]) ctx.pass(m, t); }
  dispose(): void { this.dots.dispose(); for (const c of this.cels.values()) c.dispose(); this.cels.clear(); for (const b of this.batches.splice(0)) b.dispose(); for (const m of [this.filled, this.laid, this.over, this.mixed, this.masked]) m.dispose(); }
}

const view = (w: number, h: number, scale = h / 1000, x = 0, y = 0): Mat => [scale, 0, 0, scale, w / 2 - x * scale, h / 2 - y * scale];
function planned(ctx: Ctx, kit: Kit, layers: Flat[], v: Mat, w: number, h: number, whole = false): Step[] {
  const plan = new Plan(v, { x0: 0, y0: 0, x1: w, y1: h }, kit.alone); plan.whole = whole; for (const l of layers) l.walk(plan, SAME, 0);
  if (plan.over) ctx.problem(`More than ${MOST} copies on one sheet. The rest is not drawn.`);
  if (plan.crowded) ctx.problem(`Pictures and drawn things lie over each other in more than ${SHEETS} turns. What comes after is drawn too low.`);
  return plan.steps;
}
export interface Sheet { kit: Kit | null; layers: Flat[]; ground: Colour | null; keep: boolean; kept: THREE.WebGLRenderTarget | null; steps: Step[]; fingers: Map<number, Found>; size?: { w: number; h: number }; /** Holds the shaders of all sheets. */ warm?: Kit }
export const renderer: Maker<Sheet> = {
  use: 'artlux/renderer-2d@1', make: () => ({ kit: null, layers: [], ground: null, keep: false, kept: null, steps: [], fingers: new Map() }), gives: s => s,
  update(ctx, s, i: Record<string, Value>) { s.layers = layersOf(ctx, i.Layers); s.keep = i.Clear === false; s.ground = i.Transparent === false ? slice(colours(i.Background, { r: 0, g: 0, b: 0 }), 0) ?? null : null; },
  /** What is switched off is drawn once where nobody sees it: the driver finishes a shader only when something is drawn with it, and that stops the picture. */
  ahead(ctx, s, _i, things, _name, send) {
    const at = s.size, layers = (things ?? []).filter((x): x is Flat => typeof (x as Flat | null)?.walk === 'function'); if (!at || !layers.length) return true;
    if (!send(new Set())) return false;
    const kit = new Kit(), v = view(at.w, at.h); try { if (!s.warm) { s.warm = new Kit(); s.warm.warm(ctx); return false; } kit.sheet(ctx, planned(ctx, kit, layers, v, at.w, at.h, true), v, ctx.step(at.w, at.h), null); } finally { kit.dispose(); }
    return true;
  },
  draw(ctx: Ctx, s, _i, into) {
    const kit = s.kit ??= new Kit(), w = into.width, h = into.height; if (!ctx.view) s.size = { w, h };
    if (!s.keep) { s.kept?.dispose(); s.kept = null; } else if (ctx.view && !ctx.view.part && s.kept) { ctx.copy(s.kept.texture, into); return; } // To look twice is not to draw twice.
    const part = ctx.view?.part; kit.exact = s.keep; // What stays on the sheet is drawn once and right.
    const v = part ? view(w, h, h / 1000 * part.scale, part.x, part.y) : view(w, h), steps = s.steps = planned(ctx, kit, s.layers, v, w, h);
    if (!s.keep) { kit.sheet(ctx, steps, v, into, s.ground); return; }
    const old = s.kept?.width === w && s.kept.height === h ? s.kept : null; if (!old) { s.kept?.dispose(); s.kept = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter }); }
    kit.sheet(ctx, steps, v, s.kept!, old ? undefined : s.ground); ctx.copy(s.kept!.texture, into);
  },
  tap: (ctx, s, _i, at, kind, finger) => touch(s, at, kind, finger, HAND.slack * ctx.hand),
  free(s) { s.warm?.dispose(); s.kit?.dispose(); s.kit = null; s.kept?.dispose(); s.kept = null; for (const [f, t] of s.fingers) t.touch.up(f, false); s.fingers.clear(); },
};
/** A finger on this sheet, in units. True: something that can be touched is there. */
export function touch(s: Sheet, at: Point, kind: Finger, finger: number, slack = HAND.slack * UNITS_PER_MM): boolean {
  const find = (): Found | null => { for (let k = s.layers.length - 1; k >= 0; k--) { const f = s.layers[k]!.find(at.x, at.y, SAME, 0); if (f) return f; } return null; }, was = s.fingers.get(finger);
  if (kind === 'down') { was?.touch.up(finger, false); const f = comes(finger, find); if (!f) { s.fingers.delete(finger); return false; } s.fingers.set(finger, f); f.from = { x: at.x, y: at.y }; f.touch.down(finger, f.which, at); return true; }
  if (!was) return false;
  // Who pulls, taps nothing: the pull may move what is drawn, or a camera.
  if (kind !== 'cancel' && was.from && Math.hypot(at.x - was.from.x, at.y - was.from.y) > slack) was.far = true;
  if (kind === 'move') was.touch.move(finger, at);
  // It counts as a tap when the finger leaves the thing on which it came down.
  else { s.fingers.delete(finger); const f = kind === 'up' && !was.far ? find() : null; was.touch.up(finger, !!f && f.touch === was.touch && f.which === was.which, kind === 'up' ? at : undefined); }
  return true;
}

// ── Shown alone, for the pointer on a wire ──
let looks: Kit | null = null;
export const forget = (): void => { looks?.dispose(); looks = null; };
/** Everything of a layer, as large as it fits. */
export function look(ctx: Ctx, thing: unknown, into: THREE.WebGLRenderTarget): void {
  let all: Box | null = null; const w = into.width, h = into.height, add = (b: Box | null): void => { if (b) all = joined(all, b); }, inner = (f: () => void): void => f();
  const l = thing instanceof Flat ? thing : disc(thing as Ink);
  l.walk({ leaf: (l, m, n) => add(covers(l, m, n)), group: (_o, _m, f) => inner(f), mask: f => inner(f), picture: (p, m) => { if (p.look) for (let i = 0; i < p.count; i++) { const y = slice(p.height, i) / 2, x = y * p.look.width / p.look.height; add(seen(times(m, stand(p.place, i)), { x0: -x, y0: -y, x1: x, y1: y })); } } }, SAME, 0);
  const b = all as Box | null, k = b ? Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0)) * 0.9 : 1, v = b ? view(w, h, k, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2) : view(w, h);
  const kit = looks ??= new Kit(); kit.sheet(ctx, planned(ctx, kit, [l], v, w, h), v, into, null);
}
function disc(ink: Ink): Leaf { const l = new Leaf(), r = 100, line = ink.kind === 'stroke'; l.count = 1; l.stamp = stamp(); l.inks = [ink]; l.body = { box: () => ({ x0: -r, y0: -r, x1: r, y1: r }), inside: () => false, trace(g) { if (line) { g.moveTo(-r, r / 2); g.bezierCurveTo(-r / 3, -r, r / 3, r, r, -r / 2); } else g.arc(0, 0, r, 0, Math.PI * 2); } }; return l; }
