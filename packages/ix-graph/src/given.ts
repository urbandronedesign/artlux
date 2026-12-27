// What the code of a scene gives (`out('Height', 3)`), held until it says otherwise or its run ends.
import { convert, fits, own } from './convert.ts';
import { DRAW, fitsPin, layerPins, THREE_CODE } from '@artlux/ix-contracts';
import type { NodeCtx, NodeOut, PinSpec, Value } from '@artlux/ix-contracts';

/** Its inputs are read by whoever hosts the 3D scene: `values` holds them beside its outputs. */
export const LAYER = 'artlux/layer@1';
const isPlainPin = (p: PinSpec): boolean => ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list'].includes(p.kind);
/** The nodes whose outputs may come from a page: own code, and things a finger can touch. */
export const GIVEN: ReadonlySet<string> = new Set([THREE_CODE, LAYER, ...Object.entries(DRAW).filter(([, d]) => d.out.some(isPlainPin)).map(([use]) => use)]);

/** So long is a list that a page gives at most, and so long a text in it. */
export const MOST_GIVEN = 1000, MOST_LETTERS = 1000;
/** Is what the page gives of the kind of this output? A `many` pin takes a list only, and each entry is looked at. ix-scene asks it at its door, and here it is asked again: one rule, or a value would pass one and be lost at the other. */
export function fitsGiven(v: unknown, pin: PinSpec): v is Value {
  const one = (x: unknown): boolean => (pin.kind === 'transform' ? fits(x, 'transform') : fitsPin(x, pin));
  // Array.from: a hole in the list is an entry too.
  return pin.many ? Array.isArray(v) && v.length <= MOST_GIVEN && Array.from(v).every(x => one(x) && (typeof x !== 'string' || x.length <= MOST_LETTERS)) : one(v);
}

/** `wrong`: said until that pin gets a good value, or its code is another one. */
export interface Held { out: Record<string, Value>; wrong: Record<string, string>; code: number; space: Value }
const MOST_WRONG = 8;

const signs = new WeakMap<object, number>();
/** The same number for the same Code and Pins, also after a restart. Settings are one object as long as nobody edits. */
function signOf(set: Record<string, Value>): number {
  let h = signs.get(set);
  if (h === undefined) { h = 0x811c9dc5; for (const s of [set.Code, '\0', set.Pins]) if (typeof s === 'string') for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); signs.set(set, h >>>= 0); }
  return h;
}
const pinsOf = new WeakMap<object, ReturnType<typeof layerPins>>();
/** The pins of a *Layer* or a *ThreeJS*, read once for each edit. */
export function ownPins(set: Record<string, Value>): ReturnType<typeof layerPins> { let p = pinsOf.get(set); if (!p) pinsOf.set(set, p = layerPins(set.Pins)); return p; }

/** The outputs `pins` as the page has given them. `broken`: the pins cannot be read just now, so nothing is forgotten: the author is typing. */
export function held(ctx: NodeCtx, pins: PinSpec[], m: Held | undefined, broken = false): Pick<NodeOut<Held>, 'out' | 'memory' | 'problem'> {
  const code = signOf(ctx.set), space = ctx.set.Space ?? null, was = m && m.space === space ? m : undefined;
  let now = was ? was.code !== code ? { ...was, wrong: {}, code } : was : m && { out: {}, wrong: {}, code, space };
  if (ctx.gave) {
    const out = new Map(Object.entries(now?.out ?? {})), wrong = new Map(Object.entries(now?.wrong ?? {}));
    for (const [name, v] of Object.entries(ctx.gave)) {
      const pin = pins.find(p => p.name === name), good = pin && fitsGiven(v, pin) ? convert(v, pin) : undefined;
      if (good !== undefined && typeof good !== 'symbol') { out.set(name, good); wrong.delete(name); }
      else if (!broken && wrong.size < MOST_WRONG) wrong.set(name, pin ? `the code gave "${name}" something that is not a ${pin.many ? 'list of ' : ''}${pin.kind}, or is too long` : `the code gives "${name}", which is not an output of this node`);
    }
    now = { out: Object.fromEntries(out), wrong: Object.fromEntries(wrong), code, space };
  }
  // An edit may have taken a pin away, or given it other limits: what it holds follows, for good.
  if (now && !broken) {
    const out: Record<string, Value> = {}; let other = false;
    for (const [k, v] of Object.entries(now.out)) { const p = pins.find(p => p.name === k), c = p && fitsGiven(v, p) ? convert(v, p) : undefined; if (c === undefined || typeof c === 'symbol') { other = true; continue; } if (c !== v) other = true; Object.defineProperty(out, k, { value: c, enumerable: true, configurable: true, writable: true }); }
    if (other) now = { ...now, out };
  }
  const problem = now && Object.values(now.wrong).join('; ');
  return { out: Object.fromEntries(pins.map(p => [p.name, own(now?.out, p.name) ?? p.value ?? null])), ...(now && { memory: now }), ...(problem && { problem }) };
}
