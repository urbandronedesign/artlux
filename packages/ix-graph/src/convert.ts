// What a wire may turn into what (build.md §5). Used for wires, constants, settings, and to check what a node gives.
import type { Colour, PinKind, PinSpec, Point, Value } from '@artlux/ix-contracts';

/** Not null: null is a value, "nothing arrives". */
export const BAD = Symbol('bad');
const PICTURES = new Set(['film', 'image', 'fill', 'mix', 'placed', 'scene', 'page']);
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isColour = (v: unknown): v is Colour => obj(v) && typeof v.r === 'number' && typeof v.g === 'number' && typeof v.b === 'number';
const isPoint = (v: unknown): v is Point => obj(v) && typeof v.x === 'number' && typeof v.y === 'number';
const isTransform = (v: unknown): boolean => obj(v) && v.kind === 'transform' && Array.isArray(v.m) && v.m.length === 16 && v.m.every(x => typeof x === 'number');
/** Names are free text: a pin called `constructor` must not find the one every object has. */
export const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => o !== undefined && Object.hasOwn(o, k) ? o[k] : undefined;

const known = new WeakSet<object>();
/**
 * True for plain JSON without NaN or infinity: anything else would be another value after a save, and the restored visit would have another future.
 * What passes is frozen, all the way down: one value goes to many nodes, and lives in the visit and in the document. Once per object,
 * so a picture that stands many times in a mix is looked at once.
 */
export function plain(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v !== 'object') return typeof v === 'string' || typeof v === 'boolean';
  if (v === null || known.has(v)) return true;
  if (!Array.isArray(v)) { const p: unknown = Object.getPrototypeOf(v); if (p !== null && Object.getPrototypeOf(p) !== null) return false; }   // a Map, a class
  for (const k in v) if (!plain((v as Record<string, unknown>)[k])) return false;
  known.add(Object.freeze(v));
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
    default: return false;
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

/** What the input `pin` receives from `v`: converted, within its limits, its default when nothing arrives. */
export function convert(v: Value, pin: PinSpec): Value | typeof BAD {
  if (v === null || v === undefined) return pin.value ?? null;
  if (!plain(v)) return BAD;
  if (pin.many && Array.isArray(v)) { const one = { ...pin, many: undefined }, l = v.map(x => convert(x, one)); return l.includes(BAD) ? BAD : l as Value[]; }
  const c = to(typeof v === 'number' ? v + 0 : v, pin.kind);   // `+ 0` turns -0 into 0: JSON cannot write -0
  return typeof c === 'number' ? Math.min(pin.max ?? Infinity, Math.max(pin.min ?? -Infinity, c)) : c;
}
