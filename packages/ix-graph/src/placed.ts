// The matrix of *Transform (SRT)*, and of all that stands somewhere and looks somewhere: *Transforms* of *People* is made by it too, so both give the same.
// In a file of its own: library.ts takes the code of the nodes in, and people.ts is one of them.
import { MAX_COPIES } from '@artlux/ix-contracts';
import type { Point, Transform, Value } from '@artlux/ix-contracts';
import { cosSin } from './circle.ts';
import { made } from './convert.ts';

const num = (v: Value | undefined): number => v as number;
/** 0 would make a thing without a back and a front, and dividing by it breaks light and touch: it becomes a millionth, which nobody sees. */
const size = (v: number): number => Math.abs(v) < 1e-6 ? (v < 0 ? -1e-6 : 1e-6) : v;
/**
 * Scale, turn round Z, X, Y, move; then `carrier`. Clockwise from the end of each axis: the opposite sign of three.js, the sign of a puck.
 * With lists, one for each copy. Written out, because a scene moves thousands of them in one image: an angle that is the same for all is calculated once.
 */
export function placed(carrier: Value | undefined, by: readonly (Value | undefined)[], at: Value | undefined, flat: boolean): Value {
  let n = 0, none = false, lists = false;
  const look = (v: Value | undefined): void => { if (Array.isArray(v)) { lists = true; n = Math.max(n, v.length); none ||= !v.length; } };
  look(carrier); look(at); for (const v of by) look(v);
  n = !lists ? 1 : none ? 0 : Math.min(MAX_COPIES, n);
  const of = (v: Value | undefined, k: number): Value | undefined => (Array.isArray(v) ? v[k < v.length ? k : k % v.length] : v), [sx, sy, sz, ax, ay, az, tx, ty, tz] = by, out: Value[] = new Array(n);
  let x = cosSin(num(of(ax, 0))), y = cosSin(num(of(ay, 0))), z = cosSin(num(of(az, 0))), good = true;
  for (let k = 0; k < n; k++) {
    if (k) { if (Array.isArray(ax)) x = cosSin(num(of(ax, k))); if (Array.isArray(ay)) y = cosSin(num(of(ay, k))); if (Array.isArray(az)) z = cosSin(num(of(az, k))); }
    const cx = x[0], nx = x[1], cy = y[0], ny = y[1], cz = z[0], nz = z[1], a = size(num(of(sx, k))), b = size(num(of(sy, k))), c = size(num(of(sz, k))), p = of(at, k) as Point, up = of(carrier, k) as Transform | undefined;
    const f0 = (cy * cz - ny * nx * nz) * a, f1 = -cx * nz * a, f2 = (ny * cz + cy * nx * nz) * a, f4 = (cy * nz + ny * nx * cz) * b, f5 = cx * cz * b, f6 = (ny * nz - cy * nx * cz) * b, f8 = -ny * cx * c, f9 = nx * c, f10 = cy * cx * c;
    const f12 = num(of(tx, k)) + p.x, f13 = flat ? 0 : num(of(ty, k)), f14 = num(of(tz, k)) + p.y;
    // Column by column, as three.js: `carrier` × this. `+ 0`: JSON cannot write -0.
    const g = up?.m, m = !g ? [f0 + 0, f1 + 0, f2 + 0, 0, f4 + 0, f5 + 0, f6 + 0, 0, f8 + 0, f9 + 0, f10 + 0, 0, f12 + 0, f13 + 0, f14 + 0, 1] : over(g, f0, f1, f2, f4, f5, f6, f8, f9, f10, f12, f13, f14);
    if (lists) { let sum = 0; for (let j = 0; j < 16; j++) sum += m[j]!; good &&= Number.isFinite(sum); }
    out[k] = { kind: 'transform', m };
  }
  // A sum too large says nothing about its parts: then each is looked at (`each` in lists.ts does the same).
  return !lists ? out[0]! : good || out.every(v => (v as Transform).m.every(Number.isFinite)) ? made(out, 'transform') : out;
}
function over(g: number[], a: number, b: number, c: number, d: number, e: number, f: number, h: number, i: number, j: number, x: number, y: number, z: number): number[] {
  const p = g[0]!, q = g[4]!, r = g[8]!, s = g[12]!, p1 = g[1]!, q1 = g[5]!, r1 = g[9]!, s1 = g[13]!, p2 = g[2]!, q2 = g[6]!, r2 = g[10]!, s2 = g[14]!, p3 = g[3]!, q3 = g[7]!, r3 = g[11]!, s3 = g[15]!;
  return [
    p * a + q * b + r * c + s * 0 + 0, p1 * a + q1 * b + r1 * c + s1 * 0 + 0, p2 * a + q2 * b + r2 * c + s2 * 0 + 0, p3 * a + q3 * b + r3 * c + s3 * 0 + 0,
    p * d + q * e + r * f + s * 0 + 0, p1 * d + q1 * e + r1 * f + s1 * 0 + 0, p2 * d + q2 * e + r2 * f + s2 * 0 + 0, p3 * d + q3 * e + r3 * f + s3 * 0 + 0,
    p * h + q * i + r * j + s * 0 + 0, p1 * h + q1 * i + r1 * j + s1 * 0 + 0, p2 * h + q2 * i + r2 * j + s2 * 0 + 0, p3 * h + q3 * i + r3 * j + s3 * 0 + 0,
    p * x + q * y + r * z + s + 0, p1 * x + q1 * y + r1 * z + s1 + 0, p2 * x + q2 * y + r2 * z + s2 + 0, p3 * x + q3 * y + r3 * z + s3 + 0];
}
