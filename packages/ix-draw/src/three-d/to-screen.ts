// WorldToScreen, the half on the page: it tells the graph where the points are that only the page knows, with their speed. The graph does the rest
// (ix-graph, screen.ts), so nothing here has to know a camera. Some dozens at most: it goes back in each image.
import { isRef, type Value } from '@artlux/ix-contracts';
import { MOST_CLOUDS, MOST_TOLD, type Maker } from '../api.ts';
import { num } from '../core/copies.ts';
import { given, isPoints, type Points } from './points.ts';

interface One { id: number; x: number; y: number; z: number; v: [number, number, number]; here: boolean }
interface Row { all: One[]; at: number }
const round = (v: number): number => Math.round(v * 100) / 100 + 0;
/** One number keeps its place in the list as long as it lives: else a ring would go over to another fish when one of them leaves. */
export function follow(r: Row, p: Pick<Points, 'count' | 'm' | 'ids'>, most: number, t: number): void {
  const dt = (t - r.at) / 1000, n = Math.min(most, p.count), left = new Map<number, number>(); if (r.all.length > most) r.all.length = most;
  // Any point may be one that is followed; of the others only the first are looked at.
  const wanted = new Set(r.all.filter(o => o.here).map(o => o.id)); for (let k = 0; k < p.count && (k < n || wanted.size); k++) { const id = p.ids[k]!; if (k < n || wanted.has(id)) left.set(id, k * 16); wanted.delete(id); }
  for (const o of r.all) {
    const a = o.here ? left.get(o.id) : undefined; if (a === undefined) { o.here = false; continue; } left.delete(o.id); const x = p.m[a + 12]!, y = p.m[a + 13]!, z = p.m[a + 14]!, d = Math.hypot(x - o.x, y - o.y, z - o.z);
    if (dt > 0) o.v = dt < 0.25 && d < 300 ? [(x - o.x) / dt, (y - o.y) / dt, (z - o.z) / dt] : [0, 0, 0]; Object.assign(o, { x, y, z });
  }
  let alive = r.all.filter(o => o.here).length;
  for (const [id, a] of left) { if (alive >= n) break; const free = r.all.find(o => !o.here), o: One = { id, x: p.m[a + 12]!, y: p.m[a + 13]!, z: p.m[a + 14]!, v: [0, 0, 0], here: true }; if (free) Object.assign(free, o); else r.all.push(o); alive++; }
  while (r.all.length && !r.all.at(-1)!.here) r.all.pop();
  r.at = t;
}
export const toScreen: Maker<Map<string, Row>> = {
  use: 'artlux/world-to-screen@1', moves: true, watches: true, make: () => new Map(), gives: () => null,
  update(ctx, rows, i) {
    const most = Math.min(MOST_TOLD, Math.max(0, Math.round(num(i.Count, 0, 16)))), out: Value[] = [], now = new Set<string>();
    for (const v of (Array.isArray(i.Points) ? i.Points : [i.Points]).flat()) {
      if (!isRef(v)) continue; const key = `${v.run}/${v.node}`, p = given(ctx, v); if (!isPoints(p) || now.has(key) || now.size >= MOST_CLOUDS) continue; now.add(key);
      if (p.live) { const s = p.live.peek(most, ctx.now.t); if (s) out.push([key, s.t, ...s.each.map(round)] as Value); continue; }
      let r = rows.get(key); if (!r) rows.set(key, r = { all: [], at: NaN }); follow(r, p, most, ctx.now.t);
      out.push([key, ctx.now.t, ...r.all.flatMap(o => [round(o.x), round(o.y), round(o.z), ...o.v.map(round), +o.here])] as Value);
    }
    for (const k of rows.keys()) if (!now.has(k)) rows.delete(k);
    ctx.out('#places', out);
  },
};
