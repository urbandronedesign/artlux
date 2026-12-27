// Layers: what a node of the 2D sheet gives to the next one. They only say what stands where; sheet.ts draws it.
import type { Point, Value } from '@artlux/ix-contracts';
import type { Ctx, Finger, Texture } from '../api.ts';
import { apply, grows, inverse, slice, stand, times, type Box, type Mat } from './flat.ts';
import type { Ink } from './paint.ts';

export type Pen = OffscreenCanvasRenderingContext2D;
/** A shape that the graphics card can draw by itself, from its distance to each pixel: far cheaper when there are many. `p`: see dots.ts. */
export interface Simple { kind: 0 | 1 | 2 | 3 | 4 | 6; p: [number, number, number, number]; x: number; y: number }
/** One shape, or many of a kind. All in the space of copy `i`. */
export interface Body {
  /** Without lines around it; the box of a gradient. */
  box(i: number): Box;
  /** How far something may stand out of it: accents, tails of letters. */
  spill?(i: number): number;
  trace?(g: Pen, i: number): void;
  /** Before the copies are drawn on a canvas, whose settings are not known. */
  begin?(): void;
  /** Instead of a path and a paint: a drawing with colours of its own. `t`: where copy `i` stands. */
  art?(g: Pen, i: number, t: Mat, opacity: number): void;
  /** Instead of a path: letters. */
  write?(g: Pen, i: number, fill: boolean, x: number, y: number): void;
  /** `slack`: how much farther a finger reaches, for what is very small. */
  inside(i: number, x: number, y: number, slack?: number): boolean;
  /** How far to its line. Not there: letters, which count as their box. */
  away?(i: number, x: number, y: number): number;
  /** It has no inside. */
  open?: boolean;
  /** It can only be a line: a fill on it colours the line. */
  line?: true;
  simple?(i: number, ink: Ink): Simple | null;
}
/** What asks a layer for its content. `m` is where the layer stands, `n` the number of the copy that holds it. */
export interface Visitor {
  /** Also what has faded out: it is made ready for the moment when it is seen. */ whole?: boolean;
  leaf(l: Leaf, m: Mat, n: number): void; picture(l: Sprite, m: Mat, n: number): void;
  group(opacity: number, mix: string, inner: () => void): void; mask(inner: () => void, mask: () => void, invert: boolean): void;
}
export interface Holds { down(finger: number, which: number, at?: Point): void; move(finger: number, at?: Point): void; up(finger: number, tapped: boolean, at?: Point): void }
export interface Found { which: number; touch: Holds; /** Where the finger came down, and whether it has pulled since. */ from?: Point; far?: boolean }
const below = (all: Flat[]): number => all.reduce((n, l) => n + l.size(), 0);
/** The topmost of several that answers, with the number of things before it. */
function top<T>(all: Flat[], ask: (l: Flat, before: number) => T | null): T | null { let before = below(all); for (let k = all.length - 1; k >= 0; k--) { const l = all[k]!, r = ask(l, before -= l.size()); if (r !== null) return r; } return null; }
const hits = (all: Flat[], x: number, y: number, m: Mat, n: number): number => top(all, (l, before) => { const h = l.hit(x, y, m, n); return h < 0 ? null : before + h; }) ?? -1;
export abstract class Flat {
  abstract walk(v: Visitor, m: Mat, n: number): void;
  /** How many things it is, for one copy of what holds it. Their numbers go on from one layer to the next. */
  abstract size(): number;
  /** Which of them lies under a finger at a point of the sheet, the topmost first; -1: none. */
  abstract hit(x: number, y: number, m: Mat, n: number): number;
  /** Is something really drawn at this point: a mask is open there. No finger's width, and no inside of what is only a line. */
  abstract shows(x: number, y: number, m: Mat, n: number): boolean;
  /** The Touchable under a point, the topmost first. What is not touchable lets the finger through. */
  find(_x: number, _y: number, _m: Mat, _n: number): Found | null { return null; }
}
/** A finger is wide: a thin line can be touched this far from it, in units. */
const FINGER = 12;
let names = 0;
export class Leaf extends Flat {
  readonly name = ++names; stamp = 0; /** Goes up with what it shows, not with where it stands: a thing that only moves is not painted again. 0: ask `stamp`. */ look = 0; count = 0; place: Mat | Mat[] = [1, 0, 0, 1, 0, 0]; inks: Ink[] = []; body: Body | null = null;
  latest(): number { let s = this.stamp; for (const i of this.inks) if (i.stamp > s) s = i.stamp; return s; }
  /** The paints that draw something. Asked anew each time: a paint changes in its place. */
  get paints(): Ink[] { return this.inks.some(i => i.none) ? this.inks.filter(i => !i.none) : this.inks; }
  size(): number { return this.body ? this.count : 0; }
  walk(v: Visitor, m: Mat, n: number): void { if (this.count && this.body && this.paints.length) v.leaf(this, m, n); }
  hit(x: number, y: number, m: Mat, n: number): number {
    const b = this.body, inks = this.paints; if (!b || !inks.length) return -1;
    for (let i = this.count - 1; i >= 0; i--) {
      const all = times(m, stand(this.place, i)), back = inverse(all); if (!back) continue;
      const [a, c] = apply(back, x, y), k = n * this.count + i, slack = FINGER / grows(all);
      if ((!b.open || inks.some(q => q.kind === 'fill')) && b.inside(i, a, c, slack) || b.open && b.away!(i, a, c) <= Math.max(slack, ...inks.map(q => slice(q.width, k) / 2))) return i;
    }
    return -1;
  }
  shows(x: number, y: number, m: Mat, n: number): boolean {
    const b = this.body, inks = this.paints; if (!b) return false;
    for (let i = 0; i < this.count; i++) {
      const back = inverse(times(m, stand(this.place, i))); if (!back) continue;
      const [a, c] = apply(back, x, y), k = n * this.count + i; if (inks.some(q => slice(q.opacity, k) > 0 && ((q.kind === 'stroke' || b.line) && b.away ? b.away(i, a, c) <= slice(q.width, k) / 2 : b.inside(i, a, c)))) return true;
    }
    return false;
  }
}
/** The finger that comes down now. */
let coming: number | null = null;
export function comes<T>(finger: number, find: () => T): T { const was = coming; coming = finger; try { return find(); } finally { coming = was; } }
export class Sprite extends Flat {
  count = 0; place: Mat | Mat[] = [1, 0, 0, 1, 0, 0]; height: number | number[] = 0; opacity: number | number[] = 1; look: Texture | null = null;
  /** Asks what can be touched in the picture itself, in its own units. */ tap: ((at: Point, kind: Finger, finger: number) => boolean) | null = null;
  size(): number { return this.count; }
  walk(v: Visitor, m: Mat, n: number): void { if (this.count) v.picture(this, m, n); }
  shows(x: number, y: number, m: Mat): boolean { return this.under(x, y, m, i => slice(this.opacity, i) > 0) >= 0; }
  hit(x: number, y: number, m: Mat): number { return this.under(x, y, m, () => true); }
  /** Only while a finger comes down: what is in the picture is asked by touching it. Later that finger is told where it goes, as the picture lay when it came. */
  override find(x: number, y: number, m: Mat): Found | null {
    const finger = coming, i = finger === null || !this.tap ? -1 : this.under(x, y, m, k => slice(this.opacity, k) > 0), tap = this.tap; if (finger === null || i < 0 || !tap) return null;
    const back = inverse(times(m, stand(this.place, i)))!, big = 1000 / (slice(this.height, i) || 1), at = (p: Point): Point => { const [a, c] = apply(back, p.x, p.y); return { x: a * big, y: c * big }; };
    if (!tap(at({ x, y }), 'down', finger)) return null;
    let last: Point = { x, y }; return { which: i, touch: { down() {}, move: (f, p) => { if (p) { last = p; tap(at(p), 'move', f); } }, up: (f, _, p) => { tap(at(p ?? last), p ? 'up' : 'cancel', f); } } };
  }
  private under(x: number, y: number, m: Mat, may: (i: number) => boolean): number {
    const t = this.look; if (!t) return -1;
    for (let i = this.count - 1; i >= 0; i--) { const back = inverse(times(m, stand(this.place, i))), h = slice(this.height, i) / 2; if (!back) continue; const [a, c] = apply(back, x, y); if (Math.abs(c) <= h && Math.abs(a) <= h * t.width / t.height && may(i)) return i; }
    return -1;
  }
}
export class Group extends Flat {
  count = 0; place: Mat | Mat[] = [1, 0, 0, 1, 0, 0]; layers: Flat[] = []; opacity = 1; mix = 'Over';
  walk(v: Visitor, m: Mat, n: number): void {
    if (!this.count || !this.layers.length || this.opacity <= 0 && !v.whole) return;
    const opacity = this.opacity <= 0 ? 0.5 : this.opacity;
    const all = (): void => { for (let i = 0; i < this.count; i++) { const p = times(m, stand(this.place, i)), k = n * this.count + i; for (const l of this.layers) l.walk(v, p, k); } };
    if (opacity >= 1 && this.mix === 'Over') all(); else v.group(opacity, this.mix, all);
  }
  size(): number { return this.count * below(this.layers); }
  /** Copy by copy, the topmost first. */
  private each<T>(m: Mat, n: number, ask: (m: Mat, n: number, i: number) => T | null): T | null { for (let i = this.count - 1; i >= 0; i--) { const r = ask(times(m, stand(this.place, i)), n * this.count + i, i); if (r !== null) return r; } return null; }
  hit(x: number, y: number, m: Mat, n: number): number { return this.each(m, n, (p, k, i) => { const h = hits(this.layers, x, y, p, k); return h < 0 ? null : i * below(this.layers) + h; }) ?? -1; }
  shows(x: number, y: number, m: Mat, n: number): boolean { return this.opacity > 0 && !!this.each(m, n, (p, k) => this.layers.some(l => l.shows(x, y, p, k)) || null); }
  override find(x: number, y: number, m: Mat, n: number): Found | null { return this.each(m, n, (p, k) => top(this.layers, l => l.find(x, y, p, k))); }
}
export class Mask extends Flat {
  layers: Flat[] = []; mask: Flat | null = null; invert = false;
  walk(v: Visitor, m: Mat, n: number): void {
    if (!this.layers.length) return;
    const inner = (): void => { for (const l of this.layers) l.walk(v, m, n); }, mask = this.mask;
    if (mask) v.mask(inner, () => mask.walk(v, m, n), this.invert); else inner();
  }
  private open(x: number, y: number, m: Mat, n: number): boolean { return (!this.mask || this.mask.shows(x, y, m, n) !== this.invert); }
  size(): number { return below(this.layers); }
  hit(x: number, y: number, m: Mat, n: number): number { return this.open(x, y, m, n) ? hits(this.layers, x, y, m, n) : -1; }
  shows(x: number, y: number, m: Mat, n: number): boolean { return this.open(x, y, m, n) && this.layers.some(l => l.shows(x, y, m, n)); }
  override find(x: number, y: number, m: Mat, n: number): Found | null { return this.open(x, y, m, n) ? top(this.layers, l => l.find(x, y, m, n)) : null; }
}
export class Touch extends Flat {
  on = true; layers: Flat[] = []; say: Ctx | null = null;
  /** Finger → the copy it went down on. */
  readonly fingers = new Map<number, number>();
  walk(v: Visitor, m: Mat, n: number): void { for (const l of this.layers) l.walk(v, m, n); }
  size(): number { return below(this.layers); }
  hit(x: number, y: number, m: Mat, n: number): number { return hits(this.layers, x, y, m, n); }
  shows(x: number, y: number, m: Mat, n: number): boolean { return this.layers.some(l => l.shows(x, y, m, n)); }
  override find(x: number, y: number, m: Mat, n: number): Found | null {
    return top<Found>(this.layers, (l, before) => { const f = l.find(x, y, m, n); if (f) return f; const h = this.on ? l.hit(x, y, m, n) : -1; return h < 0 ? null : { which: n * this.size() + before + h, touch: this }; });
  }
  /** The finger that At follows: the last one that came down, as Which says that one's. When it goes nobody takes over: At would jump to another finger, and with it whatever is dragged. */
  private first: number | null = null;
  down(finger: number, which: number, at?: Point): void { this.fingers.set(finger, which); this.first = finger; this.say?.out('Down', true); this.say?.out('Which', which); this.move(finger, at); }
  move(finger: number, at?: Point): void { if (at && finger === this.first) this.say?.out('At', { x: at.x, y: at.y }); }
  /** `at`: only when it was lifted there; the place of a lost finger is no place. */
  up(finger: number, tapped: boolean, at?: Point): void { if (!this.fingers.delete(finger)) return; this.move(finger, at); if (finger === this.first) this.first = null; if (tapped) this.say?.emit('Tapped'); if (!this.fingers.size) this.say?.out('Down', false); }
  /** It lets go of all fingers; nothing was tapped. */
  drop(): void { for (const f of [...this.fingers.keys()]) this.up(f, false); }
}
export const layersOf = (ctx: Ctx, v: Value | undefined): Flat[] => ctx.all<Flat>(v).filter(l => l instanceof Flat);
