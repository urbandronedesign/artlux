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

/** From this many simple shapes in a row on, the graphics card draws them: below, the canvas is as fast and needs no call of its own. */
export const MANY = 200;
/** On one sheet; a group with a list of copies multiplies. */
export const MOST = 100_000, SHEETS = 48;

interface Item extends Placed { box: Box }
type Step = { is: 'ink'; items: Item[] } | { is: 'dots'; items: Placed[] } | { is: 'picture'; look: Texture; at: { m: Mat; w: number; h: number; opacity: number }[]; boxes: Box[] }
  | { is: 'group'; steps: Step[]; opacity: number; mix: string } | { is: 'mask'; steps: Step[]; mask: Step[]; invert: boolean };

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
class Plan implements Visitor {
  steps: Step[] = []; copies = 0; sheets = 0; over = false; crowded = false;
  private run: Placed[] = []; private inRun = 0; private readonly view: Mat; private readonly page: Box;
  constructor(view: Mat, page: Box) { this.view = view; this.page = page; }
  leaf(l: Leaf, m: Mat, n: number): void {
    if ((this.copies += l.count) > MOST) { this.over = true; return; }
    const b = l.body!, inks = l.paints;
    if (b.simple && inks.every(k => b.simple!(0, k))) { this.run.push({ leaf: l, m, n }); this.inRun += l.count * inks.length; } else { this.flush(); this.ink({ leaf: l, m, n }); }
  }
  flush(): void { const r = this.run; if (!r.length) return; this.run = []; if (this.inRun >= MANY) this.steps.push({ is: 'dots', items: r }); else for (const p of r) this.ink(p); this.inRun = 0; }
  private ink(p: Placed): void {
    const all = covers(p.leaf, times(this.view, p.m), p.n), box = all && cut(all, this.page); if (!box) return;
    const item = { ...p, box }, s = this.steps;
    // A picture that it does not touch may lie before or after it: so 100 cards of a picture and its title need one canvas, not 100.
    for (let k = s.length - 1; k >= 0; k--) { const t = s[k]!; if (t.is === 'ink') { t.items.push(item); return; } if (t.is !== 'picture' || t.boxes.some(b => meets(b, box))) break; }
    if (this.sheets >= SHEETS) { this.crowded = true; const t = s.findLast(t => t.is === 'ink'); if (t) t.items.push(item); return; }
    this.sheets++; s.push({ is: 'ink', items: [item] });
  }
  picture(l: Sprite, m: Mat): void {
    this.flush(); const look = l.look; if (!look || !(look.width > 0) || !(look.height > 0)) return;
    if ((this.copies += l.count) > MOST) { this.over = true; return; }
    const at: { m: Mat; w: number; h: number; opacity: number }[] = [], boxes: Box[] = [], v = times(this.view, m);
    for (let i = 0; i < l.count; i++) { const h = slice(l.height, i), w = h * look.width / look.height, t = times(v, stand(l.place, i)), opacity = slice(l.opacity, i), b = cut(seen(t, { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 }), this.page); if (b && opacity > 0 && inverse(t)) { at.push({ m: t, w, h, opacity }); boxes.push(b); } }
    if (!at.length) return;
    const s = this.steps, last = s.at(-1); let k = s.length; if (last?.is === 'ink' && !last.items.some(q => boxes.some(b => meets(q.box, b)))) k--;
    const before = s[k - 1]; if (before?.is === 'picture' && before.look.texture === look.texture) { before.at.push(...at); before.boxes.push(...boxes); } else s.splice(k, 0, { is: 'picture', look, at, boxes });
  }
  private inner(f: () => void): Step[] { this.flush(); const was = this.steps, own: Step[] = this.steps = []; f(); this.flush(); this.steps = was; return own; }
  group(opacity: number, mix: string, inner: () => void): void { const steps = this.inner(inner); if (steps.length) this.steps.push({ is: 'group', steps, opacity, mix }); }
  mask(inner: () => void, mask: () => void, invert: boolean): void { const steps = this.inner(inner), m = this.inner(mask); if (steps.length && (m.length || invert)) this.steps.push({ is: 'mask', steps, mask: m, invert }); }
}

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
/** A canvas and its picture on the card, as large as what stands on it. */
class Cel {
  private readonly g = new OffscreenCanvas(64, 64).getContext('2d')!; texture = this.fresh(); private sign: number[] = []; x = 0; y = 0; w = 0; h = 0;
  private fresh(): THREE.CanvasTexture { const t = new THREE.CanvasTexture(this.g.canvas as unknown as HTMLCanvasElement); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; return t; }
  /** False: it was right already. */
  draw(items: Item[], view: Mat, width: number, height: number): boolean {
    const s = sign(items, view), o = this.sign; s.push(width, height); if (s.length === o.length && s.every((v, i) => v === o[i])) return false;
    let b: Box = items[0]!.box; for (const i of items) b = joined(b, i.box);
    this.sign = s; this.x = Math.floor(b.x0); this.y = Math.floor(b.y0); this.w = Math.min(width, Math.ceil(b.x1)) - this.x; this.h = Math.min(height, Math.ceil(b.y1)) - this.y;
    const g = this.g, c = g.canvas, fit = (v: number, max: number): number => Math.min(max, Math.ceil(v / 128) * 128);
    // Grows in steps, and is made smaller only when most of it is empty: a new size costs a new picture on the card.
    if (c.width < this.w || c.height < this.h || c.width * c.height > 4 * (this.w + 128) * (this.h + 128)) { c.width = fit(this.w, width); c.height = fit(this.h, height); this.texture.dispose(); this.texture = this.fresh(); } else { g.resetTransform(); g.clearRect(0, 0, c.width, c.height); }
    const v: Mat = [view[0], 0, 0, view[3], view[4] - this.x, view[5] - this.y];
    for (const { leaf, m, n } of items) paint(g, leaf, times(v, m), n, this.w, this.h);
    this.texture.needsUpdate = true; return true;
  }
  dispose(): void { this.texture.dispose(); this.g.canvas.width = this.g.canvas.height = 1; }
}

// ── On the card ──
const LAY = { vertexShader: 'uniform vec4 at; uniform vec2 page; varying vec2 vPx; void main() { vPx = (position.xy * 0.5 + 0.5) * at.zw; vec2 q = (vPx + at.xy) / page; gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0); }', blending: THREE.NormalBlending, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide } as const;
const MIX = ['Over', 'Add', 'Multiply', 'Screen', 'Difference'];
class Kit {
  private readonly dots = new Dots(); private readonly cels: Cel[] = []; private readonly batches: Batch[] = []; private cel = 0; private batch = 0; private ctx!: Ctx; /** Sheets to draw a group on, free again; the core takes them back after this image. */ private free: THREE.WebGLRenderTarget[] = [];
  /** Canvases that were painted for the last image. */ drawn = 0;
  private readonly filled = pass('uniform vec4 fill; void main() { gl_FragColor = fill; }', { fill: { value: new THREE.Vector4() } });
  private readonly laid = pass('varying vec2 vPx; uniform sampler2D map; void main() { gl_FragColor = texelFetch(map, ivec2(vPx), 0); }', { map: { value: null }, at: { value: new THREE.Vector4() }, page: { value: new THREE.Vector2() } }, LAY);
  private readonly over = pass('varying vec2 vUv; uniform sampler2D map; uniform float opacity; void main() { gl_FragColor = texture2D(map, vUv) * opacity; }', { map: { value: null }, opacity: { value: 1 } }, { blending: THREE.NormalBlending, transparent: true, premultipliedAlpha: true });
  private readonly mixed = pass(`varying vec2 vUv; uniform sampler2D map, under; uniform float opacity; uniform int mode; void main() { vec4 s = texture2D(map, vUv) * opacity, b = texture2D(under, vUv); vec3 c = mode == 1 ? s.rgb + b.rgb : mode == 2 ? s.rgb * b.rgb + s.rgb * (1.0 - b.a) + b.rgb * (1.0 - s.a) : mode == 3 ? s.rgb + b.rgb - s.rgb * b.rgb : s.rgb + b.rgb - 2.0 * min(s.rgb * b.a, b.rgb * s.a);
    float a = mode == 1 ? min(1.0, s.a + b.a) : s.a + b.a - s.a * b.a; gl_FragColor = vec4(min(c, vec3(a)), a); }`, { map: { value: null }, under: { value: null }, opacity: { value: 1 }, mode: { value: 0 } });
  private readonly masked = pass('varying vec2 vUv; uniform sampler2D map, mask; uniform bool invert; void main() { float a = texture2D(mask, vUv).a; gl_FragColor = texture2D(map, vUv) * (invert ? 1.0 - a : a); }', { map: { value: null }, mask: { value: null }, invert: { value: false } }, { blending: THREE.NormalBlending, transparent: true, premultipliedAlpha: true });
  private set(m: THREE.ShaderMaterial, v: Record<string, unknown>): THREE.ShaderMaterial { for (const [k, x] of Object.entries(v)) m.uniforms[k]!.value = x; return m; }
  /** `ground`: what the sheet is before; undefined: what is on it stays. */
  sheet(ctx: Ctx, steps: Step[], view: Mat, into: THREE.WebGLRenderTarget, ground?: Colour | null): void {
    this.ctx = ctx; this.free = []; this.cel = this.batch = this.drawn = 0; if (ground !== undefined) this.fill(ground, into); this.steps(steps, view, into);
    for (const c of this.cels.splice(this.cel)) c.dispose(); for (const b of this.batches.splice(this.batch)) b.dispose();
  }
  private fill(c: Colour | null, into: THREE.WebGLRenderTarget): void { (this.filled.uniforms.fill!.value as THREE.Vector4).set(c?.r ?? 0, c?.g ?? 0, c?.b ?? 0, c ? 1 : 0); this.ctx.pass(this.filled, into); }
  private steps(steps: Step[], view: Mat, into: THREE.WebGLRenderTarget): void {
    const w = into.width, h = into.height, take = (): THREE.WebGLRenderTarget => this.free.pop() ?? this.ctx.step(w, h);
    for (const s of steps) {
      if (s.is === 'ink') { const c = this.cels[this.cel++] ??= new Cel(); if (c.draw(s.items, view, w, h)) this.drawn++; this.set(this.laid, { map: c.texture }); this.laid.uniforms.at!.value.set(c.x, c.y, c.w, c.h); this.laid.uniforms.page!.value.set(w, h); this.ctx.pass(this.laid, into); }
      else if (s.is === 'dots') { const b = this.batches[this.batch++] ??= new Batch(), k = sign(s.items, view); k.push(w, h); b.shapes(s.items, view, k); this.dots.draw(this.ctx.renderer, b, null, into); }
      else if (s.is === 'picture') { const b = this.batches[this.batch++] ??= new Batch(); b.pictures(s.at); this.dots.draw(this.ctx.renderer, b, s.look.texture, into); }
      else {
        const part = (l: Step[]): THREE.WebGLRenderTarget => { const t = take(); this.fill(null, t); this.steps(l, view, t); return t; }, a = part(s.steps);
        if (s.is === 'mask') { const m = part(s.mask); this.ctx.pass(this.set(this.masked, { map: a.texture, mask: m.texture, invert: s.invert }), into); this.free.push(m); }
        else if (s.mix === 'Over') this.ctx.pass(this.set(this.over, { map: a.texture, opacity: s.opacity }), into);
        // These need what is below: a picture cannot be read while one draws into it.
        else { const u = take(); this.ctx.copy(into.texture, u); this.ctx.pass(this.set(this.mixed, { map: a.texture, under: u.texture, opacity: s.opacity, mode: Math.max(1, MIX.indexOf(s.mix)) }), into); this.free.push(u); }
        this.free.push(a);
      }
    }
    for (const m of [this.laid, this.over, this.mixed, this.masked]) for (const k of ['map', 'under', 'mask']) if (m.uniforms[k]) m.uniforms[k].value = null;
  }
  dispose(): void { this.dots.dispose(); for (const c of this.cels.splice(0)) c.dispose(); for (const b of this.batches.splice(0)) b.dispose(); for (const m of [this.filled, this.laid, this.over, this.mixed, this.masked]) m.dispose(); }
}

const view = (w: number, h: number, scale = h / 1000, x = 0, y = 0): Mat => [scale, 0, 0, scale, w / 2 - x * scale, h / 2 - y * scale];
function planned(ctx: Ctx, layers: Flat[], v: Mat, w: number, h: number): Step[] {
  const plan = new Plan(v, { x0: 0, y0: 0, x1: w, y1: h }); for (const l of layers) l.walk(plan, SAME, 0); plan.flush();
  if (plan.over) ctx.problem(`More than ${MOST} copies on one sheet. The rest is not drawn.`);
  if (plan.crowded) ctx.problem(`Pictures and drawn things lie over each other in more than ${SHEETS} turns. What comes after is drawn too low.`);
  return plan.steps;
}
export interface Sheet { kit: Kit | null; layers: Flat[]; ground: Colour | null; keep: boolean; kept: THREE.WebGLRenderTarget | null; steps: Step[]; fingers: Map<number, Found> }
export const renderer: Maker<Sheet> = {
  use: 'artlux/renderer-2d@1', make: () => ({ kit: null, layers: [], ground: null, keep: false, kept: null, steps: [], fingers: new Map() }), gives: s => s,
  update(ctx, s, i: Record<string, Value>) { s.layers = layersOf(ctx, i.Layers); s.keep = i.Clear === false; s.ground = i.Transparent === false ? slice(colours(i.Background, { r: 0, g: 0, b: 0 }), 0) ?? null : null; },
  draw(ctx: Ctx, s, _i, into) {
    const kit = s.kit ??= new Kit(), w = into.width, h = into.height;
    if (!s.keep) { s.kept?.dispose(); s.kept = null; } else if (ctx.view && !ctx.view.part && s.kept) { ctx.copy(s.kept.texture, into); return; } // To look twice is not to draw twice.
    const part = ctx.view?.part, v = part ? view(w, h, h / 1000 * part.scale, part.x, part.y) : view(w, h), steps = s.steps = planned(ctx, s.layers, v, w, h);
    if (!s.keep) { kit.sheet(ctx, steps, v, into, s.ground); return; }
    const old = s.kept?.width === w && s.kept.height === h ? s.kept : null; if (!old) { s.kept?.dispose(); s.kept = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter }); }
    kit.sheet(ctx, steps, v, s.kept!, old ? undefined : s.ground); ctx.copy(s.kept!.texture, into);
  },
  tap: (ctx, s, _i, at, kind, finger) => touch(s, at, kind, finger, HAND.slack * ctx.hand),
  free(s) { s.kit?.dispose(); s.kit = null; s.kept?.dispose(); s.kept = null; for (const [f, t] of s.fingers) t.touch.up(f, false); s.fingers.clear(); },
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
  (looks ??= new Kit()).sheet(ctx, planned(ctx, [l], v, w, h), v, into, null);
}
function disc(ink: Ink): Leaf { const l = new Leaf(), r = 100, line = ink.kind === 'stroke'; l.count = 1; l.stamp = stamp(); l.inks = [ink]; l.body = { box: () => ({ x0: -r, y0: -r, x1: r, y1: r }), inside: () => false, trace(g) { if (line) { g.moveTo(-r, r / 2); g.bezierCurveTo(-r / 3, -r, r / 3, r, r, -r / 2); } else g.arc(0, 0, r, 0, Math.PI * 2); } }; return l; }
