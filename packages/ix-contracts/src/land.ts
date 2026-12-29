// The form of the land: a height for each place, without an edge. Written twice, for the processor (landAt, here) and for the card (FORM in ix-draw/src/sdf/land-form.ts): a camera, an animal, a boat ask here and wait for nobody.
// Both must say the same on every system: chance comes from whole numbers, waves from plain sums, never from sin() of a driver. Not ours are the noise with its slopes and the smooth minimum (see the notice below) and `mix32`; the rest is our own code. Its ideas are phasors
// (sums of waves of which only the angle is kept) and plain slopes: gullies are waves that lie across the slope of all that is larger than they are, so small ones run into large ones.
//
// It is counted once in measures of its own, before the rain and after it. Size, Height and Strength only stretch and mix these two, so they can change in every image and nothing is counted anew.
// The gully technique follows Clay John, Fewes and Rune Skovbo Johansen; no code of theirs is used. `mix32` is by Chris Wellons, public domain.
//
// THIRD-PARTY NOTICE. Gradient noise together with its slopes (`noise`), and the smooth minimum with which two dunes and two rivers meet, are written after
// Inigo Quilez, https://iquilezles.org/articles/gradientnoise/ and https://iquilezles.org/articles/smin/
// The MIT License. Copyright © 2017 Inigo Quilez
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
// following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import type { Ref } from './draw.ts';
import type { Colour, Value } from './values.ts';

export type LandKind = 'hills' | 'mountains' | 'dunes' | 'islands' | 'canyon';
export const LAND_KINDS: readonly LandKind[] = ['hills', 'mountains', 'dunes', 'islands', 'canyon'];
/** What asks for another count of everything. */
export interface LandForm { kind: LandKind; seed: number; /** The widest valley of the rain, as a share of the way from one large form to the next. */ valleys: number }
export const LAND_VALLEYS = 0.22;
/** From one large form to the next, in the measures of the form; how high each kind is there; and how much of it is broken rock. */
export const LAND_SIZE = 4000, LAND_TALL: Record<LandKind, number> = { mountains: 2000, hills: 500, dunes: 260, islands: 900, canyon: 800 }, LAND_ROUGH = 0.5;

/** Each layer of noise has a frame of its own: turned, shifted, with cells of one size. 0, 1 bend the land; 2 to 6 the large forms; 7 to 14 gullies; 15 to 19 broken rock. */
export const LAND_FRAMES = 20, LAND_PARTS = { gully: 7, gullies: 8, rock: 15, rocks: 5, waves: 1.7 } as const; const FRAMES = LAND_FRAMES, BASE = 2, { gully: GULLY, gullies: GULLIES, rock: ROCK, rocks: ROCKS, waves: WAVES } = LAND_PARTS;
export interface LandPlan { form: LandForm; kind: number; tall: number; /** From a place to cells, four numbers for each frame; and where its counting begins. */ m: Float64Array; at: Float64Array; /** Cells for each unit. */ q: Float64Array; /** The length of its waves. */ long: Float64Array; salt: number; /** How high the ground is at 0, 0, before the rain and after it: that is height 0 of the scene. For islands it is the water. */ zero: readonly [number, number] }

const mix32 = (h: number): number => { h = Math.imul(h ^ h >>> 16, 0x7feb352d); h = Math.imul(h ^ h >>> 15, 0x846ca68b); return (h ^ h >>> 16) >>> 0; };
const hash = (x: number, y: number, salt: number): number => mix32((Math.imul(x, 1597334677) ^ Math.imul(y, -482951495)) + salt | 0);
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function count(s: LandForm): LandPlan {
  const S = LAND_SIZE, kind = Math.max(0, LAND_KINDS.indexOf(s.kind)), m = new Float64Array(FRAMES * 4), at = new Float64Array(FRAMES * 2), q = new Float64Array(FRAMES), long = new Float64Array(FRAMES), seed = Math.trunc(s.seed) | 0;
  const frame = (i: number, wide: number, turn: number, wave = wide, tall = wide) => {
    const c = Math.cos(turn), n = Math.sin(turn); m.set([c / wide, n / wide, -n / tall, c / tall], i * 4); q[i] = 1 / wide; long[i] = wave;
    const a = hash(i, 77, seed), b = hash(i, 78, seed); at[i * 2] = a % 65536 / 64; at[i * 2 + 1] = b % 65536 / 64;
  };
  // Another turn for each: else the squares of the noise lie on each other and one sees them.
  for (let i = 0; i < 2; i++) frame(i, S * 0.9, 0.5 + i * 1.1);
  for (let k = 0; k < 5; k++) frame(BASE + k, S * [1, 0.51, 0.247, 0.121, 0.061][k]!, 1.3 + k * 2.17);
  if (s.kind === 'dunes') { const wind = 0.55; frame(2, S * 1.4, 0.9); frame(3, S * 0.3, wind); frame(4, S * 0.62, 2.1); frame(5, S * 0.071, wind + 0.5); frame(6, S * 0.17, 0.3); }
  if (s.kind === 'canyon') { frame(2, S * 1.15, 0.4); frame(3, S * 0.63, 1.9); frame(4, S * 0.29, 3.3); }
  for (let k = 0; k < GULLIES; k++) { const l = S * s.valleys * 0.5 ** k; frame(GULLY + k, l * WAVES, 0.7 + k * 2.4, l); }
  for (let k = 0; k < ROCKS; k++) frame(ROCK + k, S * 0.021 * 0.45 ** k, 2.2 + k * 1.7);
  return { form: s, kind, tall: LAND_TALL[s.kind] ?? 2000, m, at, q, long, salt: seed, zero: [0, 0] };
}
/** How much of a layer is there when the places lie `step` apart: what is finer than they can tell is left out, so far away nothing glitters. */
export const landKept = (p: LandPlan, i: number, step: number): number => smooth(2.2, 4.4, p.long[i]! / step);

// ── For the processor ──
const N = new Float64Array(3), Z = new Float64Array(2);
/** The sine of x turns, for the card and here the same: a quarter of it, laid out four times. The odd polynomial of the fifth degree that begins as steep as a sine (π/2) and ends at 1 and flat: from these three its numbers follow, 5/2 − π and π/2 − 3/2. It is off by 0.0004 at most. */
const wave = (x: number): number => { x -= Math.floor(x + 0.5); const t = 1 - Math.abs(1 - 4 * Math.abs(x)), q = t * t, y = t * (1.5707963 + q * (0.0707963 * q - 0.6415927)); return x < 0 ? -y : y; };
function noise(p: LandPlan, i: number, x: number, y: number): void {
  const k = i * 4, a = p.m[k]!, b = p.m[k + 1]!, c = p.m[k + 2]!, d = p.m[k + 3]!, u = a * x + b * y + p.at[i * 2]!, v = c * x + d * y + p.at[i * 2 + 1]!, X = Math.floor(u), Y = Math.floor(v), f = u - X, g = v - Y, s = p.salt + i * 1013;
  const h0 = hash(X, Y, s), h1 = hash(X + 1, Y, s), h2 = hash(X, Y + 1, s), h3 = hash(X + 1, Y + 1, s), G = (h: number) => (h & 65535) / 32767.5 - 1, F = (h: number) => (h >>> 16) / 32767.5 - 1;
  const ax = G(h0), ay = F(h0), bx = G(h1), by = F(h1), cx = G(h2), cy = F(h2), dx = G(h3), dy = F(h3);
  const va = ax * f + ay * g, vb = bx * (f - 1) + by * g, vc = cx * f + cy * (g - 1), vd = dx * (f - 1) + dy * (g - 1), w = va - vb - vc + vd;
  const uf = f * f * f * (f * (f * 6 - 15) + 10), ug = g * g * g * (g * (g * 6 - 15) + 10), df = 30 * f * f * (f * (f - 2) + 1), dg = 30 * g * g * (g * (g - 2) + 1);
  const nx = ax + uf * (bx - ax) + ug * (cx - ax) + uf * ug * (ax - bx - cx + dx) + df * (ug * w + vb - va), ny = ay + uf * (by - ay) + ug * (cy - ay) + uf * ug * (ay - by - cy + dy) + dg * (uf * w + vc - va);
  N[0] = 1.5 * (va + uf * (vb - va) + ug * (vc - va) + uf * ug * w); N[1] = 1.5 * (a * nx + c * ny); N[2] = 1.5 * (b * nx + d * ny);
}
/** Waves across the direction (ux, uy): many small groups of them, each around a place of chance (a top there, so the opposite direction gives the same), laid over each other. Only their common angle is kept, so they fork as gullies do. */
function gullies(p: LandPlan, i: number, x: number, y: number, ux: number, uy: number): void {
  const k = i * 4, a = p.m[k]!, b = p.m[k + 1]!, c = p.m[k + 2]!, d = p.m[k + 3]!, u = a * x + b * y + p.at[i * 2]!, v = c * x + d * y + p.at[i * 2 + 1]!, X = Math.floor(u), Y = Math.floor(v), f = u - X, g = v - Y, s = p.salt + i * 1013, w = 1 / p.q[i]!, ex = (a * ux + b * uy) * w, ey = (c * ux + d * uy) * w;
  let zx = 0, zy = 0, sum = 0, deep = 0;
  for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) {
    const h = hash(X + r, Y + q, s), jx = (h & 1023) / 2046 - 0.25, jy = (h >>> 10 & 1023) / 2046 - 0.25, dx = f - r - 0.5 - jx, dy = g - q - 0.5 - jy, t = Math.max(0, 1 - (dx * dx + dy * dy) * 0.64), n = t * t, o = (dx * ex + dy * ey) * WAVES;
    zx += n * wave(o + 0.25); zy += n * wave(o); sum += n; deep += n * (h >>> 20 & 1023);
  }
  // Some are deep, some hardly there: all alike they look like a comb.
  zx /= sum; zy /= sum; const l = (0.25 + deep / sum * 1.5 / 1023) / (Math.sqrt(zx * zx + zy * zy) + 0.3); Z[0] = zx * l; Z[1] = zy * l;
}
/** A place: how high (h) and how steep (x, z), before the rain (0) and after it (1). */
export interface LandSpot { h0: number; x0: number; z0: number; h1: number; x1: number; z1: number; /** 0 to 1: water runs together here. */ wet: number; /** −1 in a gully, 1 on its edge. */ edge: number }
const near0 = (x: number, e: number): number => Math.sqrt(x * x + e);
/** The land at a place, as fine as a picture with this step has it. */
export function landAt(p: LandPlan, x: number, z: number, step = 0, /** False: only as it was before. */ rain = true): LandSpot {
  const H = p.tall, S = LAND_SIZE, K = (i: number) => step > 0 ? landKept(p, i, step) : 1;
  noise(p, 0, x, z); const bend = p.kind === 4 ? 0.3 : 0.16, w = S * bend, wx = N[0]! * w, xx = 1 + N[1]! * w, xy = N[2]! * w; noise(p, 1, x, z); const wz = N[0]! * w, yx = N[1]! * w, yy = 1 + N[2]! * w, X = x + wx, Y = z + wz;
  /** A layer of the bent land, times `a`, onto (n, gx, gz). */ let n = 0, gx = 0, gz = 0;
  const layer = (i: number): void => { noise(p, i, X, Y); const a = N[1]!, b = N[2]!; n = N[0]!; gx = a * xx + b * yx; gz = a * xy + b * yy; };
  let h = 0, sx = 0, sz = 0, /** Where water would run: the slope without its sharp edges. At an edge the way would turn at once, and the gullies would tear. */ tx = 0, tz = 0, /** Other here than there: where coasts are flat, where layers of stone die out. */ place = 0; const add = (k: number): void => { h += n * k; sx += gx * k; sz += gz * k; tx += gx * k; tz += gz * k; }; const both = (k: number): void => { sx *= k; sz *= k; tx *= k; tz *= k; };
  /** A sharp ridge where the layer goes through zero. */ const crest = (k: number, e: number): void => { const r = near0(n, e); h += (1 - 2 * r) * k; sx -= 2 * n / r * gx * k; sz -= 2 * n / r * gz * k; };
  if (p.kind === 0) {
    h = 0.42; layer(2); add(0.42); layer(3); add(0.2); layer(4); add(0.085 * K(4)); layer(5); add(0.03 * K(5));
    const d = near0(h, 0.004), e = 1 + h / d; h = (h + d) * 0.5; both(e * 0.5); const q = h; h = q * (0.45 + 0.55 * q); both(0.45 + 1.1 * q);
  } else if (p.kind === 1) {
    h = 0.37; layer(2); add(0.6); crest(0.19, 0.02); layer(3); add(0.24); crest(0.13, 0.02); layer(4); add(0.07 * K(4)); layer(5); add(0.02 * K(5));
    const d = near0(h, 0.006), e = 1 + h / d; h = (h + d) * 0.5; both(e * 0.5);
  } else if (p.kind === 2) {
    layer(2); const a0 = n, ax = gx, az = gz; layer(4); const f = p.m, o = N[0]!, ox = gx, oz = gz;
    // The wind blows along x of the frame: a long back, a crest, and a short steep side in its shade.
    for (const [i, much, by] of [[3, 0.82, 1.15], [5, 0.12, 2.6]] as const) {
      let q = o, qx = ox, qz = oz; if (i === 5) { layer(6); q = n; qx = gx; qz = gz; }
      const k = i * 4, v = f[k]! * X + f[k + 1]! * Y + p.at[i * 2]! + by * q, t = v - Math.floor(v), vx = f[k]! * xx + f[k + 1]! * yx + by * qx, vz = f[k]! * xy + f[k + 1]! * yy + by * qz;
      // The crest is as round as the places lie apart: a sharper one would have teeth.
      const c = 0.7, up = t / c, dn = (1 - t) / (1 - c), y0 = up * up * (1.9 - 0.9 * up), y1 = dn * (1 - 0.7 * dn * (1 - dn)), k1 = 0.03 + 34 * step * p.q[i]!, e = Math.min(1, Math.max(0, 0.5 + 0.5 * (y1 - y0) / k1)), y = y1 + (y0 - y1) * e - k1 * e * (1 - e), g = up * (3.8 - 2.7 * up) / c * e - (1 - 0.7 * (2 * dn - 3 * dn * dn)) / (1 - c) * (1 - e);
      const b = 0.55 + 0.75 * (i === 3 ? a0 : q), l = near0(b, 0.02), m = (b + l) * 0.5 * much * K(i), md = 0.75 * 0.5 * (1 + b / l) * much * K(i);
      h += y * m; sx += g * vx * m + y * md * (i === 3 ? ax : qx); sz += g * vz * m + y * md * (i === 3 ? az : qz);
    }
    h += 0.1 * a0; sx += 0.1 * ax; sz += 0.1 * az;
  } else if (p.kind === 3) {
    h = -0.16; layer(2); add(0.72); layer(3); add(0.34); crest(0.09, 0.01); layer(4); place = n; add(0.12 * K(4)); layer(5); add(0.05 * K(5)); layer(6); add(0.018 * K(6));
    // On some coasts land and water meet in a flat beach with shallow water before it, on others in a cliff.
    const flat = smooth(-0.1, 0.3, place), r = near0(h, 1.5e-4), up = 0.035 * (1 - flat), c = 1 + up * 1.5e-4 / (r * r * r); h += up * h / r; sx *= c; sz *= c;
    const a = near0(h, 1e-6), w = 0.0003 + 0.045 * flat, e = a * (a + 2 * w) / ((a + w) * (a + w)); h = h * a / (a + w); both(e);
  } else {
    layer(2); const r = near0(n, 0.0006), rx = n / r * gx, rz = n / r * gz; layer(3); const q = near0(n, 0.0006) * 0.62 + 0.05, qx = n / (q - 0.05) * 0.62 * 0.62 * gx, qz = n / (q - 0.05) * 0.62 * 0.62 * gz;
    // The nearer of two rivers, without an edge where they meet.
    const e = Math.min(1, Math.max(0, 0.5 + 0.5 * (q - r) / 0.09)), c = q + (r - q) * e - 0.09 * e * (1 - e), cx = qx + (rx - qx) * e, cz = qz + (rz - qz) * e, u = c / (c + 0.13), v = 0.13 / ((c + 0.13) * (c + 0.13));
    h = u * 1.22 - 0.06; sx = v * cx * 1.22; sz = v * cz * 1.22; const quiet = smooth(0, 0.14, c) * (1 - 0.8 * 4 * e * (1 - e)); tx = sx * quiet; tz = sz * quiet; layer(4); place = n; add(0.05 * K(4)); layer(5); add(0.02 * K(5));
  }
  h *= H; both(H); const b = h, bx = sx, bz = sz;
  // Rain.
  let wet = 0, edge = 0, all = 0, weight = 1; const dry = p.kind === 2 || !rain ? 0 : p.kind === 0 ? 0.75 : p.kind === 4 ? 1.5 : 1, above = smooth(-0.004 * H, 0.075 * H, h), sharp = p.kind === 0 ? -0.5 : 0.55;
  if (dry > 0) for (let k = 0; k < GULLIES; k++) {
    const i = GULLY + k, there = K(i); if (there <= 0) break;
    const l = Math.sqrt(tx * tx + tz * tz) + 1e-9, ux = -tz / l, uy = tx / l, steep = l * l / ((l + 0.19) * Math.sqrt(1 + l * l * 1.6)), a = dry * there * above * (p.kind === 1 ? 0.31 : 0.22) * 0.9 ** k * p.long[i]! * steep; gullies(p, i, x, z, ux, uy);
    const c = Z[0]!, t = sharp > 0 ? (1 - c) * 0.5 : (1 + c) * 0.5, r = Math.sqrt(Math.max(0, t) + 0.015 + (7 * step / p.long[i]!) ** 2), v = sharp > 0 ? 1.27 - 2 * r : 2 * r - 1.27, dv = 0.5 / r, o = Math.abs(sharp), g = c + (v - c) * o, dq = -Z[1]! * 6.2831853 / p.long[i]!, dg = (1 + (dv - 1) * o) * dq;
    h += a * g; sx += a * dg * ux; sz += a * dg * uy; tx += a * dq * ux; tz += a * dq * uy;
    const m = weight * there; edge += c * m; all += m; wet += Math.max(0, -c - 0.2) * m * Math.min(1, l * 3); weight *= 0.72;
  }
  if (all > 0) { edge /= all; wet = Math.min(1, wet / all * 1.6); }
  // Broken rock: edges, not waves.
  let rock = 0; if (p.kind !== 2 && rain) for (let k = 0; k < ROCKS; k++) { const there = K(ROCK + k); if (there <= 0) break; noise(p, ROCK + k, x, z); rock += (0.3 - 1.5 * near0(N[0]!, 0.002 + (3 * step / p.long[ROCK + k]!) ** 2)) * there * 0.26 * p.long[ROCK + k]!; }
  const [h0, x0, z0] = stand(p, b, bx, bz, place, above, rock, step), [h1, x1, z1] = stand(p, h, sx, sz, place, above, rock, step);
  return { h0, x0, z0, h1, x1, z1, wet, edge };
}
/** What stone does with a height: layers of hard and soft, and where it is steep it is broken. */
function stand(p: LandPlan, h: number, sx: number, sz: number, place: number, above: number, rock: number, step: number): [number, number, number] {
  const H = p.tall;
  // The hard ones stand as walls.
  if (p.kind === 4) {
    const x0 = Math.max(0, h / H), q = x0 * 1.6 + 0.17, t = x0 * 6.5 + 0.55 * wave(q), long = 6.5 + 0.55 * 1.6 * 6.2831853 * wave(q + 0.25), c = Math.floor(t), f = t - c, r = mix32(c + p.salt | 0), /* A wall is never thinner than the places can tell, or it gets teeth. */ least = 5 * step * long / H * Math.sqrt(sx * sx + sz * sz), wide = Math.max(0.16 + 0.34 * ((r >>> 8 & 255) / 255), Math.min(1, least)), a = Math.min(0.08 + 0.4 * ((r >>> 16 & 255) / 255), 1 - wide);
    // Thick and thin ones, hard and soft ones; and none goes on for ever.
    const hard = 0.3 + 0.66 * ((r & 255) / 255), there = hard * (1 - smooth(0.5, 1, least)) * smooth(-0.55, 0.1, place + ((r >>> 24) / 255 - 0.5) * 0.9) * smooth(0, 0.04, x0), x1 = Math.min(1, Math.max(0, (f - a) / wide)), e = 1 + there * (6 * x1 * (1 - x1) / wide - 1); h += (c + x1 * x1 * (3 - 2 * x1) - t) * there / long * H; sx *= e; sz *= e;
  }
  const broken = LAND_ROUGH * (0.3 + 0.7 * above) * (0.12 + 0.88 * smooth(0.25, 0.95, Math.sqrt(sx * sx + sz * sz)));
  return [h + rock * broken, sx, sz];
}

// ── Where it is seen first ──
/** The view that a Renderer has without a camera stands here and looks at 0, 0, 0; and the ways in which it sees far. */
const FIRST = [-486, 371, 1032] as const, FAR = [900, 1500, 2300, 3400, 5000, 7500, 11000] as const;
/** The land is laid so that this view is a good one: nothing stands in the way, there is something to look down into, and behind it something to look up to. How good is it when this place is in the middle? */
function good(p: LandPlan, x: number, z: number): number {
  const at = (a: number, b: number) => landAt(p, x + a, z + b, p.kind === 4 ? 8 : 60, false).h0, sea = p.kind === 3, b = sea ? 0 : at(0, 0), [ex, ey, ez] = FIRST, l = Math.hypot(ex, ez); let least = Infinity, most = -1, deep = 0, wide = 0;
  for (const t of [0.35, 0.6, 0.8, 1, 1.15]) least = Math.min(least, ey * t - (at(ex * t, ez * t) - b));
  for (const turn of [-0.45, -0.22, 0, 0.22, 0.45]) { const c = Math.cos(turn), s = Math.sin(turn), dx = (-ex * c + ez * s) / l, dz = (-ez * c - ex * s) / l; let top = -1; for (const d of FAR) { const h = at(ex + dx * d, ez + dz * d) - b; top = Math.max(top, (h - ey) / d); deep = Math.max(deep, Math.min(1, -h / p.tall)); if (sea && d < 2500 && h > 0) wide += Math.min(1, h / 120); } most = Math.max(most, top); }
  const h = at(0, 0), here = sea ? (h > -8 && h < 45 ? 1 : 0) : 0;
  // Above the horizon this view has 0.08: more than that, and there is no sky.
  return Math.min(1, least / 150) * 2 - Math.abs(most - (p.kind === 1 ? 0.065 : 0.03)) * 14 + (sea ? here * 1.5 + Math.min(1, wide / 6) : deep * 1.6);
}
const plans = new Map<string, LandPlan>();
/** Everything that is known before a height is counted. The same land gives the same object, as long as it is among the last few. */
export function landPlan(s: LandForm): LandPlan {
  const key = `${s.kind} ${Math.trunc(s.seed) | 0} ${s.valleys}`; let p = plans.get(key); if (p) { plans.delete(key); plans.set(key, p); return p; }
  p = count(s); let best = -Infinity, bx = 0, bz = 0;
  for (let k = 0; k < 60; k++) { const h = hash(k, 5, p.salt), x = ((h & 65535) / 65536 - 0.5) * 24 * LAND_SIZE, z = ((h >>> 16) / 65536 - 0.5) * 24 * LAND_SIZE, g = good(p, x, z); if (g > best) { best = g; bx = x; bz = z; } }
  for (let i = 0; i < FRAMES; i++) { p.at[i * 2]! += p.m[i * 4]! * bx + p.m[i * 4 + 1]! * bz; p.at[i * 2 + 1]! += p.m[i * 4 + 2]! * bx + p.m[i * 4 + 3]! * bz; }
  // As fine as it is drawn: a house at 0, 0, 0 stands on the ground.
  if (p.kind !== 3) { const o = landAt(p, 0, 0, LAND_STEP); (p as { zero: LandPlan['zero'] }).zero = [o.h0, o.h1]; }
  if (plans.size > 11) plans.delete(plans.keys().next().value!); plans.set(key, p); return p;
}

// ── What travels on the wire ──
/** 0 to 1; 0.5 is how this kind of land has it by itself. The colours lie over those that it has: white changes nothing. */
export interface LandBiomes { snow: number; trees: number; green: number; layers: number; rock: Colour; plants: Colour; sand: Colour }
/** A land as it is now. A node that changes it hands on another one. Only `form` makes work. */
export interface LandNow { form: LandForm; /** From one large form to the next, in units of the scene. */ size: number; /** 1: as high as this kind is. */ height: number; /** 0: no rain ever fell; 1: as nature does it. */ strength: number; biomes: LandBiomes }
export interface LandRef extends Ref { of: 'land'; land: LandNow }
const WHITE: Colour = { r: 1, g: 1, b: 1 };
export const LAND_BIOMES: LandBiomes = { snow: 0.5, trees: 0.5, green: 0.5, layers: 0.5, rock: WHITE, plants: WHITE, sand: WHITE };
export const LAND: LandNow = { form: { kind: 'mountains', seed: 1, valleys: LAND_VALLEYS }, size: LAND_SIZE, height: 1, strength: 1, biomes: LAND_BIOMES };
export const landIn = (v: Value | undefined): LandNow | null => (v as unknown as LandRef | null)?.land ?? null;
/** From the measures of the form to those of the scene: along the ground, and up. */
export const landScale = (l: LandNow): { wide: number; up: number; zero: number } => { const p = landPlan(l.form), wide = Math.max(1e-6, l.size / LAND_SIZE); return { wide, up: wide * l.height, zero: p.zero[0] + (p.zero[1] - p.zero[0]) * l.strength }; };
/** The finest step of the pictures that the card has. */
export const LAND_STEP = LAND_SIZE / 4096;
/** The ground at a place of the scene, from the place as it was counted. */
export function groundOf(l: LandNow, o: LandSpot): { y: number; sx: number; sz: number } { const { up, zero } = landScale(l), s = l.strength; return { y: (o.h0 + (o.h1 - o.h0) * s - zero) * up, sx: (o.x0 + (o.x1 - o.x0) * s) * l.height, sz: (o.z0 + (o.z1 - o.z0) * s) * l.height }; }
export function groundAt(l: LandNow, x: number, z: number, step = LAND_STEP): { y: number; sx: number; sz: number } { const k = LAND_SIZE / Math.max(1e-3, l.size); return groundOf(l, landAt(landPlan(l.form), x * k, z * k, step)); }
