// How a track of keys goes from one to the next. The names and the numbers are those of ArtLux Show (src/renderer/services/automation.ts),
// copied because this package imports nothing of its app; tests/interactive/app-ease.test.ts holds the two together. The editor draws its curves with the same code.
import type { Colour, Key, Ms } from '@artlux/ix-contracts';

const B1 = 1.70158, B2 = B1 * 1.525, B3 = B1 + 1, E4 = (2 * Math.PI) / 3, E5 = (2 * Math.PI) / 4.5;
/** 2^-10 is not 0: without this an ease would neither begin at its key nor end at the next one. */
const pinned = (x: number, f: (x: number) => number): number => (x <= 0 ? 0 : x >= 1 ? 1 : f(x));
function bounceOut(x: number): number {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) { x -= 1.5 / d; return n * x * x + 0.75; }
  if (x < 2.5 / d) { x -= 2.25 / d; return n * x * x + 0.9375; }
  x -= 2.625 / d;
  return n * x * x + 0.984375;
}
const { cos, sin, sqrt, pow, PI } = Math;
const EASE = new Map<string, (x: number) => number>(Object.entries({
  easeInSine: x => 1 - cos((x * PI) / 2), easeOutSine: x => sin((x * PI) / 2), easeInOutSine: x => -(cos(PI * x) - 1) / 2,
  easeInQuad: x => x * x, easeOutQuad: x => 1 - (1 - x) * (1 - x), easeInOutQuad: x => (x < 0.5 ? 2 * x * x : 1 - pow(-2 * x + 2, 2) / 2),
  easeInCubic: x => x * x * x, easeOutCubic: x => 1 - pow(1 - x, 3), easeInOutCubic: x => (x < 0.5 ? 4 * x * x * x : 1 - pow(-2 * x + 2, 3) / 2),
  easeInQuart: x => x * x * x * x, easeOutQuart: x => 1 - pow(1 - x, 4), easeInOutQuart: x => (x < 0.5 ? 8 * x * x * x * x : 1 - pow(-2 * x + 2, 4) / 2),
  easeInQuint: x => x * x * x * x * x, easeOutQuint: x => 1 - pow(1 - x, 5), easeInOutQuint: x => (x < 0.5 ? 16 * x * x * x * x * x : 1 - pow(-2 * x + 2, 5) / 2),
  easeInExpo: x => pinned(x, v => pow(2, 10 * v - 10)), easeOutExpo: x => pinned(x, v => 1 - pow(2, -10 * v)), easeInOutExpo: x => pinned(x, v => (v < 0.5 ? pow(2, 20 * v - 10) / 2 : (2 - pow(2, -20 * v + 10)) / 2)),
  easeInCirc: x => 1 - sqrt(1 - pow(x, 2)), easeOutCirc: x => sqrt(1 - pow(x - 1, 2)), easeInOutCirc: x => (x < 0.5 ? (1 - sqrt(1 - pow(2 * x, 2))) / 2 : (sqrt(1 - pow(-2 * x + 2, 2)) + 1) / 2),
  easeInBack: x => B3 * x * x * x - B1 * x * x, easeOutBack: x => 1 + B3 * pow(x - 1, 3) + B1 * pow(x - 1, 2),
  easeInOutBack: x => (x < 0.5 ? (pow(2 * x, 2) * ((B2 + 1) * 2 * x - B2)) / 2 : (pow(2 * x - 2, 2) * ((B2 + 1) * (x * 2 - 2) + B2) + 2) / 2),
  easeInElastic: x => pinned(x, v => -pow(2, 10 * v - 10) * sin((v * 10 - 10.75) * E4)), easeOutElastic: x => pinned(x, v => pow(2, -10 * v) * sin((v * 10 - 0.75) * E4) + 1),
  easeInOutElastic: x => pinned(x, v => (v < 0.5 ? -(pow(2, 20 * v - 10) * sin((20 * v - 11.125) * E5)) / 2 : (pow(2, -20 * v + 10) * sin((20 * v - 11.125) * E5)) / 2 + 1)),
  easeInBounce: x => 1 - bounceOut(1 - x), easeOutBounce: bounceOut, easeInOutBounce: x => (x < 0.5 ? (1 - bounceOut(1 - 2 * x)) / 2 : (1 + bounceOut(2 * x - 1)) / 2),
} satisfies Record<string, (x: number) => number>));

/** The part of the way at the part `u` of the time, both 0 to 1; a Back or an Elastic goes over. `hold` stays at 0. A name nobody knows is linear. */
export const ease = (name: string | undefined, u: number): number => (name === undefined || name === 'linear' ? u : name === 'hold' ? (u < 1 ? 0 : 1) : EASE.get(name)?.(u) ?? u);

/** Between which two keys, and how far. The keys are in the order of time. */
function between<T>(keys: readonly Key<T>[], t: Ms): { a: T; b: T; k: number } | null {
  if (!keys.length) return null;
  let lo = 0, hi = keys.length;                       // the first key after `t`
  while (lo < hi) { const m = (lo + hi) >> 1; if (keys[m]!.t <= t) lo = m + 1; else hi = m; }
  const a = keys[lo - 1], b = keys[lo];
  if (!a || !b) { const only = (a ?? b)!.v; return { a: only, b: only, k: 0 }; }
  return { a: a.v, b: b.v, k: ease(a.ease, (t - a.t) / (b.t - a.t)) };
}
const line = (a: number, b: number, k: number): number => a + (b - a) * k;
/** The value of a track at `t`: before the first key its value, after the last one the last. `empty`: without any key. The keys must be in the order of time. */
export function valueAt(keys: readonly Key<number>[], t: Ms, empty: number): number {
  const at = between(keys, t);
  return at ? line(at.a, at.b, at.k) : empty;
}
export function colourAt(keys: readonly Key<Colour>[], t: Ms, empty: Colour = { r: 0, g: 0, b: 0 }): Colour {
  const at = between(keys, t);
  return at ? { r: line(at.a.r, at.b.r, at.k), g: line(at.a.g, at.b.g, at.k), b: line(at.a.b, at.b.b, at.k) } : empty;
}
