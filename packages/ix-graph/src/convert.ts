// What a wire may turn into what (build.md §5). Used for wires, constants, settings, and to check what a node gives.
import { isRef, MAX_COPIES, REF_KINDS } from '@artlux/ix-contracts';
import type { Colour, PinKind, PinSpec, Point, RefKind, Value } from '@artlux/ix-contracts';
import { aside } from './aside.ts';

/** Not null: null is a value, "nothing arrives". */
export const BAD = Symbol('bad');
/** Stands for an item that is missing in a list, so that the others keep their places. */
const ONES = Object.freeze({ kind: 'transform' as const, m: Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) as unknown as number[] });
export const EMPTY: Partial<Record<string, Value>> = { number: 0, switch: false, text: '', choice: '', colour: Object.freeze({ r: 0, g: 0, b: 0 }), point: Object.freeze({ x: 0, y: 0 }), transform: ONES };
const PICTURES = new Set(['film', 'image', 'fill', 'mix', 'placed', 'scene', 'page', 'live', 'stack']);
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isColour = (v: unknown): v is Colour => obj(v) && typeof v.r === 'number' && typeof v.g === 'number' && typeof v.b === 'number';
const isPoint = (v: unknown): v is Point => obj(v) && typeof v.x === 'number' && typeof v.y === 'number';
const isTransform = (v: unknown): boolean => obj(v) && v.kind === 'transform' && Array.isArray(v.m) && v.m.length === 16 && v.m.every(x => typeof x === 'number');
/** Names are free text: a pin called `constructor` must not find the one every object has. */
export const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => o !== undefined && Object.hasOwn(o, k) ? o[k] : undefined;

/** What we know of a value: that it passed `plain`, the kind of all its items, and what was made of it. */
interface Mark { ok?: true; of?: PinKind; cut?: Value[]; by?: Map<PinSpec, Value[] | typeof BAD> }
const PLAIN: Mark = Object.freeze({ ok: true });
// Written before the freeze. Hundreds of them come in each image: in a WeakSet they stopped the picture for up to 150 ms, each time it was built anew.
const known = aside<object, Mark>();
/** Its own mark: most share one. */
const markOf = (l: object): Mark => { let m = known.get(l); if (!m || m === PLAIN) known.set(l, m = { ...m }); return m; };
/**
 * True for plain JSON without NaN or infinity: anything else would be another value after a save, and the restored visit would have another future.
 * What passes is frozen, all the way down: one value goes to many nodes, and lives in the visit and in the document. Once per object,
 * so a picture that stands many times in a mix is looked at once.
 */
export function plain(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v !== 'object') return typeof v === 'string' || typeof v === 'boolean';
  if (v === null || known.get(v)?.ok) return true;
  if (!Array.isArray(v)) { const p: unknown = Object.getPrototypeOf(v); if (p !== null && Object.getPrototypeOf(p) !== null) return false; }   // a Map, a class
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (!plain(v[i])) return false; }
  else for (const k in v) if (!plain((v as Record<string, unknown>)[k])) return false;
  known.set(v, PLAIN); Object.freeze(v);
  return true;
}

/** Already of this kind, without conversion. */
export function fits(v: unknown, kind: PinKind): boolean {
  switch (kind) {
    case 'number': return typeof v === 'number';
    case 'switch': return typeof v === 'boolean';
    case 'text': case 'choice': case 'content': return typeof v === 'string';
    case 'colour': return isColour(v);
    case 'point': return isPoint(v);
    case 'list': return Array.isArray(v);
    case 'transform': return isTransform(v);
    case 'picture': return obj(v) && PICTURES.has(v.kind as string);
    default: return REF_KINDS.includes(kind as RefKind) && isRef(v) && v.of === kind;
  }
}

function to(v: Value, kind: PinKind): Value | typeof BAD {
  if (fits(v, kind)) return v;
  if (kind === 'number' && typeof v === 'boolean') return v ? 1 : 0;
  if (kind === 'switch' && typeof v === 'number') return v >= 0.5;
  if (kind === 'colour' && typeof v === 'number') { const g = Math.min(1, Math.max(0, v)); return { r: g, g, b: g }; }
  if (kind === 'list') return [v];
  return BAD;
}

/** Is every item of this list known to be of that kind? */
export const allOf = (l: object, kind: PinKind): boolean => known.get(l)?.of === kind;
/** For a long list that our own code has just made of one kind, all of it finite: nobody looks at 10,000 items again on each wire. Its items are not frozen one by one. */
export function made<T extends Value[]>(l: T, kind: PinKind): T { const m = markOf(l); m.ok = true; m.of = kind; return Object.freeze(l) as T; }

/** May a list arrive here as a list? */
export const takesList = (pin: PinSpec): boolean => pin.kind === 'list' || pin.many === true || pin.also?.includes('list') === true;
/** The first MAX_COPIES of a list: the same object for the same list. */
export function cut(l: Value[]): Value[] { return markOf(l).cut ??= l.slice(0, MAX_COPIES); }
/** Each item as the pin wants it, with its limits. Once for a list and a pin; and the list itself when nothing had to change, so a long one is shared by all who read it. */
function slices(l: Value[], pin: PinSpec): Value[] | typeof BAD {
  if (allOf(l, pin.kind) && pin.min === undefined && pin.max === undefined) return l;
  const by = markOf(l).by ??= new Map();
  const known = by.get(pin);
  if (known !== undefined) return known;
  // The start value of a pin that takes many is a list: it is no item.
  const one: PinSpec = { ...pin, many: undefined, also: pin.also?.filter(k => k !== 'list'), ...(Array.isArray(pin.value) && { value: EMPTY[pin.kind] }) };
  let out: Value[] | typeof BAD = l;
  for (let i = 0; i < l.length; i++) {
    const c = convert(l[i]!, one);
    if (c === BAD) { out = BAD; break; }
    if (!Object.is(c, l[i])) { if (out === l) out = l.slice(); (out as Value[])[i] = c; }
  }
  by.set(pin, out);
  return out;
}

/** What the input `pin` receives from `v`: converted, within its limits, its default when nothing arrives. */
export function convert(v: Value, pin: PinSpec): Value | typeof BAD {
  if (v === null || v === undefined) return pin.value ?? null;
  if (!plain(v)) return BAD;
  if (typeof v === 'number') v += 0;   // turns -0 into 0: JSON cannot write -0
  if (Array.isArray(v) && (pin.many || pin.kind !== 'list' && pin.also?.includes('list'))) return slices(v, pin);
  // As it is: whoever reads the pin looks which kind came. Asked first, or a list would swallow everything.
  if (pin.also && !fits(v, pin.kind) && pin.also.some(k => fits(v, k))) return v;
  const c = to(v, pin.kind);
  return typeof c === 'number' ? Math.min(pin.max ?? Infinity, Math.max(pin.min ?? -Infinity, c)) : c;
}
