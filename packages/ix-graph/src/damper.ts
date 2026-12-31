// *Damper*: what comes in changes suddenly, what goes out follows softly. A number, a place, a colour or an angle, and a list of them: each copy has its own memory.
// Both movements are the exact solution while the input goes in a straight line from one frame to the next, so no frame rate is in them.
import type { Colour, NodeDef, Point, Value } from '@artlux/ix-contracts';
import { turn } from './circle.ts';
import { made } from './convert.ts';

/** One number, as it has always been saved. `v`: how fast it goes, only with Bounce. */
interface One { y: number; u: number; time: number; v?: number }
/** Several: the parts of all copies in one row, three for each colour. */
interface Many { of: string; y: number[]; u: number[]; time: number; v?: number[] }
type Memory = One | Many | null;
const PARTS: Record<string, number> = { Point: 2, Colour: 3 };
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const apart = (kind: string, v: Value): number[] => (kind === 'Point' ? [num((v as Point)?.x), num((v as Point)?.y)] : kind === 'Colour' ? [num((v as Colour)?.r), num((v as Colour)?.g), num((v as Colour)?.b)] : [num(v)]);
/** The short way: more than -180, 180 at most. */
const short = (d: number): number => { const r = turn(d, 360); return r > 180 ? r - 360 : r; };
const light = (v: number): number => Math.min(1, Math.max(0, v));

export const DAMPER_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update'>> = {
  'artlux/damper@1': {
    create: () => null,
    update: (ctx, i, m: Memory) => {
      const kind = Object.hasOwn(PARTS, String(ctx.set.Kind)) || ctx.set.Kind === 'Angle' ? String(ctx.set.Kind) : 'Number', size = PARTS[kind] ?? 1, list = Array.isArray(i.Input), all = list ? i.Input as Value[] : [i.Input!];
      const time = num(i.Time), bounce = Math.min(1, num(i.Bounce)), was = !m ? null : 'of' in m ? (m.of === kind ? m : null) : kind === 'Number' ? { y: [m.y], u: [m.u], time: m.time, ...(m.v !== undefined && { v: [m.v] }) } : null;
      const n = all.length * size, U = new Array<number>(n), Y = new Array<number>(n), V = new Array<number>(n), dt = ctx.dt / 1000, mean = was ? (was.time + time) / 2 : 0, k = Math.LN10 / mean;
      const x = Math.LN10 * ctx.dt / 1000 / mean, a = -Math.expm1(-x);
      // A spring: from "no swing" at Bounce 0 to a long one at 1. Without a swing it is nine tenths of the way after Time, as the soft one.
      const w = 3.89 / mean, z = 1 - 0.9 * bounce, wd = w * Math.sqrt(1 - z * z), fades = Math.exp(-z * w * dt), cos = Math.cos(wd * dt), sin = wd * dt < 1e-6 ? dt : Math.sin(wd * dt) / wd;
      for (let c = 0; c < all.length; c++) {
        const parts = apart(kind, all[c]!);
        for (let j = 0; j < size; j++) {
          const q = c * size + j, y0 = was?.y[q]; let u = parts[j]!, u0 = was?.u[q] ?? u;
          // From where it is to where it shall be, over 0 when that is nearer.
          if (kind === 'Angle' && y0 !== undefined) { const step = short(u - u0); u = y0 + short(u - y0); u0 = u - step; }
          let y = u, v = 0;
          if (y0 !== undefined && time > 0 && bounce > 0) {
            const s = dt > 0 ? (u - u0) / dt : 0, late = 2 * z * s / w, e = y0 - u0 + late, f = (was!.v?.[q] ?? k * (u0 - y0)) - s;
            y = u - late + fades * (e * cos + (f + z * w * e) * sin);
            v = s + fades * (f * cos - (z * w * f + w * w * e) * sin);
          } else if (y0 !== undefined && time > 0) y = y0 + (u0 - y0) * a + (u - u0) * (x > 0 ? 1 - a / x : 0);
          if (!Number.isFinite(y) || !Number.isFinite(v)) { y = u; v = 0; }
          if (kind === 'Angle') { const r = turn(y, 360); u += r - y; y = r; }
          U[q] = u + 0; Y[q] = y + 0; V[q] = v + 0;
        }
      }
      const at = (c: number): Value => { const q = c * size; return kind === 'Point' ? { x: Y[q]!, y: Y[q + 1]! } : kind === 'Colour' ? { r: light(Y[q]!), g: light(Y[q + 1]!), b: light(Y[q + 2]!) } : Y[q]!; };
      const Output: Value = list ? made(Array.from({ length: all.length }, (_, c) => at(c)), kind === 'Point' ? 'point' : kind === 'Colour' ? 'colour' : 'number') : at(0);
      const memory: Memory = kind === 'Number' && !list ? { y: Y[0]!, u: U[0]!, time, ...(bounce > 0 && { v: V[0]! }) } : { of: kind, y: Y, u: U, time, ...(bounce > 0 && { v: V }) };
      return { out: { Output }, memory };
    },
  },
};
