// Where a finger on a bent picture lies on the picture before it: the functions of shaders/bends.ts once more, in numbers. test/texture-fx.cjs compares the two.
import type { Point, Value } from '@artlux/ix-contracts';
import { num } from './copies.ts';

type Input = Record<string, Value>;
interface Through { pin: string; at: Point }
const fract = (v: number) => v - Math.floor(v), mirror = (v: number) => 1 - Math.abs(((v % 2) + 2) % 2 - 1), TURN = Math.PI * 2, limit = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => { const x = limit(v, 0, 1); return x * x * (3 - 2 * x); };
const whole = (v: number) => Math.max(1, Math.floor(v + 0.5)), point = (v: Value | undefined): Point => { const p = (Array.isArray(v) ? v[0] : v) as Point | null | undefined; return { x: Number.isFinite(p?.x) ? p!.x / 1000 : 0, y: Number.isFinite(p?.y) ? -p!.y / 1000 : 0 }; };

/** From units (y down) to the height as 1 (y up), and back; beyond the picture its mirror, or nothing. */
type Way = (i: Input, p: Point, wide: number) => Point;
const bend = (way: Way, beyond: 'mirror' | 'empty') => (i: Input, at: Point, wide: number): Through[] => {
  const q = way(i, { x: at.x / 1000, y: -at.y / 1000 }, wide), u = q.x / wide + 0.5, v = q.y + 0.5;
  if (!Number.isFinite(u + v) || beyond === 'empty' && (u < 0 || u > 1 || v < 0 || v > 1)) return [];
  const f = beyond === 'mirror' ? mirror : (x: number) => x; return [{ pin: 'Picture', at: { x: (f(u) - 0.5) * 1000 * wide, y: (0.5 - f(v)) * 1000 } }];
};
/** Around a place. `q` counts from there. */
const around = (way: (i: Input, q: Point, r: number) => Point): Way => (i, p) => { const h = point(i.At), q = { x: p.x - h.x, y: p.y - h.y }, w = way(i, q, Math.hypot(q.x, q.y)); return { x: w.x + h.x, y: w.y + h.y }; };

export const BENT: Record<string, (i: Input, at: Point, wide: number, other: number) => Through[]> = {
  'artlux/mirror-fx@1': bend(around((i, q) => {
    const a = num(i.Angle, 0, 0) * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a), n = 2 * Math.max(q.x * dx + q.y * dy, 0), x = q.x - n * dx, y = q.y - n * dy;
    if (i['Both Ways'] !== true) return { x, y };
    const m = 2 * Math.min(-x * dy + y * dx, 0); return { x: x + m * dy, y: y - m * dx };
  }), 'mirror'),
  'artlux/twirl-fx@1': bend(around((i, q, r) => { const f = Math.max(1 - r / (Math.max(1, num(i.Radius, 0, 500)) / 1000), 0), a = num(i.Turn, 0, 0.25) * TURN * f * f * (3 - 2 * f), s = Math.sin(a), c = Math.cos(a); return { x: c * q.x - s * q.y, y: s * q.x + c * q.y }; }), 'mirror'),
  'artlux/ripple-fx@1': bend(around((i, q, r) => { const l = Math.max(5, num(i.Length, 0, 120)) / 1000, k = 1 + limit(num(i.Height, 0, 15), 0, 200) / 1000 * Math.sin(TURN * (r / l - fract(num(i.Phase, 0, 0)))) * smooth(r / (0.5 * l)) / Math.max(r, 1e-6); return { x: q.x * k, y: q.y * k }; }), 'mirror'),
  'artlux/bulge-fx@1': bend(around((i, q, r) => { const t = Math.min(r / (Math.max(1, num(i.Radius, 0, 400)) / 1000), 1), k = 1 - limit(num(i.Amount, 0, 0.5), -1, 0.95) * (1 - t * t) ** 2; return { x: q.x * k, y: q.y * k }; }), 'mirror'),
  'artlux/lens-fx@1': bend((i, p, wide) => { const a = limit(num(i.Amount, 0, 0.4), -1, 1), k = a * (a < 0 ? 0.3 : 0.9), f = (1 + k * (p.x * p.x + p.y * p.y) / (0.25 * (wide * wide + 1))) / ((i.Fill !== false) === k > 0 ? 1 + k : 1); return { x: p.x * f, y: p.y * f }; }, 'empty'),
  'artlux/polar-fx@1': bend((i, p, wide) => {
    const far = Math.max(1, num(i.Radius, 0, 500)) / 1000, turn = num(i.Turn, 0, 0);
    if (i.Kind !== 'Unroll') return { x: (fract(Math.atan2(p.x, p.y) / TURN + 0.5 - fract(turn)) - 0.5) * wide, y: Math.hypot(p.x, p.y) / far - 0.5 };
    const a = (p.x / wide + turn) * TURN; return { x: Math.sin(a) * (p.y + 0.5) * far, y: Math.cos(a) * (p.y + 0.5) * far };
  }, 'empty'),
  'artlux/tiles-fx@1': (i, at, wide) => {
    const cols = whole(limit(num(i.Columns, 0, 3), 1, 100)), rows = whole(limit(num(i.Rows, 0, 3), 1, 100)), ty = (at.y / 1000 + 0.5) * rows, row = Math.floor(ty), tx = (at.x / 1000 / wide + 0.5) * cols + limit(num(i.Shift, 0, 0), 0, 1) * (((row % 2) + 2) % 2), col = Math.floor(tx);
    let x = tx - col, y = ty - row; const gap = limit(num(i.Gap, 0, 0), 0, 500) / 2000;
    if (gap > 0 && Math.min((0.5 - Math.abs(x - 0.5)) * wide / cols, (0.5 - Math.abs(y - 0.5)) / rows) < gap) return [];
    if (i.Mirror === true) { if (col % 2) x = 1 - x; if (row % 2) y = 1 - y; }
    return [{ pin: 'Picture', at: { x: (x - 0.5) * Math.min(1, rows / cols) * 1000 * wide, y: (y - 0.5) * Math.min(1, cols / rows) * 1000 } }];
  },
  // That of which more is seen at this place is asked first.
  'artlux/wipe-fx@1': (i, at, wide, other) => {
    const x = at.x / 1000, y = -at.y / 1000, deg = num(i.Angle, 0, 0), a = deg * Math.PI / 180, wx = Math.cos(a), wy = -Math.sin(a), line = (x * wx + y * wy) / (Math.abs(wx) * wide + Math.abs(wy)) + 0.5, fader = limit(num(i.Fader, 0, 0.5), 0, 1), s = Math.max(limit(num(i.Soft, 0, 0.02), 0, 1), 0.002);
    const t = i.Kind === 'Circle' ? Math.hypot(x, y) / (0.5 * Math.hypot(wide, 1)) : i.Kind === 'Clock' ? fract(Math.atan2(x, y) / TURN - deg / 360) : i.Kind === 'Blinds' ? fract(line * whole(limit(num(i.Count, 0, 8), 1, 200))) : line;
    const m = fader <= 0 ? 0 : fader >= 1 ? 1 : limit((fader * (1 + s) - t) / s, 0, 1), k = Math.min(1, other / wide), one = { pin: 'Picture', at }, two = { pin: 'Picture 2', at: { x: at.x * k, y: at.y * k } };
    return m <= 0 ? [one] : m >= 1 ? [two] : m >= 0.5 ? [two, one] : [one, two];
  },
};
