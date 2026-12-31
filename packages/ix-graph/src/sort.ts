// *Sort*: a list in order. The same on every PC: letters are compared by a rule of ours, never by the language of the system.
import type { NodeDef, Value } from '@artlux/ix-contracts';
import { made } from './convert.ts';

/** `É` stands beside `e`, large beside small. */
const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/ø/g, 'o').trim();
/** What a value is compared by. Numbers first, then words, then what has no order: a colour, a place. */
export type Key = { is: 0; n: number } | { is: 1; parts: (string | number)[] } | { is: 2 };
export function keyOf(v: Value | undefined): Key {
  if (typeof v === 'boolean') return { is: 0, n: +v };
  if (typeof v === 'number') return Number.isFinite(v) ? { is: 0, n: v } : { is: 2 };
  // "Room 2" before "Room 10": figures inside of a word count as a number.
  return typeof v === 'string' ? { is: 1, parts: plain(v).split(/(\d+)/).filter(Boolean).map(p => (/^\d/.test(p) ? Number(p) : p)) } : { is: 2 };
}
export function compare(a: Key, b: Key): number {
  if (a.is !== b.is || a.is === 2) return 0;
  if (a.is === 0) return a.n - (b as { n: number }).n;
  const p = a.parts, q = (b as { parts: (string | number)[] }).parts;
  for (let i = 0; i < Math.min(p.length, q.length); i++) { const x = p[i]!, y = q[i]!; if (x === y) continue; return typeof x === typeof y ? (x < y ? -1 : 1) : typeof x === 'number' ? -1 : 1; }
  return p.length - q.length;
}

export const SORT_CODE: Record<string, Pick<NodeDef, 'update'>> = {
  'artlux/sort@1': { update: (ctx, i) => {
    const l = i.List as Value[], by = i.By as Value[], n = l.length, order = Array.from({ length: n }, (_, k) => k); let problem = '';
    if (ctx.set.Order === 'Turn round') order.reverse();
    else {
      const from = by.length ? by : l, keys = order.map(k => (k < from.length ? keyOf(from[k]) : { is: 2 } as Key)), way = ctx.set.Order === 'Largest first' ? -1 : 1, lost = keys.filter(k => k.is === 2).length;
      order.sort((a, b) => keys[a]!.is - keys[b]!.is || way * compare(keys[a]!, keys[b]!) || a - b);
      if (by.length && by.length !== n) problem = `By has ${by.length} values for ${n} things${by.length < n ? ': the others stand at the end' : ''}`;
      else if (lost) problem = by.length ? `${lost} values of By are no numbers and no words: they stand at the end` : 'only numbers and words have an order: wire one number for each thing into By';
    }
    const List = order.map(k => l[k]!);
    return { out: { List: List.every(v => typeof v === 'number') ? made(List, 'number') : List, Index: made(order, 'number'), Count: n }, ...(problem && { problem }) };
  } },
};
