// Slices of any shape: drawn, changed, cut in two, and pulled on the wall. Pure.
// THE RULE: what is inside stays where it is on the wall. The box around the shape grows and shrinks with its points, and its bend goes on beyond it: so nothing jumps.
import { inputOf, MAX_PIECES } from '@artlux/ix-contracts';
import type { Mapping, Piece } from '@artlux/ix-contracts';
import { applyH, evalBezier, squareToQuad } from './show.js';
import { cutFrom, fit, formFrom, lieOf, newSlice, partOf, sliceName, stretch, takesAll, unplaced, wholeOf } from './cut.ts';
import type { Part } from './cut.ts';
import { apart, areaOf, boxOf, clean, cutLoops, half, handles, holed, inBox, loopsOf, MANY, MOST_SPOTS, ofBox, piecesOfLoops, places, reach, shapeOf, square, twins, along, sides, crossing, insideOf } from './forms.ts';
import { onProjector, toCurve } from './mapping.ts';
import type { Size, Spot } from './mapping.ts';
import { piecesOf, write } from './pieces.ts';
import type { Change, Lay } from './pieces.ts';

/** The outline in places of the picture: its shape, or its four corners. */
export const formOf = (p: Piece): Spot[] => { const s = shapeOf(p); return s ? ofBox(s, partOf(p)) : square(partOf(p)); };
/** Beyond this a corner of the box is of no use to any projector. */
const FAR = 4;
type Bend = Pick<Mapping, 'cornerPin' | 'warp'>;
const pinOf = ([tl, tr, br, bl]: Spot[]): Mapping['cornerPin'] => ({ tl: tl!, tr: tr!, br: br!, bl: bl! });
const good = (l: readonly Spot[]) => l.every(p => p.every(v => Number.isFinite(v) && Math.abs(v) <= FAR));
/** The bend of a box that reaches beyond the old one. Null: it would lie behind the projector, or far out. */
export function goesOn(m: Bend, [x, y, w, h]: Part): Bend | null {
  if (m.warp) {
    const n = m.warp.points, rows = [0, 1, 2, 3].map(j => stretch(n.slice(j * 4, j * 4 + 4), x, x + w)), columns = [0, 1, 2, 3].map(i => stretch(rows.map(l => l[i]!), y, y + h)), points = [0, 1, 2, 3].flatMap(j => columns.map(c => c[j]!));
    return good(points) ? { cornerPin: pinOf([points[0]!, points[3]!, points[15]!, points[12]!]), warp: { points } } : null;
  }
  const c = through(squareToQuad(m.cornerPin), square([x, y, w, h])); return c && { cornerPin: pinOf(c) };
}
/** Places through a homography; null when one of them is on the other side of the horizon, or far out. */
function through(h: number[], l: Spot[]): Spot[] | null { const deep = l.map(([u, v]) => h[6]! * u + h[7]! * v + h[8]!), mid = h[6]! * 0.5 + h[7]! * 0.5 + h[8]!; if (deep.some(d => !(d * mid > 1e-9))) return null; const out = l.map(([u, v]) => applyH(h, u, v)); return good(out) ? out : null; }

/** Another outline for it, in places of the picture. The picture inside stays where it is on the wall. Null: its bend does not reach so far. */
export function withForm(p: Piece, form: readonly Spot[]): Piece | null {
  const box = fit(boxOf(form)), [x, y, w, h] = partOf(p), { part: _p, cornerPin: _c, warp: _w, projMask, ...rest } = p, local: Part = [(box[0] - x) / w, (box[1] - y) / h, box[2] / w, box[3] / h];
  const bend = unplaced(p) ? { cornerPin: lieOf(box) } : local.every((v, i) => Math.abs(v - (i > 1 ? 1 : 0)) < 1e-9) ? { cornerPin: p.cornerPin, ...p.warp && { warp: p.warp } } : goesOn(p, local);
  return bend && { ...rest, part: box, ...bend, projMask: { polys: [inBox(form, box)], keep: true } };
}
/** A form over what has a mask already: what the mask made dark stays dark. What it cuts becomes a hole. Text: why not. */
function stillDark(form: readonly Spot[], mask: Mapping['projMask'], part: Part): Spot[] | string {
  let out = [...form]; const no = 'A mask is in the way. Open Mask and press Reset first', polys = mask?.polys.filter(q => q.length > 2).map(q => ofBox(q, part)) ?? []; if (!polys.length) return out;
  if (mask!.keep) return polys.some(q => !crossing(q) && form.every(a => insideOf(q, a)) && typeof holed(q, form) !== 'string') ? out : no;
  for (const q of polys) if (!apart(q, out)) { const r = holed(out, q); if (typeof r === 'string') return no; out = r; } return out;
}
/** A new one, drawn over the picture. As a new rectangle: in the place of the whole picture, or beside the others. Text: why not. */
export function newForm(lay: Lay, input: string, drawn: readonly Spot[], sel?: string): { slice: Piece; instead?: string } | string | null {
  const form = stillDark(drawn, wholeOf(lay, input, sel)?.projMask, [0, 0, 1, 1]); if (typeof form === 'string') return form;
  const box = fit(boxOf(form)), next = newSlice(lay, input, box, sel); return next && { ...next, slice: { ...next.slice, projMask: { polys: [inBox(form, box)], keep: true } } };
}
/** A rectangle gets points of its own; or it is one again: the box around it. */
export function pointed(p: Piece): Piece | string {
  if (shapeOf(p)) return p; const mask = p.projMask, polys = mask?.polys.filter(q => q.length > 2) ?? [];
  // One shape that keeps its inside is the outline already; only its box is too large.
  if (mask?.keep && polys.length === 1) return crossing(polys[0]!) || polys[0]!.length > MOST_SPOTS ? 'A mask is in the way. Open Mask and press Reset first' : withForm(p, ofBox(clean(polys[0]!), partOf(p))) ?? 'It cannot lie there on the wall';
  const s = stillDark(square([0, 0, 1, 1]), mask, [0, 0, 1, 1]); return typeof s === 'string' ? s : { ...p, projMask: { polys: [s], keep: true } };
}
export const boxed = (p: Piece): Piece => { const { projMask: _, ...rest } = p; return rest; };

/** One slice in two along a line, each where it lay; in more, when a side of it falls apart, as the two arms of a U. Where they meet both reach one pixel over the line: no dark thread stays between them. Text: why not. */
export function cutAlong(lay: Lay, name: string, a: Spot, b: Spot, size: Size): (Change & { name: string }) | string {
  const all = piecesOf(lay), p = all.find(x => x.name === name); if (!p) return `There is no "${name}"`; if (all.length >= MAX_PIECES) return `${MAX_PIECES} slices at most`;
  const own = shapeOf(p), mask = p.projMask, form = formOf(p), part = partOf(p); if (mask?.polys.length && !own && !mask.keep) return 'It has a mask that cuts. Take the mask away first';
  const px = ([x, y]: Spot): Spot => [x * size.width, y * size.height], A = px(a), B = px(b), l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 1) return 'Draw a line across a slice';
  const n: Spot = [(B[1] - A[1]) / l, -(B[0] - A[0]) / l], over = (q: Spot, k: number): Spot => [q[0] + n[0] * k / size.width, q[1] + n[1] * k / size.height], straight = !own && (Math.abs(A[0] - B[0]) < 1e-6 || Math.abs(A[1] - B[1]) < 1e-6), gap = straight ? 0 : 1;
  const made: Piece[] = [], taken: string[] = [], called = () => { const id = !made.length && !takesAll(p) ? name : sliceName(lay, inputOf(p), taken); taken.push(id); return id; };
  if (own) {
    for (const side of [1, -1] as const) {
      const forms = piecesOfLoops(cutLoops(loopsOf(form), over(a, -side * gap), over(b, -side * gap), side), size); if (typeof forms === 'string') return forms;
      if (forms.reduce((v, f) => v + areaOf(f), 0) < areaOf(form) * 2e-3) return 'The line does not cross the slice'; for (const f of forms) made.push(formFrom(p, f, called()));
    }
    if (all.length - 1 + made.length > MAX_PIECES) return `${MAX_PIECES} slices at most`; return { ...write(lay, all.flatMap(x => (x === p ? [...made].reverse() : [x]))), name: made[0]!.name };
  }
  for (const side of [1, -1] as const) {
    const c = over(a, -side * gap), d = over(b, -side * gap), s = half(form, c, d, side), box = boxOf(s); if (places(s).length < 3 || areaOf(s) < areaOf(form) * 2e-3 || box[2] < 1.5e-3 || box[3] < 1.5e-3) return 'The line does not cross the slice';
    const r = fit(box), { projMask: _, ...rest } = cutFrom({ ...p, projMask: undefined }, [(r[0] - part[0]) / part[2], (r[1] - part[1]) / part[3], r[2] / part[2], r[3] / part[3]], '');
    // Shapes of a mask are cut along the same line; without one a straight cut leaves plain rectangles.
    const polys = (mask?.polys.length ? mask.polys.map(q => half(ofBox(q, part), c, d, side)).filter(q => q.length > 2) : straight ? [] : [s]).map(q => inBox(q, r)); if (polys.some(q => q.length > MOST_SPOTS)) return `${MOST_SPOTS} points at most`;
    made.push({ ...rest, name: called(), ...p.hidden && { hidden: true as const }, ...polys.length ? { projMask: { polys, keep: true as const } } : mask?.polys.length ? { hidden: true as const } : {} });
  }
  return { ...write(lay, all.flatMap(x => (x === p ? [...made].reverse() : [x]))), name: made[0]!.name };
}

// ── on the wall: the points of the shape itself ──
/** The four outer points that span most, in order: they carry the corners. Three when there are no more. */
export function anchors(s: readonly Spot[]): number[] {
  const at = places(s), order = [...at].sort((i, j) => s[i]![0] - s[j]![0] || s[i]![1] - s[j]![1]), cross = (a: Spot, b: Spot, c: Spot) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const chain = (l: number[]) => { const out: number[] = []; for (const i of l) { while (out.length > 1 && cross(s[out.at(-2)!]!, s[out.at(-1)!]!, s[i]!) <= 1e-9) out.pop(); out.push(i); } return out.slice(0, -1); };
  let hull = [...chain(order), ...chain([...order].reverse())].sort((a, b) => a - b); if (hull.length < 4) return hull;
  // Something round has many: some of them say enough, its outer four among them.
  if (hull.length > 32) { const step = Math.ceil(hull.length / 32); hull = hull.filter((i, k) => k % step === 0 || s[i]!.some(v => v === 0 || v === 1)); }
  let best = 0, four = hull.slice(0, 4); const n = hull.length;
  for (let a = 0; a < n - 3; a++) for (let c = a + 2; c < n - (a ? 0 : 1); c++) { const far = (from: number, to: number) => { let b = -1, k = from; for (let i = from; i < to; i++) { const d = Math.abs(cross(s[hull[a]!]!, s[hull[c]!]!, s[hull[i % n]!]!)); if (d > b + 1e-9) { b = d; k = i % n; } } return { b, k }; }, u = far(a + 1, c), v = far(c + 1, n); if (c + 1 < n && u.b + v.b > best + 1e-9) { best = u.b + v.b; four = [hull[a]!, hull[u.k]!, hull[c]!, hull[v.k]!]; } }
  return four;
}
/** What one can take on the wall, by the points of the outline: with corners the ones that carry it, with a curve every handle. `whole`: a curved one is taken by its corners too. */
export const wallGrips = (m: Mapping, s: readonly Spot[], whole = false): number[] => (m.warp && !whole ? handles(s) : anchors(s));
export const onWall = (m: Mapping, s: readonly Spot[]): Spot[] => { const at = onProjector(m); return s.map(([u, v]) => at(u, v)); };
/** Solves A·x = b for some b at once (Gauss, with the largest first). */
function solve(A: number[][], b: number[][]): number[][] {
  const n = A.length, M = A.map((r, i) => [...r, ...b[i]!]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r; [M[c], M[p]] = [M[p]!, M[c]!]; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r]![c]! / M[c]![c]!; if (f) for (let k = c; k < M[r]!.length; k++) M[r]![k]! -= f * M[c]![k]!; } }
  return M.map((r, i) => r.slice(n).map(v => v / r[i]!));
}
/** The smallest, smoothest change of the 16 points that brings places of the picture by so much. `w`: how much each counts. */
function bendOnce(m: Mapping, wants: { at: Spot; by: Spot; w: number }[]): Mapping {
  const b = (t: number) => { const i = 1 - t; return [i * i * i, 3 * i * i * t, 3 * i * t * t, t * t * t]; }, rows: { r: number[]; by: Spot; w: number }[] = wants.map(({ at, by, w }) => { const u = b(at[0]), v = b(at[1]); return { r: Array.from({ length: 16 }, (_, k) => u[k % 4]! * v[k >> 2]!), by, w }; });
  const line = (l: [number, number][], w: number) => { const r = Array<number>(16).fill(0); for (const [k, v] of l) r[k] = v; rows.push({ r, by: [0, 0], w }); };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { line([[i * 4 + j, 1], [i * 4 + j + 1, -2], [i * 4 + j + 2, 1]], 2e-3); line([[j * 4 + i, 1], [j * 4 + 4 + i, -2], [j * 4 + 8 + i, 1]], 2e-3); } for (let k = 0; k < 16; k++) line([[k, 1]], 1e-5);
  const A = Array.from({ length: 16 }, () => Array<number>(16).fill(0)), B = Array.from({ length: 16 }, () => [0, 0]);
  for (const { r, by, w } of rows) for (let i = 0; i < 16; i++) if (r[i]) { for (let j = 0; j < 16; j++) A[i]![j]! += w * r[i]! * r[j]!; B[i]![0]! += w * r[i]! * by[0]; B[i]![1]! += w * r[i]! * by[1]; }
  const d = solve(A, B); return { ...m, warp: { points: m.warp!.points.map((p, k) => [p[0] + d[k]![0]!, p[1] + d[k]![1]!] as Spot) } };
}
/** The same, and what is `held` comes out exactly: what was missed is asked for once more, on top, until nothing is missed. */
function bendBy(m: Mapping, wants: { at: Spot; by: Spot; w: number; held?: boolean }[]): Mapping {
  const ask = wants.map(w => ({ ...w })); let next = m;
  for (let n = 0; n < 12; n++) { next = bendOnce(m, ask); let far = 0; wants.forEach(({ at, by, held }, k) => { if (!held) return; const a = evalBezier(m.warp!, ...at), b = evalBezier(next.warp!, ...at), x = a[0] + by[0] - b[0], y = a[1] + by[1] - b[1]; far = Math.max(far, Math.hypot(x, y)); ask[k]!.by = [ask[k]!.by[0] + x, ask[k]!.by[1] + y]; }); if (far < 1e-8) break; }
  return next;
}
/** Places between the points of the outline, with how far they lie from the one before: a side that was straight stays as straight as it can. */
const between = (s: readonly Spot[]) => (s.length > MANY * 2 ? [] : sides(s).flatMap(i => [0.25, 0.5, 0.75].map(t => { const j = (i + 1) % s.length, a = s[i]!, b = s[j]!; return { i, j, t, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as Spot }; })));
/** A curve that holds the outline where the corners had it. */
export function toOwnCurve(m: Mapping, s: readonly Spot[]): Mapping {
  if (m.warp) return m; const c = toCurve(m), was = onProjector(m), is = (p: Spot) => evalBezier(c.warp!, p[0], p[1]), hold = new Set(handles(s)), want = (p: Spot, w: number, held = false) => { const a = was(...p), b = is(p); return { at: p, by: [a[0] - b[0], a[1] - b[1]] as Spot, w, held }; };
  return bendBy(c, [...s.map((p, k) => want(p, 1e3, hold.has(k))), ...between(s).map(x => want(x.at, 1))]);
}
/** Corners again, when they can hold the outline as it lies: else the same mapping, for corners would move it. */
export function toOwnCorners(m: Mapping, s: readonly Spot[]): Mapping {
  if (!m.warp) return m; const { warp: _, ...rest } = m, on = anchors(s), at = onWall(m, s), next = pinned({ ...rest, cornerPin: pinOf(onWall(m, square([0, 0, 1, 1]))) }, s, on, on.map(i => at[i]!)), look = [...s, ...between(s).map(b => b.at)], was = onWall(m, look);
  return next && onWall(next, look).every((q, k) => Math.hypot(q[0] - was[k]![0], q[1] - was[k]![1]) < 2.5e-4) ? next : m;
}
/** The corners of the box, so that these points of the outline lie there: four exactly by one homography; three by what the third one leaves free. */
function pinned(m: Mapping, s: readonly Spot[], on: number[], to: Spot[]): Mapping | null {
  const way = Math.sign(turned(on.map(i => s[i]!))) * Math.sign(turned(onWall(m, on.map(i => s[i]!)))); if (!convex(to)) return null;
  const f = on.length === 4 ? carry(on.map(i => s[i]!), to) : carry(onWall(m, on.map(i => s[i]!)), to), h = f && (on.length === 4 ? f : times(f, squareToQuad(m.cornerPin))); if (!h) return null;
  // Turned over by a point that was pulled through the others.
  if (way && Math.sign(turned(on.map(i => s[i]!))) * Math.sign(turned(to)) !== way) return null;
  const c = through(h, square([0, 0, 1, 1])); return c && { ...m, cornerPin: pinOf(c) };
}
/** Four or three places to others, as a flat sheet goes. Null: they lie on one line. */
function carry(from: Spot[], to: Spot[]): number[] | null {
  if (Math.abs(turned(from)) < 1e-7 || Math.abs(turned(to)) < 1e-7) return null; const flat = ([a, b, c]: Spot[]) => [b![0] - a![0], c![0] - a![0], a![0], b![1] - a![1], c![1] - a![1], a![1], 0, 0, 1], of = (l: Spot[]) => (l.length === 4 ? squareToQuad(pinOf(l)) : flat(l)); return times(of(to), back(of(from)));
}
const back = (h: number[]): number[] => { const [a, b, c, d, e, f, g, i, j] = h as [number, number, number, number, number, number, number, number, number]; return [e * j - f * i, c * i - b * j, b * f - c * e, f * g - d * j, a * j - c * g, c * d - a * f, d * i - e * g, b * g - a * i, a * e - b * d]; }, times = (p: number[], q: number[]) => Array.from({ length: 9 }, (_, k) => [0, 1, 2].reduce((v, i) => v + p[Math.floor(k / 3) * 3 + i]! * q[i * 3 + k % 3]!, 0));
const convex = (l: Spot[]) => { const t = l.map((p, i) => turned([p, l[(i + 1) % l.length]!, l[(i + 2) % l.length]!])); return t.every(v => v > 1e-7) || t.every(v => v < -1e-7); };
const turned = (l: Spot[]) => l.reduce((a, [x, y], k) => { const [u, v] = l[(k + 1) % l.length]!; return a + x * v - u * y; }, 0);
/** One point of the outline to a place on the wall, or as far towards it as it can. The other handles stay. The same mapping: it cannot move at all.
 *  `whole`: a curved one goes as a sheet with its four corners, and keeps its curve. */
export function pullForm(m: Mapping, s: readonly Spot[], i: number, to: Spot, whole = false): Mapping {
  if (!to.every(Number.isFinite)) return m; const at = onWall(m, s), others = wallGrips(m, s, whole).filter(k => !twins(s, i).includes(k));
  // Many points close together ask more of a curve than it has: then the others would give way, and that is no pull either.
  const go = (p: Spot) => { const n = pullTo(m, s, i, p, whole); if (n === m) return null; const now = onWall(n, s); return others.every(k => Math.hypot(now[k]![0] - at[k]![0], now[k]![1] - at[k]![1]) < 2e-4) ? n : null; };
  const all = go(to); if (all) return all;
  // It stops a little before the fold: right at it the picture would be a line. How flat: the smallest triangle of its outer points.
  const outer = anchors(s), flat = (l: Spot[]) => { const o = outer.map(k => l[k]!); return Math.min(...o.map((_, k) => Math.abs(turned([o[k]!, o[(k + 1) % o.length]!, o[(k + 2) % o.length]!])))); }, least = Math.min(0.01, flat(at)) - 1e-9, can = (p: Spot) => { const n = go(p); return n !== null && flat(onWall(n, s)) >= least; };
  return go(reach(at[i]!, to, can)) ?? m;
}
function pullTo(m: Mapping, s: readonly Spot[], i: number, to: Spot, whole: boolean): Mapping {
  const on = wallGrips(m, s, whole), at = onWall(m, s), /* As a corner: one that lies outside does not jump in, and goes no further out. */ within = (v: number, now: number) => Math.min(Math.max(1, now), Math.max(Math.min(0, now), v)), goal: Spot = [within(to[0], at[i]![0]), within(to[1], at[i]![1])];
  if (!m.warp) return pinned(m, s, on, on.map(k => (k === i ? goal : at[k]!))) ?? m;
  if (whole) {
    const from = on.map(k => at[k]!), ends = on.map(k => (k === i ? goal : at[k]!));
    if (convex(from)) {
      const h = convex(ends) && Math.sign(turned(from)) === Math.sign(turned(ends)) ? carry(from, ends) : null; if (!h) return m;
      const look: Spot[] = [...s, ...between(s).map(b => b.at), ...Array.from({ length: 25 }, (_, k): Spot => [k % 5 / 4, Math.floor(k / 5) / 4])], lies = onWall(m, look), goes = lies.map(([x, y]) => applyH(h, x, y)), deep = lies.map(([x, y]) => h[6]! * x + h[7]! * y + h[8]!); if (!good(goes) || deep.some(d => d * deep[0]! <= 1e-9)) return m;
      const next = bendBy(m, look.map((p, k) => ({ at: p, by: [goes[k]![0] - lies[k]![0], goes[k]![1] - lies[k]![1]] as Spot, w: on.includes(k) ? 1e4 : k < s.length ? 1e2 : 1, held: on.includes(k) }))); return good(next.warp!.points) ? next : m;
    }
  }
  const by: Spot = [goal[0] - at[i]![0], goal[1] - at[i]![1]], w = along(s, on, i), go = (k: number): Spot => [by[0] * w[k]!, by[1] * w[k]!], held = new Set(on.flatMap(k => twins(s, k)));
  const next = bendBy(m, [...s.map((p, k) => ({ at: p, by: go(k), w: held.has(k) ? 1e4 : 1, held: held.has(k) })), ...between(s).map(({ i: a, j: b, t, at }) => { const p = go(a), q = go(b); return { at, by: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as Spot, w: 1 }; })]);
  return good(next.warp!.points) ? next : m;
}
