// From a name to what belongs to it: its place, its text, its colour. Two lists side by side are the whole dictionary.
// The names are compared only when they change: places that move in every image cost one step in a list each.
import { kindOf, MAX_COPIES } from '@artlux/ix-contracts';
import type { NodeDef, Value } from '@artlux/ix-contracts';
import { BAD, convert, made } from './convert.ts';
import { most } from './lists.ts';
import { key, some, words } from './relations.ts';

/** What a name gets that is not there. A Transform of size 0: what stands on it is not seen, and is not a giant in the middle. */
const NONE = { number: 0, text: '', switch: false, colour: { r: 0, g: 0, b: 0 }, point: { x: 0, y: 0 }, transform: { kind: 'transform' as const, m: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] } };
type Names = { at: Map<string, number>; count: number };
interface Asked { names: string[]; index: number[]; wrong: string }
/** By the list itself, which stays the same object as long as nobody makes it anew; a text by its letters. */
const lists = new WeakMap<object, Names>(), texts = new Map<string, Names>(), asked = new WeakMap<Names, { of: Value; got: Asked }>();
/** Names as they are written: a list, or one on each line. */
export const lines = (v: Value | undefined): string[] => (typeof v === 'string' ? (v.trim() ? v.split(/\r?\n/) : []) : words(v));
function namesOf(v: Value | undefined): Names {
  const own = typeof v === 'object' && v !== null, had = own ? lists.get(v) : texts.get(String(v)); if (had) return had;
  const l = lines(v), at = new Map<string, number>(); l.forEach((s, k) => { const n = key(s); if (n && !at.has(n)) at.set(n, k); });
  const r = { at, count: l.length };
  if (own) lists.set(v, r); else { if (texts.size >= 32) texts.delete(texts.keys().next().value!); texts.set(String(v), r); }
  return r;
}
function ask(names: Names, look: Value | undefined): Asked {
  const h = asked.get(names); if (h && Object.is(h.of, look)) return h.got;
  const l = Array.isArray(look) ? words(look) : lines(look), index = made(l.slice(0, MAX_COPIES).map(s => names.at.get(key(s)) ?? -1), 'number');
  const gone = [...new Set(l.filter((s, k) => index[k] === -1 && key(s)))], got = { names: l, index, wrong: gone.length ? `not in Keys: ${some(gone.map(s => `"${s.trim()}"`))}` : '' };
  asked.set(names, { of: look ?? null, got }); return got;
}

export const LOOK_UP_CODE: Record<string, Pick<NodeDef, 'update'>> = {
  'artlux/look-up@1': { update: (ctx, i) => {
    // Points of a Flock or a ParticleSystem are places too, and only the page knows them: they go through as they are.
    const names = namesOf(i.Keys), a = ask(names, i['Look For']), l = i.Values as Value[], kind = kindOf(ctx.set, 'transform') as keyof typeof NONE, none = NONE[kind] as Value, wrong = a.wrong && l.length ? [a.wrong] : [];   // Without Values the question is "is it there?", and no is an answer.
    let bad = false; const short: string[] = [];
    const Value = a.index.map((k, n) => {
      if (k < 0) return none;
      if (k >= l.length) { short.push(a.names[n]!.trim()); return none; }
      // A Cons makes a list of one out of Points: they are still one thing.
      const it = l[k]!, v = convert(Array.isArray(it) && it.length === 1 ? it[0]! : it, { name: 'Value', kind, value: none, ...(kind === 'transform' && { also: ['points' as const] }) }); if (v === BAD || Array.isArray(v)) { bad = true; return none; } return v;
    });
    // Without any Values it only counts places in Keys.
    const Found = short.length && l.length ? made(a.index.map(k => +(k >= 0 && k < l.length)), 'number') : found(a.index);
    if (l.length && l.length !== names.count) wrong.push(`Keys has ${names.count} names, Values has ${l.length} things${short.length ? `: nothing for ${some(short)}` : ''}`);
    if (bad) wrong.push('Values holds something else: choose what it is in Kind');
    const one = !Array.isArray(i['Look For']) && a.index.length < 2;
    return { out: one ? { Value: Value[0] ?? none, Index: a.index[0] ?? -1, Found: Found[0] ?? 0 } : { Value, Index: a.index, Found }, ...most(a.names.length), ...(wrong.length && { problem: wrong.join('; ') }) };
  } },
};
const yes = new WeakMap<number[], number[]>();
/** The same list as long as the places are the same, so that what hangs on it rests. */
function found(index: number[]): number[] { let f = yes.get(index); if (!f) yes.set(index, f = made(index.map(k => +(k >= 0)), 'number')); return f; }
