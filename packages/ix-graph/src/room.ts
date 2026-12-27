// MakeRoom: words beside their things, where nothing is in the way. Every place around a thing is tried, near ones first, below first.
// A place that is still good is kept, also when a better one gets free: words that jump cannot be read.
import { textWidth } from '@artlux/ix-contracts';
import type { NodeDef, Point, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';

const MOST = 100, CLEAR = 300, STEPS = 4, /** Air around words, and how much of it may go before they move. */ AIR = 8, /** The Size of a Text2D is the height of a capital. */ EM = 1 / 0.7, LINE = 1.15, TURN = Math.PI / 180;
/** Below, above, right, left, and between them. */
const SIDES = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]] as const;
interface Box { x: number; y: number; w: number; h: number }
/** `k`: whose words. `at`: which place, `STEPS` rounds of `SIDES`. `x`, `y`: so far from the thing they are now, on their way there. */
interface Place { k: string; at: number; x: number; y: number }
const nth = (v: Value | undefined, k: number): Value => (Array.isArray(v) ? v.length ? v[k % v.length]! : null : v ?? null), num = (v: Value): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0), long = (v: Value | undefined): number => (Array.isArray(v) ? v.length : 1);
const isPoint = (v: Value): v is Point => typeof v === 'object' && v !== null && 'x' in v && 'y' in v;

/** Half of the room that words take. Where the Text2D breaks them is not known to the letter, so broken words count as wide as they may get. */
export function boxOf(text: string, size: number, room: number): [number, number] {
  const em = size * EM; let wide = 0, n = 0;
  for (const l of text.split(/\r?\n/)) {
    let now = '';
    for (const w of l.split(/\s+/)) { const next = now ? `${now} ${w}` : w; if (room > 0 && now && textWidth(next, em) > room) { wide = room; n++; now = w; } else now = next; }
    wide = Math.max(wide, room > 0 ? Math.min(room, textWidth(now, em)) : textWidth(now, em)); n++;
  }
  return [wide / 2, n * em * LINE / 2];
}
/** How deep a box lies in a circle, and in another box. 0: not at all. */
const inCircle = (b: Box, c: { x: number; y: number; r: number }, air: number): number => Math.max(0, c.r + air - Math.hypot(Math.max(0, Math.abs(c.x - b.x) - b.w), Math.max(0, Math.abs(c.y - b.y) - b.h)));
const inBox = (a: Box, b: Box, air: number): number => Math.max(0, Math.min(a.w + b.w + air - Math.abs(a.x - b.x), a.h + b.h + air - Math.abs(a.y - b.y)));

export const ROOM_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update'>> = {
  'artlux/make-room@1': { create: (): Place[] => [], update: (ctx, i, m: Place[]) => {
    const n = Array.isArray(i.At) ? i.At.length : isPoint(i.At ?? null) ? 1 : 0, at = Array.from({ length: Math.min(MOST, n) }, (_, k) => { const p = nth(i.At, k); return isPoint(p) ? p : { x: 0, y: 0 }; }), r = at.map((_, k) => Math.max(0, num(nth(i.Radius, k)))), right = 500 * (num(i.Ratio ?? null) || 16 / 9), turn = num(i.Angle ?? null) * TURN, c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
    const round = at.map((p, k) => ({ ...p, r: r[k]! })), clear = Array.isArray(i['Keep Clear']) ? i['Keep Clear'] : isPoint(i['Keep Clear'] ?? null) ? [i['Keep Clear']!] : [], others = clear.slice(0, CLEAR).flatMap((p, k) => (isPoint(p) ? [{ x: p.x, y: p.y, r: num(nth(i['Clear Radius'], k)) }] : [])).filter(o => o.r > 0);
    const boxes: Box[] = [], At: Point[] = [], Free: boolean[] = [], Width: number[] = [], Height: number[] = [], now: Place[] = [], had = new Map(m.map(p => [p.k, p])), times = new Map<string, number>(), time = Math.max(0, num(i.Time ?? null)), part = time > 0 ? -Math.expm1(-Math.LN10 * ctx.dt / 1000 / time) : 1;
    at.forEach((p, k) => {
      const t = nth(i.Text, k), text = typeof t === 'string' ? t.trim() : typeof t === 'number' ? String(t) : '', size = num(nth(i.Size, k));
      if (!text || size <= 0) { At.push(p); Free.push(true); Width.push(0); Height.push(0); return; }
      const [a, b] = boxOf(text, size, num(i.Break ?? null)), w = a * c + b * s, h = a * s + b * c, time_ = (times.get(text) ?? 0) + 1, key = `${text}|${time_}`; times.set(text, time_);
      const off = (j: number): Point => { const [x, y] = SIDES[j % SIDES.length]!, d = r[k]! + AIR + Math.floor(j / SIDES.length) * (2 * h + AIR); return { x: x * d + Math.sign(x) * w, y: y * d + Math.sign(y) * h }; };
      // The edge counts most, for there words are cut; then other words, for two on each other cannot be read.
      const bad = (o: Point, air: number): number => { const x: Box = { x: p.x + o.x, y: p.y + o.y, w, h }; let sum = 4 * (Math.max(0, Math.abs(x.x) + w + air - right) + Math.max(0, Math.abs(x.y) + h + air - 500)); for (const q of boxes) sum += 2 * inBox(x, q, air); round.forEach((q, j) => { if (j !== k && q.r > 0) sum += inCircle(x, q, air); }); for (const q of others) sum += inCircle(x, q, air); return sum; };
      const old = had.get(key), mine = old ? bad(off(old.at), 0) : Infinity; let best = -1, least = Infinity;
      // Free and close: nothing to look for, and that is nearly always so.
      if (!(old && mine <= 0 && old.at < SIDES.length)) for (let j = 0; j < STEPS * SIDES.length && least > 0; j++) { const now = bad(off(j), AIR); if (now < least - 1e-6) { least = now; best = j; } }
      // It stays while it is free, and goes when a place is free that is nearer to its thing. When none is free, only for one that is clearly better.
      const ring = (j: number) => Math.floor(j / SIDES.length), stay = old && (mine <= 0 ? !(least <= 0 && ring(best) < ring(old.at)) : least > 0.6 * mine), to = stay ? old.at : best, o = off(to), x = old ? old.x + (o.x - old.x) * part : o.x, y = old ? old.y + (o.y - old.y) * part : o.y;
      // The others make room for where it will be, or they would run away from each other.
      boxes.push({ x: p.x + o.x, y: p.y + o.y, w, h }); now.push({ k: key, at: to, x, y }); At.push({ x: p.x + x, y: p.y + y }); Free.push((stay ? mine : least) <= 0); Width.push(2 * w); Height.push(2 * h);
    });
    const one = !Array.isArray(i.At), out = <T extends Value>(l: T[], none: Value, kind: 'point' | 'switch' | 'number'): Value => (one ? l[0] ?? none : made(l, kind));
    return { out: { At: out(At, { x: 0, y: 0 }, 'point'), Free: out(Free, true, 'switch'), Width: out(Width, 0, 'number'), Height: out(Height, 0, 'number') }, memory: now, ...(n > MOST ? { problem: `it finds room for the first ${MOST} of ${n}: that is the most` } : long(i['Keep Clear']) > CLEAR && { problem: `it keeps the first ${CLEAR} of ${long(i['Keep Clear'])} places clear: that is the most` }) };
  } },
};
