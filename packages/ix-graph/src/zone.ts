// HitZone: is something inside a place? Every point is tried with every zone. It may wait before it counts somebody in or out, and follows who is who by a number.
import type { NodeDef, Point, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';

const ZONES = 1000, POINTS = 100;
/** By the number of zones: the times of zones that are all empty. */
const NONE: number[][] = [], NOBODY: never[] = [];
/**
 * Who was in which zone. `pairs`: zone × POINTS + place in the list; `n`: how many zones there were; -1: nobody has looked yet.
 * The other lists stand beside `pairs` and are left out when they say nothing, so a zone without waits and numbers remembers what it always did.
 * `how`: 0 counts and is inside · 1 inside, but still waits (In After) · 2 counts, but was seen outside (Out After) · 3 counts, but is gone from the list, and keeps its margin.
 * `at`: since when, for 1 to 3. `who`: its number of Ids, null: it goes by its place. `since`: since when each zone has had somebody, null: it is empty.
 */
interface In { n: number; pairs: number[]; how?: number[]; at?: number[]; who?: (number | null)[]; since?: (number | null)[] }
const long = (...l: (Value | undefined)[]): number => { const all = l.filter(Array.isArray) as Value[][]; return !all.length ? 1 : all.some(x => !x.length) ? 0 : Math.max(...all.map(x => x.length)); };
const nth = (v: Value | undefined, k: number): Value => (Array.isArray(v) ? v[k % v.length]! : v!);
const same = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean => a === b || a !== undefined && b !== undefined && a.length === b.length && a.every((x, k) => x === b[k]);
/** Is a point inside: `w` and `h` are half of the zone, and `more` is its margin. For a circle `w` is its radius. */
/** Is a point inside: `w` and `h` are half of the zone, for a circle `w` is its radius; `more` is its margin. */
export const hits = (q: Point, c: Point, w: number, h: number, rect: boolean, more: number): boolean => { const x = Math.abs(q.x - c.x), y = Math.abs(q.y - c.y); return rect ? x <= w + more && y <= h + more : Math.hypot(x, y) <= w + more; };

export const ZONE_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  'artlux/hit-zone@1': { live: true, create: (): In => ({ n: -1, pairs: [] }), update: (ctx, i, m: In) => {
    const rect = ctx.set.Shape === 'Rectangle', sizes = rect ? [i.Width, i.Height] : [i.Width], all = long(i['Zone At'], ...sizes), many = [i['Zone At'], ...sizes].some(Array.isArray), n = Math.min(ZONES, all), who = long(i.Points, i.Here), p = Math.min(POINTS, who), margin = i.Margin as number;
    const t = ctx.t, inMs = (i['In After'] as number) * 1000, outMs = (i['Out After'] as number) * 1000;
    // One number alone is a list of one.
    const ids = (Array.isArray(i.Ids) ? i.Ids : ctx.given('Ids') ? [i.Ids] : NOBODY) as number[];
    const at = Array.from({ length: p }, (_, k) => (nth(i.Here, k) === true ? nth(i.Points, k) as unknown as Point : null));
    // Nothing waits and nobody has a number: who is inside counts, and the margin goes by the place. This is most zones, so it costs no more than that.
    const simple = !inMs && !outMs && !ids.length && !m.how && !m.who;
    const busy = new Set<number>(), Count: number[] = [], pairs: number[] = [], fire: { pin: string; data: Value }[] = [];
    let how: number[] | undefined, since: number[] | undefined, whose: (number | null)[] | undefined;
    if (simple) {
      const was = new Set(m.pairs);
      for (const x of m.pairs) busy.add(Math.floor(x / POINTS));
      for (let z = 0; z < n; z++) {
        const c = nth(i['Zone At'], z) as unknown as Point, w = (nth(i.Width, z) as number) / 2, h = rect ? (nth(i.Height, z) as number) / 2 : w; let inside = 0;
        for (let k = 0; k < p; k++) { const q = at[k]; if (q && hits(q, c, w, h, rect, was.has(z * POINTS + k) ? margin : 0)) { inside++; pairs.push(z * POINTS + k); } }
        Count.push(inside);
      }
    } else {
      // Of two equal numbers the first counts: the second point is not looked at.
      const idAt: (number | null)[] = [], placeOf = new Map<number, number>();
      for (let k = 0; k < p; k++) { const id = k < ids.length ? ids[k]! : null; idAt.push(id); if (id !== null) { if (placeOf.has(id)) at[k] = null; else placeOf.set(id, k); } }
      // Who of the image before stands where in the list now.
      const prev = new Map<number, number>(), place: (number | undefined)[] = [], seen = new Uint8Array(m.pairs.length), h0: number[] = [], a0: number[] = [], w0: (number | null)[] = [];
      for (let j = 0; j < m.pairs.length; j++) {
        const z = Math.floor(m.pairs[j]! / POINTS), id = m.who?.[j] ?? null, was = m.pairs[j]! % POINTS, k = id !== null ? placeOf.get(id) : was < p && idAt[was] === null ? was : undefined;
        if (k !== undefined) prev.set(z * POINTS + k, j);
        place.push(k);
        if (m.how?.[j] !== 1) busy.add(z);
      }
      const keep = (pair: number, state: number, from: number, id: number | null): void => { pairs.push(pair); h0.push(state); a0.push(state ? from : 0); w0.push(id); };
      for (let z = 0; z < n; z++) {
        const c = nth(i['Zone At'], z) as unknown as Point, w = (nth(i.Width, z) as number) / 2, h = rect ? (nth(i.Height, z) as number) / 2 : w; let inside = 0;
        // In the first image, in a new zone and after a restart, who is there counts at once.
        const atOnce = inMs <= 0 || z >= m.n || ctx.resumed;
        for (let k = 0; k < p; k++) {
          const q = at[k]; if (!q) continue;
          const pair = z * POINTS + k, j = prev.get(pair);
          if (!hits(q, c, w, h, rect, j !== undefined && m.how?.[j] !== 2 ? margin : 0)) continue;
          let state = 0, from = 0;
          if (j !== undefined) { seen[j] = 1; if (m.how?.[j] === 1 && !ctx.resumed) { from = m.at![j]!; state = t - from >= inMs - 1e-6 ? 0 : 1; } } else if (!atOnce) { from = t; state = 1; }
          keep(pair, state, from, idAt[k]!);
          if (!state) inside++;
        }
        Count.push(inside);
      }
      // Out After: who counted and is not inside now goes on to count for a while, outside the zone or gone from the list.
      if (outMs > 0) for (let j = 0; j < m.pairs.length; j++) {
        const z = Math.floor(m.pairs[j]! / POINTS), was = m.how?.[j] ?? 0; if (seen[j] || was === 1 || z >= n || Count[z]! >= POINTS) continue;
        const k = place[j], here = k !== undefined && at[k] !== null, from = was ? m.at![j]! : t;
        if (t - from >= outMs - 1e-6) continue;
        keep(k === undefined ? m.pairs[j]! : z * POINTS + k, here || was === 2 ? 2 : 3, from, m.who?.[j] ?? null);
        Count[z]!++;
      }
      if (h0.some(x => x)) { how = h0; since = a0; }
      if (w0.some(x => x !== null)) whose = w0;
    }
    // Since when each zone has somebody. Made anew only when a zone fills or empties.
    let full = m.n === n ? m.since : undefined, turned = m.n !== n;
    for (let z = 0; z < n; z++) {
      const there = Count[z]! > 0;
      if (there !== (full?.[z] != null)) turned = true;
      // A zone that is new is quiet, as everything is in the first image; and after a restart nobody comes who was there already.
      if (z < m.n && there !== busy.has(z) && !(there && ctx.resumed)) fire.push({ pin: there ? 'Goes In' : 'Goes Out', data: z });
    }
    if (turned) { const l = Count.map((c, z) => (c ? busy.has(z) ? m.since?.[z] ?? t : t : null)); full = l.some(x => x !== null) ? l : undefined; }
    // One zone that is not a list gets no lists: most are so.
    const Time = !many ? (full?.[0] != null ? (t - full[0]) / 1000 : 0) : made(!full ? NONE[n] ??= new Array<number>(n).fill(0) : full.map(from => (from === null ? 0 : (t - from) / 1000)), 'number');
    const problem = all > ZONES ? `it looks at the first ${ZONES} of ${all} zones: that is the most` : who > POINTS ? `it looks for the first ${POINTS} of ${who} places: that is the most` : undefined;
    const kept = m.n === n && same(pairs, m.pairs) && same(how, m.how) && same(since, m.at) && same(whose, m.who) && same(full, m.since);
    const Inside = many ? made(Count.map(c => c > 0), 'switch') : Count[0]! > 0;
    return { out: { Inside, Zone: many ? (Inside as boolean[]).indexOf(true) : Inside ? 0 : -1, Count: many ? made(Count, 'number') : Count[0]!, Time }, memory: kept ? m : { n, pairs, ...(how && { how, at: since! }), ...(whose && { who: whose }), ...(full && { since: full }) }, fire, ...(problem !== undefined && { problem }) };
  } },
};
