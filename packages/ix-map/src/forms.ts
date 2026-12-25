// The outline of a slice that is no rectangle. Pure. It is written as what every version reads: the slice takes the box around the outline, and a mask keeps only what is inside.
import type { Piece } from '@artlux/ix-contracts';
import type { Size, Spot } from './mapping.ts';

type Box = [x: number, y: number, w: number, h: number];
/** The engine takes 256 points for one shape (pieces.rs); a cut and a hole add some. */
export const MOST_SPOTS = 200;
/** What one clicks, and what is round: beyond this not every point has a handle. */
export const MANY = 16;
const HAIR = 1e-6, THIN = 1e-3;
const near = (a: Spot, b: Spot, d = 1e-7) => Math.abs(a[0] - b[0]) <= d && Math.abs(a[1] - b[1]) <= d;
const mix = (a: Spot, b: Spot, t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Shorter in the file, and still far finer than a pixel. 0 and 1 stay what they are. */
const short = (v: number) => Math.round(v * 1e7) / 1e7;
const signed = (s: readonly Spot[]) => s.reduce((a, [x, y], k) => { const [u, v] = s[(k + 1) % s.length]!; return a + x * v - u * y; }, 0) / 2;
export const areaOf = (s: readonly Spot[]) => Math.abs(signed(s));
export function boxOf(s: readonly Spot[]): Box { let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity; for (const [x, y] of s) { l = Math.min(l, x); t = Math.min(t, y); r = Math.max(r, x); b = Math.max(b, y); } return [l, t, r - l, b - t]; }

/** The outline of a slice, in places of its part: one shape that is kept and reaches all four sides of the box. Null: a rectangle, also one with a mask of another kind. */
export function shapeOf({ projMask: m }: Pick<Piece, 'projMask'>): Spot[] | null {
  const s = m?.keep && m.polys.length === 1 ? m.polys[0]! : null; if (!s || s.length < 3) return null;
  const [x, y, w, h] = boxOf(s); return Math.abs(x) < HAIR && Math.abs(y) < HAIR && Math.abs(w - 1) < HAIR && Math.abs(h - 1) < HAIR ? s : null;
}
/** From places of the picture to places of a box in it, and back. */
export const inBox = (s: readonly Spot[], [x, y, w, h]: Readonly<Box>): Spot[] => s.map(([a, b]) => [Math.min(1, Math.max(0, short((a - x) / w))), Math.min(1, Math.max(0, short((b - y) / h)))]);
export const ofBox = (s: readonly Spot[], [x, y, w, h]: Readonly<Box>): Spot[] => s.map(([a, b]) => [x + a * w, y + b * h]);
export const square = ([x, y, w, h]: Readonly<Box>): Spot[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** Even-odd, as it is drawn. */
export function insideOf(s: readonly Spot[], [x, y]: Spot): boolean {
  let on = false; for (let i = 0, j = s.length - 1; i < s.length; j = i++) { const [a, b] = s[i]!, [c, d] = s[j]!; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) on = !on; } return on;
}
/** Which points are at one place: they move together. A hole hangs on its outline by a line that goes there and back. */
export const twins = (s: readonly Spot[], i: number): number[] => s.flatMap((p, k) => (near(p, s[i]!) ? [k] : []));
/** The points one can take: each place once. */
export const places = (s: readonly Spot[]): number[] => s.flatMap((p, i) => (s.findIndex(q => near(p, q)) === i ? [i] : []));
/** The sides one sees, by the point they begin at: not those that go there and back. */
export const sides = (s: readonly Spot[]): number[] => s.flatMap((a, i) => { const b = s[(i + 1) % s.length]!; return near(a, b) || s.some((c, k) => near(c, b) && near(s[(k + 1) % s.length]!, a)) ? [] : [i]; });

const turn = (a: Spot, b: Spot, c: Spot) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** Really across one another: to touch is no crossing, and what lies nearer to the other line than a millionth of the picture touches it. */
export function across(a: Spot, b: Spot, c: Spot, d: Spot): Spot | null {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, p = turn(a, b, c) / l, q = turn(a, b, d) / l, r = turn(c, d, a) / m, s = turn(c, d, b) / m, e = HAIR; if (!((p > e && q < -e) || (p < -e && q > e)) || !((r > e && s < -e) || (r < -e && s > e))) return null;
  return mix(a, b, r / (r - s));
}
/** The first two sides that cross, and where. `open`: it is still drawn, and has no last side. */
export function crossing(s: readonly Spot[], open = false): { i: number; j: number; at: Spot } | null {
  const n = open ? s.length - 1 : s.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!open && !i && j === n - 1) continue; const at = across(s[i]!, s[i + 1]!, s[j]!, s[(j + 1) % s.length]!); if (at) return { i, j, at }; }
  return null;
}
/** A line drawn by hand that runs over itself: the largest loop is what was meant. */
export function uncross(s: Spot[]): Spot[] {
  let out = s; for (let n = 0; n < 60; n++) { const c = crossing(out); if (!c) break; const a = [c.at, ...out.slice(c.i + 1, c.j + 1)], b = [...out.slice(0, c.i + 1), c.at, ...out.slice(c.j + 1)]; out = areaOf(a) > areaOf(b) ? a : b; } return out;
}
/** Inside the picture, no place twice in a row. */
export function clean(s: readonly Spot[]): Spot[] { const l = s.map(([x, y]): Spot => [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]); return l.filter((p, i) => !near(p, l[(i + l.length - 1) % l.length]!)); }
/** Why it cannot be a slice, in words. `size`: the pixels of the picture. */
export function wrongForm(s: readonly Spot[], size: Size): string | null {
  const [, , w, h] = boxOf(s);
  return places(s).length < 3 ? 'It needs three points' : s.length > MOST_SPOTS ? `${MOST_SPOTS} points at most` : w < Math.max(THIN, 2 / size.width) || h < Math.max(THIN, 2 / size.height) || areaOf(s) * size.width * size.height < 4 ? 'It is too small' : crossing(s) ? 'Its sides must not cross' : null;
}

// ── drawing ──
/** In a box, from the top round. As many points as it needs to be round to a quarter of a pixel. */
export function ellipse([x, y, w, h]: Readonly<Box>, size: Size): Spot[] {
  const r = Math.max(2, w * size.width / 2, h * size.height / 2), n = 8 * Math.min(20, Math.max(3, Math.ceil(Math.PI / Math.acos(1 - 0.25 / r) / 8)));
  // Its four outer points are exact: they are the sides of its box.
  return Array.from({ length: n }, (_, k) => { const q = k % (n / 4) === 0 ? k / (n / 4) : null, a = k / n * 2 * Math.PI, c = q === null ? Math.sin(a) : [0, 1, 0, -1][q]!, d = q === null ? -Math.cos(a) : [-1, 0, 1, 0][q]!; return [x + w * (1 + c) / 2, y + h * (1 + d) / 2]; });
}
/** What is left of a line when nothing moves further than `by` (Ramer, Douglas, Peucker). */
function fewer(s: Spot[], by: number): Spot[] {
  if (s.length < 3) return s; const a = s[0]!, b = s.at(-1)!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); let far = 0, at = 0;
  for (let i = 1; i < s.length - 1; i++) { const p = s[i]!, t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))) : 0, q = mix(a, b, t), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > far) { far = d; at = i; } }
  return far <= by ? [a, b] : [...fewer(s.slice(0, at + 1), by).slice(0, -1), ...fewer(s.slice(at), by)];
}
/** How sharp a point is, as an angle: 0 is straight on. */
const bendAt = (a: Spot, b: Spot, c: Spot) => { const p = Math.atan2(b[1] - a[1], b[0] - a[0]), q = Math.atan2(c[1] - b[1], c[0] - b[0]), d = Math.abs(p - q); return Math.min(d, 2 * Math.PI - d); };
const SHARP = Math.PI / 3.4;
/** What a hand drew around something: few points, with corners where it turned and round where it went round. `box`: the picture on the page, in pixels. */
export function free(trail: readonly Spot[], box: { w: number; h: number }, size: Size): Spot[] {
  const px = clean(trail).map(([x, y]): Spot => [x * box.w, y * box.h]); if (px.length < 3) return clean(trail);
  // Closed: from the point that is farthest from the beginning, so that neither end is a corner by chance.
  const far = px.reduce((b, p, i) => (Math.hypot(p[0] - px[0]![0], p[1] - px[0]![1]) > Math.hypot(px[b]![0] - px[0]![0], px[b]![1] - px[0]![1]) ? i : b), 0);
  let by = 2.5, keys: Spot[] = []; do { keys = uncross([...fewer(px.slice(0, far + 1), by).slice(0, -1), ...fewer([...px.slice(far), px[0]!], by).slice(0, -1)]); by *= 1.5; } while (keys.length > 24);
  // The hand begins and ends beside itself: two points on one spot are one.
  keys = keys.filter((p, i) => { const q = keys[(i + 1) % keys.length]!; return keys.length < 4 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 5; });
  const n = keys.length, at = (i: number) => keys[(i + n) % n]!, sharp = keys.map((p, i) => bendAt(at(i - 1), p, at(i + 1)) > SHARP), all = sharp.every(Boolean), out: Spot[] = [], steps = Math.max(2, Math.min(8, Math.floor(160 / n)));
  for (let i = 0; i < n; i++) {
    const a = at(i), b = at(i + 1); out.push(a); const long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (all || (sharp[i] && sharp[(i + 1) % n]) || long < 6) continue;
    // Through all points; a corner has no tangent, and none reaches further than its own side.
    const reach = (p: Spot, q: Spot, on: boolean): Spot => { const v: Spot = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...v); return on || !l ? [0, 0] : [v[0] / l * long, v[1] / l * long]; }, u = reach(at(i - 1), b, sharp[i]!), v = reach(a, at(i + 2), sharp[(i + 1) % n]!);
    for (let k = 1; k < steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2]; out.push([0, 1].map(c => h[0]! * a[c]! + h[1]! * u[c]! + h[2]! * b[c]! + h[3]! * v[c]!) as Spot); }
  }
  const [x, y] = [size.width, size.height]; return clean(uncross(clean(out.map(([a, b]): Spot => [Math.round(a / box.w * x * 4) / 4 / x, Math.round(b / box.h * y * 4) / 4 / y]))));
}

// ── changing ──
/** What lies on the left of a line from a to b, as one goes (`side` 1), or on the right (-1). */
export function half(s: readonly Spot[], a: Spot, b: Spot, side: 1 | -1): Spot[] {
  const d = s.map(p => -turn(a, b, p) * side), out: Spot[] = [];
  s.forEach((p, i) => { const k = (i + 1) % s.length; if (d[i]! >= 0) out.push(p); if ((d[i]! > 0 && d[k]! < 0) || (d[i]! < 0 && d[k]! > 0)) out.push(mix(p, s[k]!, d[i]! / (d[i]! - d[k]!))); }); return clean(out);
}
// ── cut, with everything that is in it ──
/** The outline and each hole by itself, without the lines that go there and back. */
export function loopsOf(s: readonly Spot[]): Spot[][] {
  const n = s.length; if (n < 3) return [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (near(s[j]!, s[(i + 1) % n]!) && near(s[(j + 1) % n]!, s[i]!)) return [...loopsOf(s.slice(i + 1, j)), ...loopsOf([...s.slice(j + 1), ...s.slice(0, i)])];
  return [[...s]];
}
/** What of these loops lies on one side of the line from a to b (as `half`), as loops again. Along the line there is light between the 1st and the 2nd place where it meets a side, the 3rd and the 4th, and so on:
 *  so what hangs together only by the line falls apart, and it does not matter which way round a hole was drawn. */
export function cutLoops(loops: readonly Spot[][], a: Spot, b: Spot, side: 1 | -1): Spot[][] {
  const out: Spot[][] = [], runs: Spot[][] = [], d = (p: Spot) => -turn(a, b, p) * side, on = (p: Spot) => (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
  for (const s of loops) {
    const n = s.length, far = s.map(d), first = s.findIndex((_, i) => !(far[i]! > 0) && far[(i + 1) % n]! > 0); if (first < 0) { if (far[0]! > 0) out.push(s); continue; }
    const meet = (i: number, j: number) => mix(s[i]!, s[j]!, far[i]! / (far[i]! - far[j]!)); let run: Spot[] | null = null;
    for (let k = 0; k < n; k++) { const i = (first + k) % n, j = (i + 1) % n, from = far[i]! > 0, to = far[j]! > 0; if (!from && to) run = [meet(i, j)]; if (to) run!.push(s[j]!); else if (from) { run!.push(meet(i, j)); runs.push(run!); run = null; } }
  }
  const ends = runs.flatMap((r, run) => [{ run, last: 0, t: on(r[0]!) }, { run, last: 1, t: on(r.at(-1)!) }]).sort((p, q) => p.t - q.t), beside = new Map(ends.map((e, i) => [e.run * 2 + e.last, ends[i ^ 1]!])), done = new Set<number>();
  runs.forEach((_, k) => { if (done.has(k)) return; const loop: Spot[] = []; let run = k, back = false; do { done.add(run); loop.push(...back ? [...runs[run]!].reverse() : runs[run]!); const e: (typeof ends)[number] = beside.get(run * 2 + (back ? 0 : 1))!; run = e.run; back = e.last === 1; } while (run !== k); out.push(loop); });
  return out.map(clean).filter(s => places(s).length > 2 && areaOf(s) > 1e-9);
}
/** A place that is surely inside: in the widest part of the highest stripe between two points. */
export function inner(s: readonly Spot[]): Spot {
  const ys = s.map(p => p[1]).sort((a, b) => a - b); let y = ys[0]!, high = -1; ys.forEach((v, i) => { if (i && v - ys[i - 1]! > high) { high = v - ys[i - 1]!; y = (v + ys[i - 1]!) / 2; } });
  const xs = s.flatMap(([a, b], i) => { const [c, d] = s[(i + 1) % s.length]!; return b > y !== d > y ? [(c - a) * (y - b) / (d - b) + a] : []; }).sort((a, b) => a - b); let x = xs[0] ?? 0, wide = -1; for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > wide) { wide = xs[i + 1]! - xs[i]!; x = (xs[i]! + xs[i + 1]!) / 2; } return [x, y];
}
/** Of loops: each piece by itself, with its holes joined to it. What is too small for a slice is left out. Text: why not. */
export function piecesOfLoops(loops: readonly Spot[][], size: Size): Spot[][] | string {
  const all = loops.map(s => ({ s, area: areaOf(s), at: inner(s) })).sort((p, q) => q.area - p.area), around = all.map((p, i) => all.slice(0, i).filter(q => insideOf(q.s, p.at))), out: Spot[][] = [];
  for (const [i, p] of all.entries()) {
    if (around[i]!.length % 2) continue; const [, , w, h] = boxOf(p.s); if (w < THIN || h < THIN || p.area * size.width * size.height < 4) continue;
    let s: Spot[] = p.s; for (const [k, q] of all.entries()) if (around[k]!.length === around[i]!.length + 1 && around[k]!.at(-1) === p) { const r = holed(s, q.s); if (typeof r === 'string') return /points at most/.test(r) ? r : 'The line runs too close to a hole'; s = r; }
    if (s.length > MOST_SPOTS) return `${MOST_SPOTS} points at most`; out.push(s);
  }
  return out;
}
/** Two shapes have nothing in common. */
export function apart(p: readonly Spot[], q: readonly Spot[]): boolean {
  const looks = (s: readonly Spot[]) => [inner(s), ...s, ...s.map((a, i) => mix(a, s[(i + 1) % s.length]!, 0.5))];
  return !p.some((a, i) => q.some((c, k) => across(a, p[(i + 1) % p.length]!, c, q[(k + 1) % q.length]!))) && !looks(p).some(a => insideOf(q, a)) && !looks(q).some(a => insideOf(p, a));
}
/** All of its sides run along the box. How often it goes round says if the inside is light: an old hole may go the same way as its outline. */
export const boxTimes = (s: readonly Spot[]): number | null => (s.every((a, i) => { const b = s[(i + 1) % s.length]!; return [0, 1].some(k => [0, 1].some(v => Math.abs(a[k]! - v) < 1e-9 && Math.abs(b[k]! - v) < 1e-9)); }) ? Math.round(areaOf(s)) : null);
/** Without a hole in it. One outline: it goes to the hole and back on the same line, which no picture shows. Text: why not. */
export function holed(s: readonly Spot[], hole: readonly Spot[]): Spot[] | string {
  let h = clean(hole); if (places(h).length < 3) return 'It needs three points'; if (crossing(h)) return 'Its sides must not cross';
  // The other way round than the outline: then the area of the whole is what is lit.
  if (signed(h) * signed(s) > 0) h = [...h].reverse();
  const cuts = (a: Spot, b: Spot, l: readonly Spot[]) => l.some((p, i) => across(a, b, p, l[(i + 1) % l.length]!));
  if (!h.every((p, i) => insideOf(s, p) && !cuts(p, h[(i + 1) % h.length]!, s)) || s.some(p => insideOf(h, p))) return 'Draw it inside the slice';
  const ways = s.flatMap((p, i) => h.map((q, k) => ({ i, k, far: Math.hypot(p[0] - q[0], p[1] - q[1]) }))).sort((a, b) => a.far - b.far), way = ways.find(({ i, k }) => { const m = mix(s[i]!, h[k]!, 0.5); return !cuts(s[i]!, h[k]!, s) && !cuts(s[i]!, h[k]!, h) && insideOf(s, m) && !insideOf(h, m); });
  if (!way) return 'Draw it further from the edge'; const { i, k } = way, out = [...s.slice(0, i + 1), ...h.slice(k), ...h.slice(0, k + 1), ...s.slice(i)]; return out.length > MOST_SPOTS ? `${MOST_SPOTS} points at most` : out;
}
/** Which points have a handle: all, or of something round its corners and some between them. They stay the same while one is pulled. */
export function handles(s: readonly Spot[]): number[] {
  const all = places(s); if (all.length <= MANY) return all;
  const n = s.length, sharp = all.filter(i => bendAt(s[(i + n - 1) % n]!, s[i]!, s[(i + 1) % n]!) > SHARP).slice(0, MANY), want = Math.max(4, 8 - sharp.length), keep = new Set(sharp), step = n / want;
  for (let k = 0; k < want; k++) { const i = Math.round(k * step) % n; if (all.includes(i) && !sharp.some(k => Math.min(Math.abs(k - i), n - Math.abs(k - i)) < step * 0.4)) keep.add(i); }
  return [...keep].sort((a, b) => a - b);
}
/** How far each point goes along when one handle is pulled: all of the way at the hand, nothing at the next handle. A point with neighbours that are handles goes alone. */
export function along(s: readonly Spot[], grips: readonly number[], i: number): number[] {
  const n = s.length, out = Array<number>(n).fill(0); for (const k of twins(s, i)) out[k] = 1; if (grips.length === places(s).length) return out;
  const k = grips.indexOf(i), next = (d: 1 | -1) => { const g = grips[(k + d + grips.length) % grips.length]!; return ((g - i) * d + n) % n || n; };
  for (const d of [1, -1] as const) { const l = next(d); for (let j = 1; j < l; j++) out[((i + d * j) % n + n) % n] = (1 + Math.cos(Math.PI * j / l)) / 2; } return out;
}
/** As far as it can go: from a place where it can be towards one where it cannot. */
export function reach(from: Spot, to: Spot, can: (p: Spot) => boolean): Spot { let ok = 0, no = 1; for (let n = 0; n < 12; n++) { const t = (ok + no) / 2; if (can(mix(from, to, t))) ok = t; else no = t; } return ok ? mix(from, to, ok) : from; }
/** Pulled to another place, with what goes along. */
export const pulled = (s: readonly Spot[], grips: readonly number[], i: number, to: Spot): Spot[] => { const w = along(s, grips, i), d: Spot = [to[0] - s[i]![0], to[1] - s[i]![1]]; return s.map((p, k) => (w[k] ? [Math.min(1, Math.max(0, p[0] + d[0] * w[k]!)), Math.min(1, Math.max(0, p[1] + d[1] * w[k]!))] : p)); };
/** A point more on the side that begins at `i`. */
export const added = (s: readonly Spot[], i: number, at: Spot): Spot[] => [...s.slice(0, i + 1), at, ...s.slice(i + 1)];
/** One point less; of something round the arc around it, too. Null: nothing would be left. */
export function dropped(s: readonly Spot[], grips: readonly number[], i: number): Spot[] | null {
  const w = along(s, grips, i), out = clean(s.filter((_, k) => (w[k] ?? 0) < 0.5)); return places(out).length > 2 ? out : null;
}
