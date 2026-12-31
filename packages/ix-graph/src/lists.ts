// Lists: a list on a pin makes copies (plans/artlux-interactive/draw.md §3). The rule stands here once: as many as the longest list, a shorter one starts again, an empty one gives none.
import { MAX_COPIES } from '@artlux/ix-contracts';
import type { NodeOut, Point, Transform, Value } from '@artlux/ix-contracts';
import { BAD, convert, fits, made } from './convert.ts';

type Values = Record<string, Value>;
/** `f` for each copy. Without a list: its plain answer. In a list there is no "last good one", so what is no number becomes 0. */
export function each(i: Values, f: (row: Values) => Value): Value {
  const names: string[] = [], lists: Value[][] = [];
  let n = 0, none = false;
  for (const name in i) { const l = i[name]; if (Array.isArray(l)) { names.push(name); lists.push(l); n = Math.max(n, l.length); none ||= !l.length; } }
  if (!lists.length) return f(i);
  n = none ? 0 : Math.min(MAX_COPIES, n);
  const out: Value[] = new Array(n), row = { ...i };
  let numbers = 0, places = 0, points = 0;
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < lists.length; j++) { const l = lists[j]!; row[names[j]!] = l[k < l.length ? k : k % l.length]!; }
    const v = f(row);
    if (typeof v === 'number') { out[k] = Number.isFinite(v) ? v + 0 : 0; numbers++; }
    else { out[k] = v; if (isPlace(v)) places++; else if (isSpot(v)) points++; }
  }
  return numbers === n ? made(out, 'number') : places === n ? made(out, 'transform') : points === n ? made(out, 'point') : out;
}

const isSpot = (v: Value): boolean => { if (!fits(v, 'point')) return false; const p = v as Point; return Number.isFinite(p.x) && Number.isFinite(p.y); };
/** A Transform that a save can hold. */
const isPlace = (v: Value): boolean => { if (!fits(v, 'transform')) return false; const { m } = v as Transform; for (let i = 0; i < 16; i++) if (!Number.isFinite(m[i])) return false; return true; };

const num = (v: Value | undefined): number => v as number;
export const amount = (v: Value | undefined): number => Math.min(MAX_COPIES, Math.max(0, Math.round(num(v))));
const count = amount;
export const most = (wanted: number): { problem?: string } => wanted > MAX_COPIES ? { problem: `it makes the first ${MAX_COPIES} of ${wanted}: that is the most` } : {};
const asked = (v: Value | undefined): number => Math.max(0, Math.round(num(v)));
const part = (u: number): number => { const r = u - Math.floor(u); return r >= 1 ? 0 : r; };
const list = (n: number, f: (k: number) => number): number[] => { const l = new Array<number>(n); let good = true; for (let k = 0; k < n; k++) good = Number.isFinite(l[k] = f(k) + 0) && good; return good ? made(l, 'number') : l; };   // `+ 0`: JSON cannot write -0
/** 0 to 1. The same seed and place always give the same one. */
export function chance(seed: number, k: number): number {
  let h = Math.imul(Math.floor(seed) | 0, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b);
  h = Math.imul(h ^ h >>> 16, 0x7feb352d); h = Math.imul(h ^ h >>> 15, 0x846ca68b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return ((h ^ h >>> 16) >>> 0) / 0x100000000;
}
const places = (n: number, x: (k: number) => number, y: (k: number) => number) => { const X = list(n, x), Y = list(n, y); return { Points: X.map((x, k) => ({ x, y: Y[k]! })), X, Y }; };
/** What *GetSlice* gives, by its setting Kind. */
const KIND = { Text: 'text', Switch: 'switch', Colour: 'colour', Point: 'point', Transform: 'transform' } as const, EMPTY = { number: 0, text: '', switch: false, colour: { r: 0, g: 0, b: 0 }, point: { x: 0, y: 0 }, /* Where nothing was moved. */ transform: { kind: 'transform' as const, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };

/** Where the k-th of n stands in a width of 1. Between: in the middle of its share. On the edge: the first at 0, the last at 1. */
const share = (ctx: { set: Values }, k: number, n: number): number => (ctx.set.Ends === 'On the edge' ? (n > 1 ? k / (n - 1) : 0.5) : (k + 0.5) / n);

export const LIST_CODE: Record<string, { update: (ctx: { set: Values }, i: Values) => NodeOut<never> }> = {
  // Each stands in the middle of its share of Width: two rows beside each other then keep the same distance.
  'artlux/linear-spread@1': { update: (ctx, i) => { const n = count(i.Count), go = (u: number) => (u === 1 ? 1 : part(u)); return { out: { Values: list(n, k => num(i.Centre) + (go(share(ctx, k, n) + num(i.Phase)) - 0.5) * num(i.Width)) }, ...most(asked(i.Count)) }; } },
  'artlux/random-spread@1': { update: (_, i) => ({ out: { Values: list(count(i.Count), k => num(i.Centre) + (chance(num(i.Seed), k) - 0.5) * num(i.Width)) }, ...most(asked(i.Count)) }) },
  'artlux/grid-spread@1': { update: (ctx, i) => { const c = count(i.Columns), r = count(i.Rows), n = Math.min(MAX_COPIES, c * r); return { out: places(n, k => (share(ctx, k % c, c) - 0.5) * num(i.Width), k => (share(ctx, Math.floor(k / c), r) - 0.5) * num(i.Height)), ...most(asked(i.Columns) * asked(i.Rows)) }; } },
  'artlux/circular-spread@1': {
    update: (_, i) => {
      const n = count(i.Count), turns = list(n, k => part(k / n * num(i.Part) + num(i.Phase))), r = num(i.Radius);
      return { out: { ...places(n, k => Math.sin(2 * Math.PI * turns[k]!) * r, k => -Math.cos(2 * Math.PI * turns[k]!) * r), Angle: turns.map(u => u * 360) }, ...most(asked(i.Count)) };
    },
  },
  'artlux/cons@1': { update: (_, i) => { const l = Array.isArray(i.Input) ? i.Input : i.Input === null || i.Input === undefined ? [] : [i.Input]; return { out: { List: l, Count: l.length } }; } },
  'artlux/get-slice@1': {
    update: (ctx, i) => {
      const l = i.List as Value[], kind = KIND[ctx.set.Kind as keyof typeof KIND] ?? 'number', none = EMPTY[kind] as Value;
      let bad = false;
      const Value = each({ Index: i.Index! }, r => { const n = l.length, k = Math.floor(num(r.Index)); if (!n) return none; const v = convert(l[(k % n + n) % n]!, { name: 'Value', kind, value: none }); if (v === BAD || Array.isArray(v)) { bad = true; return none; } return v; });
      return { out: { Value, Count: l.length }, ...((bad as boolean) && { problem: 'the list holds something else: choose what it is in Kind' }) };
    },
  },
  'artlux/sum@1': {
    update: (_, i) => {
      const l = Array.isArray(i.Input) ? i.Input : i.Input === null || i.Input === undefined ? [] : [i.Input]; let Sum = 0, Count = 0, Smallest = 0, Largest = 0, low = -1, high = -1;
      for (let k = 0; k < l.length; k++) { const v = l[k], x = typeof v === 'boolean' ? +v : v; if (typeof x !== 'number' || !Number.isFinite(x)) continue; Sum += x; Count++; if (low < 0 || x < Smallest) { Smallest = x; low = k; } if (high < 0 || x > Largest) { Largest = x; high = k; } }
      const good = Number.isFinite(Sum), problem = !good ? 'the numbers are too large to add up' : Count < l.length ? `${l.length - Count} of the ${l.length} are no numbers, and are left out` : '';
      return { out: { Sum: good ? Sum + 0 : 0, Count, Average: good && Count ? Sum / Count + 0 : 0, Smallest: Smallest + 0, Largest: Largest + 0, 'Smallest At': low, 'Largest At': high }, ...(problem && { problem }) };
    },
  },
};

export const GET_SLICE = LIST_CODE['artlux/get-slice@1']!;
