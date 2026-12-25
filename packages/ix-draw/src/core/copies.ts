// The one rule for lists: as many copies as the longest list; a shorter one starts again from its first.
import { MAX_COPIES, type Colour, type Value } from '@artlux/ix-contracts';
import type { Count, Slice } from '../api.ts';

const longest = (input: Record<string, Value>, pins: string[]): number => {
  let n = -1;
  for (const p of pins) { const v = input[p]; if (Array.isArray(v)) { if (!v.length) return 0; if (v.length > n) n = v.length; } }
  return n < 0 ? 1 : n;
};
export const count: Count = (input, pins) => Math.min(MAX_COPIES, longest(input, pins));
/** Words when copies are cut, else null. */
export const cut = (input: Record<string, Value>, pins: string[]): string | null => { const n = longest(input, pins); return n > MAX_COPIES ? `Its list asks for ${n} copies. Only the first ${MAX_COPIES} are drawn.` : null; };
export const slice: Slice = <T extends Value>(v: T | T[] | undefined, i: number, or: T): T => !Array.isArray(v) ? (v as T | undefined) ?? or : v.length ? (v as T[])[i % v.length] ?? or : or;
/** The same for a colour: what is none is that of the contract. */
export const tint = (v: Value | undefined, i: number, or: Colour): Colour => { const c = (Array.isArray(v) ? v[i % (v.length || 1)] : v) as unknown as Colour | null | undefined; return typeof c === 'object' && c !== null && Number.isFinite(c.r) && Number.isFinite(c.g) && Number.isFinite(c.b) ? c : or; };
/** A number, whatever arrives: a graph can send a text or nothing. */
export const num = (v: Value | undefined, i: number, or: number): number => { const x = Array.isArray(v) ? v.length ? v[i % v.length] : or : v; return typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'boolean' ? +x : or; };
