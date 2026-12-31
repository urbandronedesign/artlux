// QRCode: a text as a code for the camera of a phone. The code is counted by the package uqr (MIT); it is drawn as one shape, so it is sharp at every size.
import type { Colour, Value } from '@artlux/ix-contracts';
import { encode } from 'uqr';
import type { Ctx, Maker } from '../api.ts';
import { boxOf, moved, numbers, points, slice, stand, type Box, type Mat } from './flat.ts';
import { Flat, Leaf, type Body, type Pen, type Visitor } from './layer.ts';
import { stamp, WHITE_FILL, type Ink } from './paint.ts';
import { copies, inks, looked, places } from './shapes.ts';

/** Squares that stay free around a code: without them a phone does not find it. */
const FREE = 4, KEPT = 200;
/** `runs`: x, y, width, height of what is dark, in squares. */
export interface Code { size: number; dark: boolean[][]; runs: number[] }
const known = new Map<string, Code | null>();
/** Null: the text is too long. Level Q: a quarter of it may be scratched or in a glare. */
export function codeOf(text: string): Code | null {
  let c = known.get(text); if (c !== undefined) return c;
  try {
    // A half of an emoji is no letter: the code would not be made at all.
    const { size, data } = encode(text.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd'), { ecc: 'Q', boostEcc: true, border: 0 }), runs: number[] = [];
    // Along the rows and down the columns: each hides the seams between the others.
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y]![x]) { const from = x; while (x + 1 < size && data[y]![x + 1]) x++; runs.push(from, y, x - from + 1, 1); }
    for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) if (data[y]![x]) { const from = y; while (y + 1 < size && data[y + 1]![x]) y++; if (y > from) runs.push(x, from, 1, y - from + 1); }
    c = { size, dark: data, runs };
  } catch { c = null; }
  if (known.size >= KEPT) known.clear(); known.set(text, c); return c;
}

const BLACK: Ink = { ...WHITE_FILL, colour: { r: 0, g: 0, b: 0 } }, bright = (c: Colour): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** The white field and the code on it, as one thing for a finger. */
class QR extends Flat {
  ground = new Leaf(); code = new Leaf(); white = true;
  size(): number { return this.ground.size(); }
  walk(v: Visitor, m: Mat, n: number): void { if (this.white) this.ground.walk(v, m, n); this.code.walk(v, m, n); }
  hit(x: number, y: number, m: Mat, n: number): number { return this.code.paints.length ? this.ground.hit(x, y, m, n) : -1; }
  shows(x: number, y: number, m: Mat, n: number): boolean { return this.white && this.ground.shows(x, y, m, n) || this.code.shows(x, y, m, n); }
}
export const qrCode: Maker<QR> = {
  use: 'artlux/qr-code@1', make: () => new QR(), gives: q => q,
  update(ctx: Ctx, q, i: Record<string, Value>) {
    const { ground, code } = q, n = copies(ctx, i, ['Transform', 'At', 'Text', 'Size']); q.white = i.Ground !== false;
    const texts = Array.isArray(i.Text) ? i.Text : [i.Text], all = Array.from({ length: n }, (_, k) => { const t = texts[k % texts.length], s = typeof t === 'string' ? t.trim() : typeof t === 'number' ? String(t) : ''; return { s, code: s ? codeOf(s) : null }; }), long = all.find(x => x.s && !x.code);
    if (long) ctx.problem(`A text of ${long.s.length} letters is too long for a QR code. Take a shorter address, below 100 letters if you can.`); ctx.out('Fits', !long);
    const S = numbers(i.Size, 200, 0), at = points(i.At), t = places(i.Transform), place = Array.from({ length: n }, (_, k) => { const p = slice(at, k); return moved(stand(t, k), p.x, p.y); });
    const box = (k: number): Box => boxOf(0, 0, all[k]!.code ? slice(S, k) : 0, all[k]!.code ? slice(S, k) : 0), inside = (k: number, x: number, y: number): boolean => { const b = box(k); return b.x1 > 0 && Math.abs(x) <= b.x1 && Math.abs(y) <= b.y1; };
    const square = (k: number): number => slice(S, k) / (all[k]!.code!.size + 2 * FREE), first = (k: number): number => -all[k]!.code!.size / 2;
    for (const l of [ground, code]) { l.stamp = stamp(); l.count = n; l.place = place; looked(l, i); }
    ground.inks = [WHITE_FILL]; ground.body = { box, inside, trace(g: Pen, k) { const b = box(k); g.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); } } satisfies Body;
    code.inks = i.Paint == null || Array.isArray(i.Paint) && !i.Paint.length ? [BLACK] : inks(ctx, i.Paint);
    code.body = { box, trace(g: Pen, k) { const c = all[k]!.code; if (!c) return; const q = square(k), o = first(k); for (let j = 0; j < c.runs.length; j += 4) g.rect((o + c.runs[j]!) * q, (o + c.runs[j + 1]!) * q, c.runs[j + 2]! * q, c.runs[j + 3]! * q); },
      inside(k, x, y) { const c = all[k]!.code; if (!c) return false; const q = square(k), o = first(k); return c.dark[Math.floor(y / q - o)]?.[Math.floor(x / q - o)] === true; } } satisfies Body;
    ctx.copies(n);
    if (code.inks.some(k => (Array.isArray(k.colour) ? k.colour : [k.colour]).some(c => bright(c) > 0.45))) ctx.problem(q.white ? 'The paint is too light for the white field: a phone cannot read this code. Take a dark colour.' : 'Not every phone reads a light code on a dark ground. Set Ground on, and take a dark paint.');
  },
};
