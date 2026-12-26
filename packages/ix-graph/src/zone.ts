// HitZone: is something inside a place? Every point is tried with every zone.
import type { NodeDef, Point, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';

const ZONES = 1000, POINTS = 100;
/** Which pairs are inside (zone × POINTS + point), so that the margin holds only who was in. `n`: how many zones there were; -1: nobody has looked yet. */
interface In { n: number; pairs: number[] }
const long = (...l: (Value | undefined)[]): number => { const all = l.filter(Array.isArray) as Value[][]; return !all.length ? 1 : all.some(x => !x.length) ? 0 : Math.max(...all.map(x => x.length)); };
const nth = (v: Value | undefined, k: number): Value => (Array.isArray(v) ? v[k % v.length]! : v!);

export const ZONE_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  'artlux/hit-zone@1': { live: true, create: (): In => ({ n: -1, pairs: [] }), update: (ctx, i, m: In) => {
    const rect = ctx.set.Shape === 'Rectangle', sizes = rect ? [i.Width, i.Height] : [i.Width], all = long(i['Zone At'], ...sizes), many = [i['Zone At'], ...sizes].some(Array.isArray), n = Math.min(ZONES, all), who = long(i.Points, i.Here), p = Math.min(POINTS, who), margin = i.Margin as number, was = new Set(m.pairs);
    const Inside: boolean[] = [], Count: number[] = [], pairs: number[] = [], fire: { pin: string; data: Value }[] = [];
    const at = Array.from({ length: p }, (_, k) => (nth(i.Here, k) === true ? nth(i.Points, k) as unknown as Point : null)), busy = new Set(m.pairs.map(x => Math.floor(x / POINTS)));
    for (let z = 0; z < n; z++) {
      const c = nth(i['Zone At'], z) as unknown as Point, w = (nth(i.Width, z) as number) / 2, h = rect ? (nth(i.Height, z) as number) / 2 : w; let inside = 0;
      for (let k = 0; k < p; k++) {
        const q = at[k]; if (!q) continue;
        const x = Math.abs(q.x - c.x), y = Math.abs(q.y - c.y), more = was.has(z * POINTS + k) ? margin : 0;
        if (rect ? x <= w + more && y <= h + more : Math.hypot(x, y) <= w + more) { inside++; pairs.push(z * POINTS + k); }
      }
      Inside.push(inside > 0); Count.push(inside);
      // A zone that is new is quiet, as everything is in the first image.
      if (z < m.n && inside > 0 !== busy.has(z)) fire.push({ pin: inside ? 'Goes In' : 'Goes Out', data: z });
    }
    const problem = all > ZONES ? `it looks at the first ${ZONES} of ${all} zones: that is the most` : who > POINTS ? `it looks for the first ${POINTS} of ${who} places: that is the most` : undefined;
    return { out: { Inside: many ? made(Inside, 'switch') : Inside[0] ?? false, Zone: Inside.indexOf(true), Count: many ? made(Count, 'number') : Count[0] ?? 0 }, memory: m.n === n && m.pairs.length === pairs.length && pairs.every((x, k) => x === m.pairs[k]) ? m : { n, pairs }, fire, ...(problem !== undefined && { problem }) };
  } },
};
