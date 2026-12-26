// Several fingers become one movement: how far they shift, spread and turn. For TouchGesture and TouchOrbit; what a movement is good for they decide themselves.
import { HAND, ON_ALL, ON_TABLE, UNITS_PER_MM } from '@artlux/ix-contracts';
import type { Ms, NodeCtx, Point, Value } from '@artlux/ix-contracts';

/** A finger as the nodes hear it. `mm`: how many of its units are one millimetre of a hand. `since`: it was told late, and came down then. */
export interface Tip extends Point { id: number; mm: number; since?: Ms }
/** The fingers of this glass. On the table in mm, on a screen in units of its picture. */
export function tips(ctx: NodeCtx, where: Value | undefined): Tip[] {
  const w = typeof where === 'string' && where ? where : ON_TABLE, table = w === ON_TABLE || w === ON_ALL ? ctx.touches.map((p): Tip => ({ ...p, mm: 1 })) : [];
  return w === ON_TABLE ? table : [...table, ...(ctx.screens ?? []).filter(p => w === ON_ALL || p.output === w).map(({ id, x, y }): Tip => ({ id, x, y, mm: UNITS_PER_MM }))];
}
/** All in units of a picture, from its middle, whatever glass they are on. */
export function inPicture(ctx: NodeCtx, l: Tip[]): Tip[] {
  const { width, height } = ctx.table ?? { width: 1660, height: 934 }, k = 1000 / height;
  return l.map(p => p.mm === 1 ? { ...p, x: (p.x - width / 2) * k, y: (p.y - height / 2) * k, mm: k } : p);
}

interface Mine extends Point { id: number; from: Point }
export interface Grip {
  /** The fingers of this gesture. */ on: Mine[];
  /** Down, but not of it: too far away, or down before anybody looked. They wait until it is over. `old`: they never begin anything. */ others: { id: number; old: boolean }[];
  /** When the last of them landed. */ landed: Ms;
  /** With how many fingers it was chosen: that stays when they leave one after another. 0: not yet. */ count: number;
  shift: boolean; spread: boolean; turn: boolean; /** Between the fingers, where it was chosen. */ centre: Point;
}
export const noGrip = (): Grip => ({ on: [], others: [], landed: 0, count: 0, shift: false, spread: false, turn: false, centre: { x: 0, y: 0 } });
/** What happened since the last image. `turned`: degrees, clockwise. */
export interface Moved { count: number; dx: number; dy: number; grown: number; turned: number; centre: Point }

const mean = (l: readonly Point[]): Point => ({ x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length });
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** For two fingers the way between them; for more the same measure. */
const spreadOf = (l: readonly Point[], c: Point) => 2 * Math.sqrt(l.reduce((s, p) => s + (p.x - c.x) ** 2 + (p.y - c.y) ** 2, 0) / l.length);
/** How far `b` is turned against `a`, in radians: the best one turn for all. */
function turnOf(a: readonly Point[], ca: Point, b: readonly Point[], cb: Point): number {
  let dot = 0, cross = 0; a.forEach((p, i) => { const q = b[i]!, x = p.x - ca.x, y = p.y - ca.y, u = q.x - cb.x, v = q.y - cb.y; dot += x * u + y * v; cross += x * v - y * u; });
  return dot === 0 && cross === 0 ? 0 : Math.atan2(cross, dot);
}
const STILL: Omit<Moved, 'count' | 'centre'> = { dx: 0, dy: 0, grown: 1, turned: 0 };

/** One image. `taken`: fingers that a button or a puck has: they are nobody's gesture. `first`: nobody has looked yet. */
export function grip(g: Grip, now: Tip[], t: Ms, o: { ups: readonly number[]; taken: readonly number[]; first: boolean; reach: number }): { grip: Grip; moved: Moved } {
  const free = new Map(now.filter(p => !o.taken.includes(p.id) && !(o.ups.includes(p.id) && !g.on.some(m => m.id === p.id))).map(p => [p.id, p])), mm = now[0]?.mm ?? 1, slack = HAND.slack * mm;
  let n: Grip = { ...g, others: g.others.filter(x => free.has(x.id)) };
  const stay = g.on.filter(m => free.has(m.id)), lostOne = g.on.some(m => !free.has(m.id) && !o.ups.includes(m.id));
  const before = stay.map((m): Point => ({ x: m.x, y: m.y })), after = stay.map(m => free.get(m.id)!);
  n.on = stay.map(m => { const p = free.get(m.id)!; return { ...m, x: p.x, y: p.y }; });
  if (!n.on.length) n = { ...noGrip(), others: n.others };

  // Who comes: near the others it belongs to them, else it waits. The first one, or the one that has waited longest, begins.
  const begin = (p: Tip, from: Point): void => { n.on.push({ id: p.id, x: p.x, y: p.y, from: { x: from.x, y: from.y } }); n.others = n.others.filter(x => x.id !== p.id); n.landed = t; };
  const near = (p: Point) => n.on.some(m => apart(m, p) <= o.reach * mm);
  let came = false;
  if (!n.on.length && !o.first) {
    const w = n.others.find(x => !x.old); if (w) { begin(free.get(w.id)!, free.get(w.id)!); for (const x of [...n.others]) if (!x.old && near(free.get(x.id)!)) begin(free.get(x.id)!, free.get(x.id)!); }
  }
  for (const p of free.values()) {
    if (n.on.some(m => m.id === p.id) || n.others.some(x => x.id === p.id)) continue;
    if (o.first) n.others.push({ id: p.id, old: true });
    else if (!n.on.length || near(p)) { begin(p, p); if (p.since !== undefined) n.landed = Math.min(n.landed, p.since + HAND.chooseMs / 2); came = true; }
    else n.others.push({ id: p.id, old: false });
  }
  // A new finger, or one that was no finger after all: what they do is decided anew, from where they are now.
  if (came || lostOne && n.count) n = { ...n, count: 0, shift: false, spread: false, turn: false, on: n.on.map(m => ({ ...m, from: g.count ? { x: m.x, y: m.y } : m.from })) };
  if (!n.on.length) return { grip: n, moved: { count: 0, ...STILL, centre: n.centre } };

  if (!n.count) {
    const alone = n.on.length === 1 && apart(n.on[0]!, n.on[0]!.from) > HAND.alone * mm;
    if (t - n.landed < HAND.chooseMs && !alone) return { grip: n, moved: { count: 0, ...STILL, centre: n.centre } };
    n = { ...n, count: n.on.length, centre: mean(n.on) };
  }
  // The dead zones, each for itself. From there on it counts, not from the start: nothing jumps.
  const c = mean(n.on), from = n.on.map(m => m.from), f = mean(from), way = apart(c, f), size = spreadOf(n.on, c), was = spreadOf(from, f), several = n.on.length > 1;
  const had = { shift: n.shift, spread: n.spread, turn: n.turn };
  if (!n.shift && way > slack && n.on.every(m => apart(m, m.from) > slack / 2)) n.shift = true;
  // A pull with two fingers spreads them a little as well: that is no pinch.
  if (!n.spread && several && Math.abs(size - was) > Math.max(slack, 0.15 * way)) n.spread = true;
  const r = several ? turnOf(from, f, n.on, c) : 0;
  if (!n.turn && several && Math.abs(r) * size / 2 > Math.max(slack, 0.15 * way)) n.turn = true;
  const moved: Moved = { count: n.count, ...STILL, centre: n.centre };
  if (stay.length) {
    const a = mean(before), b = mean(after);
    if (had.shift) { moved.dx = b.x - a.x; moved.dy = b.y - a.y; }
    if (stay.length > 1) {
      // Nearer than a finger is thick there is nothing to measure.
      const least = 10 * mm, x = Math.max(least, spreadOf(before, a)), y = Math.max(least, spreadOf(after, b));
      if (had.spread) moved.grown = y / x;
      if (had.turn) moved.turned = turnOf(before, a, after, b) * 180 / Math.PI;
    }
  }
  return { grip: n, moved };
}

/** Of the numbers that something waits for the largest that these fingers reach: with 1, 2 and 3, a whole hand does what three do. */
export function meant(count: number, wants: number[]): number { let best = 0; if (count > 0) for (const w of wants) if (w > 0 && w <= count && w > best) best = w; return best; }
export const fingersOf = (v: Value | undefined): number => { const n = Number(v); return n >= 1 && n <= 5 ? n : 0; };

/** A limit one runs into softly, and never passes. `raw` goes on a little behind it, so the first way back is felt at once. */
export interface Soft { lo: number; hi: number; wide: number }
export function soft({ lo, hi, wide }: Soft, raw: number): number {
  if (!(hi > lo)) return lo;
  const w = Math.min(wide, (hi - lo) / 4), low = lo + w - raw, high = raw - (hi - w);
  return low > 0 ? lo + w * Math.exp(-low / w) : high > 0 ? hi - w * Math.exp(-high / w) : raw;
}
/** What `raw` must be, so that `soft` gives `v`. */
export function unsoft({ lo, hi, wide }: Soft, v: number): number {
  if (!(hi > lo)) return lo;
  const w = Math.min(wide, (hi - lo) / 4), low = (v - lo) / w, high = (hi - v) / w;
  return low < 1 ? lo + w + w * Math.log(Math.max(low, 1e-3)) : high < 1 ? hi - w - w * Math.log(Math.max(high, 1e-3)) : v;
}
/** `raw` moved by `by`, never farther than a little behind the limit. */
export function push(s: Soft, raw: number, by: number): number { const w = Math.min(s.wide, (s.hi - s.lo) / 4), next = raw + by; return by < 0 ? Math.max(next, Math.min(raw, s.lo - w)) : Math.min(next, Math.max(raw, s.hi + w)); }
