// Which puck shapes cannot work on a table, said before an evening is lost to them.
import type { Point, PuckShape } from '@artlux/ix-contracts';
import { dist, fit, match, ORDERS, usable } from './geometry.ts';

/** Lower than this on its longest side, in mm, a triangle reads the same as its mirror image, and the disc tips over. */
const FLAT_MM = 5;

/** How unlike two triangles are, in mm, once laid on each other as well as possible: what a wrong recognition would need as error. */
export const unlike = (a: readonly Point[], b: readonly Point[]) => match(a, Infinity, b)!.error;

export function checkShapes(shapes: readonly PuckShape[]): string[] {
  const out: string[] = [], good: PuckShape[] = [];
  for (const s of [...shapes].sort((p, q) => p.puck - q.puck || (JSON.stringify(p) < JSON.stringify(q) ? -1 : 1))) {
    const { puck, feet, tolerance: t } = s;
    if (!usable(s) || !Number.isFinite(t)) { out.push(`puck ${puck}: feet must be three points in mm, the tolerance 0 or more`); continue; }
    const [p, q, r] = feet, longest = Math.max(dist(p, q), dist(q, r), dist(r, p)), height = Math.abs((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)) / longest;
    if (!(height > Math.max(FLAT_MM, 2 * t))) { out.push(`puck ${puck}: the three feet are nearly in a line, or too near each other`); continue; }
    // It must not fit on itself after a third of a turn.
    if ([1, 2].some(i => fit(feet, ORDERS[i]!.map(n => feet[n]!)).rms <= t)) out.push(`puck ${puck}: its three sides are too alike, so its angle is ambiguous`);
    for (const o of good) {
      if (o.puck === puck) out.push(`puck ${puck}: listed twice`);
      else if (unlike(feet, o.feet) <= t + o.tolerance) out.push(`pucks ${o.puck} and ${puck}: too alike to be told apart`);
    }
    good.push(s);
  }
  return out;
}
