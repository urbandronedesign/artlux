// Flock: the node around flock.ts. What is wired to it becomes places and stones, and what swims becomes points, as those of a Scatter.
import * as THREE from 'three';
import { isRef, MAX_FLOCK, type Point, type Value } from '@artlux/ix-contracts';
import type { Ctx, Maker } from '../api.ts';
import { num } from '../core/copies.ts';
import { placed } from './entity.ts';
import { Flock, TOLD, type Place3, type Rock, type World } from './flock.ts';
import { placesOf } from './moves.ts';
import { flying, isPoints, known, type Points } from './points.ts';
import { begin, next } from './scatter.ts';
import { BODIES } from './swim.ts';

interface State { flock: Flock; points: Points | null; /** The last image, in ms. */ at: number; begun: number; told: Float64Array; /** How bright each is, −1 to 1. */ shade: Float32Array; seed: number }
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v)), round = (v: number): number => Math.round(v * 20) / 20;
/** First steps in one image, for all flocks together, in ms. By the clock: a fixed number of steps took five times as long while the code was new. Where they come to stand is the same however they are cut. */
const FIRST_MS = 4, turn = { t: NaN, until: 0 };
/** How long the members of a flock are, when they do not bend. */
const long = new WeakMap<Points, number>(), M = new THREE.Matrix3(), MOST_ROCKS = 64;

/** A Transform is a ball, or an egg when its sizes differ; a flat place is a pole that stands at every height. */
export function rocksOf(ctx: Ctx, v: Value | undefined, radius: Value | undefined, most = MOST_ROCKS): Rock[] {
  const out: Rock[] = [], put = (m: ArrayLike<number>, i: number, flat: boolean): void => {
    const r = Math.max(0, num(radius, out.length, 100)), inv = M.set(m[i]!, m[i + 4]!, m[i + 8]!, m[i + 1]!, m[i + 5]!, m[i + 9]!, m[i + 2]!, m[i + 6]!, m[i + 10]!).multiplyScalar(r).invert().elements;
    if (inv.some(x => x !== 0) && inv.every(Number.isFinite)) out.push({ x: m[i + 12]!, y: m[i + 13]!, z: m[i + 14]!, inv: [...inv], flat });
  };
  for (const x of Array.isArray(v) ? v : v == null ? [] : [v]) {
    if (out.length >= most) { ctx.problem(`Only ${most} obstacles count.`); break; }
    const p = isRef(x) ? known(ctx, x, 'Obstacles') : x; if (isPoints(p)) { for (let k = 0; k < p.count && out.length < most; k++) put(p.m, k * 16, false); continue; }
    const t = placed(x as Value, 0), q = x as Point | null; if (t) put(t, 0, false); else if (typeof q === 'object' && q !== null && Number.isFinite(q.x) && Number.isFinite(q.y)) put([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, q.x, 0, q.y, 1], 0, true);
  }
  return out;
}
/** Where the others are, where they look and how long they are. */
function othersOf(ctx: Ctx, v: Value | undefined, length: number): Float32Array {
  const all = (Array.isArray(v) ? v : [v]).map(x => known(ctx, x, 'Others')).filter(isPoints), n = all.reduce((s, p) => s + p.count, 0), out = new Float32Array(n * 7); let o = 0;
  for (const p of all) { const m = p.m, one = long.get(p) ?? length; for (let k = 0; k < p.count; k++, o += 7) { const i = k * 16, s = Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!) || 1; for (let c = 0; c < 3; c++) { out[o + c] = m[i + 12 + c]!; out[o + 3 + c] = m[i + c]! / s; } out[o + 6] = (p.swim?.[k * 4 + 3] || one) * s; } }
  return out;
}
export const flock: Maker<State> = {
  use: 'artlux/flock@1', moves: true, gives: s => s.points,
  make: () => ({ flock: new Flock(), points: null, at: NaN, begun: 0, told: new Float64Array(0), shade: new Float32Array(0), seed: NaN }),
  update(ctx, s, i: Record<string, Value>) {
    const n = (k: string, or: number, a = -1e6, b = 1e6) => clamp(num(i[k], 0, or), a, b), length = n('Length', 60, 0.1), body = Math.max(0, BODIES.indexOf(i.Body as typeof BODIES[number])), begun = num(i['#begun'], 0, 0), come = n('Come', 1, 0, 1);
    if (begun !== s.begun) { s.begun = begun; s.flock.again(); }
    const w: World = {
      count: Math.round(n('Count', 100, 0, MAX_FLOCK)), length, speed: n('Speed', 200, 0), space: [n('X', 0), n('Y', 0), n('Z', 0), n('Size X', 1200, 0), n('Size Y', 500, 0), n('Size Z', 600, 0)],
      together: n('Together', 0.5, 0, 1), apart: n('Apart', 0.5, 0, 1), same: n('Same Way', 0.5, 0, 1), spread: n('Size Spread', 0.2, 0, 0.9), seed: n('Seed', 0),
      come: placesOf(ctx, i['Come To'], come) as Place3[], flee: placesOf(ctx, i['Flee From'], 1) as Place3[], reach: n('Reach', 250, 1), rocks: rocksOf(ctx, i.Obstacles, i.Radius), others: othersOf(ctx, i.Others, length),
    };
    // The moment stands still in a pause: then it goes on some time later all the same.
    if (turn.t !== ctx.now.t || performance.now() > turn.until + 30) Object.assign(turn, { t: ctx.now.t, until: performance.now() + FIRST_MS });
    while (!s.flock.ready(w, { left: performance.now() < turn.until ? 1 : 0 })) if (performance.now() >= turn.until) { s.at = NaN; ctx.wait(); return; }
    s.flock.go(w, Number.isNaN(s.at) ? 0 : (ctx.now.t - s.at) / 1000); s.at = ctx.now.t;
    const f = s.flock, all = f.n, bright = n('Shade Spread', 0.15, 0, 1); if (s.told.length < all * TOLD) s.told = new Float64Array(Math.ceil(all * 1.25) * TOLD); f.give(w, s.told);
    if (s.shade.length < all || s.seed !== w.seed) { s.seed = w.seed; s.shade = new Float32Array(Math.ceil(all * 1.25)); for (let k = 0; k < s.shade.length; k++) { begin(w.seed + 0x5ade, k); s.shade[k] = next() * 2 - 1; } }
    const T = s.told; let count = 0; for (let k = 0; k < all; k++) if (T[k * TOLD + 8]! > 1e-3) count++;
    // New lists for each image: who holds points may trust that they stay as they are.
    const m = new Float32Array(count * 16), ids = new Uint32Array(count), tint = bright > 0 ? new Float32Array(count * 3) : null, swim = BODIES[body] === 'Stiff' ? null : new Float32Array(count * 4);
    for (let k = 0, o = 0; k < all; k++) {
      const t = k * TOLD, live = T[t + 8]!; if (!(live > 1e-3)) continue;
      const a = o * 16, size = T[t + 9]! * live * live * (3 - 2 * live), cy = Math.cos(T[t + 3]!), sy = Math.sin(T[t + 3]!), cp = Math.cos(T[t + 4]!), sp = Math.sin(T[t + 4]!);
      // x to its head, z to its right side, y is its back. It never lies on its side.
      m[a] = cy * cp * size; m[a + 1] = sp * size; m[a + 2] = -sy * cp * size; m[a + 4] = -cy * sp * size; m[a + 5] = cp * size; m[a + 6] = sy * sp * size; m[a + 8] = sy * size; m[a + 10] = cy * size; m[a + 12] = T[t]!; m[a + 13] = T[t + 1]!; m[a + 14] = T[t + 2]!; m[a + 15] = 1;
      ids[o] = k; if (tint) tint.fill(1 + s.shade[k]! * bright, o * 3, o * 3 + 3);
      if (swim) { const p = T[t + 5]!; swim[o * 4] = (p - Math.floor(p)) * 0.9999 + (BODIES[body] === 'Eel' ? 1 : 0); swim[o * 4 + 1] = T[t + 7]!; swim[o * 4 + 2] = T[t + 6]!; swim[o * 4 + 3] = length; }
      o++;
    }
    s.points = flying(count, m, ids, tint, swim); long.set(s.points, length);
    ctx.out('Scared', round(f.scared)); ctx.out('Arrived', round(f.arrived));
  },
};
