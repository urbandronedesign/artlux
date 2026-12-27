// Places, sizes and lists in the plane: 0, 0 is the middle, x right, y down, 1000 units are the height of the picture. No drawing here.
import type { Colour, Point, Transform, Value } from '@artlux/ix-contracts';

/** As the canvas counts: x' = a x + c y + e, y' = b x + d y + f. */
export type Mat = readonly [a: number, b: number, c: number, d: number, e: number, f: number];
export const SAME: Mat = [1, 0, 0, 1, 0, 0];
export const times = (p: Mat, q: Mat): Mat => p === SAME ? q : q === SAME ? p : [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
export const moved = (m: Mat, x: number, y: number): Mat => x || y ? [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] : m;
export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
/** Null: it is flattened to a line or a dot, nothing of it can be seen or touched. */
export function inverse(m: Mat): Mat | null {
  const k = m[0] * m[3] - m[1] * m[2]; if (!(Math.abs(k) > 1e-12)) return null;
  return [m[3] / k, -m[1] / k, -m[2] / k, m[0] / k, (m[2] * m[5] - m[3] * m[4]) / k, (m[1] * m[4] - m[0] * m[5]) / k];
}
/** How much larger it makes things, on average. */
export const grows = (m: Mat): number => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
/** A Transform lies on the table: its x and z are our x and y (values.ts). A broken number would spoil the whole sheet, so it counts as nothing. */
export function flat(v: Value | undefined): Mat {
  const m = (v as Transform | null)?.m; if (!Array.isArray(m)) return SAME;
  const r: Mat = [m[0]!, m[2]!, m[8]!, m[10]!, m[12]!, m[14]!];
  return r.every(Number.isFinite) ? r : SAME;
}

// ── Lists ── how many copies: core/copies.ts.
/** The place of copy `i`. A Mat is an array itself, so `slice` would take it apart. */
export const stand = (p: Mat | Mat[], i: number): Mat => typeof p[0] === 'number' ? p as Mat : (p as Mat[])[i % p.length]!;
export const slice = <T>(v: T | T[], i: number): T => Array.isArray(v) ? v[i % v.length] as T : v;

/** The same value, also in another object. Long lists count as others: to compare them costs what it would save. */
const equal = (a: unknown, b: unknown, deep = 0): boolean => {
  if (Object.is(a, b)) return true; if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || deep > 6) return false;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.length <= 64 && a.every((v, k) => equal(v, b[k], deep + 1));
  const k = Object.keys(a), o = b as Record<string, unknown>; return k.length === Object.keys(b).length && k.every(x => x in o && equal((a as Record<string, unknown>)[x], o[x], deep + 1));
};
/** Nothing but its place is another. */
export const onlyMoved = (a: Record<string, unknown>, b: Record<string, unknown> | null): boolean => { if (!b) return false; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 'Transform' && k !== 'At' && !equal(a[k], b[k])) return false; return true; };

export const numbers = (v: Value | undefined, or: number, min = -Infinity, max = Infinity): number | number[] => {
  const one = (x: Value | undefined): number => typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : or;
  return Array.isArray(v) ? v.map(one) : one(v);
};
export const number = (v: Value | undefined, or: number, min = -Infinity, max = Infinity): number => slice(numbers(v, or, min, max), 0) ?? or;
export const isPoint = (v: unknown): v is Point => typeof v === 'object' && v !== null && Number.isFinite((v as Point).x) && Number.isFinite((v as Point).y);
export const points = (v: Value | undefined, x = 0, y = 0): Point | Point[] => { const one = (p: unknown): Point => isPoint(p) ? p : { x, y }; return Array.isArray(v) ? v.map(one) : one(v); };
export const colours = (v: Value | undefined, or: Colour): Colour | Colour[] => { const one = (c: unknown): Colour => typeof c === 'object' && c !== null && Number.isFinite((c as Colour).r) && Number.isFinite((c as Colour).g) && Number.isFinite((c as Colour).b) ? c as Colour : or; return Array.isArray(v) ? v.map(one) : one(v); };
export const css = (c: Colour, opacity = 1): string => `rgb(${(c.r * 255).toFixed(1)} ${(c.g * 255).toFixed(1)} ${(c.b * 255).toFixed(1)} / ${opacity.toFixed(4)})`;

// ── Boxes ── what a thing covers, so that only this is drawn again and sent to the graphics card.
export interface Box { x0: number; y0: number; x1: number; y1: number }
export const boxOf = (x: number, y: number, w: number, h: number): Box => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
export const grown = (b: Box, by: number): Box => ({ x0: b.x0 - by, y0: b.y0 - by, x1: b.x1 + by, y1: b.y1 + by });
export const joined = (a: Box | null, b: Box): Box => a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : b;
export const cut = (a: Box, b: Box): Box | null => { const r = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }; return r.x1 > r.x0 && r.y1 > r.y0 ? r : null; };
export const meets = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
export function seen(m: Mat, b: Box): Box {
  const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, w = (b.x1 - b.x0) / 2, h = (b.y1 - b.y0) / 2, [cx, cy] = apply(m, x, y), rx = Math.abs(m[0]) * w + Math.abs(m[2]) * h, ry = Math.abs(m[1]) * w + Math.abs(m[3]) * h;
  return { x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: cy + ry };
}
