// Where each drawn picture stands on the one sheet that the hidden page paints. Pure.
export interface Box { x: number; y: number; w: number; h: number }
export interface Size { w: number; h: number }
/** Chromium gives a WebGL canvas at most so many pixels, and silently a smaller one when it is asked for more (Electron 42, measured): four pictures of 4K, or sixteen of 1080p. */
export const AREA = 7680 * 4320;
const LONGEST = 8192;

const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const bounds = (all: readonly Box[]): Size => ({ w: Math.max(0, ...all.map(b => b.x + b.w)), h: Math.max(0, ...all.map(b => b.y + b.h)) });
/** The place that lets the sheet grow least; beside or under what is there. Null: no room. */
export function spot(taken: readonly Box[], { w, h }: Size): Box | null {
  const is = bounds(taken); let best: Box | null = null, least = Infinity;
  for (const y of new Set([0, ...taken.map(b => b.y + b.h)])) for (const x of new Set([0, ...taken.map(b => b.x + b.w)])) {
    const b = { x, y, w, h }, wide = Math.max(is.w, x + w), high = Math.max(is.h, y + h), area = wide * high;
    if (wide <= LONGEST && high <= LONGEST && area <= AREA && (area < least || (area === least && best && (y < best.y || (y === best.y && x < best.x)))) && !taken.some(t => over(t, b))) { best = b; least = area; }
  }
  return best;
}
const area = (all: Iterable<Size>) => { let n = 0; for (const b of all) n += b.w * b.h; return n; }, SMALL = 1920 * 1080 * 2;
type Sizes<K> = readonly (readonly [K, Size])[];
const place = <K>(all: Sizes<K>, out: Map<K, Box>): Map<K, Box> | null => { for (const [k, s] of all) if (!out.has(k)) { const b = spot([...out.values()], s); if (!b) return null; out.set(k, b); } return out; };
/** Who has a place keeps it, so that its picture goes on without a pause; all move only when there is no room, or most of the sheet is empty.
 * More than fits on a sheet: the largest are drawn smaller, as little as needed. */
export function arrange<K>(all: Sizes<K>, was: ReadonlyMap<K, Box>): Map<K, Box> {
  for (let most = Math.max(0, ...all.map(([, s]) => s.w * s.h)); ; most *= 0.9) {
    const sizes = all.map(([k, s]) => { const r = Math.sqrt(Math.min(1, most / (s.w * s.h))); return [k, r === 1 ? s : { w: Math.max(1, Math.floor(s.w * r)), h: Math.max(1, Math.floor(s.h * r)) }] as const; });
    if (area(sizes.map(s => s[1])) > AREA) continue;
    const kept = place(sizes, new Map(sizes.flatMap(([k, s]) => { const b = was.get(k); return b && b.w === s.w && b.h === s.h ? [[k, b] as const] : []; }))), full = (m: Map<K, Box>) => { const b = bounds([...m.values()]); return b.w * b.h; };
    if (kept && (full(kept) <= SMALL || full(kept) <= 3 * area(kept.values()))) return kept;
    const fresh = place([...sizes].sort(([, a], [, b]) => b.h - a.h || b.w - a.w), new Map());
    if (kept && (!fresh || full(kept) <= full(fresh))) return kept;
    if (fresh) return fresh;
  }
}
