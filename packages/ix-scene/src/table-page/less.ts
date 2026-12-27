// What a node says again in each image is often a long list that did not change, beside a time that did. To copy that list to the page costs more than to draw it.
import type { Drawn, Transform, Value } from '@artlux/ix-contracts';

/** `part`: only the inputs that are new; the others are as the page heard them last. */
export type Told = Drawn & { part?: true };
/** Many transforms as one row of numbers, which a port copies about twenty times faster. */
interface Row { kind: 'row'; m: Float64Array }
const MANY = 32;

function packed(v: Value): Value {
  if (!Array.isArray(v) || v.length < MANY) return v;
  const m = new Float64Array(v.length * 16);
  for (let i = 0; i < v.length; i++) {
    const t = v[i] as Transform | null; if (typeof t !== 'object' || t === null || t.kind !== 'transform' || t.m.length !== 16) return v;
    for (let k = 0; k < 16; k++) m[i * 16 + k] = t.m[k]!;
  }
  return { kind: 'row', m } satisfies Row as unknown as Value;
}
function whole(v: Value): Value {
  const r = v as unknown as Row | null; if (typeof r !== 'object' || r === null || r.kind !== 'row') return v;
  const out: Transform[] = new Array(r.m.length / 16);
  for (let i = 0; i < out.length; i++) { const m: number[] = new Array(16); for (let k = 0; k < 16; k++) m[k] = r.m[i * 16 + k]!; out[i] = { kind: 'transform', m }; }
  return out;
}
const each = (i: Record<string, Value>, f: (v: Value) => Value): Record<string, Value> => { const out: Record<string, Value> = {}; for (const k in i) out[k] = f(i[k]!); return out; };
const keyOf = (d: Drawn): string => `${d.run}/${d.node}`;

/** The side of the app: what the page has heard. */
export function createLess() {
  const heard = new Map<string, Drawn>();
  return {
    forget(): void { heard.clear(); },
    /** Must be called for all that is sent, once and in order. */
    say(changed: Drawn[], gone: readonly string[]): Told[] {
      for (const k of gone) heard.delete(k);
      return changed.map(d => {
        const key = keyOf(d), was = heard.get(key); heard.set(key, d); const names = Object.keys(d.in);
        if (!was || was.use !== d.use || Object.keys(was.in).length !== names.length || names.some(k => !(k in was.in))) return { ...d, in: each(d.in, packed) };
        const news: Record<string, Value> = {}; for (const k of names) if (d.in[k] !== was.in[k]) news[k] = packed(d.in[k]!);
        return { ...d, in: news, part: true };
      });
    },
  };
}
/** The side of the page: a list that did not change stays the very same one, so what is made of it need not be made again. */
export function createWhole() {
  const has = new Map<string, Drawn>();
  return (told: readonly Told[], gone: readonly string[]): Drawn[] => {
    for (const k of gone) has.delete(k);
    return told.map(({ part, ...d }) => { const key = keyOf(d), news = each(d.in, whole), full: Drawn = { ...d, in: part ? { ...has.get(key)?.in, ...news } : news }; has.set(key, full); return full; });
  };
}
