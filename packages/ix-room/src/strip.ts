// A strip of lights: what arrives → bytes in the order of the strip, and those bytes → DMX universes.
import type { Colour, Output } from '@artlux/ix-contracts';
import { colour, num } from './picture.ts';

export type Strip = Extract<Output, { kind: 'strip' }>;
// Far above any real strip; it only keeps a damaged room file from asking for more memory than there is.
const MAX_LIGHTS = 100_000;
const ORDERS = { rgb: ['r', 'g', 'b'], rbg: ['r', 'b', 'g'], grb: ['g', 'r', 'b'], gbr: ['g', 'b', 'r'], brg: ['b', 'r', 'g'], bgr: ['b', 'g', 'r'] } as const;

/** A damaged count still has to darken the lamps: what reads as a whole number is used, else one full universe (170 lights). */
export function lights(count: unknown): { count: number; wrong: boolean } {
  const n = typeof count === 'number' || typeof count === 'string' ? Number(count) : NaN, whole = Number.isInteger(n) && n > 0;
  const used = whole ? Math.min(MAX_LIGHTS, n) : 170;
  return { count: used, wrong: used !== count };
}
const clamp = (x: number): number => Math.min(1, Math.max(0, x));
/** The ONE rounding: after clamping and after interpolating, never before. */
const byte = (x: number): number => Math.round(clamp(x) * 255);

/** One colour or number fills; a list is stretched from its first item on the first light to its last on the last. */
export function paint(strip: Strip, value: unknown): { bytes: number[]; wrong: boolean } {
  let wrong = false;
  // Each item is clamped before it is mixed with its neighbour, so 5 next to 0 gives the same ramp as 1 next to 0.
  const one = (v: unknown): Colour => {
    if (num(v)) return { r: clamp(v), g: clamp(v), b: clamp(v) };
    if (colour(v)) return { r: clamp(v.r), g: clamp(v.g), b: clamp(v.b) };
    if (v !== null && v !== undefined) wrong = true;
    return { r: 0, g: 0, b: 0 };
  };
  const { count, wrong: badCount } = lights(strip.count);
  // With a count that cannot be trusted, nothing is lit.
  const items = badCount ? [] : (Array.isArray(value) ? value : [value]).map(one), n = items.length;
  const order = Object.hasOwn(ORDERS, strip.order) ? ORDERS[strip.order] : ORDERS.rgb, bytes = new Array<number>(count * 3).fill(0);
  for (let i = 0; n && i < count; i++) {
    const at = count > 1 ? i * (n - 1) / (count - 1) : 0, k = Math.floor(at), f = at - k, a = items[k]!, b = items[Math.min(k + 1, n - 1)]!;
    order.forEach((c, j) => { bytes[i * 3 + j] = byte(a[c] + (b[c] - a[c]) * f); });
  }
  return { bytes, wrong };
}

export interface UniverseSlice { universe: number; /** First DMX channel, from 1. */ start: number; bytes: number[] }

/** A light is never cut in two: what does not fit whole starts the next universe at channel 1. */
export function toUniverses(output: Strip, bytes: readonly number[]): UniverseSlice[] {
  let universe = num(output.universe) ? Math.max(0, Math.floor(output.universe)) : 0;
  let start = num(output.channel) ? Math.min(512, Math.max(1, Math.floor(output.channel))) : 1;
  const out: UniverseSlice[] = [];
  for (let i = 0; i < bytes.length; universe++, start = 1) {
    const take = Math.min(bytes.length - i, Math.floor((513 - start) / 3) * 3);
    if (take > 0) out.push({ universe, start, bytes: bytes.slice(i, i + take) });
    i += take;
  }
  return out;
}
