// Decompose and Actor (ix-contracts/actor.ts): what is in a Transform, and one that goes to a place and comes back.
// The way of an Actor is made of legs: wait, turn, go, brake. Each leg is a formula of its own time, never a sum of small steps: one step of ten seconds and six hundred small ones end at the same place.
import { FRONTS, MOST_ACTORS } from '@artlux/ix-contracts';
import type { NodeDef, NodeOut, Transform, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';
import { chance } from './lists.ts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
type V3 = [number, number, number];
const num = (v: Value | undefined): number => v as number, listed = (v: Value | undefined): Value[] => (Array.isArray(v) ? v : v == null ? [] : [v]), pick = (l: Value[], k: number): Value | undefined => l[k < l.length ? k : k % l.length];
const RAD = Math.PI / 180, fine = (v: number): number => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 + 0 : 0);
/** The short way round, -180 to 180. */
const near = (d: number): number => d - 360 * Math.round(d / 360);
const matrix = (v: Value | undefined): readonly number[] | null => { const m = (v as Transform | null | undefined)?.m; return m && m.length === 16 ? m : null; };
/** Size 0 is what LookUp gives for a name that is not there. A thing that is only flat has a place. */
export const found = (m: readonly number[]): boolean => { for (let j = 0; j < 11; j++) if (Math.abs(m[j]!) > 1e-9) return true; return false; };

// ── Decompose ──
const DEG = ['Rotate X', 'Rotate Y', 'Rotate Z'], SIZE = ['Scale X', 'Scale Y', 'Scale Z'], round = (v: number): number => { const r = Math.round(v * 1e6) / 1e6; return (r === -180 ? 180 : r) + 0; };
const decompose: Code<any> = { update: (_, i): NodeOut<any> => {
  const many = Array.isArray(i.Transform), all = listed(i.Transform), l = many || all.length ? all : [null], out: Record<string, number[]> = Object.fromEntries(['X', 'Y', 'Z', ...DEG, ...SIZE].map(k => [k, []])), Point: Value[] = [], Found: number[] = [];
  for (const v of l) {
    const m = matrix(v), there = !m || found(m), g = m && there ? m : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    // As Transform (3D) turns: round Z, then X, then Y, each clockwise. A mirrored thing gets its minus in Scale X.
    const s = [0, 4, 8].map(c => Math.hypot(g[c]!, g[c + 1]!, g[c + 2]!)), e = (c: number, r: number): number => (Math.abs(s[c]!) > 1e-9 ? g[c * 4 + r]! / s[c]! : +(c === r));
    if (g[0]! * (g[5]! * g[10]! - g[6]! * g[9]!) - g[4]! * (g[1]! * g[10]! - g[2]! * g[9]!) + g[8]! * (g[1]! * g[6]! - g[2]! * g[5]!) < 0) s[0] = -s[0]!;
    const nx = Math.max(-1, Math.min(1, e(2, 1))), flat = Math.abs(nx) < 1 - 1e-7;
    // Straight up or down, Y and Z are the same turn: all of it goes to Y.
    const a = [Math.asin(nx), flat ? Math.atan2(-e(2, 0), e(2, 2)) : Math.atan2(e(0, 2), e(0, 0)), flat ? Math.atan2(-e(0, 1), e(1, 1)) : 0];
    const at = there && m ? [m[12]!, m[13]!, m[14]!] : [0, 0, 0];
    out.X!.push(at[0]! + 0); out.Y!.push(at[1]! + 0); out.Z!.push(at[2]! + 0); Point.push({ x: at[0]! + 0, y: at[2]! + 0 }); Found.push(+(there && m !== null));
    DEG.forEach((k, j) => out[k]!.push(round(a[j]! / RAD))); SIZE.forEach((k, j) => out[k]!.push(there && m ? round(s[j]!) : m ? 0 : 1));
  }
  const give = (v: Value[], kind: 'number' | 'point'): Value => (many ? made(v, kind) : v[0]!);
  return { out: { ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, give(v, 'number')])), Point: give(Point, 'point'), Found: give(Found, 'number') } };
} };

// ── Actor ──
/** What one does: `home` and `there` are rests, the others are legs. */
type Doing = 'wait' | 'turn' | 'go' | 'brake' | 'there' | 'settle';
/** Places are x, z and `c`: the height, or with a Ground the height above it. */
interface One {
  is: Doing; /** Goes to: 1 the goal, 0 home. */ to: 0 | 1; /** Seconds in this leg, and how many it has. */ e: number; d: number;
  /** Where the leg began, and how fast it was going there. */ o: V3; v: V3;
  /** How it is turned at the start of the leg, the turn it makes, and how fast it was turning. */ a: number; by: number; w: number;
  /** Way: speed, soft seconds, length, height of the hop. */ go: V3; hop: number;
  /** Where the goal was, as given. */ g: V3; /** From where it came to the goal, and how near it was at the start if that was nearer than Stop Short. */ u: V3; close?: number;
  /** Tilt, and how much of its speed it had, when it began to brake. */ tilt: number;
  /** Called by Start: it goes home by itself. */ call?: 1; /** It waits at home. */ home?: 1;
}
/** 0: at home, and nothing to remember. */
interface Cast { all: (One | 0)[] }
/** Units per second. Faster than this a goal was not moved, it is another one. */
const JUMP = 1000;
/** Soft, 5th degree: from 0 with the speed `v0` to 1, where it stands. */
const soft = (s: number): number => s * s * s * (10 - 15 * s + 6 * s * s), carry = (s: number): number => s - s * s * s * (6 - 8 * s + 3 * s * s);
/** How far one is after `t` seconds with the speed V, `r` seconds to start and to stop, over the length L. */
const ramp = (u: number): number => u * u * u - u * u * u * u / 2;
const timeOf = ([V, r, L]: V3): number => (L > 0 ? L / V + r : 0);
function gone(g: V3, t: number): number {
  const [V, r, L] = g, T = timeOf(g); if (t >= T) return L; if (t <= 0) return 0;
  return t < r ? V * r * ramp(t / r) : t > T - r ? L - V * r * ramp((T - t) / r) : V * (t - r / 2);
}
/** 0 to 1: how much of its speed it has. */
const haste = (g: V3, t: number): number => { const r = g[1], T = timeOf(g), u = r > 0 ? Math.min(1, t / r, (T - t) / r) : 1; return u <= 0 || t >= T ? 0 : u * u * (3 - 2 * u); };
const pace = (V: number, r: number, L: number): V3 => [V, Math.min(r, L / V), L];

/** The heights of a Ground: a plane that may be tilted, with n × n Heights over it. */
function groundOf(m: readonly number[] | null, heights: Value[]): ((x: number, z: number) => number) | null {
  if (!m && !heights.length) return null;
  const g = m ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], n = Math.floor(Math.sqrt(heights.length)), det = g[0]! * g[10]! - g[8]! * g[2]!;
  if (Math.abs(det) < 1e-9) return () => g[13]!;
  const h = (c: number, r: number): number => num(heights[r * n + c]);
  return (x, z) => {
    const dx = x - g[12]!, dz = z - g[14]!, a = (dx * g[10]! - dz * g[8]!) / det, b = (dz * g[0]! - dx * g[2]!) / det; let y = g[13]! + a * g[1]! + b * g[9]!;
    if (n > 1) { const c = Math.max(0, Math.min(n - 1, (a + 0.5) * (n - 1))), r = Math.max(0, Math.min(n - 1, (b + 0.5) * (n - 1))), c0 = Math.min(n - 2, Math.floor(c)), r0 = Math.min(n - 2, Math.floor(r)), p = c - c0, q = r - r0; y += (h(c0, r0) * (1 - p) + h(c0 + 1, r0) * p) * (1 - q) + (h(c0, r0 + 1) * (1 - p) + h(c0 + 1, r0 + 1) * p) * q; }
    else if (n === 1) y += h(0, 0);
    return y;
  };
}

const actor: Code<Cast> = { live: true, update: (ctx, i, m): NodeOut<Cast> => {
  const From = listed(i.From), To = listed(i.To), Go = listed(i.Go), many = [i.From, i.To, i.Go].some(Array.isArray), wished = Math.max(1, From.length, To.length, Go.length), none = Array.isArray(i.From) && !From.length || Array.isArray(i.Go) && !Go.length, count = none ? 0 : Math.min(MOST_ACTORS, wished);
  const list = (name: string): Value[] => listed(i[name]), speeds = list('Speed'), backs = list('Speed Back'), stops = list('Stop Short'), arcs = list('Arc'), softs = num(i.Soft), turns = num(i['Turn Time']), rhythm = num(i.Rhythm), seed = num(i.Seed), stay = num(i.Stay);
  const ground = groundOf(matrix(i.Ground), list('Heights')), front = FRONTS[String(ctx.set.Looks)] ?? 90, upright = ctx.set.Upright !== false, dt = Math.max(0, ctx.dt) / 1000, starts = ctx.events.filter(e => e.pin === 'Start').map(e => Math.min(dt, Math.max(0, ctx.t - e.t) / 1000));
  const next: Cast = { all: [] }, T: Value[] = [], Way: number[] = [], H: boolean[] = [], O: boolean[] = [], Th: boolean[] = []; let arrived = 0, back = 0, lost = 0;
  const still = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let k = 0; k < count; k++) {
    const base = matrix(pick(From, k)) ?? still;
    if (!found(base)) { next.all.push(0); T.push({ kind: 'transform', m: [...base] }); Way.push(0); H.push(true); O.push(false); Th.push(false); continue; }
    const over = (x: number, z: number): number => (ground ? ground(x, z) : 0), home: V3 = [base[12]!, ground ? 0 : base[13]!, base[14]!];
    const fx = Math.cos(front * RAD), fz = Math.sin(front * RAD), nx = base[0]! * fx + base[8]! * fz, nz = base[2]! * fx + base[10]! * fz, rest = Math.hypot(nx, nz) > 1e-9 ? Math.atan2(nz, nx) / RAD : 0;
    const own = (j: number): number => chance(seed, k * 4 + j), quick = 1 + rhythm * (own(0) - 0.5) * 0.6, late = rhythm * own(1) * 1.5, reach = num(pick(stops, k)) || 0, arc = num(pick(arcs, k)) || 0;
    const out = Math.max(0.001, num(pick(speeds, k)) || 0), speed = (to: 0 | 1): number => { const b = num(pick(backs, k)) || 0; return (to || !(b > 0) ? out : b) * quick; };
    const there = matrix(pick(To, k)), spot: V3 | null = there && found(there) ? [there[12]!, ground ? 0 : there[13]!, there[14]!] : null, wants = Go.length > 0 && pick(Go, k) === true;
    let s: One | 0 = m?.all[k] ? { ...m.all[k] } as One : 0;
    /** Where the goal is now. One that is no longer found stays where it was last. */
    const target = (o: One): V3 => (o.to ? spot ?? o.g : home);
    const flat = (d: V3): number => Math.hypot(d[0], d[2]), long = (d: V3): number => Math.hypot(d[0], d[1], d[2]), less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const short = (o: One): number => (o.to ? Math.min(reach, o.close ?? reach) : 0);
    /** Where a way ends: before the goal, on the line from where it began. */
    const end = (o: One, g: V3): V3 => { const d = less(g, o.o), l = long(d), q = l > 1e-6 ? Math.max(0, 1 - short(o) / l) : 0; return [o.o[0] + d[0] * q, o.o[1] + d[1] * q, o.o[2] + d[2] * q]; };
    const towards = (o: One, g: V3): number => { const d = less(g, o.o); return flat(d) > 1e-3 ? Math.atan2(d[2], d[0]) / RAD : o.a + o.by; };
    /** The turn of this leg, to a direction that may move: it never changes its side on the way. */
    const turnTo = (o: One, a: number): number => o.by + near(a - o.a - o.by);
    /** How it stands `e` seconds into its leg, with the goal at `g`. */
    const pose = (o: One, e: number, g: V3): { at: V3; a: number; tilt: number; quick: number } => {
      const x = o.d > 0 ? Math.min(1, e / o.d) : 1;
      if (o.is === 'there') return { at: [g[0] - o.u[0] * short(o), g[1] - o.u[1] * short(o), g[2] - o.u[2] * short(o)], a: o.a, tilt: 0, quick: 0 };
      if (o.is === 'wait') return { at: o.home ? home : o.o, a: o.home ? rest : o.a, tilt: 0, quick: 0 };
      if (o.is === 'brake') { const f = o.d * carry(x) + o.d * 0.5 * soft(x); return { at: [o.o[0] + o.v[0] * f, o.o[1] + o.v[1] * f, o.o[2] + o.v[2] * f], a: o.a, tilt: o.tilt * (1 - soft(x)), quick: 0 }; }
      if (o.is === 'turn' || o.is === 'settle') { const by = turnTo(o, o.is === 'turn' ? towards(o, g) : rest); return { at: o.is === 'turn' ? o.o : home, a: o.a + o.w * o.d * carry(x) + by * soft(x), tilt: 0, quick: 0 }; }
      const z = end(o, g), w = o.go[2] > 0 ? gone(o.go, e) / o.go[2] : 1, on = (u: number): V3 => [o.o[0] + (z[0] - o.o[0]) * u, o.o[1] + (z[1] - o.o[1]) * u + o.hop * 4 * u * (1 - u), o.o[2] + (z[2] - o.o[2]) * u], fast = haste(o.go, e);
      let tilt = 0; if (!upright && fast > 0) { const p = on(Math.max(0, w - 1e-3)), q = on(Math.min(1, w + 1e-3)); tilt = Math.atan2(q[1] + over(q[0], q[2]) - p[1] - over(p[0], p[2]), Math.hypot(q[0] - p[0], q[2] - p[2])) / RAD * fast; }
      return { at: on(w), a: towards(o, g), tilt, quick: fast };
    };
    const lasts = (by: number): number => (Math.abs(by) < 0.5 ? 0 : turns * (0.3 + 0.7 * Math.abs(by) / 180) / quick);
    /** From where it stands: it turns to where it wants to go. */
    const begin = (o: One, g: V3, w = 0): One => {
      const p = pose(o, o.e, g), l = long(less(target(o), p.at)), n: One = { ...o, is: 'turn', e: 0, o: p.at, v: [0, 0, 0], a: p.a, by: 0, w, g: target(o), tilt: 0 };
      delete n.home; if (o.to && l < reach) n.close = l; else delete n.close;
      n.by = near(towards(n, n.g) - n.a); n.d = Math.max(lasts(n.by), w ? 0.2 : 0); return n;
    };
    const set = (o: One): One => {
      const z = end(o, target(o)), l = long(less(z, o.o)), all = spot ? long(less(spot, home)) : l; const go = pace(speed(o.to), softs, l);
      return { ...o, is: 'go', e: 0, a: towards(o, target(o)), by: 0, w: 0, go, d: timeOf(go), hop: all > 0 ? arc * Math.min(1, l / all) : 0 };
    };
    const brake = (o: One, g: V3): One => {
      const p = pose(o, o.e, g), step = 1e-3, q = pose(o, Math.max(0, o.e - step), g), v = less(p.at, q.at).map(x => x / step) as V3, l = long(less(end(o, g), p.at)), f = long(v);
      return { ...o, is: 'brake', e: 0, d: f > 1e-6 ? Math.min(Math.max(0.15, softs * 0.7), 2 * l / f) : 0, o: p.at, v, a: p.a, by: 0, tilt: p.tilt };
    };
    /** What comes after a leg. */
    const after = (o: One): One | 0 => {
      const g = target(o);
      if (o.is === 'wait' || o.is === 'brake') return begin(o, g);
      if (o.is === 'turn') return set(o);
      if (o.is === 'there') { const p = pose(o, 0, g), n: One = { ...o, is: 'wait', to: 0, e: 0, d: 0, o: p.at, a: p.a, g: home }; delete n.call; return n; }
      if (o.is === 'settle') { back++; return 0; }
      const z = end(o, g), d = less(g, o.o), l = long(d), a = towards(o, g);
      if (!o.to) { const n: One = { ...o, is: 'settle', e: 0, o: z, a, w: 0, by: near(rest - a) }; n.d = lasts(n.by); return n; }
      arrived++; return { ...o, is: 'there', e: 0, d: o.call ? stay : 0, a, u: l > 1e-6 ? [d[0] / l, d[1] / l, d[2] / l] : [0, 0, 0] };
    };
    const live = (time: number): void => {
      for (let left = time, more = 20; s && more--;) {
        if (s.is === 'there' && !s.call) return;
        if (s.e + left < s.d) { s = { ...s, e: s.e + left }; return; }
        left -= Math.max(0, s.d - s.e); s = after({ ...s, e: s.d });
      }
    };
    /** Goes to the goal (1) or home (0), from whatever it does now. */
    const send = (to: 0 | 1): void => {
      if (!s) { if (to && spot) s = { is: 'wait', to: 1, e: 0, d: late, o: home, v: [0, 0, 0], a: rest, by: 0, w: 0, go: [1, 0, 0], hop: 0, g: spot, u: [0, 0, 0], tilt: 0, home: 1 }; return; }
      if (s.to === to || to && !spot) return;
      const g = target(s), o: One = { ...s, to, g: to ? spot! : home }; if (!to) delete o.call;
      if (s.is === 'wait') { if (s.home) s = to ? o : 0; else s = to ? begin(o, g) : o; }
      else if (s.is === 'there') { const p = pose(s, 0, g); s = { ...o, is: 'wait', e: 0, d: late, o: p.at, a: p.a }; }
      else if (s.is === 'go') { s = { ...brake(s, g), to, g: o.g }; if (!to) delete s.call; }
      else if (s.is === 'brake') s = o;
      else { const p = pose(s, s.e, g), w = s.d > 0 && s.e < s.d ? (pose(s, s.e + 1e-3, g).a - p.a) * 1e3 : 0; s = begin({ ...o, is: 'wait', o: p.at, a: p.a }, g, w); }
    };

    if (!m || k >= m.all.length) {
      // At the first image it stands where it would stand after a while.
      if (wants && spot) { const o = begin({ is: 'wait', to: 1, e: 0, d: 0, o: home, v: [0, 0, 0], a: rest, by: 0, w: 0, go: [1, 0, 0], hop: 0, g: spot, u: [0, 0, 0], tilt: 0, home: 1 }, spot), was = arrived; s = after(set(o)); arrived = was; }
    } else if (s) {
      const g = target(s), d = long(less(g, s.g));
      // Another goal, not one that is moved: it stands where it was, and goes there from here.
      if (d > 1 && d > Math.max(JUMP, 4 * speed(s.to)) * dt && (s.is === 'go' || s.is === 'turn' || s.is === 'there')) {
        const g0 = s.g;
        if (s.is === 'go') s = { ...brake(s, g0), g };
        else { const p = pose(s, s.e, g0), w = s.is === 'turn' && s.e < s.d ? (pose(s, s.e + 1e-3, g0).a - p.a) * 1e3 : 0, hold: One = { ...s, is: 'wait', o: p.at, a: p.a, e: 0, d: s.is === 'there' ? late : 0, g }; s = s.is === 'there' ? hold : begin(hold, g, w); }
      } else s.g = g;
      if (s.is === 'go') {
        // The speed holds for the rest of the way, also when somebody changes it or the goal moves.
        const l = long(less(end(s, s.g), s.o)), go = pace(speed(s.to), softs, l);
        if (go.some((v, j) => Math.abs(v - (s as One).go[j]!) > 1e-6 * Math.max(1, v)) && s.go[2] > 0 && l > 1e-6) {
          const w = gone(s.go, s.e) / s.go[2] * l; let a = 0, b = timeOf(go); for (let j = 0; j < 40; j++) { const c = (a + b) / 2; if (gone(go, c) < w) a = c; else b = c; }
          s = { ...s, go, e: b, d: timeOf(go) };
        }
      }
    }
    // Start counts from the moment it was heard.
    let age = m ? dt : 0;
    for (const e of starts) { live(Math.max(0, age - e)); age = Math.min(age, e); send(1); if (s && s.to) { if (s.is === 'there' && !wants) { s.call = 1; s.e = 0; s.d = stay; } else if (!wants) s.call = 1; } }
    live(age);
    // Go off sends it home; Start brings it home by itself.
    const now = s as One | 0;
    if (wants) { if (now && now.call) { delete now.call; if (now.is === 'there') now.d = 0; } send(1); } else if (now && now.to && !now.call) send(0);

    const o = s as One | 0, g = o ? target(o) : home, p = o ? pose(o, o.e, g) : { at: home, a: rest, tilt: 0, quick: 0 };
    if (o) o.g = g; if ((wants || starts.length) && !spot && ctx.given('To')) lost++;
    const y = p.at[1] + over(p.at[0], p.at[2]);
    // Swaying shows that it lives. On its way it looks straight ahead.
    const sway = rhythm > 0 ? rhythm * 5 * (1 - p.quick) * Math.sin(2 * Math.PI * (ctx.t / 1000 / (3 + 2 * own(2)) + own(3))) : 0;
    const toX = -rest * RAD, c0 = Math.cos(toX), s0 = Math.sin(toX), ct = Math.cos(p.tilt * RAD), st = Math.sin(p.tilt * RAD), a = (p.a + sway) * RAD, ca = Math.cos(a), sa = Math.sin(a), mat = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, p.at[0], y, p.at[2], 1];
    // Its nose to the right, tilted there, then to where it looks.
    if (Math.abs(near(p.a + sway - rest)) < 1e-9 && !p.tilt) for (let j = 0; j < 11; j++) mat[j] = base[j]!;
    else for (let c = 0; c < 3; c++) { const x = base[c * 4]!, v = base[c * 4 + 1]!, z = base[c * 4 + 2]!, x1 = x * c0 - z * s0, z1 = x * s0 + z * c0, x2 = x1 * ct - v * st; mat[c * 4] = x2 * ca - z1 * sa; mat[c * 4 + 1] = x1 * st + v * ct; mat[c * 4 + 2] = x2 * sa + z1 * ca; }
    T.push({ kind: 'transform', m: mat.map(v => (Number.isFinite(v) ? v + 0 : 0)) });
    let w = 0;
    if (o && o.is === 'there') w = 1;
    else if (o && !o.home && o.is !== 'settle') { const t = spot ?? (o.to ? o.g : null); if (t) { const line: V3 = [p.at[0], 0, p.at[2]], h = Math.hypot(line[0] - home[0], line[2] - home[2]), q = Math.max(0, Math.hypot(t[0] - line[0], t[2] - line[2]) - reach); w = h + q > 1e-6 ? h / (h + q) : o.to ? 0 : 1; if (h + q <= 1e-6 || flat(less(t, home)) < 1e-3) { const a1 = Math.abs(p.at[1] - home[1]), b1 = Math.max(0, Math.abs(t[1] - p.at[1]) - reach); w = a1 + b1 > 1e-6 ? a1 / (a1 + b1) : 0; } } }
    Way.push(fine(Math.min(1, w)));
    const atHome = !o || o.home === 1; H.push(atHome); const stands = o ? o.is === 'there' : false; Th.push(stands); O.push(!atHome && !stands);
    next.all.push(o || 0);
  }
  for (let k = count; k < (none ? 0 : Math.min(wished, 5000)); k++) { T.push(pick(From, k) ?? { kind: 'transform', m: [...still] }); Way.push(0); H.push(true); O.push(false); Th.push(false); }
  const one = (l: Value[], kind: 'transform' | 'number' | 'switch', no: Value): Value => (many ? made(l, kind) : l[0] ?? no);
  const says = [...(wished > count && !none ? [`it moves the first ${MOST_ACTORS} of ${wished}: that is the most`] : []), ...(lost ? ['To has no place for some of them: they stay where they are'] : [])];
  return {
    out: { Transform: one(T, 'transform', null), Way: one(Way, 'number', 0), 'At Home': one(H, 'switch', true), 'On The Way': one(O, 'switch', false), There: one(Th, 'switch', false) },
    memory: next, ...((arrived || back) && { fire: [...(arrived ? [{ pin: 'Arrived' }] : []), ...(back ? [{ pin: 'Back' }] : [])] }), ...(says.length && { problem: says.join('; ') }),
  };
} };

export const ACTOR_CODE: Record<string, Code<any>> = { 'artlux/decompose@1': decompose, 'artlux/actor@1': actor };
export const ACTOR_STEADY = ['artlux/decompose@1'];
