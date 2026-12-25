// The geometry of round things, in mm around the middle of the puck. Angles in degrees, 0 = up, clockwise: as the puck turns. Pure.
import type { Point } from '@artlux/ix-contracts';
import { LINE } from '../text.ts';

const RAD = Math.PI / 180;
export const at = (r: number, a: number): Point => ({ x: Math.sin(a * RAD) * r, y: -Math.cos(a * RAD) * r });
export const angleOf = (p: Point): number => Math.atan2(p.x, -p.y) / RAD;
/** -180 to 180. */
export const near0 = (a: number): number => ((a % 360) + 540) % 360 - 180;
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const n = (v: number) => (Math.round(v * 1000) / 1000 + 0).toString();
const xy = (p: Point) => `${n(p.x)} ${n(p.y)}`;
/** From `a` to `b`, clockwise. A whole turn needs two pieces: one arc from a point to itself is nothing. */
export function arc(r: number, a: number, b: number): string {
  const s = Math.min(360, b - a);
  if (s <= 0) return `M${xy(at(r, a))}`;
  if (s > 359.99) return `M${xy(at(r, a))}A${n(r)} ${n(r)} 0 1 1 ${xy(at(r, a + 180))}A${n(r)} ${n(r)} 0 1 1 ${xy(at(r, a))}`;
  return `M${xy(at(r, a))}A${n(r)} ${n(r)} 0 ${s > 180 ? 1 : 0} 1 ${xy(at(r, a + s))}`;
}
/** The same, anticlockwise: a text under the puck stands on it with its feet down. */
export const arcBack = (r: number, a: number, b: number): string => `M${xy(at(r, b))}A${n(r)} ${n(r)} 0 ${b - a > 180 ? 1 : 0} 0 ${xy(at(r, a))}`;

/** A piece of a ring, between two radii and two angles. */
export interface Sector { inner: number; outer: number; from: number; to: number }
/** Its outline, `gap` mm of air to its neighbours (the same at both ends, not a wedge), corners rounded. A whole ring has no ends. */
export function sector({ inner, outer, from, to }: Sector, gap: number, corner: number): string {
  if (to - from > 359.99) return `${arc(outer, 0, 360)}Z${arc(inner, 0, 360)}Z`;
  const g = gap / 2, c = Math.min(corner, (outer - inner) / 2 - 0.1), turn = (d: number, r: number) => Math.asin(clamp(d / r, -1, 1)) / RAD, along = (r: number) => Math.sqrt(Math.max(0, r * r - (g + c) ** 2));
  const o = turn(g + c, outer - c), i = turn(g + c, inner + c), far = Math.hypot(along(outer - c), g), close = Math.hypot(along(inner + c), g), of = turn(g, far), oc = turn(g, close);
  const wide = to - from - 2 * o > 180 ? 1 : 0, thin = to - from - 2 * i > 180 ? 1 : 0, C = `A${n(c)} ${n(c)} 0 0 1 `;
  return `M${xy(at(close, from + oc))}L${xy(at(far, from + of))}${C}${xy(at(outer, from + o))}A${n(outer)} ${n(outer)} 0 ${wide} 1 ${xy(at(outer, to - o))}${C}${xy(at(far, to - of))}L${xy(at(close, to - oc))}${C}${xy(at(inner, to - i))}A${n(inner)} ${n(inner)} 0 ${thin} 0 ${xy(at(inner, from + i))}${C}${xy(at(close, from + oc))}Z`;
}
/** Is this point in the piece, `air` mm from its border? */
export function within(s: Sector, p: Point, air = 0): boolean {
  const r = Math.hypot(p.x, p.y);
  if (r < s.inner + air || r > s.outer - air) return false;
  if (s.to - s.from > 359.99) return true;
  const half = (s.to - s.from) / 2, off = Math.abs(near0(angleOf(p) - (s.from + s.to) / 2));
  return off <= half && Math.sin(Math.min(90, half - off) * RAD) * r >= air;
}
/** How wide a text of so many lines may be in a piece, upright, with its middle at `c`. */
export function roomIn(s: Sector, c: Point, lines: number, size: number, air: number): number {
  const h = lines * LINE * size * 0.86 / 2;
  const fits = (w: number) => { for (const x of [-w, 0, w]) for (const y of [-h, 0, h]) if (!within(s, { x: c.x + x, y: c.y + y }, air)) return false; return true; };
  let lo = 0, hi = s.outer;
  if (!fits(0)) return 0;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
  return lo * 2;
}

/** Around the puck: the middle of the free part and how much of the circle it is. */
export interface Arc { mid: number; span: number }
/** The angles of `count` things, the first at the left end. On a whole ring the first is at the top, and two stand left and right. */
export function angles(count: number, { mid, span }: Arc): number[] {
  if (span > 359.99) { const first = count === 2 ? 270 : 0; return Array.from({ length: count }, (_, i) => near0(mid + first + i * 360 / count)); }
  return Array.from({ length: count }, (_, i) => mid + (i + 0.5) * span / count - span / 2);
}
export interface Cell { x: number; y: number; w: number; h: number }
/** The middle of a box in this direction whose nearest point to the puck is `r` away. */
export function outside(w: number, h: number, a: number, r: number): Cell {
  const u = at(1, a); let lo = 0, hi = r + w + h;
  for (let i = 0; i < 30; i++) { const d = (lo + hi) / 2, dx = Math.max(0, Math.abs(u.x * d) - w / 2), dy = Math.max(0, Math.abs(u.y * d) - h / 2); if (Math.hypot(dx, dy) < r) lo = d; else hi = d; }
  return { x: u.x * hi, y: u.y * hi, w, h };
}
export const apart = (a: Cell, b: Cell, gap: number): boolean => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + gap || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 + gap;
export const farthest = (c: Cell): number => Math.hypot(Math.abs(c.x) + c.w / 2, Math.abs(c.y) + c.h / 2);
export const nearest = (c: Cell): number => Math.hypot(Math.max(0, Math.abs(c.x) - c.w / 2), Math.max(0, Math.abs(c.y) - c.h / 2));
