// The setting Pins as a thing one can change. What is allowed is said by `layerPins` alone, in its words.
import { layerPins } from '@artlux/ix-contracts';
import type { Value, ValueKind } from '@artlux/ix-contracts';
import type { Side } from './read.ts';

export interface Pin { name: string; kind: ValueKind; value?: Value; min?: number; max?: number; unit?: string; choices?: string[]; /** Of a shader: it takes a list. */ many?: true }
export interface PinSet { inputs: Pin[]; outputs: Pin[]; events: string[] }
export type Changed = { ok: true; pins: PinSet } | { ok: false; wrong: string };
export const KINDS: Record<'input' | 'output', ValueKind[]> = { input: ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list', 'picture'], output: ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list'] };
export const LIST = { input: 'inputs', output: 'outputs', event: 'events' } as const;

const START: Record<string, () => Value> = { number: () => 0, switch: () => false, text: () => '', colour: () => ({ r: 1, g: 1, b: 1 }), point: () => ({ x: 0, y: 0 }), list: () => [], picture: () => null };
const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const say = (wrong: string) => wrong.replace(/^Pins cannot be used: /, '');

/** What stands there, also when a part of it is wrong: then it can be put right here. `broken`: nothing can be read. */
export function readPins(text: string): { pins: PinSet; wrong: string | null; broken: boolean } {
  const { wrong } = layerPins(text), none: PinSet = { inputs: [], outputs: [], events: [] };
  if (!text.trim()) return { pins: none, wrong: null, broken: false };
  try {
    const j: unknown = JSON.parse(text);
    if (!rec(j)) throw 0;
    const list = (v: unknown) => (Array.isArray(v) ? v : []).filter(rec).map(p => ({ ...p, name: String(p.name ?? ''), kind: String(p.kind ?? 'number') }) as Pin);
    return { pins: { inputs: list(j.inputs), outputs: list(j.outputs), events: (Array.isArray(j.events) ? j.events : []).map(String) }, wrong: wrong && say(wrong), broken: false };
  } catch { return { pins: none, wrong: wrong && say(wrong), broken: true }; }
}
export const writePins = (p: PinSet): string => JSON.stringify(p);
/** Who says what is allowed: a shader has other rules. */
export type Look = (pins: PinSet) => Changed;
export const asLayer: Look = pins => { const { wrong } = layerPins(writePins(pins)); return wrong ? { ok: false, wrong: say(wrong) } : { ok: true, pins }; };

export const namesOf = (p: PinSet): Record<Side, string[]> => ({ input: p.inputs.map(x => x.name), output: p.outputs.map(x => x.name), event: p.events });
/** A name that is free: *Input 1*. */
export function freeName(p: PinSet, side: Side): string {
  const n = namesOf(p), taken = new Set(side === 'input' ? n.input : [...n.output, ...n.event]), word = { input: 'Input', output: 'Output', event: 'Event' }[side];
  for (let i = 1; ; i++) if (!taken.has(`${word}${i}`)) return `${word}${i}`;
}
export function addPin(p: PinSet, side: Side, pin: Partial<Pin> & { name: string }, before?: number, looked: Look = asLayer): Changed {
  if (side === 'event') return looked({ ...p, events: p.events.toSpliced(before ?? p.events.length, 0, pin.name) });
  const kind = pin.kind ?? 'number', made: Pin = { ...ofKind({ name: pin.name, kind: 'number' }, kind), ...pin, kind };
  if (kind === 'choice') { made.choices = pin.choices?.length ? pin.choices : ['One', 'Two']; made.value = made.choices[0]!; }
  const l = LIST[side] as 'inputs' | 'outputs';
  return looked({ ...p, [l]: p[l].toSpliced(before ?? p[l].length, 0, made) });
}
/** What belonged to the old kind goes: a colour has no smallest value. */
export function ofKind(pin: Pin, kind: ValueKind): Pin {
  if (kind === 'choice') return { name: pin.name, kind, value: 'One', choices: ['One', 'Two'] };
  return { name: pin.name, kind, ...(kind !== 'picture' && { value: START[kind]!() }) };
}
export function removePin(p: PinSet, side: Side, i: number, looked: Look = asLayer): Changed { const l = LIST[side]; return looked({ ...p, [l]: (p[l] as unknown[]).toSpliced(i, 1) }); }
export function movePin(p: PinSet, side: Side, from: number, to: number, looked: Look = asLayer): Changed { const l = LIST[side], list = [...p[l]] as unknown[], [x] = list.splice(from, 1); list.splice(to > from ? to - 1 : to, 0, x); return looked({ ...p, [l]: list }); }
export function renamePin(p: PinSet, side: Side, i: number, name: string, looked: Look = asLayer): Changed {
  const l = LIST[side], to = name.trim();
  return looked({ ...p, [l]: side === 'event' ? p.events.with(i, to) : (p[l] as Pin[]).map((x, j) => (j === i ? { ...x, name: to } : x)) });
}
/** `undefined` takes a limit away. A start value outside of new limits, or no longer among the choices, goes to the nearest one that is allowed. */
export function changePin(p: PinSet, side: 'input' | 'output', i: number, change: { [K in keyof Pin]?: Pin[K] | undefined }, looked: Look = asLayer): Changed {
  const l = LIST[side] as 'inputs' | 'outputs', was = p[l][i]!;
  // A list of another kind is still a list.
  let pin = { ...(change.kind && change.kind !== was.kind ? { ...ofKind(was, change.kind), ...(was.many && { many: true as const, value: [] }) } : was), ...change } as Pin;
  for (const k of ['min', 'max', 'unit'] as const) if (pin[k] === undefined || pin[k] === '') delete pin[k];
  if (pin.kind === 'number' && typeof pin.value === 'number') pin.value = Math.min(pin.max ?? Infinity, Math.max(pin.min ?? -Infinity, pin.value));
  if (pin.kind === 'choice' && pin.choices?.length && !pin.choices.includes(pin.value as string)) pin = { ...pin, value: pin.choices[0]! };
  return looked({ ...p, [l]: p[l].with(i, pin) });
}

/** A list as one writes it: `1, 2, 3` or `red, blue`. */
export const listText = (v: unknown): string => (Array.isArray(v) ? (v.every(x => typeof x === 'number' || (typeof x === 'string' && !/[,[\]{}"]/.test(x) && x.trim() === x && x !== '' && Number.isNaN(Number(x)))) ? v.join(', ') : JSON.stringify(v)) : '');
export function readList(text: string): Value[] | null {
  const t = text.trim();
  if (!t) return [];
  if (/^\[/.test(t)) { try { const v: unknown = JSON.parse(t); return Array.isArray(v) ? v as Value[] : null; } catch { return null; } }
  return t.split(',').map(x => x.trim()).filter(Boolean).map(x => (Number.isNaN(Number(x)) ? x : Number(x)));
}
/** A value beside its pin, in few signs. */
export function valueText(v: unknown): string {
  if (typeof v === 'number') return String(Math.abs(v) >= 1000 ? Math.round(v) : +v.toFixed(Math.abs(v) >= 100 ? 1 : 2));
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return `${v.length}×`;
  if (rec(v)) return 'kind' in v ? 'picture' : 'r' in v ? hex(v as unknown as { r: number; g: number; b: number }) : 'x' in v ? `${valueText(v.x)}, ${valueText(v.y)}` : '';
  return '';
}
export const hex = (c: { r: number; g: number; b: number }): string => `#${[c.r, c.g, c.b].map(x => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
export const unhex = (h: string) => { const n = parseInt(h.slice(1), 16); return { r: +((n >> 16) / 255).toFixed(3), g: +(((n >> 8) & 255) / 255).toFixed(3), b: +((n & 255) / 255).toFixed(3) }; };
