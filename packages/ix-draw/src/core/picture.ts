// What a picture value is made of, and where a finger on it lies on its parts. Values come from a graph that anybody may have written: a broken part is left out.
import type { Colour, Picture, Point, Transform, Value } from '@artlux/ix-contracts';
import { BENT } from './bends.ts';
import { num } from './copies.ts';

export interface Size { w: number; h: number }
/** Less than this nobody sees. */
export const VISIBLE = 0.002;
export const isPicture = (v: unknown): v is Picture => typeof v === 'object' && v !== null && !Array.isArray(v) && 'kind' in v && v.kind !== 'ref' && v.kind !== 'transform';
export const mixed = (p: Picture): boolean => p.kind === 'mix' || p.kind === 'placed' || p.kind === 'stack' || p.kind === 'fill';
export const colourOf = (c: unknown): Colour | null => { const x = c as Colour | null; return typeof x === 'object' && x !== null && Number.isFinite(x.r) && Number.isFinite(x.g) && Number.isFinite(x.b) ? x : null; };
export const matrixOf = (t: unknown): number[] | null => { const m = (t as Transform | null | undefined)?.m; return Array.isArray(m) && m.length === 16 && m.every(Number.isFinite) ? m : null; };
/** 0 to 1. */
export const share = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
/** What it is made of; `wrong`: a part of it is no picture, or stands nowhere. */
export function partsOf(p: Picture): { parts: { picture: Picture; opacity: number }[]; wrong: boolean } {
  const one = (x: unknown, opacity = 1) => isPicture(x) ? [{ picture: x, opacity }] : [];
  switch (p.kind) {
    case 'mix': { const k = share(p.amount); return { parts: [...one(p.a, 1 - k), ...one(p.b, k)], wrong: [p.a, p.b].some(x => x != null && !isPicture(x)) }; }
    case 'placed': return matrixOf(p.transform) ? { parts: one(p.picture), wrong: !isPicture(p.picture) } : { parts: [], wrong: true };
    case 'stack': { const l: unknown[] = Array.isArray(p.layers) ? p.layers : []; return { parts: l.flatMap(x => { const y = x as { picture?: unknown; opacity?: unknown } | null; return one(y?.picture, share(y?.opacity)); }), wrong: !Array.isArray(p.layers) || l.some(x => !isPicture((x as { picture?: unknown } | null)?.picture)) }; }
    case 'fill': return { parts: [], wrong: !colourOf(p.colour) };
    default: return { parts: [], wrong: false };
  }
}

/** The pictures that a picture is made of, mixes opened, each once. */
export function leavesOf(p: Picture): Picture[] {
  const out: Picture[] = [], seen = new Set<Picture>(), todo = [p];
  for (let x; (x = todo.pop());) { if (seen.has(x)) continue; seen.add(x); if (!mixed(x)) out.push(x); else for (const y of partsOf(x).parts.reverse()) todo.push(y.picture); }
  return out;
}

// ── Fingers ── in units from the middle, y down, 1000 = the height of the picture they lie on.
/** `at` on a frame, for a picture that stands whole in its middle. */
export const fitted = (at: Point, frame: Size, p: Size): Point => { const k = Math.min(frame.w / p.w, frame.h / p.h), by = frame.h / (p.h * k); return { x: at.x * by, y: at.y * by }; };
/** `at`, for what a Transform moved. Null: it is flattened, nothing of it can be touched. */
export function unmoved(at: Point, t: unknown): Point | null {
  const m = matrixOf(t); if (!m) return null;
  const a = m[0]!, b = m[2]!, c = m[8]!, d = m[10]!, k = a * d - b * c, x = at.x - m[12]!, y = at.y - m[14]!;
  return Math.abs(k) > 1e-12 ? { x: (d * x - c * y) / k, y: (a * y - b * x) / k } : null;
}

/** One touch looks at so many places at most. */
export const STEPS = 512;
/** Two places that nobody can tell apart have the same name. */
export const placeOf = (at: Point): string => `${Math.round(at.x * 20)} ${Math.round(at.y * 20)}`;
type Input = Record<string, Value>;
export interface Through { pin: string; at: Point }
const repeat = (v: number) => v - Math.floor(v), mirror = (v: number) => 1 - Math.abs(((v % 2) + 2) % 2 - 1), inside = (at: Point, wide: number): boolean => Math.abs(at.x) <= 500 * wide && Math.abs(at.y) <= 500;
/** Two pictures, the second lies over the first and covers it, as `cover` in shaders/fx.ts. `amount`: how much of the second is seen. */
const two = (i: Input, at: Point, wide: number, other: number): Through[] => {
  const k = Math.min(1, other / wide), amount = share(num(i.Fader, 0, 0.5)), over: Through = { pin: 'Picture 2', at: { x: at.x * k, y: at.y * k } };
  return [...(amount > VISIBLE ? [over] : []), { pin: 'Picture', at }];
};
/** Filters that move a picture, and those with two: where a finger on them lies on their pins, the one that is asked first first. `wide`: width / height of the filter, `other`: of its Picture 2. All others: the same place of the first picture. */
export const THROUGH: Record<string, (i: Input, at: Point, wide: number, other: number) => Through[]> = {
  'artlux/transform-fx@1': (i, at, wide) => {
    const zoom = Math.max(0.001, num(i.Zoom, 0, 1)), a = num(i.Turn, 0, 0) * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), x = at.x / zoom, y = -at.y / zoom, u = (c * x - s * y + num(i.X, 0, 0)) / 1000 / wide + 0.5, v = (s * x + c * y - num(i.Y, 0, 0)) / 1000 + 0.5, f = i.Outside === 'Repeat' ? repeat : i.Outside === 'Mirror' ? mirror : null;
    if (!f && (u < 0 || u > 1 || v < 0 || v > 1)) return [];
    return [{ pin: 'Picture', at: { x: ((f ? f(u) : u) - 0.5) * 1000 * wide, y: (0.5 - (f ? f(v) : v)) * 1000 } }];
  },
  ...BENT,
  'artlux/kaleidoscope-fx@1': (i, at, wide) => {
    const s = Math.PI / Math.min(64, Math.max(1, Math.floor(num(i.Slices, 0, 6) + 0.5))), zoom = Math.max(0.01, num(i.Zoom, 0, 1)), far = Math.hypot(at.x, at.y) / zoom / 1000, r = Math.atan2(at.x, -at.y) - repeat(num(i.Turn, 0, 0)) * Math.PI * 2 + s, a = Math.abs(r - Math.floor(r / (2 * s)) * 2 * s - s);
    return [{ pin: 'Picture', at: { x: (mirror(far * Math.sin(a) / wide + 0.5) - 0.5) * 1000 * wide, y: (0.5 - mirror(far * Math.cos(a) + 0.5)) * 1000 } }];
  },
  'artlux/blend-fx@1': two,
  // In spots: that of which more is seen is asked first.
  'artlux/dissolve-fx@1': (i, at, wide, other) => { const l = two(i, at, wide, other), k = share(num(i.Fader, 0, 0.5)); return k >= 0.5 ? l : l.reverse(); },
};
/** The parts of a mix under a finger, the one that is asked first first. `sizeOf`: null, that part is not there. `part`: where it stands in the mix; `want`: only the one that stands there.
 *  A part that comes again at the same place is given once, and `left` bounds the whole walk: parts can be shared again and again. */
export interface Under { picture: Picture; at: Point; part: string }
export function under(p: Picture, at: Point, frame: Size, sizeOf: (p: Picture) => Size | null, want?: string, left = { n: STEPS }): Under[] {
  const out: Under[] = [], been = new Map<Picture, Set<string>>();
  const go = (x: Picture, at: Point, part: string, deep: number): void => {
    if (deep > 12 || want !== undefined && want !== part && !want.startsWith(`${part}.`) || --left.n < 0) return;
    if (want === undefined) { const k = placeOf(at); let l = been.get(x); if (!l) been.set(x, l = new Set()); if (l.has(k)) return; l.add(k); }
    if (!mixed(x)) { const s = sizeOf(x); if (!s) return; const q = fitted(at, frame, s); if (inside(q, s.w / s.h)) out.push({ picture: x, at: q, part }); return; }
    // Of a fade only one: a finger belongs to what comes, or to what goes.
    if (x.kind === 'mix') { const b = share(x.amount) >= 0.5, y = b ? x.b : x.a; if (isPicture(y)) go(y, at, `${part}.${b ? 1 : 0}`, deep + 1); return; }
    const { parts } = partsOf(x);
    if (x.kind === 'placed') { const a = unmoved(at, x.transform); if (a && parts[0]) go(parts[0].picture, a, `${part}.0`, deep + 1); return; }
    for (let i = parts.length - 1; i >= 0 && left.n > 0; i--) if (parts[i]!.opacity > VISIBLE) go(parts[i]!.picture, at, `${part}.${i}`, deep + 1);
  };
  go(p, at, '', 0);
  return out;
}
