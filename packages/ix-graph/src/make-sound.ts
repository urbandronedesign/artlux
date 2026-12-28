// The sounds that are computed: wind, a turbine, water, an engine, noise and a tone. No recording, no browser: numbers in, samples out, the same ones for the same seed.
// It runs in the thread of the sound card (src/interactive/renderer/maker.worklet.ts) and in plain Node for its tests. Where the numbers come from: plans/artlux-interactive/sound-effects.md.
import type { MadeKind } from '@artlux/ix-contracts';

/** What wanders is looked at so often: 1.3 ms at 48000. In between, what is loud or quiet goes in a straight line. */
const STEP = 64, TAU = Math.PI * 2;
export interface Maker { /** Fills both. `p`: the numbers of its kind (MADE in ix-contracts/sound-fx.ts). Any length, the same samples. */ render(l: Float32Array, r: Float32Array, p: ArrayLike<number>): void }

const lim = (v: number, a: number, b: number): number => (v > a ? (v < b ? v : b) : a), mix = (a: number, b: number, x: number): number => a + (b - a) * x, soft = (x: number): number => x * x * (3 - 2 * x), dB = (v: number): number => 10 ** (v / 20);
/** -1 to 1, all tones alike. */
function noise(seed: number): () => number { let x = Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x * 4.656612873077393e-10; }; }
/** A filter that can be moved while it sounds (state variable, trapezoidal). `band` leaves its middle as loud as it was. */
class Filter {
  a = 0; b = 0; k = 1; g1 = 0; g2 = 0; g3 = 0; rate: number;
  constructor(rate: number, hz = 1000, q = 0.7) { this.rate = rate; this.set(hz, q); }
  set(hz: number, q: number) { const g = Math.tan(Math.PI * lim(hz, 5, this.rate * 0.45) / this.rate); this.k = 1 / q; this.g1 = 1 / (1 + g * (g + this.k)); this.g2 = g * this.g1; this.g3 = g * this.g2; return this; }
  low(x: number): number { const c = x - this.b, u = this.g1 * this.a + this.g2 * c, v = this.b + this.g2 * this.a + this.g3 * c; this.a = 2 * u - this.a; this.b = 2 * v - this.b; return v; }
  band(x: number): number { const c = x - this.b, u = this.g1 * this.a + this.g2 * c, v = this.b + this.g2 * this.a + this.g3 * c; this.a = 2 * u - this.a; this.b = 2 * v - this.b; return this.k * u; }
  high(x: number): number { const c = x - this.b, u = this.g1 * this.a + this.g2 * c, v = this.b + this.g2 * this.a + this.g3 * c; this.a = 2 * u - this.a; this.b = 2 * v - this.b; return x - this.k * u - v; }
}
/** The gentlest one: takes 6 dB an octave from above `hz`. */
class Dull { k: number; v = 0; constructor(rate: number, hz: number) { this.k = 1 - Math.exp(-TAU * hz / rate); } next(x: number): number { return this.v += (x - this.v) * this.k; } }
/** Follows a number in `s` seconds, whatever jumps there. The first one is taken as it is. */
function glide(rate: number, s: number): (to: number) => number { const k = 1 - Math.exp(-STEP / rate / s); let v = NaN; return to => (v = Number.isNaN(v) ? to : v + (to - v) * k); }
/** Wanders between -1 and 1, to another place about each `s` seconds, and never the same way twice. */
function drift(rnd: () => number, rate: number, s: number): () => number { let a = rnd(), b = rnd(), x = 0; return () => { x += STEP / rate / s; if (x >= 1) { x %= 1; a = b; b = rnd(); } return mix(a, b, soft(x)); }; }
/** How loud a part is: in a straight line from step to step, so that nothing clicks. */
class Gain { v = 0; d = 0; fresh = true; to(x: number): void { if (this.fresh) { this.v = x; this.fresh = false; } this.d = (x - this.v) / STEP; } next(): number { return this.v += this.d; } }

type Part = { /** With each step. */ look(p: ArrayLike<number>): void; /** One sample; it leaves both sides in `out`. */ next(out: Float64Array): void };
type Make = (rate: number, seed: number) => Part;

/** Strength, Howl. Noise in three bands that rise and open with the wind, and narrow ones that whistle behind it (the idea: Farnell, Designing Sound). */
const wind: Make = (rate, seed) => {
  const w = [noise(seed + 1), noise(seed + 2)], rnd = noise(seed + 3), strong = glide(rate, 0.08), howl = glide(rate, 0.08);
  const ear = [0, 1].map(k => ({ own: noise(seed + 5 + k), dull: new Dull(rate, 1400), rumble: new Filter(rate), body: new Filter(rate), hiss: new Filter(rate), sway: drift(rnd, rate, 0.45), flutter: drift(rnd, rate, 0.11), g: [new Gain(), new Gain(), new Gain()] }));
  const pipes = [[330, 0.25, 0.3], [520, 0.7, 0.72], [830, 1.3, 0.5]].map(([hz, late, pan]) => ({ hz: hz!, pan: pan!, late: glide(rate, late!), move: drift(rnd, rate, 1.7), f: new Filter(rate), g: new Gain() }));
  return {
    look(p) {
      const s = strong(lim(p[0]!, 0, 1)), h = howl(lim(p[1]!, 0, 1));
      for (const e of ear) {
        const x = s * (1 + 0.16 * e.sway() + 0.12 * s * e.flutter());
        e.rumble.set(110 + 230 * x, 0.6); e.body.set(230 + 720 * x, 0.55); e.hiss.set(1900 + 2300 * x, 0.5);
        e.g[0]!.to(1.3 * x ** 1.35); e.g[1]!.to(1.05 * x ** 1.3); e.g[2]!.to(0.27 * x ** 2.1);
      }
      for (const q of pipes) { const x = q.late(s), up = Math.max(0, x - 0.12); q.f.set(q.hz * (0.8 + 0.95 * x) * (1 + 0.05 * q.move()), 34); q.g.to(h * up * up * 3.4); }
    },
    next(out) {
      const a = w[0]!(), b = w[1]!();
      for (let k = 0; k < 2; k++) { const e = ear[k]!, x = k ? 0.35 * a + 0.94 * b : a, y = e.dull.next(x); out[k] = e.rumble.low(e.own()) * e.g[0]!.next() + e.body.band(y) * e.g[1]!.next() + e.hiss.band(y) * e.g[2]!.next(); }
      for (const q of pipes) { const y = q.f.band(a) * q.g.next(); out[0]! += y * (1 - q.pan); out[1]! += y * q.pan; }
    },
  };
};

/** Where in the pass of a blade it is quietest. It falls in more than half of the time and comes back faster. */
const HUSH = 0.62;
/** How far down it is at `x` of a pass: 0 at the blade, 1 between two of them. */
export const between = (x: number): number => soft(x < HUSH ? x / HUSH : 1 - (x - HUSH) / (1 - HUSH));
/** Angle in turns, Speed in turns a second, Swish, Hum, Distance in m. */
const turbine: Make = (rate, seed) => {
  const w = [noise(seed + 1), noise(seed + 2)], rnd = noise(seed + 3), swish = glide(rate, 0.1), hum = glide(rate, 0.1), turn = glide(rate, 0.25), way = glide(rate, 0.25), beat = drift(rnd, rate, 1.1);
  const ear = [0, 1].map(k => ({ /* Two bands of one noise would take something away from each other where they meet. */ own: noise(seed + 5 + k), low: new Filter(rate, 150, 0.6), mid: new Filter(rate), high: new Filter(rate), air: new Filter(rate), g: [new Gain(), new Gain(), new Gain()] })), tones = [0.5, 1, 2, 3].map(n => ({ n, at: 0, step: 0, g: new Gain() })), all = new Gain();
  let at = NaN, told = NaN, owed = 0, pass = 0, own = 0;
  return {
    look(p) {
      const to = p[0]!, speed = Math.abs(turn(p[1]!)), s = swish(lim(p[2]!, 0, 1)), h = hum(lim(p[3]!, 0, 1)), d = way(Math.max(0, p[4]!)), rpm = speed * 60;
      // The angle comes with each image, and a slow window gives few: it turns by itself in between, and what is missing is caught up softly.
      if (Number.isNaN(at)) at = to; if (to !== told) { told = to; owed = to - at - Math.round(to - at); }
      const catchUp = owed * (STEP / rate / 0.15); owed -= catchUp; at += turn(p[1]!) * STEP / rate + catchUp;
      // The third turn: each blade is loudest on its way down.
      const x3 = at * 3 - 0.75, x = x3 - Math.floor(x3), n = Math.floor(x3 + 1 - HUSH); if (n !== pass) { pass = n; own = 2.4 * rnd(); }
      const down = between(x), deep = 1.5 + 11 * s, loud = (part: number) => dB(-deep * part + (deep * part + own) * (1 - down)), force = Math.min(1.7, (rpm / 12) ** 2.1), side = 0.14 * Math.sin(TAU * x);
      ear.forEach((e, k) => { const lean = 1 + (k ? side : -side); e.mid.set(560 * (0.75 + 0.02 * rpm) * (1 + 0.55 * (1 - down)), 0.75); e.high.set(2100 * (1 + 0.35 * (1 - down)), 0.6); e.air.set(1000 * (1000 / Math.max(20, d)) ** 0.75, 0.6); e.g[0]!.to(1.8 * force * loud(0.35)); e.g[1]!.to(1.5 * force * loud(1) * lean); e.g[2]!.to(0.26 * force * loud(1.25) * lean); });
      // A generator without gears sings with its rotor: measured near 400 times the pass of the blades.
      const hz = 1200 * speed, sway = 1 + 0.22 * beat(); tones.forEach((t, i) => { t.step = t.n * hz * (i === 1 ? 1.0016 : 1) / rate; t.g.to(h * sway * [0.1, 0.15, 0.05, 0.018][i]! * Math.min(1, (rpm / 8) ** 1.5) * loud(0.12)); });
      all.to(0.7 / (1 + d / 500));
    },
    next(out) {
      let tone = 0; for (const t of tones) { t.at += t.step; if (t.at > 1) t.at -= Math.floor(t.at); tone += Math.sin(TAU * t.at) * t.g.next(); }
      const g = all.next(), a = w[0]!(), b = w[1]!();
      for (let k = 0; k < 2; k++) { const e = ear[k]!, x = k ? 0.6 * a + 0.8 * b : a; out[k] = e.air.low(e.low.low(e.own()) * e.g[0]!.next() + e.mid.band(x) * e.g[1]!.next() + e.high.band(x) * e.g[2]!.next() + tone) * g; }
    },
  };
};

/** Air in water rings: 3 / radius gives its tone, and a small one is over sooner. It rises while it comes up (van den Doel, 2005). */
class Bubble { c = 0; s = 0; hz = 0; up = 0; fall = 0; rc = 1; rs = 0; left = 0; right = 0; on = false;
  begin(hz: number, loud: number, pan: number, up: number): void { const r = 3 / hz; this.hz = hz; this.fall = 0.13 / r + 0.0072 * r ** -1.5; this.up = up * this.fall; this.c = 0; this.s = loud; this.left = Math.sqrt(1 - pan); this.right = Math.sqrt(pan); this.on = true; }
  look(rate: number): void { const t = STEP / rate; this.hz *= 1 + this.up * t; const w = TAU * Math.min(this.hz, rate * 0.4) / rate, k = Math.exp(-this.fall / rate); this.rc = Math.cos(w) * k; this.rs = Math.sin(w) * k; if (this.c * this.c + this.s * this.s < 1e-11) this.on = false; }
}
/** Sea, Rise from -1 to 1, Lapping, Rush. */
const water: Make = (rate, seed) => {
  const w = [noise(seed + 1), noise(seed + 2)], rnd = noise(seed + 3), by = (): number => (rnd() + 1) / 2, sea = glide(rate, 0.2), lap = glide(rate, 0.1), rush = glide(rate, 0.25), rise = glide(rate, 0.12), quick = drift(rnd, rate, 0.05), slow = drift(rnd, rate, 0.9);
  const ear = [0, 1].map(() => ({ dull: new Dull(rate, 3000), all: new Filter(rate, 1700, 0.55), deep: new Filter(rate, 55, 0.6), hump: new Filter(rate), rush: new Filter(rate, 1150, 0.45), spray: new Filter(rate, 3600, 0.6), g: [new Gain(), new Gain(), new Gain(), new Gain()] }));
  const dim = new Dull(rate, 3000), washes = Array.from({ length: 6 }, () => ({ f: new Filter(rate), g: new Gain(), t: 1e9, up: 1, down: 1, loud: 0, pan: 0.5 })), slaps = Array.from({ length: 5 }, () => ({ f: new Filter(rate), v: 0, k: 0, pan: 0.5, d: 0 })), bubbles = Array.from({ length: 40 }, () => new Bubble()), later: { t: number; hz: number; loud: number; pan: number }[] = [];
  let was = 0, wash = 0.3, slap = 0.5, foam = 1, live = 0; const wait = (): number => -Math.log(Math.max(1e-6, by()));
  const pop = (hz: number, loud: number, pan: number, up: number): void => { const b = bubbles.find(b => !b.on); if (b) { b.begin(hz, loud, pan, up); live++; } };
  return {
    look(p) {
      const t = STEP / rate, s = sea(lim(p[0]!, 0, 1)), y = rise(lim(p[1]!, -1, 1)), l = lap(lim(p[2]!, 0, 1)), r = rush(lim(p[3]!, 0, 1)), v = (y - was) / t; was = y;
      const breath = 1 + 0.2 * slow(), fast = 1 + 0.4 * quick(), body = 0.95 * s ** 1.05 * (1 - 0.45 * s);
      // Measured at the shore: a hump near 1000 Hz with small waves, near 300 with tall ones; above 2000 it falls by 5 to 6 dB an octave.
      ear.forEach((e, k) => { e.hump.set(1000 * 0.3 ** lim((s - 0.15) / 0.75, 0, 1), 0.7); e.g[0]!.to(0.17 * body * breath); e.g[1]!.to(0.42 * body * breath); e.rush.set(700 + 900 * r + 120 * (k ? fast : -fast), 0.45); e.g[2]!.to(0.36 * r ** 1.2 * fast); e.g[3]!.to(0.07 * r ** 1.8 * fast); });
      if ((wash -= t * (0.15 + 0.7 * s) * (s > 0.01 ? 1 : 0)) <= 0) { wash = wait(); const q = washes.find(q => q.t > q.up + 6 * q.down); if (q) { q.t = 0; q.up = 0.5 + 0.9 * by(); q.down = 0.6 + 1.1 * by(); q.loud = body * dB(-2 + 8 * by()) * 1.05; q.pan = 0.15 + 0.7 * by(); } }
      for (const q of washes) { q.t += t; const e = q.t < q.up ? soft(q.t / q.up) : Math.exp(-(q.t - q.up) / q.down); q.f.set((520 + 1100 * e) * (1.25 - 0.6 * s), 0.55); q.g.to(q.t > q.up + 6 * q.down ? 0 : q.loud * e); }
      // The hull moves in the water: it slaps when it goes up or down, not when it rests.
      if ((slap -= t * l * (1.1 + 4 * Math.abs(v))) <= 0) {
        slap = wait(); const q = slaps.reduce((a, b) => (a.v < b.v ? a : b)), hard = l * (0.35 + 0.65 * by()) * lim(0.45 + 0.5 * Math.abs(v), 0, 1), pan = 0.2 + 0.6 * by();
        q.f.set(210 + 420 * by(), 1.1); q.v = Math.max(q.v, 0.02); q.d = 2.4 * hard; q.k = Math.exp(-t / (0.035 + 0.06 * by())); q.pan = pan;
        for (let n = 2 + Math.floor(7 * by()); n > 0 && later.length < 40; n--) later.push({ t: 0.02 + 0.33 * by(), hz: 330 * 4.5 ** by(), loud: 0.3 * hard * (0.3 + 0.7 * by()), pan: lim(pan + 0.25 * rnd(), 0, 1) });
      }
      for (const q of slaps) { q.v += (q.d - q.v) * 0.35; q.d *= q.k; }
      for (let i = later.length - 1; i >= 0; i--) if ((later[i]!.t -= t) <= 0) { const b = later[i]!; later[i] = later[later.length - 1]!; later.pop(); pop(b.hz, b.loud, b.pan, 0.09); }
      if ((foam -= t * r * 70) <= 0) { foam = wait(); pop(700 * 5.5 ** by(), 0.05 * r * by(), by(), 0.03); }
      live = 0; for (const b of bubbles) if (b.on) { b.look(rate); if (b.on) live++; }
    },
    next(out) {
      const a = w[0]!(), b = w[1]!();
      for (let k = 0; k < 2; k++) { const e = ear[k]!, x = k ? b : a, y = e.deep.high(x); out[k] = e.all.low(y) * e.g[0]!.next() + e.hump.band(e.dull.next(y)) * e.g[1]!.next() + e.rush.band(x) * e.g[2]!.next() + e.spray.band(x) * e.g[3]!.next(); }
      const c = 0.7 * (a + b), d = dim.next(0.7 * (a - b));
      for (const q of washes) if (q.t < 60) { const y = q.f.band(d) * q.g.next(); out[0]! += y * (1 - q.pan); out[1]! += y * q.pan; }
      for (const q of slaps) if (q.v > 1e-5) { const y = q.f.band(c) * q.v; out[0]! += y * (1 - q.pan); out[1]! += y * q.pan; }
      if (live) for (const u of bubbles) if (u.on) { const c2 = u.c * u.rc - u.s * u.rs; u.s = u.c * u.rs + u.s * u.rc; u.c = c2; out[0]! += c2 * u.left; out[1]! += c2 * u.right; }
    },
  };
};

/** Water, Depth, Crackle, Fish, Bubbles. Dull water, snaps near and far, a fish that beats its bladder in quick knocks, and air that rises. */
const deep: Make = (rate, seed) => {
  const w = [noise(seed + 1), noise(seed + 2)], rnd = noise(seed + 3), by = (): number => (rnd() + 1) / 2, wait = (): number => -Math.log(Math.max(1e-6, by())), body = glide(rate, 0.2), down = glide(rate, 0.3), snap = glide(rate, 0.2), fish = glide(rate, 0.2), air = glide(rate, 0.2), swell = drift(rnd, rate, 2.6), far = drift(rnd, rate, 0.7);
  const ear = [0, 1].map(k => ({ own: noise(seed + 5 + k), high: new Filter(rate, 38, 0.6), all: new Filter(rate), rumble: new Filter(rate, 85, 0.7), bed: new Filter(rate, 3600, 0.8), rings: [[2300, 1.6], [3900, 2], [6100, 1.8]].map(([hz, q]) => new Filter(rate, hz, q)), hit: [0, 0, 0], move: drift(rnd, rate, 1.3), g: [new Gain(), new Gain(), new Gain()] }));
  const bubbles = Array.from({ length: 30 }, () => new Bubble()), later: { t: number; hz: number; loud: number; pan: number }[] = [], calls = Array.from({ length: 2 }, () => ({ f: new Filter(rate), n: 0, t: 0, gap: 0.1, loud: 0, pan: 0.5, hit: 0 }));
  let next = 0.05, call = 0.4, rise = 0.6, live = 0;
  return {
    look(p) {
      const t = STEP / rate, b = body(lim(p[0]!, 0, 1)), d = down(lim(p[1]!, 0, 1)), c = snap(lim(p[2]!, 0, 1)), f = fish(lim(p[3]!, 0, 1)), a = air(lim(p[4]!, 0, 1)), slow = 1 + (0.45 - 0.3 * d) * swell(), sizzle = 1 + 0.3 * far();
      for (const e of ear) { e.all.set(950 * 0.24 ** d * (1 + 0.12 * e.move()), 0.6); e.g[0]!.to(0.62 * b * slow * (1 + 0.7 * d)); e.g[1]!.to(1.5 * b * (0.5 + 0.5 * d)); e.g[2]!.to(0.035 * c ** 1.3 * sizzle); }
      // Many far ones and few near ones: the loud snaps are rare.
      if (c > 0.004) for (next -= t * 80 * c ** 1.4; next <= 0; next += wait()) { const loud = 1.1 * (0.06 + 0.94 * by() ** 5) * (0.5 + 0.5 * c), pan = by(), k = Math.floor(by() * 3); ear[0]!.hit[k]! += loud * Math.sqrt(1 - pan); ear[1]!.hit[k]! += loud * Math.sqrt(pan); }
      if ((call -= t * f * 0.55) <= 0) { call = 0.35 + wait(); const q = calls.find(q => q.n === 0); if (q) { const grunt = by() < 0.45; q.n = grunt ? 7 + Math.floor(9 * by()) : 2 + Math.floor(4 * by()); q.gap = grunt ? 0.019 + 0.012 * by() : 0.09 + 0.12 * by(); q.t = 0; q.loud = 3.2 * (0.25 + 0.75 * by()) * (0.5 + 0.5 * f); q.pan = 0.12 + 0.76 * by(); q.f.set(130 * 2.6 ** by(), 3.2); } }
      for (const q of calls) if (q.n > 0 && (q.t -= t) <= 0) { q.n--; q.t = q.gap * (1 + 0.16 * rnd()); q.hit += q.loud * (0.75 + 0.25 * by()); }
      if ((rise -= t * a * 0.8) <= 0) { rise = 0.3 + wait(); const pan = 0.1 + 0.8 * by(), hz = 420 * 2.6 ** by(); for (let n = 3 + Math.floor(11 * by()), at = 0; n > 0 && later.length < 40; n--) { later.push({ t: at, hz: hz * 2.4 ** (by() - 0.3), loud: 0.2 * (0.25 + 0.75 * by()) * (0.5 + 0.5 * a), pan: lim(pan + 0.12 * rnd(), 0, 1) }); at += 0.03 + 0.13 * by(); } }
      for (let i = later.length - 1; i >= 0; i--) if ((later[i]!.t -= t) <= 0) { const q = later[i]!; later[i] = later[later.length - 1]!; later.pop(); bubbles.find(x => !x.on)?.begin(q.hz, q.loud, q.pan, 0.12); }
      live = 0; for (const x of bubbles) if (x.on) { x.look(rate); if (x.on) live++; }
    },
    next(out) {
      const a = w[0]!(), b = w[1]!();
      for (let k = 0; k < 2; k++) {
        const e = ear[k]!, x = e.high.high(k ? 0.45 * a + 0.89 * b : a); let y = e.all.low(x) * e.g[0]!.next() + e.rumble.low(x) * e.g[1]!.next() + e.bed.band(e.own()) * e.g[2]!.next();
        for (let i = 0; i < 3; i++) { y += e.rings[i]!.band(e.hit[i]! + 1e-20) * 2; e.hit[i] = 0; } out[k] = y;
      }
      for (const q of calls) { const y = q.f.band(q.hit + 1e-20); q.hit *= 0.985; if (q.hit < 1e-12) q.hit = 0; out[0]! += y * (1 - q.pan); out[1]! += y * q.pan; }
      if (live) for (const u of bubbles) if (u.on) { const c2 = u.c * u.rc - u.s * u.rs; u.s = u.c * u.rs + u.s * u.rc; u.c = c2; out[0]! += c2 * u.left; out[1]! += c2 * u.right; }
    },
  };
};

/** Turns a minute, Load, Cylinders. Each cylinder fires once in two turns, each a little differently; the pipe and the hull ring, the injection knocks. */
const engine: Make = (rate, seed) => {
  const w = noise(seed + 1), rnd = noise(seed + 3), turns = glide(rate, 0.3), load = glide(rate, 0.2), gurgle = drift(rnd, rate, 0.09), hunt = drift(rnd, rate, 0.8), each = Array.from({ length: 12 }, () => 1 + 0.16 * rnd());
  const pipe = [[72, 2.4, 1.1], [148, 2.8, 1.05], [305, 3, 1.1], [640, 2.6, 0.9]].map(([hz, q, loud]) => ({ loud: loud!, l: new Filter(rate, hz, q), r: new Filter(rate, hz! * 1.035, q) })), knockL = new Filter(rate, 1650, 1.1), knockR = new Filter(rate, 1850, 1.1), tick = new Filter(rate, 3300, 1.6), breath = [new Filter(rate, 620, 0.6), new Filter(rate, 660, 0.6)], end = [new Filter(rate, 4200, 0.6), new Filter(rate, 4200, 0.6)];
  const thump = new Gain(), hard = new Gain(), air = new Gain(); let at = 0, step = 0, n = 0, late = 0, press = 0, blow = 0, knock = 0, valve = 0, fallP = 0, fallB = 0, cylinders = 3; const fallK = Math.exp(-1 / rate / 0.0032), fallV = Math.exp(-1 / rate / 0.0014);
  return {
    look(p) {
      cylinders = Math.round(lim(p[2]!, 1, 12)); const rpm = turns(Math.max(0, p[0]!)) * (1 + 0.008 * hunt()), q = load(lim(p[1]!, 0, 1)), runs = soft(lim((rpm - 120) / 260, 0, 1)), hz = rpm / 120 * cylinders;
      step = hz / rate; const s = lim(0.2 / Math.max(hz, 1), 0.0016, 0.005); fallP = Math.exp(-1 / rate / s); fallB = Math.exp(-1 / rate / (s * 0.22));
      thump.to(runs * (1.0 + 0.7 * q) / (1 + rpm / 3500)); hard.to(runs * (0.27 + 0.33 * q) * Math.min(1.25, 0.65 + rpm / 3000)); air.to(runs * (0.09 + 0.24 * q) * (1 + 0.5 * gurgle()));
    },
    next(out) {
      at += step; if (at >= 1 + late) { at -= 1; n = (n + 1) % cylinders; const f = each[n]! * (1 + 0.07 * rnd()); press += f; blow += f; knock = f; late = 0.02 * rnd(); } else if (valve < 0.01 && at > 0.5 && at < 0.5 + 2 * step) valve = 0.35;
      press = press * fallP + 1e-20; blow = blow * fallB + 1e-20; knock = knock * fallK + 1e-20; valve = valve * fallV + 1e-20; // never so small that the processor gets slow
      const x = w(), beat = (press - blow) * thump.next(), h = hard.next(), g = air.next() * (0.35 + press); let l = 0, r = 0;
      for (const f of pipe) { l += f.l.band(beat) * f.loud; r += f.r.band(beat) * f.loud; }
      const v = tick.band(x * valve) * h; l += knockL.band(x * knock) * h + v + breath[0]!.low(x) * g; r += knockR.band(x * knock) * h + v + breath[1]!.low(x) * g;
      out[0] = end[0]!.low(l); out[1] = end[1]!.low(r);
    },
  };
};

/** One that begins with each Play and falls silent in `length`, or one that stays. `hits`: how often it was played. */
function strike(rate: number) { let hits = NaN, v = 0, up = false, inTo = 1, fall = 1; return {
  look(struck: number, n: number, attack: number, length: number) { if (!(struck > 0)) { up = true; } else if (n !== hits) { if (n > 0) up = true; } hits = n; inTo = 1 / (rate * Math.max(0.002, attack)); fall = struck > 0 ? Math.exp(-6.9 / rate / Math.max(0.01, length)) : 1; },
  next(): number { if (up) { v += inTo; if (v >= 1) { v = 1; up = false; } } else if ((v *= fall) < 1e-7) v = 0; return v; },
}; }
/** Low and High in Hz, Dark, Flutter; then Struck, Hits, Attack, Length. */
const plain: Make = (rate, seed) => {
  const w = [noise(seed + 1), noise(seed + 2)], rnd = noise(seed + 3), lo = glide(rate, 0.05), hi = glide(rate, 0.05), dark = glide(rate, 0.05), fl = glide(rate, 0.05), sway = drift(rnd, rate, 0.13), ear = [0, 1].map(() => ({ tilt: new Filter(rate, 110, 0.5), low: new Filter(rate), high: new Filter(rate) })), g = new Gain(), d = new Gain(), env = strike(rate);
  return {
    look(p) {
      const a = Math.exp(lo(Math.log(lim(p[0]!, 10, 20000)))), b = Math.max(a * 1.05, Math.exp(hi(Math.log(lim(p[1]!, 20, 20000))))), k = dark(lim(p[2]!, 0, 1)); for (const e of ear) { e.low.set(a, 0.7); e.high.set(b, 0.7); }
      // A narrow band has little of the noise in it: it is lifted, or one would hear nothing.
      d.to(k); g.to(0.2 * Math.min(6, Math.sqrt(12000 / (b - a))) * (1 + 0.85 * fl(lim(p[3]!, 0, 1)) * sway())); env.look(p[4]!, p[5]!, p[6]!, p[7]!);
    },
    next(out) { const k = d.next(), v = g.next() * env.next(); for (let i = 0; i < 2; i++) { const e = ear[i]!, x = w[i]!(); out[i] = e.high.low(e.low.high(x * (1 - k) + e.tilt.low(x) * k * 5)) * v; } },
  };
};
/** What a corner is too much, taken away where it jumps: without it high tones have false ones below them. */
const corner = (t: number, d: number): number => (t < d ? (t /= d, t + t - t * t - 1) : t > 1 - d ? (t = (t - 1) / d, t * t + t + t + 1) : 0);
/** Pitch in Hz, Shape 0 to 3; then as the noise from the fifth on. */
const tone: Make = rate => {
  const pitch = glide(rate, 0.02), g = [new Gain(), new Gain(), new Gain(), new Gain()], env = strike(rate), f = [glide(rate, 0.02), glide(rate, 0.02), glide(rate, 0.02), glide(rate, 0.02)]; let at = 0, step = 0;
  return {
    look(p) { step = Math.min(0.45, Math.exp(pitch(Math.log(lim(p[0]!, 10, 16000)))) / rate); g.forEach((x, i) => x.to(f[i]!(Math.round(p[1]!) === i ? [0.35, 0.4, 0.2, 0.16][i]! : 0))); env.look(p[4]!, p[5]!, p[6]!, p[7]!); },
    next(out) { at += step; if (at >= 1) at -= 1; const s = g[0]!.next(), t = g[1]!.next(), w = g[2]!.next(), q = g[3]!.next(), c = w + q > 1e-6 ? corner(at, step) : 0, half = at < 0.5 ? at + 0.5 : at - 0.5; out[0] = out[1] = (s > 1e-6 ? Math.sin(TAU * at) * s : 0) + (t > 1e-6 ? (1 - 4 * Math.abs(half - 0.5)) * t : 0) + (2 * at - 1 - c) * w + ((at < 0.5 ? 1 : -1) + c - corner(half, step)) * q; for (let i = 0, v = env.next(); i < 2; i++) out[i]! *= v; },
  };
};

/** All at the most at once would be more than a file or a sound card can hold: what is above 0.6 is bent, never cut. */
const bend = (x: number): number => (x > 0.6 ? 0.6 + 0.38 * Math.tanh((x - 0.6) / 0.38) : x < -0.6 ? -bend(-x) : x);
const ALL: Record<MadeKind, Make> = { wind, turbine, water, deep, engine, noise: plain, tone };
export function createMaker(kind: MadeKind, rate: number, seed: number): Maker {
  const part = ALL[kind](rate, Math.floor(seed) | 0), out = new Float64Array(2); let left = 0;
  return { render(l, r, p) { for (let i = 0; i < l.length; i++) { if (left === 0) { part.look(p); left = STEP; } left--; part.next(out); l[i] = bend(out[0]!); r[i] = bend(out[1]!); } } };
}
