// SVGFile: a whole drawing from a drawing program, painted by us shape by shape. So it is sharp at every size, its parts have names, and it can draw itself.
// The browser would paint it as one picture, of one size, and would run what is in it.
import type { Colour, Value } from '@artlux/ix-contracts';
import { partOf, type SvgArt, type SvgGroup, type SvgPaint, type SvgShape, type SvgThing } from '@artlux/ix-contracts/svg';
import { forWire, type Ctx, type Maker } from '../api.ts';
import { apply, colours, css, cut, grown, grows, inverse, joined, number, numbers, seen, slice, stand, times, type Box, type Mat } from './flat.ts';
import { Leaf, type Pen } from './layer.ts';
import { stamp, WHITE_FILL } from './paint.ts';
import { boxOfLines, flatten, near, part, trace, turns } from './shape.ts';
import { copies, places } from './shapes.ts';

/** More shapes than this in all the copies together: each copy is a picture of the drawing, made once. */
export const MANY_SHAPES = 600;
/** Such a picture is at the most so large, in pixels; and there are at the most so many, for sizes and colours. What was not used for so many ms makes room: a colour that has run through many others needs a picture again. */
const MOST_PIXELS = 4e6, MOST_STAMPS = 24, STALE_MS = 1000;

// ── What is counted once for a thing of the file ──
interface Known { path: Path2D; lines: number[][]; box: Box | null; length: number }
const known = new WeakMap<SvgShape, Known>(), clipped = new WeakMap<SvgShape[], Path2D>(), boxes = new WeakMap<SvgGroup, Box | null>(), amounts = new WeakMap<SvgGroup, number>();
const about = (s: SvgShape): Known => {
  let k = known.get(s); if (k) return k;
  const path = new Path2D(); trace(path, s.outline); const lines = s.outline.map(flatten), b = boxOfLines(lines); let length = 0;
  for (const p of lines) for (let i = 2; i < p.length; i += 2) length += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
  const w = s.stroke ? s.pen.width / 2 * (s.pen.join === 'miter' ? Math.min(s.pen.miter, 4) : s.pen.cap === 'square' ? 1.5 : 1) : 0;
  known.set(s, k = { path, lines, box: b && seen(s.m, grown(b, w)), length: length * grows(s.m) }); return k;
};
function boxOf(g: SvgGroup): Box | null {
  let b = boxes.get(g); if (b !== undefined) return b; b = null;
  for (const t of g.kids) { const q = t.is === 'shape' ? about(t).box : boxOf(t); if (q) b = joined(b, q); }
  for (const c of g.clip ?? []) { let q: Box | null = null; for (const s of c) { const x = about(s).box; if (x) q = joined(q, x); } b = b && q && cut(b, q); }
  boxes.set(g, b); return b;
}
/** How many times something is painted. */
const amount = (g: SvgGroup): number => { let n = amounts.get(g); if (n === undefined) amounts.set(g, n = g.kids.reduce((k, t) => k + (t.is === 'group' ? amount(t) : +!!t.fill + +!!t.stroke), g.mask ? amount(g.mask.group) : 0)); return n; };
const lengthOf = (t: SvgThing): number => t.is === 'shape' ? about(t).length : t.kids.reduce((n, k) => n + lengthOf(k), 0);
/** Its beginning, line after line, as a pen would draw it. */
function begun(g: SvgGroup, share: number): SvgGroup {
  let left = lengthOf(g) * share;
  const go = (g: SvgGroup): SvgGroup => {
    const kids: SvgThing[] = [];
    for (const t of g.kids) { if (left <= 0) break; if (t.is === 'group') { kids.push(go(t)); continue; } const l = about(t).length; if (l <= left) kids.push(t); else kids.push({ ...t, outline: part(t.outline, left / l) }); left -= l; }
    return { ...g, kids };
  };
  return go(g);
}

// ── Painted ──
/** What it is painted with. `light`: for a mask, how bright a colour is counts. */
interface How { colour: Colour | null; css: string; light?: true }
const bright = (c: Colour): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, BLACK: Colour = { r: 0, g: 0, b: 0 };
const styles = new WeakMap<SvgPaint, { s: string | CanvasGradient; /** It has to be painted in the space of its gradient. */ m?: Mat }>();
function styleOf(g: Pen, p: SvgPaint, how: How): { s: string | CanvasGradient; m?: Mat } {
  if ('colour' in p) { if (how.colour) return { s: how.css }; if (how.light) return { s: css(BLACK, bright(p.colour)) }; }
  const own = !how.colour && !how.light; let had = own ? styles.get(p) : undefined; if (had) return had;
  if ('colour' in p) had = { s: css(p.colour) };
  else {
    let c: CanvasGradient, m: Mat | undefined;
    if (p.line) {
      // Squeezed or not, along a line it stays one: only its ends move, across the lines of one colour.
      const [x0, y0, x1, y1] = p.line, back = inverse(p.m); if (!back) return { s: 'transparent' };
      const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, ax = (back[0] * dx + back[1] * dy) / l, ay = (back[2] * dx + back[3] * dy) / l, k = ax * ax + ay * ay, [x, y] = apply(p.m, x0, y0); c = g.createLinearGradient(x, y, x + ax / k, y + ay / k);
    } else { const r = p.ring!; c = g.createRadialGradient(...r); m = p.m; }
    for (const s of p.stops) c.addColorStop(s.at, how.light ? css(BLACK, s.opacity * bright(s.colour)) : css(how.colour ?? s.colour, s.opacity));
    had = { s: c, ...(m && { m }) };
  }
  if (own) styles.set(p, had); return had;
}
function shape(g: Pen, s: SvgShape, t: Mat, how: How, alpha: number): void {
  const k = about(s), m = times(t, s.m as Mat);
  const put = (p: SvgPaint | null, line: boolean): void => {
    if (!p || !(p.opacity > 0)) return;
    const x = styleOf(g, p, how); g.globalAlpha = alpha * p.opacity; g.setTransform(...m);
    if (line) {
      const q = s.pen; g.lineWidth = q.width; g.lineCap = q.cap; g.lineJoin = q.join; g.miterLimit = q.miter; if (q.dash.length || g.getLineDash().length) { g.setLineDash(q.dash); g.lineDashOffset = q.offset; }
      // The line would be squeezed with the ring. So the ring is made round, which is right for all but an oval.
      if (x.m && 'ring' in p) { const [fx, fy, fr, cx, cy, r] = p.ring!, z = grows(x.m), [a, b] = apply(x.m, fx, fy), [c, d] = apply(x.m, cx, cy), n = g.createRadialGradient(a, b, fr * z, c, d, r * z); for (const e of p.stops) n.addColorStop(e.at, css(how.colour ?? (how.light ? BLACK : e.colour), e.opacity * (how.light ? bright(e.colour) : 1))); g.strokeStyle = n; } else g.strokeStyle = x.s;
      g.stroke(k.path); return;
    }
    g.fillStyle = x.s; const rule = s.even ? 'evenodd' : 'nonzero';
    if (!x.m) { g.fill(k.path, rule); return; }
    // The path stays where it was made, the ring gets the shape of its own space.
    g.beginPath(); trace(g, s.outline); g.setTransform(...times(m, x.m)); g.fill(rule);
  };
  if (s.under) { put(s.stroke, true); put(s.fill, false); } else { put(s.fill, false); put(s.stroke, true); }
}
/** Sheets to paint something on that is laid down as one, one for each depth. */
const sheets: Pen[] = []; let deep = 0;
const wide = (v: number): number => Math.ceil(v / 128) * 128;
/** Paints on a sheet of its own; `lay` gets it with the place of its corner. Only what can be seen of it is made. */
function apart(g: Pen, box: Box | null, t: Mat, paint: (g: Pen, t: Mat) => void, lay: (c: OffscreenCanvas, x: number, y: number, w: number, h: number) => void): void {
  const b = box && cut(grown(seen(t, box), 1.5), { x0: 0, y0: 0, x1: g.canvas.width, y1: g.canvas.height }); if (!b) return;
  const x = Math.floor(b.x0), y = Math.floor(b.y0), w = Math.ceil(b.x1) - x, h = Math.ceil(b.y1) - y, s = sheets[deep] ??= new OffscreenCanvas(256, 256).getContext('2d')!, c = s.canvas;
  if (c.width < w || c.height < h) { c.width = Math.max(c.width, wide(w)); c.height = Math.max(c.height, wide(h)); } else { s.resetTransform(); s.clearRect(0, 0, w, h); }
  deep++; s.save(); try { paint(s, [t[0], t[1], t[2], t[3], t[4] - x, t[5] - y]); } finally { s.restore(); deep--; }
  lay(c, x, y, w, h);
}
function group(g: Pen, v: SvgGroup, t: Mat, how: How, alpha: number): void {
  alpha *= v.opacity; if (!(alpha > 0) || !v.kids.length) return;
  if (v.clip) {
    g.save();
    for (const c of v.clip) { let p = clipped.get(c); if (!p) { p = new Path2D(); for (const s of c) p.addPath(about(s).path, new DOMMatrix([...s.m])); clipped.set(c, p); } g.setTransform(...t); g.clip(p, c.length === 1 && c[0]!.even ? 'evenodd' : 'nonzero'); }
  }
  const inner = (g: Pen, t: Mat, alpha: number): void => { for (const k of v.kids) if (k.is === 'shape') shape(g, k, t, how, alpha); else group(g, k, t, how, alpha); };
  // Things that lie over each other fade as one, not each for itself.
  if (alpha < 1 && amount(v) > 1 || v.mask) apart(g, boxOf(v), t, (s, q) => {
    inner(s, q, 1); const m = v.mask; if (!m) return;
    apart(s, boxOf(v), q, (k, r) => mask(k, m, r), (c, x, y, w, h) => { s.resetTransform(); s.globalAlpha = 1; s.globalCompositeOperation = 'destination-in'; s.beginPath(); s.rect(x, y, w, h); s.clip(); s.drawImage(c, 0, 0, w, h, x, y, w, h); });
  }, (c, x, y, w, h) => { g.resetTransform(); g.globalAlpha = alpha; g.drawImage(c, 0, 0, w, h, x, y, w, h); });
  else inner(g, t, alpha);
  if (v.clip) g.restore();
}
/** How much is seen through each place. By light: a dark thing over a bright one closes it, so each first takes away what it covers and then gives as much as it is bright. */
function mask(g: Pen, m: NonNullable<SvgGroup['mask']>, t: Mat): void {
  if (m.by === 'alpha') { group(g, m.group, t, { colour: BLACK, css: '#000' }, 1); return; }
  const go = (v: SvgGroup, alpha: number): void => { for (const k of v.kids) if (k.is === 'group') go(k, alpha * k.opacity); else for (const [over, how] of [['destination-out', { colour: BLACK, css: '#000' }], ['lighter', { colour: null, css: '', light: true }]] as const) { g.globalCompositeOperation = over; shape(g, k, t, how, alpha); } };
  go(m.group, 1);
}

// ── Touched ──
function under(v: SvgGroup, x: number, y: number, slack: number): boolean {
  if (v.clip && !v.clip.every(c => c.some(s => within(s, x, y, 0)))) return false;
  return v.opacity > 0 && v.kids.some(k => k.is === 'group' ? under(k, x, y, slack) : within(k, x, y, slack));
}
function within(s: SvgShape, x: number, y: number, slack: number): boolean {
  const k = about(s), b = k.box; if (!b || x < b.x0 - slack || x > b.x1 + slack || y < b.y0 - slack || y > b.y1 + slack) return false;
  const back = inverse(s.m as Mat); if (!back) return false; const [a, c] = apply(back, x, y);
  if (s.fill) { const n = turns(k.lines, a, c); if (s.even ? n % 2 : n) return true; }
  const far = Math.max(s.stroke ? s.pen.width / 2 : 0, slack / (grows(s.m as Mat) || 1)); return far > 0 && near(k.lines, a, c) <= far;
}

// ── The node ──
class Drawing extends Leaf { art: SvgArt | null = null; part = ''; share = 1; shown: SvgGroup | null = null; stamps = new Map<string, { c: OffscreenCanvas; k: number; used: number }>(); was = ''; /** When it last moved. */ at: number | null = null }
/** The drawing as a picture, for a copy that is drawn `k` times as large. A little larger than it is needed, so that a drawing that grows slowly does not ask for a new one in each image. */
function stampOf(l: Drawing, how: How, k: number): { c: OffscreenCanvas; k: number } | null {
  const b = boxOf(l.shown!); if (!b) return null; const step = 2 ** (Math.ceil(Math.log2(k) * 4 - 1e-6) / 4), w = Math.ceil((b.x1 - b.x0) * step) + 4, h = Math.ceil((b.y1 - b.y0) * step) + 4;
  if (!(w * h <= MOST_PIXELS)) return null; const name = `${step} ${how.css}`, now = performance.now(); let s = l.stamps.get(name);
  if (!s) { if (l.stamps.size >= MOST_STAMPS) for (const [n, x] of l.stamps) if (now - x.used > STALE_MS) l.stamps.delete(n); if (l.stamps.size >= MOST_STAMPS) return null; const c = new OffscreenCanvas(w, h), g = c.getContext('2d')!; group(g, l.shown!, [step, 0, 0, step, 2 - b.x0 * step, 2 - b.y0 * step], how, 1); l.stamps.set(name, s = { c, k: step, used: now }); }
  s.used = now; return s;
}
export const svgFile: Maker<Drawing> = {
  use: 'artlux/svg-file@1', make: () => new Drawing(), gives: l => l, free: l => { l.stamps.clear(); },
  update(ctx: Ctx, l, i: Record<string, Value>) {
    const art = ctx.file<SvgArt>(i.File, 'svg'), pins = ['Transform', 'Size', 'Colour', 'Opacity']; l.stamp = stamp(); l.body = null; l.count = 0;
    if (!art) { l.art = l.shown = null; l.stamps.clear(); return; }
    const name = typeof i['Part Name'] === 'string' ? i['Part Name'].trim() : '', share = number(i.Part, 1, 0, 1);
    if (art.cannot.length) ctx.problem(`Not all of this drawing can be drawn. Missing: ${art.cannot.join('; ')}.`);
    const S = numbers(i.Size, 0, 0), scale = (k: number): number => slice(S, k) > 0 ? slice(S, k) / art.height : 1, first = scale(0) || 1; if (l.art !== art) ctx.out('Names', forWire(art.names)); ctx.out('Width', art.width * first); ctx.out('Height', art.height * first);
    if (l.art !== art || l.part !== name || l.share !== share) { l.stamps.clear(); const whole = name ? partOf(art.root, name) : art.root; l.shown = whole && (share < 1 ? begun(whole, share) : whole); Object.assign(l, { art, part: name, share }); }
    const v = l.shown; if (!v) { ctx.problem(`This drawing has no part "${name.slice(0, 80)}". ${art.names.length ? `It has: ${art.names.slice(0, 20).map(n => `"${n}"`).join(', ')}${art.names.length > 20 ? ` and ${art.names.length - 20} more` : ''}.` : 'Its parts have no names. Give them names in the drawing program.'}`); return; }
    const box = boxOf(v); l.count = copies(ctx, i, pins); ctx.copies(l.count); if (!box) { l.count = 0; return; }
    const own = i.Colour === null || i.Colour === undefined, colour = own ? null : colours(i.Colour, { r: 1, g: 1, b: 1 }), t = places(i.Transform);
    l.inks = [{ ...WHITE_FILL, stamp: l.stamp, opacity: numbers(i.Opacity, 1, 0, 1), none: Array.isArray(i.Colour) && !i.Colour.length }];
    l.place = Array.isArray(S) || S > 0 ? Array.from({ length: l.count }, (_, k) => { const z = scale(k); return times(stand(t, k), [z, 0, 0, z, 0, 0]); }) : t;
    // One large drawing alone is painted by its shapes, which is sharper; only while it moves it is a picture too.
    const where = JSON.stringify(l.place), moves = where !== l.was; l.was = where; if (moves) l.at = l.at === null ? -Infinity : ctx.now.t;
    let many = amount(v) * l.count > MANY_SHAPES; if (many && l.count === 1) { many = ctx.now.t - l.at! < 150; if (many) ctx.goOn(); }
    l.body = {
      box: () => box, inside: (_, x, y, slack = 0) => under(v, x, y, slack),
      art(g, k, m, alpha) {
        const c = colour && slice(colour, k), how: How = { colour: c, css: c ? css(c) : '' }, z = grows(m); if (!(z > 1e-6)) return;
        const s = many ? stampOf(l, how, z) : null;
        if (s) { g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium'; g.setTransform(...times(m, [1 / s.k, 0, 0, 1 / s.k, box.x0 - 2 / s.k, box.y0 - 2 / s.k])); g.drawImage(s.c, 0, 0); } else group(g, v, m, how, alpha);
        g.globalAlpha = 1; if (g.getLineDash().length) g.setLineDash([]);
      },
    };
  },
};
