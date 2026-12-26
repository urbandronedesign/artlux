// Paths out of a drawing: the areas of one colour, their edge as few smooth curves, holes with them. Our own code, no library. Pure: pixels in, text out.
// The way: which pixels have the colour, a little blur, the line where it is half (marching squares, so between the pixels), specks away, corners kept, and between them curves that lie close enough (Schneider, "An Algorithm for Automatically Fitting Digitized Curves").
import { apart, labels, lab, palette } from './pixels.ts';
import type { Pixels, Rgb } from './pixels.ts';

type P = readonly [number, number];
/** One colour of the drawing. `d`: from its own middle, in the units asked for. */
export interface Traced { colour: Rgb; d: string; /** Its middle and its size, in units. */ x: number; y: number; width: number; height: number; pieces: number; holes: number; specks: number; /** Of its smaller side, in pixels of the drawing, and how thick it is in the middle of its parts. */ side: number; thick: number }
export interface TraceOptions {
  /** Only this one. Absent: the main colours, without the ground. */ colour?: Rgb; /** How far from it a pixel may be, as an eye sees it: 0.1. */ near: number;
  /** Units for one pixel, and where the pixel 0, 0 lies. */ unit: number; x: number; y: number;
  /** How far from the true edge a curve may lie, in pixels. */ slack: number; /** Letters of all paths together. */ most: number;
}

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]], add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k], len = (a: P): number => Math.hypot(a[0], a[1]), unit = (a: P): P => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; }, dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1];
const area = (l: readonly P[]): number => { let s = 0; for (let i = 0; i < l.length; i++) { const a = l[i]!, b = l[(i + 1) % l.length]!; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** The closed lines around what is set, with the inside always on the same side: so a hole goes round the other way, and every rule of filling leaves it open. */
function loops(mask: Uint8Array, w: number, h: number): P[][] {
  // One empty row around it: what touches the edge of the picture is closed there.
  const W = w + 4, H = h + 4, at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x]!), f = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = x - 2, j = y - 2; f[y * W + x] = (4 * at(i, j) + 2 * (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) + at(i - 1, j - 1) + at(i + 1, j - 1) + at(i - 1, j + 1) + at(i + 1, j + 1)) / 16 - 0.499; }
  // Each edge between two pixels is crossed at one place at most; its number is the name of the point.
  const next = new Map<number, number[]>(), place = new Map<number, P>(), cross = (x: number, y: number, down: boolean): number => {
    const k = (y * W + x) * 2 + (down ? 1 : 0); if (!place.has(k)) { const a = f[y * W + x]!, b = f[down ? (y + 1) * W + x : y * W + x + 1]!, t = a / (a - b); place.set(k, down ? [x - 2 + 0.5, y - 2 + 0.5 + t] : [x - 2 + 0.5 + t, y - 2 + 0.5]); } return k;
  }, go = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let y = 0; y + 1 < H; y++) for (let x = 0; x + 1 < W; x++) {
    const a = f[y * W + x]! > 0, b = f[y * W + x + 1]! > 0, c = f[(y + 1) * W + x + 1]! > 0, d = f[(y + 1) * W + x]! > 0, n = (a ? 8 : 0) + (b ? 4 : 0) + (c ? 2 : 0) + (d ? 1 : 0);
    if (!n || n === 15) continue;
    const T = () => cross(x, y, false), R = () => cross(x + 1, y, true), B = () => cross(x, y + 1, false), L = () => cross(x, y, true);
    // Walking with the inside on the right.
    if (n === 1) go(B(), L()); else if (n === 2) go(R(), B()); else if (n === 3) go(R(), L()); else if (n === 4) go(T(), R()); else if (n === 5) { go(T(), L()); go(B(), R()); } else if (n === 6) go(T(), B()); else if (n === 7) go(T(), L());
    else if (n === 8) go(L(), T()); else if (n === 9) go(B(), T()); else if (n === 10) { go(L(), B()); go(R(), T()); } else if (n === 11) go(R(), T()); else if (n === 12) go(L(), R()); else if (n === 13) go(B(), R()); else go(L(), B());
  }
  const out: P[][] = [];
  for (const start of [...next.keys()]) while (next.get(start)?.length) { const l: P[] = []; let k: number | undefined = start; while (k !== undefined) { const to: number | undefined = next.get(k)?.pop(); if (to === undefined) break; l.push(place.get(k)!); k = to; if (k === start) break; } if (l.length > 2) out.push(l); }
  return out;
}

type Curve = [P, P, P, P];
const bezier = (c: Curve, t: number): P => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t; return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]]; };
/** One curve from the first to the last point, that leaves and arrives in these directions. Null: it does not lie close enough. */
function one(p: readonly P[], from: P, to: P, slack: number): Curve | null {
  const a = p[0]!, z = p[p.length - 1]!, far = len(sub(z, a));
  if (p.length < 3) return [a, add(a, from, far / 3), add(z, to, far / 3), z];
  const u = [0]; for (let i = 1; i < p.length; i++) u.push(u[i - 1]! + len(sub(p[i]!, p[i - 1]!))); const all = u[u.length - 1]! || 1; for (let i = 0; i < u.length; i++) u[i]! /= all;
  for (let round = 0; round < 5; round++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let i = 0; i < p.length; i++) { const t = u[i]!, s = 1 - t, b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t, A: P = [from[0] * b1, from[1] * b1], B: P = [to[0] * b2, to[1] * b2], r = sub(p[i]!, [a[0] * (b0 + b1) + z[0] * (b2 + b3), a[1] * (b0 + b1) + z[1] * (b2 + b3)]); c00 += dot(A, A); c01 += dot(A, B); c11 += dot(B, B); x0 += dot(A, r); x1 += dot(B, r); }
    const det = c00 * c11 - c01 * c01; let l = det ? (x0 * c11 - x1 * c01) / det : 0, r = det ? (c00 * x1 - c01 * x0) / det : 0;
    if (!(l > far * 1e-3 && r > far * 1e-3 && l < all * 2 && r < all * 2)) l = r = far / 3;
    const c: Curve = [a, add(a, from, l), add(z, to, r), z]; let worst = 0;
    for (let i = 1; i < p.length - 1; i++) worst = Math.max(worst, len(sub(bezier(c, u[i]!), p[i]!)));
    if (worst <= slack) return c;
    if (worst > slack * 6) break;
    // Each point to the nearest place of the curve, then once more.
    for (let i = 1; i < p.length - 1; i++) { const t = u[i]!, s = 1 - t, q = bezier(c, t), d1: P = [3 * (s * s * (c[1][0] - c[0][0]) + 2 * s * t * (c[2][0] - c[1][0]) + t * t * (c[3][0] - c[2][0])), 3 * (s * s * (c[1][1] - c[0][1]) + 2 * s * t * (c[2][1] - c[1][1]) + t * t * (c[3][1] - c[2][1]))], d2: P = [6 * (s * (c[2][0] - 2 * c[1][0] + c[0][0]) + t * (c[3][0] - 2 * c[2][0] + c[1][0])), 6 * (s * (c[2][1] - 2 * c[1][1] + c[0][1]) + t * (c[3][1] - 2 * c[2][1] + c[1][1]))], e = sub(q, p[i]!), n = dot(d1, d1) + dot(e, d2); if (n) u[i] = Math.min(1, Math.max(0, t - dot(e, d1) / n)); }
  }
  return null;
}
/** As few curves as there can be: each one as long as it lies close enough, then the next. */
function fit(p: readonly P[], from: P, to: P, slack: number, out: Curve[]): void {
  const n = p.length - 1, turn = Math.max(3, Math.min(24, Math.round(p.length / 12)));
  for (let s = 0, away = from; s < n;) {
    // The direction over a longer way: over few points the steps of the pixels turn it.
    const till = (e: number): Curve | null => { const k = Math.min(turn, e - s, n - e); return one(p.slice(s, e + 1), away, e === n ? to : unit(sub(p[e - k]!, p[e + k]!)), slack); };
    let e = n, c = till(n); if (!c) { let good = s + 1, bad = n; c = till(good); while (bad - good > 1) { const m = (good + bad) >> 1, t = till(m); if (t) { good = m; c = t; } else bad = m; } e = good; }
    const z = p[e]!; c ??= [p[s]!, add(p[s]!, sub(z, p[s]!), 1 / 3), add(p[s]!, sub(z, p[s]!), 2 / 3), z]; out.push(c); const d = sub(c[2], z); away = unit([-d[0], -d[1]]); s = e;
  }
}
/** Where a line bends for good, and not by the steps of the pixels. */
function corners(l: readonly P[], reach: number): number[] {
  const n = l.length, r = Math.max(2, Math.min(reach, Math.floor(n / 6))), bend = l.map((p, i) => dot(unit(sub(p, l[(i - r + n) % n]!)), unit(sub(l[(i + r) % n]!, p)))), out: number[] = [];
  bend.forEach((b, i) => { if (b > 0.5) return; for (let k = -r; k <= r; k++) { const o = bend[(i + k + n) % n]!; if (o < b || o === b && k < 0) return; } out.push(i); });
  return out;
}
/** Points one pixel apart, for the line itself has them denser where it goes across, and without its small shaking. */
function even(l: readonly P[]): P[] {
  const all = l.reduce((s, p, i) => s + len(sub(l[(i + 1) % l.length]!, p)), 0), n = Math.max(6, Math.round(all)), step = all / n; let out: P[] = [], left = 0;
  for (let i = 0; i < l.length && out.length < n; i++) { const a = l[i]!, d = sub(l[(i + 1) % l.length]!, a), far = len(d); if (!far) continue; for (; left < far && out.length < n; left += step) out.push(add(a, d, left / far)); left -= far; }
  const c = new Set(corners(out, 4).flatMap(i => [i - 1, i, i + 1].map(k => (k + out.length) % out.length)));
  for (let r = 0; r < 2; r++) { const o = out, m = o.length; out = o.map((p, i) => { if (c.has(i)) return p; const a = o[(i - 1 + m) % m]!, b = o[(i + 1) % m]!; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); }
  return out;
}
function curves(line: readonly P[], slack: number): Curve[] {
  const l = even(line), n = l.length, c = corners(l, 4), at = c.length ? c : [0], out: Curve[] = [];
  at.forEach((s, i) => {
    const e = at.length === 1 ? s + n : (i + 1 < at.length ? at[i + 1]! : at[0]! + n), p: P[] = []; for (let k = s; k <= e; k++) p.push(l[k % n]!);
    // The blur has rounded the corners a little: that is no curve.
    const a = p[0]!, z = p[p.length - 1]!, d = sub(z, a), far = len(d); if (far > 4 && p.every(q => Math.abs(d[0] * (q[1] - a[1]) - d[1] * (q[0] - a[0])) / far <= slack * 1.2)) { out.push([a, add(a, d, 1 / 3), add(a, d, 2 / 3), z]); return; }
    const k = Math.min(5, p.length - 1), r = Math.max(5, Math.min(24, Math.round(n / 20))), smooth = !c.length ? unit(sub(l[(s + r) % n]!, l[(s - r + n) % n]!)) : null;
    fit(p, smooth ?? unit(sub(p[k]!, p[0]!)), smooth ? [-smooth[0], -smooth[1]] : unit(sub(p[p.length - 1 - k]!, p[p.length - 1]!)), slack, out);
  });
  return out;
}
/** Short: from point to point, without a sign that is not needed. What is lost by rounding is not carried on. */
function written(all: readonly Curve[][], put: (p: P) => P, digits: number): string {
  const k = 10 ** digits, num = (v: number) => { const s = String(Math.round(v * k) / k); return s === '-0' ? '0' : s.replace(/^(-?)0\./, '$1.'); }, join = (v: number[]) => v.map(num).reduce((t, s) => t + (t && s[0] !== '-' ? ' ' : '') + s, '');
  return all.map(l => {
    let at = put(l[0]![0]).map(v => Math.round(v * k) / k) as unknown as P, out = `M${join([...at])}`, last = '';
    for (const c of l) {
      const [, b, d, e] = c.map(put) as unknown as Curve, a = at, far = len(sub(e, a)), off = (p: P) => (far ? Math.abs((e[0] - a[0]) * (p[1] - a[1]) - (e[1] - a[1]) * (p[0] - a[0])) / far : len(sub(p, a))), straight = Math.max(off(b), off(d)) < 0.6 / k + far * 0.004;
      const v = (straight ? [e] : [b, d, e]).flatMap(p => [p[0] - a[0], p[1] - a[1]]), key = straight ? 'l' : 'c', text = join(v);
      if (straight && Math.round(v[0]! * k) === 0 && Math.round(v[1]! * k) === 0) continue;
      out += key === last ? (text[0] === '-' ? text : ` ${text}`) : `${key}${text}`; last = key;
      at = [a[0] + Math.round(v[v.length - 2]! * k) / k, a[1] + Math.round(v[v.length - 1]! * k) / k];
    }
    return `${out}z`;
  }).join('');
}

/** Why it is better drawn by hand, or null. The numbers are those of a trial with a real sketch. */
export function better(t: Traced): string | null {
  if (t.side < 40) return `only ${Math.round(t.side)} pixels of the drawing on its short side`;
  if (t.thick < 5) return `lines about ${Math.max(1, Math.round(t.thick))} pixels thick, not an area`;
  if (t.pieces > 8) return `${t.pieces} separate pieces`;
  return null;
}
export interface Trace { list: Traced[]; ground: Rgb | null; slack: number; letters: number; /** It could not be made short enough. */ long?: true }
export function trace(p: Pixels, o: TraceOptions): Trace {
  const { width: w, height: h } = p, n = w * h, main = palette([p], 12, 0.07);
  let ground: Rgb | null = null, wanted: { colour: Rgb; mask: Uint8Array }[];
  if (o.colour) { const at = lab(...o.colour), mask = new Uint8Array(n), known = new Map<number, number>(); for (let k = 0; k < n; k++) { const i = k * 4, key = p.data[i]! << 16 | p.data[i + 1]! << 8 | p.data[i + 2]!; let v = known.get(key); if (v === undefined) known.set(key, v = apart(at, lab(p.data[i]!, p.data[i + 1]!, p.data[i + 2]!)) <= o.near ? 1 : 0); mask[k] = v; } wanted = [{ colour: o.colour, mask }]; }
  else {
    const l = labels(p, main.map(m => m.colour)), rim = new Array<number>(main.length).fill(0);
    for (let x = 0; x < w; x++) { rim[l[x]!]!++; rim[l[(h - 1) * w + x]!]!++; } for (let y = 0; y < h; y++) { rim[l[y * w]!]!++; rim[l[y * w + w - 1]!]!++; }
    const g = rim.indexOf(Math.max(...rim)); ground = main[g]?.colour ?? null;
    wanted = main.flatMap((m, i) => (i === g || m.share < 0.002 ? [] : [{ colour: m.colour, mask: l.map(v => (v === i ? 1 : 0)) }])).slice(0, 8);
  }
  // The largest line is never a hole: so it says which way round the others go.
  const found = wanted.map(x => { const lines = loops(x.mask, w, h).map(l => ({ l, a: area(l) })), most = lines.reduce((a, b) => (Math.abs(b.a) > Math.abs(a) ? b.a : a), 0); return { ...x, lines: lines.map(l => ({ l: l.l, a: most < 0 ? -l.a : l.a })) }; });
  for (let slack = o.slack, round = 0; ; slack *= 1.5, round++) {
    // The curve may leave the edge by so much: a speck smaller than that is nothing but its noise.
    const speck = Math.max(6, slack * slack * 12), digits = o.unit * slack < 0.12 ? 2 : o.unit * slack < 1.5 ? 1 : 0, list: Traced[] = [];
    for (const { colour, lines } of found) {
      const keep = lines.filter(x => Math.abs(x.a) >= speck); if (!keep.length) continue;
      const outer = keep.filter(x => x.a > 0), inner = keep.filter(x => x.a < 0); if (!outer.length) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, round = 0, full = 0; for (const { l, a } of keep) { full += a; l.forEach((q, i) => { round += len(sub(l[(i + 1) % l.length]!, q)); if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }); }
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, d = written(keep.sort((a, b) => Math.abs(b.a) - Math.abs(a.a)).map(x => curves(x.l, slack)), q => [(q[0] - mx) * o.unit, (q[1] - my) * o.unit], digits);
      list.push({ colour, d, x: o.x + mx * o.unit, y: o.y + my * o.unit, width: (x1 - x0) * o.unit, height: (y1 - y0) * o.unit, pieces: outer.length, holes: inner.length, specks: lines.length - keep.length, side: Math.min(x1 - x0, y1 - y0), thick: 2 * full / round });
    }
    const letters = list.reduce((s, t) => s + t.d.length, 0);
    if (letters <= o.most) return { list, ground, slack, letters };
    if (round > 8) return { list, ground, slack, letters, long: true };
  }
}
/** The same as a file that any program for drawing opens. `w`, `h`: of the picture, in units. */
export const svgText = (t: Trace, x: number, y: number, w: number, h: number): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x, y, w, h].map(v => +v.toFixed(1)).join(' ')}">${t.list.map(l => `<path fill="#${l.colour.map(v => v.toString(16).padStart(2, '0')).join('')}" transform="translate(${+l.x.toFixed(1)} ${+l.y.toFixed(1)})" d="${l.d}"/>`).join('')}</svg>`;
