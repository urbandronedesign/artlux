// Drag: things that fingers take, move and put down, several at once. It knows nothing of what a thing looks like: places go in, places come out.
import type { NodeDef, Point, Value } from '@artlux/ix-contracts';
import type { Fire } from './clock.ts';
import { made } from './convert.ts';

const THINGS = 1000, FINGERS = 100;
/** `by`: the finger that holds it, and `off`: from the finger to its middle, so it never jumps. `place`: where it lies, -1 for none. `own`: somebody has moved it, so *Start* moves it no more. */
interface Thing { at: Point; by: number | null; off: Point; place: number; own: boolean }
/** `seen`: the fingers of the last image. One that was there before takes nothing: it has pressed something else. */
interface Memory { things: Thing[]; seen: number[]; which: number }
const nth = (v: Value | undefined, k: number): Value => (Array.isArray(v) ? v.length ? v[k % v.length]! : 0 : v!), list = (v: Value | undefined): Point[] => (Array.isArray(v) ? v : v == null ? [] : [v]) as unknown as Point[];
const xy = (p: Point): Point => ({ x: p.x, y: p.y }), far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y), ZERO: Point = { x: 0, y: 0 };

export const DRAG_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  // `live`: an edit of its settings is no reason to put all things back.
  'artlux/drag@1': { live: true, create: () => null, update: (ctx, i, m: Memory | null) => {
    const start = list(i.Start), n = Math.min(THINGS, start.length), points = list(i.Points), ids = i.Id as Value, places = list(i.Places), one = ctx.set['One Each'] !== false, fire: Fire = [];
    const things: Thing[] = Array.from({ length: n }, (_, k) => { const old = m?.things[k]; return old && (old.own || old.by !== null) ? { ...old } : { at: xy(start[k]!), by: null, off: ZERO, place: -1, own: false }; });
    let which = m && m.which < n ? m.which : -1;
    const say = (pin: string, k: number): void => { which = k; fire.push({ pin, data: k }); };
    // A place that moves takes along what lies in it.
    for (const q of things) if (q.place >= 0) { const p = places[q.place]; if (p) q.at = xy(p); else q.place = -1; }
    if (ctx.events.some(e => e.pin === 'Reset')) things.forEach((q, k) => { q.at = xy(start[k]!); q.by = null; q.place = -1; q.own = false; });

    const now = new Map<number, Point>();
    points.slice(0, FINGERS).forEach((p, k) => { if (nth(i.Here, k) === true) now.set(Array.isArray(ids) ? k < ids.length ? ids[k] as number : k : typeof ids === 'number' && points.length === 1 ? ids : k, xy(p)); });
    const down = m && !ctx.resumed ? [...now.keys()].filter(id => !m.seen.includes(id)) : [], may = (k: number): boolean => nth(i.Enabled, k) === true;
    things.forEach((q, k) => {
      if (q.by === null) return;
      const p = now.get(q.by); if (p) q.at = { x: p.x + q.off.x, y: p.y + q.off.y }; if (p && may(k)) return;
      q.by = null; let near = i.Reach as number;
      places.forEach((c, z) => { const d = far(q.at, c); if (d <= near && !(one && things.some(o => o !== q && o.place === z))) { near = d; q.place = z; } });
      if (q.place >= 0) q.at = xy(places[q.place]!);
      say('Dropped', k);
    });
    for (const id of down) {
      const p = now.get(id)!; let hit = -1, near = Infinity;
      things.forEach((q, k) => { const d = far(q.at, p); if (q.by === null && may(k) && d <= (nth(i.Radius, k) as number) && d < near) { near = d; hit = k; } });
      if (hit < 0) continue;
      const q = things[hit]!; q.by = id; q.off = { x: q.at.x - p.x, y: q.at.y - p.y }; q.place = -1; q.own = true; say('Taken', hit);
    }
    const problem = start.length > THINGS ? `it moves the first ${THINGS} of ${start.length} things: that is the most` : points.length > FINGERS ? `it looks at the first ${FINGERS} of ${points.length} fingers: that is the most` : undefined;
    return { out: { Points: made(things.map(q => q.at) as unknown as Value[], 'point'), Held: made(things.map(q => q.by !== null), 'switch'), Place: made(things.map(q => q.place), 'number'), Which: which }, memory: { things, seen: [...now.keys()], which }, fire, ...(problem !== undefined && { problem }) };
  } },
};
