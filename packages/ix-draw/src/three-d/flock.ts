// A flock that swims or flies: after "Flocks, Herds, and Schools" (Craig Reynolds, 1987): keep apart, go the same way, stay together. Here is only the movement,
// as numbers: no three.js, no clock, no Math.random. Who calls it: flock-points.ts.
//
// A member is no arrow that is pushed about. It has a heading that turns at a limited rate, a pace that changes slowly, and a little drift to the sides, as
// fish hold their place with their fins. So one that hardly swims stands still, and does not turn at each push of a neighbour.
// It goes in steps of one length, and what is drawn lies between the last two of them. So 30 and 60 images a second show the same.
import { begin, next } from './scatter.ts';

export const STEP = 1 / 30;
/** After a longer gap nobody looked: it goes on from where it was. */
export const LONGEST = 0.25;
/** Before it is seen for the first time, so that it does not begin as a heap of dice. */
const AHEAD = 60, AHEAD_WORK = 60_000;
export interface Place3 { x: number; y: number; z: number; strength: number; /** It counts at every height: a finger on the table, a mast. */ flat?: boolean }
/** `inv`: from the space, as seen from its middle, to a ball of radius 1; column by column. */
export interface Rock { x: number; y: number; z: number; inv: readonly number[]; flat: boolean }
export interface World {
  count: number; length: number; speed: number; /** Its middle and its sides. */ space: readonly [number, number, number, number, number, number];
  together: number; apart: number; same: number; spread: number; seed: number;
  come: readonly Place3[]; flee: readonly Place3[]; reach: number; rocks: readonly Rock[]; /** Of others: x, y, z, their heading, their length. */ others: Float32Array;
}
/** Of each: where it is, where it looks, how it swims. */
const PX = 0, PY = 1, PZ = 2, YAW = 3, PITCH = 4, PHASE = 5, CURVE = 6, AMP = 7, LIVE = 8, SEEN = 9; // these are drawn between two steps
const RATE = 9, PACE = 10, DX = 11, DY = 12, DZ = 13, FEAR = 14, SIZE = 15, C1 = 16, C2 = 17, C3 = 18, C4 = 19, AX = 20, AY = 21, AZ = 22, TX = 23, TY = 24, TZ = 25, HEARD = 26, DART = 27, WIDE = 28;
/** Numbers of each that `give` tells. */
export const TOLD = 10;
const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v), toward = (tau: number): number => 1 - Math.exp(-STEP / tau), SPOTS = [-0.3, 0, 0.3] as const;
const turned = (a: number): number => a - TAU * Math.round(a / TAU);
/** Slow and never the same: two waves that do not meet again. −1 to 1. */
const drift = (t: number, a: number, b: number): number => 0.6 * Math.sin(TAU * (t * (0.05 + 0.06 * b) + a)) + 0.4 * Math.sin(TAU * (t * (0.13 + 0.07 * a) + b));

export class Flock {
  /** How many are there, also those that are just leaving. */ n = 0; /** Shares of all, 0 to 1. */ scared = 0; arrived = 0;
  private a = new Float64Array(0); private was = new Float64Array(0); private steps = 0; private left = 0; private seed: number | null = null; /** Steps still to go before it is seen, and the world as it was when it began. */ private due = 0; private first: World | null = null;
  // The grid of the neighbours: who is in which cell, sorted. Kept, so that no step makes anything new.
  private all = new Float64Array(0); private cell = new Int32Array(0); private from = new Int32Array(0); private row = new Int32Array(0);

  /** `dt`: seconds since the image before. True: something moved. */
  go(w: World, dt: number): boolean {
    this.ready(w, { left: Infinity });
    const t = this.left + Math.min(Math.max(0, dt), LONGEST), many = Math.floor(t / STEP + 1e-6); for (let k = 0; k < many; k++) this.step(w); this.left = Math.max(0, t - many * STEP); return dt > 0;
  }
  again(): void { this.seed = null; }
  private start(w: World): void {
    this.seed = w.seed; this.n = 0; this.steps = 0; this.left = 0; this.scared = this.arrived = 0; this.add(w, 1);
    this.due = Math.min(AHEAD, Math.floor(AHEAD_WORK / Math.max(1, w.count))); this.first = w;
  }
  /** Does its first steps, but no more than `work` (members times steps): all at once they take longer than an image. True: it can be seen. However they are cut, it comes to stand at the same places. */
  ready(w: World, work: { left: number }): boolean {
    if (this.seed !== w.seed) this.start(w);
    for (const each = Math.max(1, this.first?.count ?? 1); this.due > 0 && work.left > 0; work.left -= each) { this.due--; this.step(this.first!); }
    if (this.due > 0) return false; this.first = null; return true;
  }
  /** Member `k` depends on the seed alone: more of them change nothing for those that are there. */
  private add(w: World, live: number): void {
    const from = this.n; this.n = Math.max(this.n, w.count); if (this.n * WIDE > this.a.length) { const a = new Float64Array(Math.ceil(this.n * 1.25) * WIDE), b = new Float64Array(a.length); a.set(this.a); b.set(this.was); this.a = a; this.was = b; }
    const [mx, my, mz, sx, sy, sz] = w.space, near = Math.min(1, w.together * 1.4), ball = w.length * Math.cbrt(Math.max(1, w.count)) * (0.5 + w.apart);
    begin(w.seed, 0x7f10c); const hx = (next() - 0.5) * 0.5 * sx, hy = (next() - 0.5) * 0.4 * sy, hz = (next() - 0.5) * 0.5 * sz, way = next() * TAU;
    for (let i = from; i < this.n; i++) {
      const o = i * WIDE, a = this.a; begin(w.seed + 0x31f7, i); a.fill(0, o, o + WIDE);
      const u = [0, 1, 2].map(() => next() - 0.5), v = [0, 1, 2].map(() => next() + next() - 1), at = (c: number, m: number, s: number, h: number) => m + clamp(u[c]! * s * (1 - near) + (h + v[c]! * ball) * near, -s * 0.48, s * 0.48);
      a[o + PX] = at(0, mx, sx, hx); a[o + PY] = at(1, my, sy, hy); a[o + PZ] = at(2, mz, sz, hz); a[o + YAW] = way * near + (next() - 0.5) * TAU * (1 - near * 0.85); a[o + PHASE] = next(); a[o + LIVE] = live;
      a[o + SIZE] = next() * 2 - 1; for (let c = C1; c <= C4; c++) a[o + c] = next(); a[o + PACE] = w.speed; this.was.set(a.subarray(o, o + WIDE), o);
    }
  }
  private near(w: World, view: number): { nx: number; ny: number; nz: number; x: number; y: number; z: number; size: number } {
    const { a, n } = this, more = w.others.length / 7, sum = n + more; if (this.all.length < sum * 8) { this.all = new Float64Array(Math.ceil(sum * 1.25) * 8); this.cell = new Int32Array(this.all.length / 8); this.row = new Int32Array(this.all.length / 8); } const p = this.all;
    let x = Infinity, y = Infinity, z = Infinity, X = -Infinity, Y = -Infinity, Z = -Infinity;
    for (let i = 0; i < sum; i++) {
      const q = i * 8; if (i < n) { const o = i * WIDE, c = Math.cos(a[o + PITCH]!); p[q] = a[o]!; p[q + 1] = a[o + 1]!; p[q + 2] = a[o + 2]!; p[q + 3] = Math.cos(a[o + YAW]!) * c; p[q + 4] = Math.sin(a[o + PITCH]!); p[q + 5] = -Math.sin(a[o + YAW]!) * c; p[q + 6] = w.length * (1 + w.spread * a[o + SIZE]!); p[q + 7] = a[o + FEAR]!; } else { const o = (i - n) * 7; for (let c = 0; c < 7; c++) p[q + c] = w.others[o + c]!; p[q + 7] = 0; }
      x = Math.min(x, p[q]!); y = Math.min(y, p[q + 1]!); z = Math.min(z, p[q + 2]!); X = Math.max(X, p[q]!); Y = Math.max(Y, p[q + 1]!); Z = Math.max(Z, p[q + 2]!);
    }
    let wide = view; for (let q = 6; q < w.others.length; q += 7) wide = Math.max(wide, w.length * 0.8 + w.others[q]!);
    const size = Math.max(wide, (X - x) / 40, (Y - y) / 40, (Z - z) / 40, 1e-3), nx = Math.floor((X - x) / size) + 1, ny = Math.floor((Y - y) / size) + 1, nz = Math.floor((Z - z) / size) + 1, cells = nx * ny * nz; if (this.from.length < cells + 1) this.from = new Int32Array(cells + 1); const from = this.from; from.fill(0, 0, cells + 1);
    for (let i = 0; i < sum; i++) { const q = i * 8, c = this.cell[i] = Math.floor((p[q]! - x) / size) + nx * (Math.floor((p[q + 1]! - y) / size) + ny * Math.floor((p[q + 2]! - z) / size)); from[c]!++; }
    for (let c = 0, at = 0; c <= cells; c++) { at += from[c]!; from[c] = at; } for (let i = sum - 1; i >= 0; i--) this.row[--from[this.cell[i]!]!] = i;
    return { nx, ny, nz, x, y, z, size };
  }

  private step(w: World): void {
    const { length: L0, speed, reach } = w, [mx, my, mz, sx, sy, sz] = w.space, t = this.steps++ * STEP; if (w.count > this.n) this.add(w, 0);
    const a = this.a, was = this.was, n = this.n; was.set(a.subarray(0, n * WIDE)); if (!n) { this.scared = this.arrived = 0; return; }
    /** Body lengths a second, and how much it only stands there. */
    const q = speed / L0, calm = clamp((0.9 - q) / 0.6, 0, 1), gap = L0 * (0.4 + 1.3 * w.apart), view = Math.max(1.9 * L0, gap * 1.4), odd = this.steps & 1, g = this.near(w, view), p = this.all, { from, row } = this, view2 = view * view, dt = STEP;
    const gather = w.come.map(c => { let r = 0; for (const k of w.rocks) { const d = -off(k, c.x, c.y, c.z); if (d > 0) r = Math.max(r, d); } return r + 0.6 * L0 + L0 * (0.85 + 0.95 * w.apart) * (c.flat ? Math.sqrt(n * L0 / Math.max(sy, L0)) : Math.cbrt(n)); });
    let afraid = 0, there = 0, here = 0;
    for (let i = 0; i < n; i++) {
      const o = i * WIDE, e = i * 8, x = p[e]!, y = p[e + 1]!, z = p[e + 2]!, fx = p[e + 3]!, fy = p[e + 4]!, fz = p[e + 5]!, L = p[e + 6]!, r1 = a[o + C1]!, r2 = a[o + C2]!, r3 = a[o + C3]!, side = r3 < 0.5 ? -1 : 1; let fear = a[o + FEAR]!;
      // ── The neighbours: half of the members look at them in each step, and remember what they saw ──
      let ax = a[o + AX]!, ay = a[o + AY]!, az = a[o + AZ]!, bx = 0, by = 0, bz = 0, alarm = a[o + HEARD]!;
      if ((i & 1) === odd) { let hx = 0, hy = 0, hz = 0, cx = 0, cy = 0, cz = 0, sum = 0; ax = ay = az = alarm = 0;
      const gx = Math.floor((x - g.x) / g.size), gy = Math.floor((y - g.y) / g.size), gz = Math.floor((z - g.z) / g.size);
      for (let kz = Math.max(0, gz - 1); kz <= Math.min(g.nz - 1, gz + 1); kz++) for (let ky = Math.max(0, gy - 1); ky <= Math.min(g.ny - 1, gy + 1); ky++) for (let c = Math.max(0, gx - 1) + g.nx * (ky + g.ny * kz), end = Math.min(g.nx - 1, gx + 1) + g.nx * (ky + g.ny * kz), r = from[c]!, last = from[end + 1]!; r < last; r++) {
        const j = row[r]!; if (j === i) continue; const f = j * 8, dx = p[f]! - x, dy = p[f + 1]! - y, dz = p[f + 2]! - z, d2 = dx * dx + dy * dy + dz * dz, M = p[f + 6]!, own = j < n; if (d2 >= view2 && (own || d2 >= (M + L * 0.8) * (M + L * 0.8))) continue;
        const d = Math.sqrt(d2) || 1e-6, mean = (L + M) / 2, room = gap * mean / L0;
        // Above each other there is less room than beside each other: they are flat.
        const m = Math.sqrt(dx * dx + dy * dy * 2 + dz * dz); if (m < room) { const u = 1 - m / room, s = u * (1 + 4 * u * u) / d; ax -= dx * s; ay -= dy * s; az -= dz * s; }
        if (own) { const s = 1 - d / view; hx += p[f + 3]! * s; hy += p[f + 4]! * s; hz += p[f + 5]! * s; cx += dx * s; cy += dy * s; cz += dz * s; sum += s; if (p[f + 7]! > alarm) alarm = p[f + 7]!; }
        // Each body is three balls in a row. Where two of them touch, both give way.
        if (d < mean * 1.1) for (const u of SPOTS) for (const v of SPOTS) {
          const X = dx + p[f + 3]! * v * M - fx * u * L, Y = (dy + p[f + 4]! * v * M - fy * u * L) * 0.55, Z = dz + p[f + 5]! * v * M - fz * u * L, h2 = X * X + Y * Y + Z * Z, most = 0.19 * mean; if (h2 >= most * most) continue; const h = Math.sqrt(h2);
          if (h < 1e-3 * L) { bx += (i < j ? -1 : 1) * 0.02 * L * fz; bz -= (i < j ? -1 : 1) * 0.02 * L * fx; continue; } const s = (most - h) / h * (own ? 0.5 : 1); bx -= X * s; by -= Y * s; bz -= Z * s;
        }
      }
      let tx = 0, ty = 0, tz = 0; if (sum > 0) { const s = w.same * (1.3 - 0.6 * calm) * Math.min(1, sum) / sum, k = w.together * 1.6 * Math.min(1, sum) / sum / view; tx = hx * s + cx * k; ty = hy * s * 0.6 + cy * k; tz = hz * s + cz * k; }
      a[o + AX] = ax; a[o + AY] = ay; a[o + AZ] = az; a[o + TX] = tx; a[o + TY] = ty; a[o + TZ] = tz; a[o + HEARD] = alarm;
      }
      // ── Where it wants to go: ahead, and what all the others say ──
      let wx = ax * 1.5, wy = ay * 1.2, wz = az * 1.5, hurry = 0, fast = 0; const wander = drift(t, r1, r2) * (0.3 + 0.6 * calm); wx += fz * -wander; wz += fx * wander; wy += drift(t * 0.8 + 40, r2, r3) * (0.12 + 0.4 * calm);
      wx += a[o + TX]!; wy += a[o + TY]!; wz += a[o + TZ]!;
      // The walls, softly.
      const soft = 1.2 * L + speed * 0.7; { const e = [wall(x - mx, sx, soft), wall(y - my, sy, Math.min(soft, 1.5 * L)), wall(z - mz, sz, soft)]; wx += e[0]! * 2.6; wy += e[1]! * 1.6; wz += e[2]! * 2.6; }
      // A place that calls: the nearest one, until it is as near as there is room.
      let best = -1, far = Infinity; for (let k = 0; k < w.come.length; k++) { const c = w.come[k]!, d = Math.hypot(c.x - x, c.flat ? 0 : c.y - y, c.z - z) / Math.max(0.05, c.strength); if (c.strength > 0 && d < far) { far = d; best = k; } }
      if (best >= 0) {
        const c = w.come[best]!, s = Math.min(1, c.strength), dx = c.x - x, dy = c.flat ? 0 : c.y - y, dz = c.z - z, d = Math.hypot(dx, dy, dz) || 1e-6, r = gather[best]! * (1 + 1.5 * (1 - s)), k = clamp((d - r) / (r * 0.5 + 2 * L), 0, 1);
        const pull = s * (k > 0 ? 0.35 + 2.4 * k : 0) * Math.min(1, k * 8) / d; wx += dx * pull; wy += dy * pull; wz += dz * pull; hurry = s * k; if (d < r * 1.35 + L) there++;
      }
      // What frightens it.
      let shock = 0; const shy = reach * (0.68 + 0.42 * r3 + 0.1 * drift(t * 1.6 + 70, r3, r2)); /* Each has its own distance, and it changes: or they would stand in a row around a finger that rests. */ for (const c of w.flee) { if (!(c.strength > 0)) continue; const dx = x - c.x, dy = c.flat ? 0 : y - c.y, dz = z - c.z, d = Math.hypot(dx, dy, dz), u = 1 - d / (shy * Math.min(1, c.strength)); if (u <= 0) continue; const s = (0.8 + 3.2 * u) * Math.min(1, u * 6) / (d || 1); if (d > 1e-3) { wx += dx * s; wy += dy * s * 0.6; wz += dz * s; } else wx += side * 3; shock = Math.max(shock, Math.min(1, u * 2.2)); }
      if (alarm > 0.45) shock = Math.max(shock, alarm * 0.72); if (shock > 0.25 && fear < 0.3) a[o + DART] = 0.75 + 0.5 * r1; // The first fright is one hard beat of the tail; then it glides.
      fear += (shock - fear) * toward(shock > fear ? 0.05 : 1.6); if (fear < 0.01) fear = 0; fast = fear; const dart = a[o + DART]! * (1 - toward(0.4)); a[o + DART] = dart < 0.01 ? 0 : dart;
      // Around what stands in the way: along it, not away from it.
      for (const k of w.rocks) {
        const d = off(k, x, y, z) - 0.52 * L, ahead = 0.9 * L + a[o + PACE]! * 0.6; if (d > ahead) continue; const [X, Y, Z] = OUT, u = clamp(1 - d / ahead, 0, 1), into = -(fx * X + fy * Y + fz * Z); wx += X * u * u * 1.6; wy += Y * u * u; wz += Z * u * u * 1.6;
        if (into > 0) { let tx = fx + X * into, tz = fz + Z * into; if (Math.hypot(tx, tz) < 0.25) { tx = -fz * side; tz = fx * side; } const l = Math.hypot(tx, tz); wx += (tx / l + X * 0.4) * u * into * 3; wz += (tz / l + Z * 0.4) * u * into * 3; }
      }
      // ── What its body can do of that ──
      const yaw = a[o + YAW]!; let to = turned(Math.atan2(-(fz + wz), fx + wx) - yaw); if (Math.abs(to) > 2.5) to = Math.abs(to) * (Math.abs(a[o + RATE]!) > 0.1 ? Math.sign(a[o + RATE]!) : side); // The way round is chosen once.
      const most = (1.1 + 0.9 * Math.min(q, 2)) * (1 + 2.4 * fear) + 5 * dart, rate = a[o + RATE]! + (clamp(to * (1.6 + 3 * fear + 6 * dart), -most, most) - a[o + RATE]!) * toward(dart > 0.3 ? 0.045 : fear > 0.3 ? 0.09 : 0.28);
      const steep = clamp(Math.atan(wy * 0.6), -0.38, 0.38) * (1 - 0.2 * calm) * (1 + 0.3 * fear), pitch = a[o + PITCH]! + (steep - a[o + PITCH]!) * toward(0.45);
      const own = drift(t * (0.8 + r3) + 9, r2, r1), steady = 1 + 0.22 * own, idle = Math.max(0, 0.75 + 1.25 * own); let want = speed * (0.9 + 0.2 * r3) * (steady + (idle - steady) * calm);
      want += (Math.max(speed * 1.5, 1.5 * L) - want) * hurry; want += (Math.max(speed * 2.2, 2.6 * L) - want) * fast; want += Math.min(7 * L, 1.8 * reach) * dart; const pace = a[o + PACE]! + (want - a[o + PACE]!) * toward(want > a[o + PACE]! ? (dart > 0.2 ? 0.06 : 0.7 - 0.55 * fear) : fear > 0.1 ? 0.45 : 1.1);
      // To the sides it goes slowly, with its fins.
      const ease = toward(0.45), fin = L * 0.55 + a[o + PACE]! * 0.25; let dx = a[o + DX]!, dy = a[o + DY]!, dz = a[o + DZ]!; const l = Math.hypot(ax, ay, az), f = fin * Math.min(1, l) / (l || 1); dx += (ax * f - dx) * ease; dy += (ay * f + wy * L * 0.12 - dy) * ease; dz += (az * f - dz) * ease;
      const b = Math.hypot(bx, by, bz), give = Math.min(1, 0.16 * L / (b || 1)), cp = Math.cos(pitch), ny = yaw + rate * dt;
      let X = x + (Math.cos(ny) * cp * pace + dx) * dt + bx * give, Y = y + (Math.sin(pitch) * pace + dy) * dt + by * give, Z = z + (-Math.sin(ny) * cp * pace + dz) * dt + bz * give;
      // Never through what is there: out of it, but not in one leap when it was put on top of them.
      for (const k of w.rocks) { const d = 0.52 * L - off(k, X, Y, Z); if (d > 0) { const s = Math.min(d, Math.max(0.15 * L, 1.2 * pace * dt)); X += OUT[0]! * s; Y += OUT[1]! * s; Z += OUT[2]! * s; } }
      const leap = Math.max(4 * L, pace) * dt * 1.5; X = kept(X, x, mx, sx / 2 - 0.5 * L, leap); Y = kept(Y, y, my, sy / 2 - 0.32 * L, leap); Z = kept(Z, z, mz, sz / 2 - 0.5 * L, leap);
      // ── How it looks doing it: the tail beats faster when it hurries, and rests when it glides ──
      const bl = pace / L, push = clamp(1 + (want - pace) / (speed + 0.5 * L), 0.5, 1.5), amp = clamp((0.22 + 0.36 * bl) * push + 0.3 * fear, 0.16, 1.1), beat = Math.min(6.5, (0.5 + 0.85 * bl) * (0.88 + 0.24 * r2) / Math.sqrt(L / L0));
      a[o] = X; a[o + 1] = Y; a[o + 2] = Z; a[o + YAW] = ny; a[o + PITCH] = pitch; a[o + RATE] = rate; a[o + PACE] = pace; a[o + DX] = dx; a[o + DY] = dy; a[o + DZ] = dz; a[o + FEAR] = fear; a[o + PHASE]! += beat * dt;
      a[o + CURVE]! += (clamp(-rate * 0.26, -0.62 - 0.3 * dart, 0.62 + 0.3 * dart) - a[o + CURVE]!) * toward(dart > 0.3 ? 0.05 : 0.12); a[o + AMP]! += (amp - a[o + AMP]!) * toward(0.25);
      const live = a[o + LIVE]! + (i < w.count ? dt : -dt * 1.5); a[o + LIVE] = clamp(live, 0, 1); if (i < w.count) { here++; if (fear > 0.25) afraid++; }
    }
    while (this.n > w.count && !(a[(this.n - 1) * WIDE + LIVE]! > 0)) this.n--;
    this.scared = here ? afraid / here : 0; this.arrived = here ? Math.min(1, there / here) : 0;
  }
  /** Between the last two steps: `TOLD` numbers for each into `out`: x, y, z, yaw, pitch, phase, curve, amplitude, how much of it is there, its size. */
  give(w: World, out: Float64Array): void {
    const k = this.left / STEP, { a, was } = this;
    for (let i = 0, o = 0, q = 0; i < this.n; i++, o += WIDE, q += TOLD) { for (let c = 0; c < SEEN; c++) out[q + c] = was[o + c]! + (a[o + c]! - was[o + c]!) * k; out[q + 9] = 1 + w.spread * a[o + SIZE]!; }
  }
}
/** How strongly this side of the space sends back: 0 far from both, 1 at the wall. */
function wall(at: number, size: number, soft: number): number { const half = size / 2, s = Math.min(soft, half * 0.8) || 1e-6, u = clamp((Math.abs(at) - half + s) / s, 0, 1.3); return at > 0 ? -u * u : u * u; }
/** Inside; and who is outside because the space was made smaller swims back, and does not leap. */
function kept(to: number, was: number, middle: number, half: number, leap: number): number { const h = Math.max(0, half), v = clamp(to, middle - h, middle + h); return Math.abs(v - was) > leap ? was + Math.sign(v - was) * leap : v; }
/** How far outside of it this place is, and into OUT the way out. */
const OUT: [number, number, number] = [0, 0, 0];
function off(k: Rock, x: number, y: number, z: number): number {
  const X = x - k.x, Y = k.flat ? 0 : y - k.y, Z = z - k.z, m = k.inv, u = m[0]! * X + m[3]! * Y + m[6]! * Z, v = m[1]! * X + m[4]! * Y + m[7]! * Z, w = m[2]! * X + m[5]! * Y + m[8]! * Z, d = Math.hypot(u, v, w);
  if (d < 1e-6) { OUT[0] = 1; OUT[1] = OUT[2] = 0; return -1 / Math.max(1e-9, Math.hypot(m[0]!, m[1]!, m[2]!)); }
  const gx = (m[0]! * u + m[1]! * v + m[2]! * w) / d, gy = k.flat ? 0 : (m[3]! * u + m[4]! * v + m[5]! * w) / d, gz = (m[6]! * u + m[7]! * v + m[8]! * w) / d, l = Math.hypot(gx, gy, gz) || 1e-9; OUT[0] = gx / l; OUT[1] = gy / l; OUT[2] = gz / l; return (d - 1) / l;
}
