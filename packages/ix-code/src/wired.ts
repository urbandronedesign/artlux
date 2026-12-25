// What a pasted answer would do to the wires of the node. A name that is gone takes its wires with it, so it is asked before, not seen after. Pure.
import { libraryPins, THREE_CODE } from '@artlux/ix-contracts';
import type { Space } from '@artlux/ix-contracts';
import { valueText } from './pins.ts';
import type { PinSet } from './pins.ts';
import type { Side } from './read.ts';

export interface Renamed { side: Side; from: string; to: string }
/** `to`: the only new one of its kind, where only this one of its kind is gone: very likely another name for it. */
export interface Gone { side: Side; name: string; to?: string; /** It belongs to the Space, not to the pins of the author. */ of?: Space; /** What was typed into an input that has no wire. */ value?: string }
export type Wired = (side: Side, name: string) => boolean;
export type Typed = (input: string) => unknown;
export type Way = 'move' | 'keep' | 'drop';

const all = (p: PinSet) => [...p.inputs.map(x => ({ side: 'input' as Side, name: x.name, kind: x.kind as string })), ...p.outputs.map(x => ({ side: 'output' as Side, name: x.name, kind: x.kind as string })), ...p.events.map(name => ({ side: 'event' as Side, name, kind: 'event' }))];
export function goneOf(was: PinSet, next: PinSet, wired: Wired | undefined, typed?: Typed): Gone[] {
  // An output that becomes an event is still at the same place of the node, with its wires.
  const a = all(was), b = all(next), end = (x: { side: Side; name: string }) => `${x.side === 'input' ? 'in' : 'out'} ${x.name}`, not = (l: typeof a, m: typeof a) => { const has = new Set(m.map(end)); return l.filter(x => !has.has(end(x))); }, lost = not(a, b), fresh = not(b, a);
  return lost.flatMap(x => {
    const v = x.side === 'input' && !wired?.(x.side, x.name) ? typed?.(x.name) : undefined;
    if (v === undefined && !wired?.(x.side, x.name)) return [];
    const like = (l: typeof a) => l.filter(y => y.side === x.side && y.kind === x.kind), to = like(fresh); return [{ side: x.side, name: x.name, ...(like(lost).length === 1 && to.length === 1 && { to: to[0]!.name }), ...(v !== undefined && { value: valueText(v) }) }];
  });
}
/** *Picture* is there in 3D and 2D, *Entity* for the table: another Space takes it away. */
export function goneWith(was: Space, next: Space, wired: Wired | undefined): Gone[] {
  const outs = (Space: Space) => libraryPins(THREE_CODE, { Space, Pins: '' })?.out.map(p => p.name) ?? [], stay = outs(next);
  return wired ? outs(was).filter(n => !stay.includes(n) && wired('output', n)).map(name => ({ side: 'output', name, of: next })) : [];
}
/** The new pins, and these old ones behind them. */
export function withOld(next: PinSet, was: PinSet, gone: readonly Gone[]): PinSet {
  const has = (side: Side, name: string) => gone.some(g => g.side === side && g.name === name);
  return { inputs: [...next.inputs, ...was.inputs.filter(x => has('input', x.name))], outputs: [...next.outputs, ...was.outputs.filter(x => has('output', x.name))], events: [...next.events, ...was.events.filter(x => has('event', x))] };
}
/** What the question has named. */
export const endOf = (g: { side: Side; name: string }): string => `${g.side} ${g.name}`;
export const movesOf = (gone: readonly Gone[]): Renamed[] => gone.flatMap(g => (g.to === undefined ? [] : [{ side: g.side, from: g.name, to: g.to }]));
/** *Size and Tint are wired and would go. Height 3 is lost. Is Size now Scale?* */
export function goneText(gone: readonly Gone[]): string {
  const l = gone.filter(g => g.value === undefined).map(g => g.name), one = l.length === 1, wires = l.length ? [`${one ? l[0] : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`} ${one ? 'is' : 'are'} wired and would go.`] : [];
  return [...wires, ...gone.filter(g => g.value !== undefined).map(g => `${g.name} ${g.value} is lost.`), ...gone.filter(g => g.to !== undefined).map(g => (gone.length === 1 ? `Is it ${g.to} now?` : `Is ${g.name} now ${g.to}?`)), ...gone.filter(g => g.of).map(g => `This code is for the Space ${g.of}, which has no ${g.name}: only Keep saves that wire.`)].join(' ');
}
