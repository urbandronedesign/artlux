// PushAway, SamplePath, Heading: places that make room, that go along a line, that look where they go (ix-contracts/travel.ts). A direction is counted as Rotation turns: 0 to the right, 90 down.
import { flatten, svg } from '@artlux/ix-contracts/path';
import type { Outline } from '@artlux/ix-contracts/path';
import { LOOKS, MOST_PUSHES } from '@artlux/ix-contracts';
import type { NodeDef, NodeOut, Point, Transform, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
const num = (v: Value | undefined): number => v as number, spot = (v: Value | undefined): Point => v as Point, listed = (v: Value | undefined): Value[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const fine = (v: number): number => (Number.isFinite(v) ? v + 0 : 0), TURN = Math.PI * 2;
/** 0 to 360, never 360 itself. */
const angleOf = (x: number, y: number): number => { if (!x && !y) return 0; const d = Math.atan2(y, x) * 360 / TURN, a = d < 0 ? d + 360 : d; return a >= 360 ? 0 : fine(a); };
/** One in, one out; a list in, a list out. */
const back = (many: boolean, l: Value[], kind: 'point' | 'number' | 'transform', none: Value): Value => (many ? made(l, kind) : l[0] ?? none);

// ── PushAway ──
/** Where many places push at once, a point may be sent from one circle into the next: so often it is looked again. */
const ROUNDS = 8, GOLDEN = 2.399963229728653;
const push: Code<any> = { update: (_, i): NodeOut<any> => {
  const many = Array.isArray(i.Points), all = listed(i.Points), places = listed(i.Places), n = Math.min(MOST_PUSHES, places.length), radii = listed(i.Radius), strong = listed(i.Strength), soft = num(i.Soft);
  // As many as are felt: a puck that was taken away costs nothing.
  const P: { x: number; y: number; r: number; far: number; s: number; p: number }[] = [];
  if (radii.length && strong.length) for (let k = 0; k < n; k++) { const { x, y } = spot(places[k]), r = num(radii[k % radii.length]), s = num(strong[k % strong.length]); if (r > 0 && s) P.push({ x, y, r, far: r * (1 + 2 * soft), s, /* The steepest that never brings two points in another order. */ p: Math.min(2, 1 + 2 * soft) }); }
  const Points: Value[] = new Array(all.length), Angle: number[] = new Array(all.length), Near: number[] = new Array(all.length);
  for (let k = 0; k < all.length; k++) {
    const q = spot(all[k]); let sum = 0, mx = 0, my = 0, near = 0, felt = 0;
    // Exactly on a place there is no direction: each takes one of its own, always the same one, so that a heap opens like a flower.
    const ux = Math.cos(k * GOLDEN), uy = Math.sin(k * GOLDEN);
    for (const o of P) {
      const x = q.x - o.x, y = q.y - o.y; if (Math.abs(x) >= o.far || Math.abs(y) >= o.far) continue;
      const d = Math.sqrt(x * x + y * y); if (d >= o.far) continue;
      const w = (1 - d / o.far) ** o.p, go = o.s * w * (o.s > 0 ? o.r : d), a = Math.abs(go); near = Math.max(near, w * Math.abs(o.s)); felt++;
      // Together never more than the strongest one, and one that comes softly changes nothing at first.
      sum += a; mx += (d > 1e-9 ? x / d : ux) * go * a; my += (d > 1e-9 ? y / d : uy) * go * a;
    }
    let x = q.x, y = q.y;
    if (sum > 0) { x += mx / sum; y += my / sum; }
    if (felt > 1) for (let round = 0, moved = true; round < ROUNDS && moved; round++) {
      moved = false;
      for (const o of P) { const r = o.r * o.s, a = x - o.x, b = y - o.y; if (r <= 0 || Math.abs(a) >= r || Math.abs(b) >= r) continue; const d = Math.sqrt(a * a + b * b); if (d >= r - 1e-6) continue; moved = true; x = o.x + (d > 1e-9 ? a / d : ux) * r; y = o.y + (d > 1e-9 ? b / d : uy) * r; }
    }
    x = fine(x); y = fine(y); const dx = x - q.x, dy = y - q.y, still = Math.abs(dx) + Math.abs(dy) < 1e-6;
    Points[k] = still ? all[k]! : { x, y }; Angle[k] = still ? 0 : angleOf(dx, dy); Near[k] = near;
  }
  return { out: { Points: back(many, Points, 'point', { x: 0, y: 0 }), Angle: back(many, Angle, 'number', 0), Near: back(many, Near, 'number', 0) }, ...(places.length > n && { problem: `the first ${n} of ${places.length} places push: that is the most` }) };
} };

// ── SamplePath ──
/** A line that is measured. Each short straight step knows its curve and the piece of it, so a place is taken from the curve itself. */
interface Walk { /** Ten for each step: how long the line is at its end, how long it is itself, from and to on the curve, then the first of the eight in `p`. */ end: Float64Array; size: Float64Array; from: Float64Array; to: Float64Array; piece: Uint32Array; /** Start, two handles, end. A straight one has NaN in its handles. */ p: Float64Array; total: number; x: number; y: number }
function measure(o: Outline, closed: boolean, m: readonly number[] | undefined): Walk {
  const P: number[] = [], end: number[] = [], size: number[] = [], from: number[] = [], to: number[] = [], piece: number[] = []; let total = 0;
  const X = (x: number, y: number) => (m ? m[0]! * x + m[8]! * y + m[12]! : x), Y = (x: number, y: number) => (m ? m[2]! * x + m[10]! * y + m[14]! : y);
  for (const r of o) {
    let x = X(r.x, r.y), y = Y(r.x, r.y); const x0 = x, y0 = y;
    const add = (a: number, b: number, c: number, d: number, ex: number, ey: number): void => {
      const at = P.length, f = flatten({ x, y, to: [a, b, c, d, ex, ey], closed: false }), n = f.length / 2 - 1; P.push(x, y, a, b, c, d, ex, ey);
      for (let k = 1; k <= n; k++) { const l = Math.hypot(f[2 * k]! - f[2 * k - 2]!, f[2 * k + 1]! - f[2 * k - 1]!); if (!(l > 0)) continue; total += l; end.push(total); size.push(l); from.push((k - 1) / n); to.push(k / n); piece.push(at); }
      x = ex; y = ey;
    };
    for (let i = 0, t = r.to; i < t.length; i += 6) { const [a, b, c, d, ex, ey] = t.slice(i, i + 6) as [number, number, number, number, number, number]; if (Number.isNaN(a)) add(NaN, NaN, NaN, NaN, X(ex, ey), Y(ex, ey)); else add(X(a, b), Y(a, b), X(c, d), Y(c, d), X(ex, ey), Y(ex, ey)); }
    if ((closed || r.closed) && (x !== x0 || y !== y0)) add(NaN, NaN, NaN, NaN, x0, y0);
  }
  const s = o[0]; return { end: Float64Array.from(end), size: Float64Array.from(size), from: Float64Array.from(from), to: Float64Array.from(to), piece: Uint32Array.from(piece), p: Float64Array.from(P), total, x: s ? X(s.x, s.y) : 0, y: s ? Y(s.x, s.y) : 0 };
}
/** Read once and measured once, by what is written there: the same answer on every PC, so nothing of it belongs into a save. */
const read = new Map<string, { outline: Outline; wrong?: string; walks: Map<string, Walk> }>(), MOST_TEXTS = 32, MOST_WALKS = 16;
function walkOf(text: string, closed: boolean, t: Transform | null): Walk | string {
  let r = read.get(text);
  if (!r) { if (read.size >= MOST_TEXTS) read.clear(); read.set(text, r = text.trim() ? { ...svg(text), walks: new Map() } : { outline: [], wrong: 'SVG Path is empty: write a line, or wire one. "M0 0 L300 0" goes 300 to the right.', walks: new Map() }); }
  if (r.wrong) return r.wrong; if (!r.outline.length) return 'This path has only a start and no line. "M0 0 L300 0" goes 300 to the right.';
  const key = `${closed}${t ? ` ${t.m.join()}` : ''}`; let w = r.walks.get(key);
  if (!w) { if (r.walks.size >= MOST_WALKS) r.walks.clear(); r.walks.set(key, w = measure(r.outline, closed, t?.m)); }
  return Number.isFinite(w.total) ? w : 'The numbers of this path are too large.';
}
/** `u`: 0 to 1. `a`: where the line goes there. */
function placeOn(w: Walk, u: number): { x: number; y: number; a: number } {
  if (!w.end.length) return { x: w.x, y: w.y, a: 0 };
  const want = u * w.total; let lo = 0, hi = w.end.length - 1; while (lo < hi) { const k = (lo + hi) >> 1; if (w.end[k]! >= want) hi = k; else lo = k + 1; }
  const s = Math.min(1, Math.max(0, 1 - (w.end[lo]! - want) / w.size[lo]!)), [x, y, a, b, c, d, ex, ey] = w.p.subarray(w.piece[lo]!, w.piece[lo]! + 8) as unknown as [number, number, number, number, number, number, number, number];
  if (Number.isNaN(a)) return { x: x * (1 - s) + ex * s, y: y * (1 - s) + ey * s, a: angleOf(ex - x, ey - y) };
  const on = (t: number, p: number, q: number, r: number, e: number): number => { const v = 1 - t; return v * v * v * p + 3 * v * v * t * q + 3 * v * t * t * r + t * t * t * e; };
  const goX = (t: number) => (1 - t) ** 2 * (a - x) + 2 * (1 - t) * t * (c - a) + t * t * (ex - c), goY = (t: number) => (1 - t) ** 2 * (b - y) + 2 * (1 - t) * t * (d - b) + t * t * (ey - d);
  // Inside a step the curve may run faster at one end than at the other: without this a slow thing would stutter 24 times on each curve.
  const from = w.from[lo]!, to = w.to[lo]!, v0 = Math.hypot(goX(from), goY(from)), v1 = Math.hypot(goX(to), goY(to)), half = (v0 + v1) / 2, g = half > 0 ? Math.min(1, 2 * half * s / (v0 + Math.sqrt(v0 * v0 + (v1 - v0) * 2 * half * s))) : s, t = from + (to - from) * (Number.isFinite(g) ? g : s);
  let dx = goX(t), dy = goY(t);
  // Where a handle lies on its end the curve stands still for a moment: there the short step says where it goes.
  if (Math.hypot(dx, dy) < 1e-3 * w.size[lo]!) { dx = on(w.to[lo]!, x, a, c, ex) - on(w.from[lo]!, x, a, c, ex); dy = on(w.to[lo]!, y, b, d, ey) - on(w.from[lo]!, y, b, d, ey); }
  return { x: on(t, x, a, c, ex), y: on(t, y, b, d, ey), a: angleOf(dx, dy) };
}
const sample: Code<any> = { update: (_, i): NodeOut<any> => {
  const many = Array.isArray(i.Part), all = listed(i.Part), w = walkOf(typeof i['SVG Path'] === 'string' ? i['SVG Path'] : '', i.Closed === true, i.Transform as Transform | null ?? null), loop = i.Loop !== false, Points: Value[] = [], Angle: number[] = [];
  for (const v of all) {
    if (typeof w === 'string') { Points.push({ x: 0, y: 0 }); Angle.push(0); continue; }
    // 1 is the end, not the start again: who goes there once stays there.
    const u = num(v), p = placeOn(w, u >= 0 && u <= 1 ? u : loop ? u - Math.floor(u) : u < 0 ? 0 : 1); Points.push({ x: fine(p.x), y: fine(p.y) }); Angle.push(p.a);
  }
  return { out: { Points: back(many, Points, 'point', { x: 0, y: 0 }), Angle: back(many, Angle, 'number', 0), Length: typeof w === 'string' ? 0 : w.total }, ...(typeof w === 'string' && { problem: w }) };
} };

// ── Heading ──
/** So many it remembers: the save must stay small. */
const MOST_LOOK = 1000;
/** A way shorter than this is a puck that trembles; it adds up, so that a slow one turns too. Faster than that, in units per second, nobody swims: it was put somewhere else. */
const LEAST = 3, JUMP = 5000;
/** For each: the last place that counted, where it goes, how it is turned now, and which side is up: 1, or -1 when it is mirrored. `to` null: it has not moved yet. */
interface Seen { x: number[]; y: number[]; to: (number | null)[]; a: number[]; up: number[] }
const small = (v: number): number => Math.round(v * 1000) / 1000 + 0;
/** The short way round, -180 to 180. */
const near = (d: number): number => d - 360 * Math.round(d / 360);
const heading: Code<Seen> = { live: true, create: () => ({ x: [], y: [], to: [], a: [], up: [] }), update: (ctx, i, m): NodeOut<Seen> => {
  const many = Array.isArray(i.Points), all = listed(i.Points), n = Math.min(MOST_LOOK, all.length), wait = num(i.Smooth) * 1000, share = wait > 0 ? 1 - Math.exp(-ctx.dt / wait) : 1, looks = LOOKS[String(ctx.set.Looks)] ?? 0, side = looks % 180 === 0 && ctx.set.Upright !== false;
  const next: Seen = { x: [], y: [], to: [], a: [], up: [] }, T: Value[] = [], Angle: number[] = [];
  for (let k = 0; k < n; k++) {
    const p = spot(all[k]), known = k < m.x.length; let x = known ? m.x[k]! : p.x, y = known ? m.y[k]! : p.y, to = known ? m.to[k]! : null, a = known ? m.a[k]! : looks, up = known ? m.up[k]! : 1;
    const dx = p.x - x, dy = p.y - y, way = Math.hypot(dx, dy);
    if (way > JUMP * Math.max(ctx.dt, 1) / 1000 && way > LEAST) { x = p.x; y = p.y; }
    else if (way >= LEAST) { const first = to === null; to = angleOf(dx, dy); x = p.x; y = p.y; if (first) { a = to; up = Math.cos((a - looks) * TURN / 360) < 0 ? -1 : 1; } }
    if (to !== null) a = near(a + near(to - a) * share);
    // Which side is up changes only well past the vertical, or one that swims straight up would flicker.
    const c = to === null ? 1 : Math.cos((to - looks) * TURN / 360), was = up < 0 ? -1 : 1, want = Math.abs(c) < 0.1 ? was : c < 0 ? -1 : 1; up += (want - up) * share; if (Math.abs(want - up) < 0.01) up = want;
    next.x.push(small(x)); next.y.push(small(y)); next.to.push(to === null ? null : small(to)); next.a.push(small(a)); next.up.push(small(up));
    // Turned by `r`, after its own up and down were changed: column by column, lying on the table as every 2D Transform.
    const r = (a - looks) * TURN / 360, cos = Math.cos(r), sin = Math.sin(r), f = side ? (Math.abs(up) < 1e-3 ? 1e-3 : up) : 1;
    T.push({ kind: 'transform', m: [cos, 0, sin, 0, 0, 1, 0, 0, -sin * f, 0, cos * f, 0, p.x, 0, p.y, 1].map(v => v + 0) }); Angle.push(small(a < 0 ? a + 360 : a) % 360);
  }
  for (let k = n; k < all.length; k++) { const p = spot(all[k]); T.push({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p.x, 0, p.y, 1] }); Angle.push(0); }
  return { out: { Transform: back(many, T, 'transform', null), Angle: back(many, Angle, 'number', 0) }, memory: next, ...(all.length > n && { problem: `it turns the first ${n} of ${all.length}: that is the most` }) };
} };

export const TRAVEL_CODE: Record<string, Code<any>> = { 'artlux/push-away@1': push, 'artlux/sample-path@1': sample, 'artlux/heading@1': heading };
export const TRAVEL_STEADY = ['artlux/push-away@1', 'artlux/sample-path@1'];
