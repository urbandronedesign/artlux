// The shapes of the sheet, one maker for each node, and what puts them together.
import type { Point, Value } from '@artlux/ix-contracts';
import type { Ctx, Maker } from '../api.ts';
import { count, cut } from '../core/copies.ts';
import { boxOf, flat, isPoint, moved, number, numbers, onlyMoved, points, slice, stand, type Box, type Mat } from './flat.ts';
import { Group, layersOf, Leaf, Mask, Sprite, Touch, type Body, type Simple } from './layer.ts';
import { stamp, WHITE_FILL, WHITE_LINE, type Ink } from './paint.ts';
import { arc, boxOfLines, flatten, inside, near, part, polygon, star, starInside, svg, trace, type Outline } from './shape.ts';

type In = Record<string, Value>;
export const places = (v: Value | undefined): Mat | Mat[] => Array.isArray(v) ? v.map(flat) : flat(v);
export const inks = (ctx: Ctx, v: Value | undefined, line = false): Ink[] => { const l = ctx.all<Ink>(v).filter(i => i && typeof i.stamp === 'number'); return l.length ? l : [line ? WHITE_LINE : WHITE_FILL]; };
/** Says when a list is too long, and gives how many copies there are. */
export function copies(ctx: Ctx, i: In, pins: string[]): number { const too = cut(i, pins); if (too) ctx.problem(too); return count(i, pins); }

/** `line`: without a paint it is drawn as a line. The place of a copy is its Transform, then At. */
const were = new WeakMap<Leaf, In>();
/** After its new stamp. */
export function looked(l: Leaf, i: In, same = true): void { if (!l.look || l.count !== 1 || !same || !onlyMoved(i, were.get(l) ?? null)) l.look = l.stamp; were.set(l, i); }
const shape = (use: string, pins: string[], build: (ctx: Ctx, i: In) => { body: Body; line?: boolean; count?: number } | null, at = true): Maker<Leaf> => ({
  use: `artlux/${use}@1`, make: () => new Leaf(), gives: l => l,
  update(ctx, l, i) {
    const all = ['Transform', ...at ? ['At'] : [], ...pins]; l.stamp = stamp(); l.count = copies(ctx, i, all); l.body = null; if (!l.count) return;
    looked(l, i); const b = build(ctx, i); if (!b) { l.look = 0; return; }
    l.body = b.body; l.inks = inks(ctx, i.Paint, b.line); if (b.count !== undefined) l.count = b.count; ctx.copies(l.count);
    const t = places(i.Transform), p = at ? points(i.At) : null;
    l.place = p && (Array.isArray(p) || p.x || p.y) ? Array.isArray(p) || typeof t[0] !== 'number' ? Array.from({ length: l.count }, (_, k) => { const q = slice(p, k); return moved(stand(t, k), q.x, q.y); }) : moved(t as Mat, p.x, p.y) : t;
  },
});
const size = (i: In, pin: string, or: number, max = Infinity) => numbers(i[pin], or, 0, max), bare = (ink: Ink) => !ink.soft && !(ink.kind === 'stroke' && ink.dash > 0),
  /** A full disc that is only blurred: the card counts it, and no canvas has to be painted and sent when many of them move. */ hazy = (ink: Ink) => ink.kind === 'fill' && !ink.gradient && !!ink.soft && ink.soft.blur > 0 && !(ink.soft.glow > 0) && !(ink.soft.shadow > 0);
/** What is made of lines: flat lists are kept, for the box, for a finger, for the length. */
export function outlined(all: Outline[], simple?: Body['simple']): Body {
  const lines = new Map<number, { l: number[][]; b: Box }>(), of = (i: number) => { const k = i % all.length; let r = lines.get(k); if (!r) { const l = all[k]!.map(flatten); lines.set(k, r = { l, b: boxOfLines(l) ?? boxOf(0, 0, 0, 0) }); } return r; };
  return { box: i => of(i).b, trace: (g, i) => trace(g, all[i % all.length]!), inside: (i, x, y) => inside(of(i).l, x, y), away: (i, x, y) => near(of(i).l, x, y), open: all.every(o => o.every(r => !r.closed)), ...(simple && { simple }) };
}
const many = <T>(ps: T | T[]): T[] => Array.isArray(ps) ? ps : [ps];
/** One outline for each different copy. */
const each = (i: In, pins: string[], make: (k: number) => Outline): Outline[] => Array.from({ length: count(i, pins) }, (_, k) => make(k));
/** The list of a Points pin, or null when there is nothing to draw; other things in it are said. */
function listed(ctx: Ctx, v: Value | undefined): Point[] | null { const l = many(v ?? []).filter(isPoint); if (Array.isArray(v) && l.length < v.length) ctx.problem('Points takes a list of points, as GridSpread gives. The other things in it are left out.'); return l.length ? l : null; }

const T = Math.PI * 2;
/** How far to the line of a rectangle; a sharp corner stays sharp when the line is wide. */
const rim = (x: number, y: number, w: number, h: number, round: number): number => { const a = Math.abs(x) - w + round, b = Math.abs(y) - h + round; return Math.abs((a > 0 && b > 0 && round ? Math.hypot(a, b) : Math.max(a, b)) - round); };
export const shapes: Maker<any>[] = [
  shape('rectangle', ['Width', 'Height', 'Round'], (_, i) => {
    const W = size(i, 'Width', 300), H = size(i, 'Height', 200), R = size(i, 'Round', 0), r = (k: number) => Math.min(slice(R, k), slice(W, k) / 2, slice(H, k) / 2);
    return { body: { box: k => boxOf(0, 0, slice(W, k), slice(H, k)), trace(g, k) { const w = slice(W, k), h = slice(H, k), q = r(k); g.lineJoin = 'miter'; if (q > 0) g.roundRect(-w / 2, -h / 2, w, h, q); else g.rect(-w / 2, -h / 2, w, h); }, inside: (k, x, y) => Math.abs(x) <= slice(W, k) / 2 && Math.abs(y) <= slice(H, k) / 2, away: (k, x, y) => rim(x, y, slice(W, k) / 2, slice(H, k) / 2, r(k)),
      simple: (k, ink) => bare(ink) ? { kind: 0, p: [slice(W, k) / 2, slice(H, k) / 2, r(k), 0], x: 0, y: 0 } : null } };
  }),
  shape('circle', ['Radius'], (_, i) => { const R = size(i, 'Radius', 100); return { body: { box: k => boxOf(0, 0, 2 * slice(R, k), 2 * slice(R, k)), trace(g, k) { g.arc(0, 0, slice(R, k), 0, T); g.closePath(); }, inside: (k, x, y) => Math.hypot(x, y) <= slice(R, k), away: (k, x, y) => Math.abs(Math.hypot(x, y) - slice(R, k)), simple: (k, ink) => bare(ink) ? { kind: 1, p: [slice(R, k), 0, 0, 0], x: 0, y: 0 } : hazy(ink) ? { kind: 6, p: [slice(R, k), ink.soft!.blur, 0, 0], x: 0, y: 0 } : null } }; }),
  shape('arc', ['Radius', 'Inside', 'From', 'To'], (_, i) => {
    const R = size(i, 'Radius', 200), I = size(i, 'Inside', 150), F = numbers(i.From, 0), O = numbers(i.To, 0.75), a = each(i, ['Radius', 'Inside', 'From', 'To'], k => arc(slice(R, k), slice(I, k), slice(F, k), slice(O, k)));
    return { body: outlined(a, (k, ink): Simple | null => { const f = slice(F, k), t = slice(O, k), r = slice(R, k), n = slice(I, k); return bare(ink) && ink.kind === 'fill' ? { kind: 3, p: [Math.max(r, n), Math.min(r, n), (f + t) / 2 * T, Math.min(1, Math.abs(t - f)) * T / 2], x: 0, y: 0 } : null; }) };
  }),
  shape('line', ['From', 'To'], (_, i) => {
    const A = points(i.From, -150), B = points(i.To, 150), ends = (k: number): [number, number, number, number] => { const a = slice(A, k), b = slice(B, k); return [a.x, a.y, b.x, b.y]; };
    return { line: true, body: { line: true, open: true, box: k => { const [a, b, c, d] = ends(k); return { x0: Math.min(a, c), y0: Math.min(b, d), x1: Math.max(a, c), y1: Math.max(b, d) }; }, trace(g, k) { const [a, b, c, d] = ends(k); g.moveTo(a, b); g.lineTo(c, d); }, inside: () => false, away: (k, x, y) => near([ends(k)], x, y),
      simple(k, ink) { const [a, b, c, d] = ends(k); return bare(ink) ? { kind: 2, p: [(c - a) / 2, (d - b) / 2, ink.flat ? 1 : 0, 0], x: (a + c) / 2, y: (b + d) / 2 } : null; } } };
  }, false),
  shape('polygon', [], (ctx, i) => {
    const v = i.Points, closed = i.Closed !== false, smooth = number(i.Smooth, 0, 0, 1), lists = (Array.isArray(v) && Array.isArray(v[0]) ? v : [v ?? []]).map(l => listed(ctx, l)).filter(l => l !== null);
    if (!lists.length) return null;
    return { line: !closed, body: outlined(lists.map(l => polygon(l, closed, smooth))), ...(lists.length > 1 && { count: Math.max(lists.length, copies(ctx, i, ['Transform'])) }) };
  }, false),
  shape('star', ['Radius', 'Inside'], (_, i) => {
    const R = size(i, 'Radius', 150), I = size(i, 'Inside', 0.5, 1), n = Math.round(number(i.Spikes, 5, 3, 200));
    return { body: outlined(each(i, ['Radius', 'Inside'], k => star(slice(R, k), slice(I, k), n)), (k, ink) => bare(ink) && (ink.kind === 'fill' || !ink.flat) ? { kind: 4, p: [slice(R, k), starInside(slice(R, k), slice(I, k), n), n, 0], x: 0, y: 0 } : null) };
  }),
  // Each dot is a copy: its number counts for Size, for Transform and for the paint.
  shape('points', ['Size'], (ctx, i) => {
    const P = listed(ctx, i.Points), S = size(i, 'Size', 20), square = i.Shape === 'Square'; if (!P) return null;
    const at = (k: number): Point => P[k % P.length]!, r = (k: number): number => slice(S, k) / 2;
    return { count: copies(ctx, { ...i, Points: P as Value }, ['Points', 'Size', 'Transform']), body: { box: k => boxOf(at(k).x, at(k).y, 2 * r(k), 2 * r(k)), trace(g, k) { const p = at(k), q = r(k); if (square) g.rect(p.x - q, p.y - q, 2 * q, 2 * q); else { g.moveTo(p.x + q, p.y); g.arc(p.x, p.y, q, 0, T); g.closePath(); } }, away: (k, x, y) => { const p = at(k); return square ? rim(x - p.x, y - p.y, r(k), r(k), 0) : Math.abs(Math.hypot(x - p.x, y - p.y) - r(k)); },
      inside: (k, x, y, slack = 0) => { const p = at(k), a = Math.abs(x - p.x), b = Math.abs(y - p.y); return square && Math.max(a, b) <= r(k) || Math.hypot(a, b) <= (square ? slack : Math.max(r(k), slack)); },
      simple: (k, ink) => bare(ink) ? { kind: square ? 0 : 1, p: square ? [r(k), r(k), 0, 0] : [r(k), 0, 0, 0], ...at(k) } : null } };
  }, false),
  shape('path', [], (ctx, i) => {
    const text = typeof i['SVG Path'] === 'string' ? i['SVG Path'] : ''; if (!text.trim()) return null;
    const { outline, wrong } = svg(text); if (wrong) { ctx.problem(wrong); return null; }
    const o = part(outline, number(i.Part, 1, 0, 1)); return o.length ? { line: outline.every(r => !r.closed), body: outlined([o]) } : null;
  }, false),
];

export const holders: Maker<any>[] = [
  { use: 'artlux/draw-picture@1', make: () => new Sprite(), gives: l => l, update(ctx: Ctx, l: Sprite, i: In) {
    l.count = copies(ctx, i, ['Transform', 'At', 'Height', 'Opacity']); l.height = numbers(i.Height, 400, 0); l.opacity = numbers(i.Opacity, 1, 0, 1); l.look = ctx.picture(i.Picture); ctx.copies(l.count); l.tap = (at, kind, finger) => ctx.tap?.(i.Picture, at, kind, finger) ?? false;
    const t = places(i.Transform), p = points(i.At); l.place = Array.from({ length: l.count }, (_, k) => { const q = slice(p, k); return moved(stand(t, k), q.x, q.y); });
  } },
  { use: 'artlux/group-2d@1', make: () => new Group(), gives: l => l, update(ctx: Ctx, l: Group, i: In) { l.count = copies(ctx, i, ['Transform']); l.place = places(i.Transform); l.layers = layersOf(ctx, i.Layers); l.opacity = number(i.Opacity, 1, 0, 1); l.mix = typeof i.Mix === 'string' ? i.Mix : 'Over'; } },
  { use: 'artlux/mask-2d@1', make: () => new Mask(), gives: l => l, update(ctx: Ctx, l: Mask, i: In) { l.layers = layersOf(ctx, i.Layers); l.mask = layersOf(ctx, i.Mask)[0] ?? null; l.invert = i.Invert === true; } },
  // Off, it is still drawn: only the finger goes through.
  { use: 'artlux/touch-2d@1', offToo: true, make: () => new Touch(), gives: l => l, update(ctx: Ctx, l: Touch, i: In) { l.on = i.Enabled !== false; l.layers = layersOf(ctx, i.Layers); l.say = ctx; if (!l.on) l.drop(); }, free(l: Touch) { l.drop(); l.say = null; } },
];
