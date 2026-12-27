// On which of several things does the puck stand? The nearest one within reach, with its name: the step between a place on the table and everything that is asked by name.
import type { NodeDef, Point, Value } from '@artlux/ix-contracts';
import { lines } from './look-up.ts';
import { made } from './convert.ts';
import { some } from './relations.ts';

/** Pucks and fingers. Each looks at every place, in every image. */
const MOST = 100;
const points = (v: Value | undefined): Point[] => (Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]).filter((p): p is Point & Value => typeof (p as unknown as Point | null)?.x === 'number' && typeof (p as unknown as Point).y === 'number') as unknown as Point[];
export const NEAREST_CODE: Record<string, Pick<NodeDef, 'update'>> = {
  'artlux/nearest@1': { update: (_, i) => {
    const at = i.Enabled === false ? [] : points(i.At).slice(0, MOST), places = points(i.Places), names = lines(i.Names).map(s => s.trim()), reach = Number(i.Reach) || 0;
    const got = at.map(p => { let k = -1, far = Infinity; places.forEach((q, n) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < far && (!reach || d <= reach)) { k = n; far = d; } }); return { k, far }; });
    const out = { Name: got.map(g => names[g.k] ?? ''), Index: made(got.map(g => g.k), 'number'), Place: got.map((g, n) => places[g.k] ?? at[n]!), Distance: made(got.map(g => (g.k < 0 ? 0 : g.far)), 'number'), Found: made(got.map(g => +(g.k >= 0)), 'number') };
    const one = !Array.isArray(i.At), wrong = names.length && names.length !== places.length ? `Places has ${places.length} places, Names has ${names.length} names: ${some(names)}` : '';
    return { out: (one ? { Name: out.Name[0] ?? '', Index: out.Index[0] ?? -1, Place: out.Place[0] ?? { x: 0, y: 0 }, Distance: out.Distance[0] ?? 0, Found: out.Found[0] ?? 0 } : out) as Record<string, any>, ...(wrong && { problem: wrong }) };
  } },
};
