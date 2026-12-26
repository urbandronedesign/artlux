// Paints: how a shape is drawn. A paint is made once and used by many shapes; its lists go with the number of the copy.
import type { Colour, Point, Value } from '@artlux/ix-contracts';
import type { Ctx, Maker } from '../api.ts';
import { colours, css, isPoint, number, numbers, slice, type Box } from './flat.ts';

let last = 0;
/** Grows with every change of anything, so the largest of several says if one of them is new. */
export const stamp = (): number => ++last;

export interface Gradient { how: 'Linear' | 'Radial' | 'Around'; to: Colour | Colour[]; angle: number }
export interface Softness { blur: number; glow: number; shadow: number; at: Point }
export interface Ink { kind: 'fill' | 'stroke'; colour: Colour | Colour[]; opacity: number | number[]; stamp: number; gradient?: Gradient; width: number | number[]; dash: number; phase: number; flat: boolean; soft?: Softness; /** One of its lists is empty: there is nothing to draw with. */ none?: boolean }

const WHITE: Colour = { r: 1, g: 1, b: 1 }, BLACK: Colour = { r: 0, g: 0, b: 0 };
const plain: Ink = { kind: 'fill', colour: WHITE, opacity: 1, stamp: 0, width: 6, dash: 0, phase: 0, flat: false };
export const WHITE_FILL: Ink = plain, WHITE_LINE: Ink = { ...plain, kind: 'stroke' };
/** What a soft paint draws around the shape: the light of a glow goes far and thin, that of a blur is spread by it. In units. */
export const reach = (s: Softness | undefined): number => s ? Math.max(3 * s.blur, 3 * s.glow, s.shadow > 0 ? 3 * s.shadow + Math.hypot(s.at.x, s.at.y) : 0) : 0;

/** A line of a gradient, in the box of the shape. The graphics card and the canvas both count with these four numbers. */
export function span(g: Gradient, b: Box): [number, number, number, number] {
  const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, w = (b.x1 - b.x0) / 2, h = (b.y1 - b.y0) / 2, a = g.angle * Math.PI / 180;
  if (g.how === 'Radial') return [x, y, Math.max(w, h, 1e-3), 0];
  if (g.how === 'Around') return [x, y, a - Math.PI / 2, 0];
  const c = Math.cos(a), s = Math.sin(a), l = Math.max(1e-3, Math.abs(c) * w + Math.abs(s) * h); return [x - c * l, y - s * l, 2 * c * l, 2 * s * l];
}
type Pen = OffscreenCanvasRenderingContext2D;
/** What the canvas fills with, for copy `n` of a shape with this box. */
export function style(g: Pen, ink: Ink, n: number, box: () => Box): string | CanvasGradient {
  const c = slice(ink.colour, n), o = slice(ink.opacity, n);
  if (!ink.gradient) return css(c, o);
  const [x, y, u, v] = span(ink.gradient, box()), how = ink.gradient.how, r = how === 'Linear' ? g.createLinearGradient(x, y, x + u, y + v) : how === 'Radial' ? g.createRadialGradient(x, y, 0, x, y, u) : g.createConicGradient(u, x, y);
  r.addColorStop(0, css(c, o)); r.addColorStop(1, css(slice(ink.gradient.to, n), o)); return r;
}
export function pen(g: Pen, ink: Ink, n: number): number {
  const w = slice(ink.width, n);
  g.lineWidth = w; g.lineCap = ink.flat ? 'butt' : 'round'; g.lineJoin = ink.flat ? 'miter' : 'round'; g.miterLimit = 4;
  // A round end makes a piece longer by the width of the line. It is taken off, so a piece is as long as Dash says; at the least it is a dot.
  if (ink.dash > 0) { const on = ink.flat ? ink.dash : Math.max(1e-3, ink.dash - w); g.setLineDash([on, 2 * ink.dash - on]); g.lineDashOffset = -ink.phase * 2 * ink.dash; } else if (g.getLineDash().length) g.setLineDash([]);
  return w;
}

const empty = (v: unknown): boolean => Array.isArray(v) && !v.length;
const maker = (use: string, look: (ctx: Ctx, i: Record<string, Value>) => Omit<Ink, 'stamp'>, read = (ctx: Ctx, i: Record<string, Value>) => { const k = look(ctx, i); return { ...k, none: [k.colour, k.opacity, k.width, k.gradient?.to].some(empty) }; }): Maker<{ ink: Ink }> => ({
  use: `artlux/${use}@1`, make: (ctx, i) => ({ ink: { ...read(ctx, i), stamp: stamp() } }),
  // The same object as before: shapes keep it, and see by its stamp that it is new.
  update(ctx, s, i) { const n = read(ctx, i); delete s.ink.gradient; delete s.ink.soft; Object.assign(s.ink, n, { stamp: stamp() }); },
  gives: s => s.ink,
});
const share = (v: Value | undefined): number | number[] => numbers(v, 1, 0, 1);
export const paints: Maker<any>[] = [
  maker('fill-paint', (_, i) => ({ ...plain, colour: colours(i.Colour, WHITE), opacity: share(i.Opacity) })),
  maker('stroke', (_, i) => ({ ...plain, kind: 'stroke', colour: colours(i.Colour, WHITE), opacity: share(i.Opacity), width: numbers(i.Width, 6, 0), dash: number(i.Dash, 0, 0), phase: number(i['Dash Phase'], 0) % 1, flat: i.Ends === 'Flat' })),
  maker('gradient-paint', (_, i) => ({ ...plain, colour: colours(i.From, WHITE), opacity: share(i.Opacity), gradient: { how: i.Kind === 'Radial' || i.Kind === 'Around' ? i.Kind : 'Linear', to: colours(i.To, BLACK), angle: number(i.Angle, 0) } })),
  { ...maker('soft', (ctx, i) => {
    const { stamp: _, ...ink } = ctx.get<Ink>(i.Paint) ?? plain, a = ink.soft, at = isPoint(i['Shadow At']) ? i['Shadow At'] : { x: 10, y: 10 }, s = { blur: number(i.Blur, 0, 0, 500), glow: number(i.Glow, 0, 0, 500), shadow: number(i.Shadow, 0, 0, 500), at };
    // One Soft after another: both count, the shadow of the last one that has one.
    return { ...ink, soft: a ? { blur: Math.hypot(a.blur, s.blur), glow: Math.max(a.glow, s.glow), ...(s.shadow > 0 ? { shadow: s.shadow, at } : { shadow: a.shadow, at: a.at }) } : s };
  }), copies: true },
];
