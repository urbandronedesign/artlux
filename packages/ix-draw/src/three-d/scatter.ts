// Points on surfaces, evenly by area. Only numbers: no three.js, no clock, no Math.random. Who calls it: points.ts.
//
// The points stand in one long row that depends only on the seed and the surface: point 7 is the same for a Count of 10 and of 10,000. So a Count
// that grows adds points at the end. What hides points (the slope, a picture) is asked afterwards, for each by itself: a thing that turns loses
// some at its edge and gets others, and no other point jumps.

/** The corners of a surface: three for each triangle, through `index` when there is one. */
export interface Form { p: ArrayLike<number>; /** Normals and places on a picture, when the model has them. */ n: ArrayLike<number> | null; uv: ArrayLike<number> | null; index: ArrayLike<number> | null; start: number; count: number; /** v goes down, as in a glb. */ down?: true }
/** One form at many places: 16 numbers for each, column by column. `now`: where a corner stands in this image, for a surface with bones. */
export interface Batch { form: Form; m: Float32Array; count: number; now?: ((corner: number, out: Float64Array, at: number) => void) | null }

/** As many tries as a surface gets, whatever is asked: one that has no room, or no side that looks up, must come to an end. */
const MOST_TRIES = 300_000, /** After so many tries without room for one more point the surface is full. */ FULL = 3000;
/** Smaller changes than this part of its size do not count as another form: a turning matrix trembles in its last digits. */
const SAME = 1e-4;

// ── Chance ──
let state = 0;
const mix = (h: number): number => { h = Math.imul(h ^ h >>> 16, 0x7feb352d); h = Math.imul(h ^ h >>> 15, 0x846ca68b); return h ^ h >>> 16; };
/** From here on `next` gives the numbers of this seed and this place in the row, the same on every PC. */
export const begin = (seed: number, k: number): void => { state = mix(Math.imul(Math.floor(seed) | 0, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b)); };
/** 0 to 1, never 1. */
export const next = (): number => { state = state + 0x9e3779b9 | 0; return (mix(state) >>> 0) / 0x100000000; };

// ── Areas ──
interface Areas { sum: Float64Array; total: number }
const areasOf = new WeakMap<Form, Areas>();
const corner = (f: Form, t: number): number => f.index ? f.index[f.start + t]! : f.start + t;
/** Twice the area of a triangle, as a direction. */
function cross(f: Form, t: number, m: ArrayLike<number> | null, o: number, out: Float64Array): number {
  const p = f.p, a = corner(f, t) * 3, b = corner(f, t + 1) * 3, c = corner(f, t + 2) * 3;
  let ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
  if (m) { let x = ux, y = uy, z = uz; ux = m[o]! * x + m[o + 4]! * y + m[o + 8]! * z; uy = m[o + 1]! * x + m[o + 5]! * y + m[o + 9]! * z; uz = m[o + 2]! * x + m[o + 6]! * y + m[o + 10]! * z; x = vx; y = vy; z = vz; vx = m[o]! * x + m[o + 4]! * y + m[o + 8]! * z; vy = m[o + 1]! * x + m[o + 5]! * y + m[o + 9]! * z; vz = m[o + 2]! * x + m[o + 6]! * y + m[o + 10]! * z; }
  const x = out[0] = uy * vz - uz * vy, y = out[1] = uz * vx - ux * vz, z = out[2] = ux * vy - uy * vx;
  return Math.sqrt(x * x + y * y + z * z);
}
const C = new Float64Array(3);
const real = (v: number): number => v > 0 && v < Infinity ? v : 0;
/** Of the form as it was made, added up from triangle to triangle. Once for a form. */
function areas(f: Form): Areas {
  let a = areasOf.get(f);
  if (!a) { const n = Math.floor(f.count / 3), sum = new Float64Array(n); let total = 0; for (let t = 0; t < n; t++) sum[t] = total += real(cross(f, t * 3, null, 0, C)); areasOf.set(f, a = { sum, total }); }
  return a;
}
/** The first place whose sum is larger: what has no area is never found. */
function find(sum: Float64Array, v: number): number { let a = 0, b = sum.length - 1; while (a < b) { const m = a + b >> 1; if (sum[m]! > v) b = m; else a = m + 1; } return a; }
/** How the matrix stretches: the lengths of its sides and the angles between them. A turn does not change it. */
function gram(m: ArrayLike<number>, o: number, out: Float64Array, at: number): void {
  let k = at;
  for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) out[k++] = m[o + a * 4]! * m[o + b * 4]! + m[o + a * 4 + 1]! * m[o + b * 4 + 1]! + m[o + a * 4 + 2]! * m[o + b * 4 + 2]!;
}

// ── The row ──
/** The points of one node on its surfaces. Cheap to ask again: only another form, another seed or another distance makes new points. */
export class Scatter {
  private batches: Batch[] = []; private seed = NaN; private apart = -1; private made: Float32Array[] = []; private grams: Float64Array = new Float64Array(0);
  /** Over all copies of all forms. */ private sums = new Float64Array(0); private total = 0; private first: number[] = [];
  /** What is in the row: which copy, which triangle, where on it; its place and direction before the matrix; the number that a picture is compared with. */
  private n = 0; private tried = 0; private misses = 0; private who = new Uint32Array(0); private tri = new Uint32Array(0); private own = new Float32Array(0);
  /** For the distance: a grid of places that finds its neighbours. */ private heads = new Int32Array(0); private links = new Int32Array(0); private at = new Float64Array(0);
  /** How often the surface was looked at anew. */ times = 0;
  get size(): number { return this.total; }

  /** Tells it what is there. True: the points are others now, not only moved. */
  on(batches: Batch[], seed: number, apart: number): boolean {
    batches = batches.filter(b => b.count > 0 && b.form.count >= 3);
    const old = this.batches, same = this.seed === seed && this.apart === apart && old.length === batches.length && batches.every((b, i) => b.form === old[i]!.form && b.count === old[i]!.count) && (apart > 0 ? this.rigid(batches) : this.alike(batches));
    this.batches = batches;
    if (same) return false;
    this.times++; this.seed = seed; this.apart = apart; this.n = this.tried = this.misses = 0;
    this.made = batches.map(b => b.m.slice(0, b.count * 16)); this.measure();
    if (this.links.length) { this.heads.fill(-1); }
    return true;
  }
  /** Without a distance only the shares count: all may grow together, and each may go where it wants. */
  private alike(batches: Batch[]): boolean {
    const g = new Float64Array(6), all = this.grams; let k = 0, by = 0;
    for (const b of batches) for (let i = 0; i < b.count; i++, k += 6) {
      gram(b.m, i * 16, g, 0);
      const was = all[k]! + all[k + 3]! + all[k + 5]!, now = g[0]! + g[3]! + g[5]!;
      if (!by) { if (!(was > 0 && now > 0)) return false; by = now / was; }
      for (let j = 0; j < 6; j++) if (!(Math.abs(g[j]! - all[k + j]! * by) <= SAME * was * by)) return false;
    }
    return true;
  }
  /** With one, everything must keep its size, and its place to all the others. */
  private rigid(batches: Batch[]): boolean {
    const g = new Float64Array(6); let k = 0;
    for (const b of batches) for (let i = 0; i < b.count; i++, k += 6) { gram(b.m, i * 16, g, 0); const was = this.grams[k]! + this.grams[k + 3]! + this.grams[k + 5]!; for (let j = 0; j < 6; j++) if (!(Math.abs(g[j]! - this.grams[k + j]!) <= SAME * was)) return false; }
    if (k <= 6) return true;
    // The way from the first copy to each other one, seen from the first: the same as before?
    const far = (m: Float32Array, o: number, a: Float32Array, c: number) => { const x = m[o + 12]! - a[12]!, y = m[o + 13]! - a[13]!, z = m[o + 14]! - a[14]!; return a[c]! * x + a[c + 1]! * y + a[c + 2]! * z; }, lean = (m: Float32Array, o: number, a: Float32Array, c: number, d: number) => a[c]! * m[o + d]! + a[c + 1]! * m[o + d + 1]! + a[c + 2]! * m[o + d + 2]!;
    const a = batches[0]!.m, a0 = this.made[0]!, r = this.grams[0]! + this.grams[3]! + this.grams[5]!;
    return batches.every((b, j) => { const m0 = this.made[j]!; for (let i = 0; i < b.count; i++) for (let c = 0; c < 12; c += 4) { const x = far(m0, i * 16, a0, c); if (!(Math.abs(far(b.m, i * 16, a, c) - x) <= SAME * (r + Math.abs(x)))) return false; for (let d = 0; d < 12; d += 4) { const y = lean(m0, i * 16, a0, c, d); if (!(Math.abs(lean(b.m, i * 16, a, c, d) - y) <= SAME * (r + Math.abs(y)))) return false; } } return true; });
  }
  private measure(): void {
    const all = this.batches.reduce((n, b) => n + b.count, 0); this.grams = new Float64Array(all * 6); this.sums = new Float64Array(all); this.first = []; this.total = 0; let k = 0;
    for (const b of this.batches) {
      this.first.push(k); const known = new Map<string, number>(), f = b.form, n = Math.floor(f.count / 3) * 3;
      for (let i = 0; i < b.count; i++, k++) {
        gram(b.m, i * 16, this.grams, k * 6);
        // Copies that are only larger or smaller have the same shares: a thousand balls are measured once.
        const g = this.grams, s = g[k * 6]! + g[k * 6 + 3]! + g[k * 6 + 5]!; let area = 0;
        if (s > 0 && s < Infinity) { let name = ''; for (let j = 0; j < 6; j++) name += `${Math.round(g[k * 6 + j]! / s * 1e5)} `; let one = known.get(name); if (one === undefined) { one = 0; for (let t = 0; t < n; t += 3) one += real(cross(f, t, b.m, i * 16, C)); known.set(name, one /= s); } area = one * s; }
        this.sums[k] = this.total += area / 2;
      }
    }
  }
  /** One more try. */
  private more(): void {
    if (this.n === this.who.length) { const room = Math.max(256, this.n * 2), grow = <T extends Uint32Array | Float32Array>(a: T, by: number): T => { const b = new (a.constructor as new (n: number) => T)(room * by); b.set(a as never); return b; }; this.who = grow(this.who, 1); this.tri = grow(this.tri, 1); this.own = grow(this.own, 9); }
    const k = this.tried++, n = this.n; begin(this.seed, k);
    const i = find(this.sums, next() * this.total); let j = this.batches.length - 1; while (this.first[j]! > i) j--;
    const b = this.batches[j]!, f = b.form, a = areas(f), o = (i - this.first[j]!) * 16, m = b.m, g = i * 6, G = this.grams;
    // The triangles are chosen as large as they were made. How much this copy stretches each of them is made good by throwing away: more than half stay.
    const xx = G[g]!, yy = G[g + 3]!, zz = G[g + 5]!, most = Math.sqrt(largest(xx, G[g + 1]!, G[g + 2]!, yy, G[g + 4]!, zz)); let t = 0;
    for (let tries = 0; tries < 64; tries++) { t = find(a.sum, next() * a.total) * 3; const was = cross(f, t, null, 0, C), now = cross(f, t, m, o, C); if (next() * most * was <= now * 1.00001) break; }
    let u = next(), v = next(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, pick = next();
    const A = corner(f, t) * 3, B = corner(f, t + 1) * 3, D = corner(f, t + 2) * 3, p = f.p, own = this.own, e = n * 9;
    const x = p[A]! * w + p[B]! * u + p[D]! * v, y = p[A + 1]! * w + p[B + 1]! * u + p[D + 1]! * v, z = p[A + 2]! * w + p[B + 2]! * u + p[D + 2]! * v;
    if (this.apart > 0 && !this.room(n, m[o]! * x + m[o + 4]! * y + m[o + 8]! * z + m[o + 12]!, m[o + 1]! * x + m[o + 5]! * y + m[o + 9]! * z + m[o + 13]!, m[o + 2]! * x + m[o + 6]! * y + m[o + 10]! * z + m[o + 14]!)) { this.misses++; return; }
    let nx = 0, ny = 0, nz = 0, l = 0;
    if (f.n) { const q = f.n; nx = q[A]! * w + q[B]! * u + q[D]! * v; ny = q[A + 1]! * w + q[B + 1]! * u + q[D + 1]! * v; nz = q[A + 2]! * w + q[B + 2]! * u + q[D + 2]! * v; l = Math.sqrt(nx * nx + ny * ny + nz * nz); }
    if (!(l > 1e-6 && l < Infinity)) { l = cross(f, t, null, 0, C) || 1; nx = C[0]!; ny = C[1]!; nz = C[2]!; }
    this.misses = 0; this.n++; this.who[n] = i; this.tri[n] = t; own[e] = x; own[e + 1] = y; own[e + 2] = z; own[e + 3] = nx / l; own[e + 4] = ny / l; own[e + 5] = nz / l; own[e + 6] = u; own[e + 7] = v; own[e + 8] = pick;
  }
  /** Is there room for one more point here? Then it is taken. */
  private room(n: number, x: number, y: number, z: number): boolean {
    const d = this.apart, cx = Math.floor(x / d), cy = Math.floor(y / d), cz = Math.floor(z / d), d2 = d * d;
    if (n + 1 > this.links.length || !this.heads.length) {
      const room = Math.max(1024, this.links.length * 2), at = new Float64Array(room * 3), links = new Int32Array(room); at.set(this.at); links.set(this.links); this.at = at; this.links = links; this.heads = new Int32Array(room * 2).fill(-1);
      for (let i = 0; i < n; i++) { const h = this.cell(Math.floor(at[i * 3]! / d), Math.floor(at[i * 3 + 1]! / d), Math.floor(at[i * 3 + 2]! / d)); links[i] = this.heads[h]!; this.heads[h] = i; }
    }
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (let i = this.heads[this.cell(cx + a, cy + b, cz + c)]!; i >= 0; i = this.links[i]!) { const p = i * 3, q = this.at[p]! - x, r = this.at[p + 1]! - y, s = this.at[p + 2]! - z; if (q * q + r * r + s * s < d2) return false; }
    const h = this.cell(cx, cy, cz); this.links[n] = this.heads[h]!; this.heads[h] = n; this.at[n * 3] = x; this.at[n * 3 + 1] = y; this.at[n * 3 + 2] = z;
    return true;
  }
  private cell(x: number, y: number, z: number): number { return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & this.heads.length - 1; }

  /** The first `count` points of the row that may be seen, where their surfaces are now. `full`: no more would fit, or no more were found. */
  give(count: number, up: number, bright: ((u: number, v: number) => number) | null): Given {
    const m = new Float32Array(count * 16), ids = new Uint32Array(count); let n = 0, full = false;
    // Exactly at a corner of a ground that lies flat, 0° must still take it.
    const least = up >= 180 ? -2 : Math.cos(Math.max(0, up) * Math.PI / 180) - 1e-6;
    if (this.total > 0) for (let k = 0; n < count; k++) {
      while (k >= this.n && !(full = this.tried >= Math.max(MOST_TRIES, count * 6) || this.misses >= FULL)) this.more();
      if (k >= this.n) break;
      if (bright) { const [u, v] = this.uv(k); if (!(this.own[k * 9 + 8]! < bright(u, v))) continue; }
      if (!this.stand(k, m, n * 16, least)) continue;
      ids[n++] = k;
    }
    return n === count ? { count, m, ids, full } : { count: n, m: m.slice(0, n * 16), ids: ids.slice(0, n), full };
  }
  private batch(k: number): Batch { let j = this.batches.length - 1; while (this.first[j]! > this.who[k]!) j--; return this.batches[j]!; }
  /** Where it is on a picture; without such places in the middle of it. */
  private uv(k: number): [number, number] {
    const f = this.batch(k).form, q = f.uv; if (!q) return [0.5, 0.5];
    const t = this.tri[k]!, u = this.own[k * 9 + 6]!, v = this.own[k * 9 + 7]!, w = 1 - u - v, A = corner(f, t) * 2, B = corner(f, t + 1) * 2, D = corner(f, t + 2) * 2, y = q[A + 1]! * w + q[B + 1]! * u + q[D + 1]! * v;
    return [q[A]! * w + q[B]! * u + q[D]! * v, f.down ? 1 - y : y];
  }
  /** Its matrix: y along the surface's direction, no size. False: its surface looks too far down. */
  private stand(k: number, out: Float32Array, at: number, least: number): boolean {
    let j = this.batches.length - 1; while (this.first[j]! > this.who[k]!) j--;
    const b = this.batches[j]!, m = b.m, o = (this.who[k]! - this.first[j]!) * 16, own = this.own, e = k * 9;
    let x = own[e]!, y = own[e + 1]!, z = own[e + 2]!, nx = own[e + 3]!, ny = own[e + 4]!, nz = own[e + 5]!, tx: number, ty: number, tz: number;
    // The shortest way from up to its direction, asked where the form was made. From there on the matrix carries it, so nothing flips when a thing turns.
    if (ny > -0.99999) { const q = nx / (1 + ny); tx = 1 - nx * q; ty = -nx; tz = -nz * q; } else { tx = 1; ty = tz = 0; }
    if (b.now) {
      const f = b.form, t = this.tri[k]!, p = f.p, A = corner(f, t), B = corner(f, t + 1), D = corner(f, t + 2), u = own[e + 6]!, v = own[e + 7]!, w = 1 - u - v;
      b.now(A, T, 0); b.now(B, T, 3); b.now(D, T, 6);
      x = T[0]! * w + T[3]! * u + T[6]! * v; y = T[1]! * w + T[4]! * u + T[7]! * v; z = T[2]! * w + T[5]! * u + T[8]! * v;
      // How its triangle was turned and bent since it was made.
      frame(p[A * 3]!, p[A * 3 + 1]!, p[A * 3 + 2]!, p[B * 3]!, p[B * 3 + 1]!, p[B * 3 + 2]!, p[D * 3]!, p[D * 3 + 1]!, p[D * 3 + 2]!, F0); frame(T[0]!, T[1]!, T[2]!, T[3]!, T[4]!, T[5]!, T[6]!, T[7]!, T[8]!, F1);
      const go = (a: number, b: number, c: number) => { const i = F0[0]! * a + F0[1]! * b + F0[2]! * c, j = F0[3]! * a + F0[4]! * b + F0[5]! * c, l = F0[6]! * a + F0[7]! * b + F0[8]! * c; return [F1[0]! * i + F1[3]! * j + F1[6]! * l, F1[1]! * i + F1[4]! * j + F1[7]! * l, F1[2]! * i + F1[5]! * j + F1[8]! * l] as const; };
      [nx, ny, nz] = go(nx, ny, nz); [tx, ty, tz] = go(tx, ty, tz);
    }
    const a0 = m[o]!, a1 = m[o + 1]!, a2 = m[o + 2]!, b0 = m[o + 4]!, b1 = m[o + 5]!, b2 = m[o + 6]!, c0 = m[o + 8]!, c1 = m[o + 9]!, c2 = m[o + 10]!;
    // A direction that stands on a stretched surface: by the sides across it. Mirrored things keep their outside.
    const i0 = b1 * c2 - b2 * c1, i1 = b2 * c0 - b0 * c2, i2 = b0 * c1 - b1 * c0, turn = a0 * i0 + a1 * i1 + a2 * i2 < 0 ? -1 : 1;
    let X = turn * (i0 * nx + (c1 * a2 - c2 * a1) * ny + (a1 * b2 - a2 * b1) * nz), Y = turn * (i1 * nx + (c2 * a0 - c0 * a2) * ny + (a2 * b0 - a0 * b2) * nz), Z = turn * (i2 * nx + (c0 * a1 - c1 * a0) * ny + (a0 * b1 - a1 * b0) * nz), l = Math.sqrt(X * X + Y * Y + Z * Z);
    if (!(l > 0 && l < Infinity)) { X = 0; Y = l = 1; Z = 0; } X /= l; Y /= l; Z /= l;
    if (Y < least) return false;
    let U = a0 * tx + b0 * ty + c0 * tz, V = a1 * tx + b1 * ty + c1 * tz, W = a2 * tx + b2 * ty + c2 * tz, d = U * X + V * Y + W * Z;
    U -= X * d; V -= Y * d; W -= Z * d; l = Math.sqrt(U * U + V * V + W * W);
    if (!(l > 1e-12 && l < Infinity)) { if (Math.abs(X) < 0.9) { U = 1 - X * X; V = -X * Y; W = -X * Z; } else { U = -Z * X; V = -Z * Y; W = 1 - Z * Z; } l = Math.sqrt(U * U + V * V + W * W); }
    U /= l; V /= l; W /= l;
    out[at] = U; out[at + 1] = V; out[at + 2] = W; out[at + 3] = 0; out[at + 4] = X; out[at + 5] = Y; out[at + 6] = Z; out[at + 7] = 0;
    out[at + 8] = V * Z - W * Y; out[at + 9] = W * X - U * Z; out[at + 10] = U * Y - V * X; out[at + 11] = 0;
    out[at + 12] = a0 * x + b0 * y + c0 * z + m[o + 12]!; out[at + 13] = a1 * x + b1 * y + c1 * z + m[o + 13]!; out[at + 14] = a2 * x + b2 * y + c2 * z + m[o + 14]!; out[at + 15] = 1;
    return Number.isFinite(out[at + 12]! + out[at + 13]! + out[at + 14]!);
  }
}
export interface Given { count: number; m: Float32Array; /** The number of each in the row: it stays the same whatever else changes. */ ids: Uint32Array; full: boolean }
const T = new Float64Array(9), F0 = new Float64Array(9), F1 = new Float64Array(9);
/** Three directions at a right angle, held by a triangle: along its first side, and out of it. */
function frame(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, out: Float64Array): void {
  let ux = bx - ax, uy = by - ay, uz = bz - az, l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l;
  const vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
  out[0] = ux; out[1] = uy; out[2] = uz; out[3] = nx; out[4] = ny; out[5] = nz; out[6] = uy * nz - uz * ny; out[7] = uz * nx - ux * nz; out[8] = ux * ny - uy * nx;
}
/** The two longest ways of a stretch, multiplied, squared: no triangle grows more than this. From the sides of its matrix, never too small. */
function largest(xx: number, xy: number, xz: number, yy: number, yz: number, zz: number): number {
  // The areas of the three pairs of sides: no triangle can have more than all of them together, and for a straight stretch the largest one is exact.
  const a = xx * yy - xy * xy, b = xx * zz - xz * xz, c = yy * zz - yz * yz, straight = Math.abs(xy) + Math.abs(xz) + Math.abs(yz) < 1e-5 * (xx + yy + zz);
  return Math.max(0, straight ? Math.max(a, b, c) : a + b + c);
}
