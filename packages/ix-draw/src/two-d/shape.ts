// Outlines: pieces of straight lines and curves. Arc, star, polygon and SVG path all end here, so part, touch and box are counted once.
import type { Point } from '@artlux/ix-contracts';
import type { Box } from './flat.ts';

/** One line without a gap. `to`: six numbers for each piece, two handles and the end; a straight one has NaN as its first. */
export interface Run { x: number; y: number; to: number[]; closed: boolean }
export type Outline = Run[];

const line = (r: Run, x: number, y: number): void => { r.to.push(NaN, NaN, NaN, NaN, x, y); };
const T = Math.PI * 2;
/** A round piece as curves, each at most a quarter: further from a true circle than 0.03 % of its radius they never are. Angles as the canvas counts them. */
function round(r: Run, cx: number, cy: number, rx: number, ry: number, turn: number, from: number, sweep: number): void {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (T / 4) - 1e-9)), step = sweep / n, k = 4 / 3 * Math.tan(step / 4), c = Math.cos(turn), s = Math.sin(turn);
  const at = (x: number, y: number): [number, number] => [cx + x * rx * c - y * ry * s, cy + x * rx * s + y * ry * c];
  for (let i = 0; i < n; i++) { const a = from + step * i, b = a + step, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); r.to.push(...at(ca - k * sa, sa + k * ca), ...at(cb + k * sb, sb - k * cb), ...at(cb, sb)); }
}

/** A part of a ring, clockwise from the top, in turns. */
export function arc(radius: number, inside: number, from: number, to: number): Outline {
  const R = Math.max(radius, inside), r = Math.min(radius, inside), sweep = Math.min(1, Math.abs(to - from)) * T, a = Math.min(from, to) * T - T / 4;
  if (!(R > 0) || !(sweep > 0)) return [];
  const start = (q: number, b: number): Run => ({ x: q * Math.cos(b), y: q * Math.sin(b), to: [], closed: true }), outer = start(R, a);
  round(outer, 0, 0, R, R, 0, a, sweep);
  if (sweep >= T) { if (!(r > 0)) return [outer]; const hole = start(r, a); round(hole, 0, 0, r, r, 0, a, -T); return [outer, hole]; }
  line(outer, r * Math.cos(a + sweep), r * Math.sin(a + sweep)); if (r > 0) round(outer, 0, 0, r, r, 0, a + sweep, -sweep);
  return [outer];
}
/** Where the inner corners stand: at Inside 1 in the middle of the sides, so the shape is regular. */
export const starInside = (radius: number, inside: number, spikes: number): number => radius * inside * Math.cos(Math.PI / spikes);
export function star(radius: number, inside: number, spikes: number): Outline {
  const n = Math.round(spikes), r = starInside(radius, inside, n), run: Run = { x: 0, y: -radius, to: [], closed: true };
  if (!(radius > 0)) return [];
  for (let i = 1; i < 2 * n; i++) { const q = i % 2 ? r : radius, a = i * Math.PI / n; if (i % 2 && inside >= 1) continue; line(run, q * Math.sin(a), -q * Math.cos(a)); }
  return [run];
}
export function polygon(ps: Point[], closed: boolean, smooth: number): Outline {
  const n = ps.length; if (n < 2) return [];
  const run: Run = { x: ps[0]!.x, y: ps[0]!.y, to: [], closed }, p = (i: number): Point => closed ? ps[(i + n) % n]! : ps[Math.min(n - 1, Math.max(0, i))]!, k = smooth / 6;
  for (let i = 0; i < (closed && (smooth || n > 2) ? n : n - 1); i++) {
    const a = p(i), b = p(i + 1);
    if (!smooth) { if (i + 1 < n) line(run, b.x, b.y); continue; }
    const z = p(i - 1), c = p(i + 2); run.to.push(a.x + (b.x - z.x) * k, a.y + (b.y - z.y) * k, b.x - (c.x - a.x) * k, b.y - (c.y - a.y) * k, b.x, b.y);
  }
  return [run];
}

// ── SVG path ──
const NEEDS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
export const MAX_PATH = 400_000;
/** What stands in `d` of an SVG path. A whole SVG file may be given: all its paths are taken. */
export function svg(text: string): { outline: Outline; wrong?: string } {
  if (text.length > MAX_PATH) return { outline: [], wrong: `This path is too long: ${text.length} letters, ${MAX_PATH} at most.` };
  if (/^\s*</.test(text)) { const all = [...text.matchAll(/\sd\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => m[1] ?? m[2]!); if (!all.length) return { outline: [], wrong: 'There is no path in this SVG.' }; text = all.join(' '); }
  const out: Outline = []; let i = 0, run: Run | null = null, x = 0, y = 0, hx = 0, hy = 0, last = '';
  const gap = (): void => { while (i < text.length && /[\s,]/.test(text[i]!)) i++; }, re = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
  const num = (flag: boolean): number | null => { gap(); if (flag) { const c = text[i]; if (c !== '0' && c !== '1') return null; i++; return Number(c); } re.lastIndex = i; const m = re.exec(text); if (!m) return null; i = re.lastIndex; return Number(m[0]); };
  const bad = (wrong: string) => ({ outline: [], wrong }), open = (): Run => { if (!run) { run = { x, y, to: [], closed: false }; out.push(run); } return run; };
  for (gap(); i < text.length; gap()) {
    let c = text[i]!;
    if (/[A-Za-z]/.test(c)) i++; else if (last && last !== 'Z' && last !== 'z') c = last === 'M' ? 'L' : last === 'm' ? 'l' : last; else return bad(`An SVG path starts with M and two numbers, as in "M0 0 L100 0". Here is "${text.slice(i, i + 12)}".`);
    const C = c.toUpperCase(), need = NEEDS[C], rel = c !== C;
    if (need === undefined) return bad(`"${c}" is not a letter of an SVG path (letter ${i} of ${text.length}). It knows M L H V C S Q T A Z.`);
    if (!last && C !== 'M') return bad(`An SVG path starts with M and two numbers, not with "${c}".`);
    const v: number[] = [];
    for (let k = 0; k < need; k++) { const n = num(C === 'A' && (k === 3 || k === 4)); if (n === null || !Number.isFinite(n)) return bad(`"${c}" needs ${need} ${need === 1 ? 'number' : 'numbers'}, ${k} ${k === 1 ? 'is' : 'are'} there (letter ${Math.min(i + 1, text.length)} of ${text.length}).`); v.push(n); }
    const X = (k: number): number => v[k]! + (rel ? x : 0), Y = (k: number): number => v[k]! + (rel ? y : 0), smooth = C === 'S' ? 'CS' : 'QT', after = smooth.includes(last.toUpperCase());
    if (C === 'M') { x = X(0); y = Y(1); run = { x, y, to: [], closed: false }; out.push(run); hx = x; hy = y; }
    else if (C === 'Z') { const r = open(); r.closed = true; x = r.x; y = r.y; run = null; hx = x; hy = y; }
    else {
      const r = open();
      if (C === 'L' || C === 'H' || C === 'V') { const nx = C === 'V' ? x : X(0), ny = C === 'L' ? Y(1) : C === 'V' ? v[0]! + (rel ? y : 0) : y; x = nx; y = ny; line(r, x, y); hx = x; hy = y; }
      else if (C === 'C' || C === 'S') { const s = C === 'S', a = s ? after ? 2 * x - hx : x : X(0), b = s ? after ? 2 * y - hy : y : Y(1), o = s ? 0 : 2, c2 = X(o), d2 = Y(o + 1), ex = X(o + 2), ey = Y(o + 3); r.to.push(a, b, c2, d2, ex, ey); hx = c2; hy = d2; x = ex; y = ey; }
      else if (C === 'Q' || C === 'T') { const t = C === 'T', qx = t ? after ? 2 * x - hx : x : X(0), qy = t ? after ? 2 * y - hy : y : Y(1), o = t ? 0 : 2, ex = X(o), ey = Y(o + 1); r.to.push(x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, ex + (qx - ex) * 2 / 3, ey + (qy - ey) * 2 / 3, ex, ey); hx = qx; hy = qy; x = ex; y = ey; }
      else { const ex = X(5), ey = Y(6); svgArc(r, x, y, Math.abs(v[0]!), Math.abs(v[1]!), v[2]! * Math.PI / 180, v[3] === 1, v[4] === 1, ex, ey); x = ex; y = ey; hx = x; hy = y; }
    }
    last = c;
  }
  return out.length ? { outline: out.filter(r => r.to.length) } : { outline: [], wrong: 'The path is empty.' };
}
/** SVG gives an arc by its ends; its middle has to be found (SVG 1.1, F.6.5). */
function svgArc(r: Run, x0: number, y0: number, rx: number, ry: number, turn: number, large: boolean, clockwise: boolean, x1: number, y1: number): void {
  if (x0 === x1 && y0 === y1) return; if (!rx || !ry) return line(r, x1, y1);
  const c = Math.cos(turn), s = Math.sin(turn), dx = (x0 - x1) / 2, dy = (y0 - y1) / 2, px = c * dx + s * dy, py = -s * dx + c * dy, big = (px / rx) ** 2 + (py / ry) ** 2;
  if (big > 1) { rx *= Math.sqrt(big); ry *= Math.sqrt(big); }
  const k = (large === clockwise ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 / ((rx * py) ** 2 + (ry * px) ** 2) - 1)), mx = k * rx * py / ry, my = -k * ry * px / rx;
  const a = Math.atan2((py - my) / ry, (px - mx) / rx), b = Math.atan2((-py - my) / ry, (-px - mx) / rx); let sweep = b - a;
  if (clockwise && sweep < 0) sweep += T; else if (!clockwise && sweep > 0) sweep -= T;
  round(r, c * mx - s * my + (x0 + x1) / 2, s * mx + c * my + (y0 + y1) / 2, rx, ry, turn, a, sweep); r.to[r.to.length - 2] = x1; r.to[r.to.length - 1] = y1;
}

// ── What is asked of an outline ──
const STEPS = 24;
/** Its line as short straight ones: x, y, x, y… */
export function flatten(r: Run): number[] {
  const p = [r.x, r.y]; let x = r.x, y = r.y;
  for (let i = 0; i < r.to.length; i += 6) {
    const [a, b, c, d, ex, ey] = r.to.slice(i, i + 6) as [number, number, number, number, number, number];
    if (Number.isNaN(a)) p.push(ex, ey); else for (let k = 1; k <= STEPS; k++) { const t = k / STEPS, u = 1 - t, p0 = u * u * u, p1 = 3 * u * u * t, p2 = 3 * u * t * t, p3 = t * t * t; p.push(p0 * x + p1 * a + p2 * c + p3 * ex, p0 * y + p1 * b + p2 * d + p3 * ey); }
    x = ex; y = ey;
  }
  if (r.closed && (x !== r.x || y !== r.y)) p.push(r.x, r.y);
  return p;
}
export function boxOfLines(lines: number[][]): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of lines) for (let i = 0; i < p.length; i += 2) { const x = p[i]!, y = p[i + 1]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 >= x0 && Number.isFinite(x1 - x0) && Number.isFinite(y1 - y0) ? { x0, y0, x1, y1 } : null;
}
/** Is the point in what a fill covers: by how often the lines turn around it, as the canvas counts. */
export function inside(lines: number[][], x: number, y: number): boolean {
  let n = 0;
  for (const p of lines) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ax = p[j]!, ay = p[j + 1]!, bx = p[i]!, by = p[i + 1]!, side = (bx - ax) * (y - ay) - (x - ax) * (by - ay); if (ay <= y) { if (by > y && side > 0) n++; } else if (by <= y && side < 0) n--; }
  return n !== 0;
}
export function near(lines: number[][], x: number, y: number): number {
  let best = Infinity;
  for (const p of lines) for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2]!, ay = p[i - 1]!, dx = p[i]! - ax, dy = p[i + 1]! - ay, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, d = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (d < best) best = d; }
  return best;
}
const long = (p: number[]): number => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); return l; };
export const length = (o: Outline): number => o.reduce((l, r) => l + long(flatten(r)), 0);
/** Its beginning, by length. The curves stay curves, so it is as sharp as the whole. */
export function part(o: Outline, share: number): Outline {
  if (share >= 1) return o; if (!(share > 0)) return [];
  let left = length(o) * share; const out: Outline = [];
  for (const r of o) {
    const to = r.closed ? [...r.to] : r.to, n = to.length; if (r.closed && (to[n - 2] !== r.x || to[n - 1] !== r.y)) to.push(NaN, NaN, NaN, NaN, r.x, r.y);
    const cut: Run = { x: r.x, y: r.y, to: [], closed: false }; let x = r.x, y = r.y; out.push(cut);
    for (let i = 0; i < to.length; i += 6) {
      const s = to.slice(i, i + 6) as [number, number, number, number, number, number], p = flatten({ x, y, to: s, closed: false }), l = long(p);
      if (l < left) { left -= l; cut.to.push(...s); x = s[4]; y = s[5]; continue; }
      let t = 0; for (let k = 2, sum = 0; k < p.length; k += 2) { const d = Math.hypot(p[k]! - p[k - 2]!, p[k + 1]! - p[k - 1]!); if (sum + d >= left) { t = (k / 2 - 1 + (d ? (left - sum) / d : 0)) / (p.length / 2 - 1); break; } sum += d; }
      const mix = (a: number, b: number): number => a + (b - a) * t, [a, b, c, d, ex, ey] = s;
      if (Number.isNaN(a)) line(cut, mix(x, ex), mix(y, ey)); else { const ax = mix(x, a), ay = mix(y, b), bx = mix(a, c), by = mix(b, d), cx = mix(c, ex), cy = mix(d, ey), dx = mix(ax, bx), dy = mix(ay, by), fx = mix(bx, cx), fy = mix(by, cy); cut.to.push(ax, ay, dx, dy, mix(dx, fx), mix(dy, fy)); }
      return out;
    }
  }
  return out;
}
type Pen = Pick<CanvasPath, 'moveTo' | 'lineTo' | 'bezierCurveTo' | 'closePath'>;
export function trace(g: Pen, o: Outline, x = 0, y = 0): void {
  for (const r of o) {
    g.moveTo(r.x + x, r.y + y);
    for (let i = 0, t = r.to; i < t.length; i += 6) if (Number.isNaN(t[i]!)) g.lineTo(t[i + 4]! + x, t[i + 5]! + y); else g.bezierCurveTo(t[i]! + x, t[i + 1]! + y, t[i + 2]! + x, t[i + 3]! + y, t[i + 4]! + x, t[i + 5]! + y);
    if (r.closed) g.closePath();
  }
}
