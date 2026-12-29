// WorldPoint: how high a land is at a place, counted here by the same sums as on the graphics card (ix-contracts/land.ts), so a house or a camera stands on it in the same image.
import { groundOf, LAND, LAND_SIZE, LAND_STEP, landAt, landIn, landPlan, MAX_COPIES, WORLD_POINT } from '@artlux/ix-contracts';
import type { LandPlan, LandSpot, NodeDef, NodeOut, Transform, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';

const listed = (v: Value | undefined): Value[] => (Array.isArray(v) ? v : [v ?? 0]), num = (v: Value | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v + 0 : 0);
/** The places of the last few nodes. A land that only grows, or is washed out more, asks for the same ones: then nothing is counted. A list that did not change is the same object. */
const LAST: { plan: LandPlan; size: number; X: Value | undefined; Z: Value | undefined; spots: LandSpot[] }[] = [];
function spots(plan: LandPlan, size: number, X: Value | undefined, Z: Value | undefined, n: number): LandSpot[] {
  const at = LAST.findIndex(o => o.plan === plan && o.size === size && o.X === X && o.Z === Z && o.spots.length >= n); if (at >= 0) { const o = LAST[at]!; if (at) { LAST.splice(at, 1); LAST.unshift(o); } return o.spots; }
  const xs = listed(X), zs = listed(Z), k = LAND_SIZE / size, spots = Array.from({ length: n }, (_, i) => landAt(plan, num(xs[i % xs.length]) * k, num(zs[i % zs.length]) * k, LAND_STEP));
  LAST.unshift({ plan, size, X, Z, spots }); if (LAST.length > 24) LAST.pop(); return spots;
}
const point: Pick<NodeDef<any>, 'update'> = { update: (_, i): NodeOut<any> => {
  const land = landIn(i.Land) ?? LAND, ins = [i.X, i.Z, i.Above], many = ins.some(Array.isArray), all = ins.map(listed), none = all.some(l => !l.length), n = none ? 0 : Math.min(MAX_COPIES, Math.max(...all.map(l => l.length))), lean = Math.min(1, Math.max(0, num(i.Lean)));
  const found = spots(landPlan(land.form), land.size, i.X, i.Z, n), [xs, zs, over] = all as [Value[], Value[], Value[]], places: Transform[] = new Array(n), high: number[] = new Array(n);
  for (let k = 0; k < n; k++) {
    const g = groundOf(land, found[k]!), y = high[k] = g.y + num(over[k % over.length]) + 0, sx = g.sx * lean, sz = g.sz * lean, l = Math.hypot(sx, 1, sz), a = -sx / l, b = 1 / l, c = -sz / l, t = 1 / (1 + b);
    // The shortest turning from up to the way out of the ground.
    places[k] = { kind: 'transform', m: [1 - a * a * t, -a, -a * c * t, 0, a, b, c, 0, -a * c * t, -c, 1 - c * c * t, 0, num(xs[k % xs.length]), y, num(zs[k % zs.length]), 1].map(v => v + 0) };
  }
  return { out: many ? { Transform: made(places as unknown as Value[], 'transform'), Height: made(high, 'number') } : { Transform: (places[0] ?? null) as unknown as Value, Height: high[0] ?? 0 } };
} };
export const WORLD_CODE = { [WORLD_POINT]: point }, WORLD_STEADY = [WORLD_POINT];
