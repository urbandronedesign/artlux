// Outlines: pieces of straight lines and curves. Arc, star, polygon and SVG path all end here, so part, touch and box are counted once.
import type { Point } from '@artlux/ix-contracts';
import type { Box } from './flat.ts';
import { flatten, line, round, T } from '@artlux/ix-contracts/path';
import type { Outline, Run } from '@artlux/ix-contracts/path';
// They stand in ix-contracts, because the graph reads paths too.
export { flatten, MAX_PATH, svg } from '@artlux/ix-contracts/path';
export type { Outline, Run } from '@artlux/ix-contracts/path';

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

// ── What is asked of an outline ──
export function boxOfLines(lines: number[][]): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of lines) for (let i = 0; i < p.length; i += 2) { const x = p[i]!, y = p[i + 1]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 >= x0 && Number.isFinite(x1 - x0) && Number.isFinite(y1 - y0) ? { x0, y0, x1, y1 } : null;
}
/** Is the point in what a fill covers: by how often the lines turn around it, as the canvas counts. */
export const inside = (lines: number[][], x: number, y: number): boolean => turns(lines, x, y) !== 0;
/** How often the lines turn around it. Odd: inside, too, for who counts holes by twos (evenodd). */
export function turns(lines: number[][], x: number, y: number): number {
  let n = 0;
  for (const p of lines) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ax = p[j]!, ay = p[j + 1]!, bx = p[i]!, by = p[i + 1]!, side = (bx - ax) * (y - ay) - (x - ax) * (by - ay); if (ay <= y) { if (by > y && side > 0) n++; } else if (by <= y && side < 0) n--; }
  return n;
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
