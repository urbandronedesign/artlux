// Pins that belong together under one name, as "Camera 10": one line on the node, one thick wire on the canvas. Only for the eye. What runs knows single pins and single wires,
// so a group changes no value, no order and no moment. The canvas and the assistants join two groups with the same function.
import type { Pin } from './document.ts';
import type { PinSpec } from './nodes.ts';
import type { Id, PinKind } from './values.ts';

export interface PinGroup<P = PinSpec> { name: string; pins: P[] }
/** On a frame a pin with a mark (cut up, carried) stays visible as what it is, so it is in no group. */
export const groupOf = (p: Pick<Pin, 'group' | 'edge'>): string | undefined => (p.edge ? undefined : p.group);
/** The groups of one side, in the order of their first pins; the pins of each in their own order. */
export function groupsOf<P extends { group?: string }>(pins: readonly P[]): PinGroup<P>[] {
  const all = new Map<string, P[]>();
  for (const p of pins) if (p.group !== undefined) { const l = all.get(p.group); if (l) l.push(p); else all.set(p.group, [p]); }
  return [...all].map(([name, pins]) => ({ name, pins }));
}
export const pinsInGroup = <P extends { group?: string }>(pins: readonly P[], name: string): P[] => pins.filter(p => p.group === name);

export interface Joined { /** Output and input, by name: one wire each. */ pairs: [out: string, into: string][]; /** Outputs that found no input. */ outs: string[]; /** Inputs that found no output. */ ins: string[] }
/**
 * Joins pins by NAME, and only where the kind fits: never by order, which would be a guess. The same name first, then without capitals and without the name of the group before it
 * ("Camera X" and "X"). Of two that fit, the one in a group of the same name. Each pin is used once. `takes`: of ix-project.
 */
export function joinPins(outs: readonly PinSpec[], ins: readonly PinSpec[], takes: (into: PinSpec, from: PinKind) => boolean): Joined {
  const plain = (p: PinSpec) => { const n = p.name.toLowerCase().trim(), g = p.group === undefined ? '' : `${p.group.toLowerCase()} `; return g && n.startsWith(g) && n.length > g.length ? n.slice(g.length) : n; };
  const into = new Map<PinSpec, PinSpec>(), used = new Set<PinSpec>();
  for (const same of [(a: PinSpec, b: PinSpec) => a.name === b.name, (a: PinSpec, b: PinSpec) => plain(a) === plain(b)]) for (const o of outs) {
    if (into.has(o)) continue;
    const fit = ins.filter(i => !used.has(i) && same(o, i) && takes(i, o.kind)), i = fit.find(x => x.group !== undefined && x.group === o.group) ?? fit[0];
    if (i) { into.set(o, i); used.add(i); }
  }
  return { pairs: outs.flatMap((o): [string, string][] => (into.has(o) ? [[o.name, into.get(o)!.name]] : [])), outs: outs.filter(o => !into.has(o)).map(o => o.name), ins: ins.filter(i => !used.has(i)).map(i => i.name) };
}

/** So many wires from one node are one thing for the eye. From a group that is there already, two. */
export const GROUP_FROM = 3;
/** The pins of a new patch, with groups where many come from one node or from one group: they get its name. `from`: where the wire of a pin comes from; null: nothing to say. The order stays. */
export function groupPins(pins: readonly Pin[], from: (pin: Pin) => { node: Id; name: string; group?: string | undefined } | null): Pin[] {
  const of = new Map(pins.flatMap(p => { const f = p.edge || p.group !== undefined ? null : from(p); return f && (f.group ?? f.name) ? [[p, { key: JSON.stringify([f.node, f.group ?? null]), name: (f.group ?? f.name).slice(0, MAX_GROUP_NAME), least: f.group === undefined ? GROUP_FROM : 2 }] as const] : []; }));
  const count = new Map<string, number>(), names = new Map<string, string>(), taken = new Set(pins.flatMap(p => p.group ?? []));
  for (const x of of.values()) count.set(x.key, (count.get(x.key) ?? 0) + 1);
  return pins.map(p => {
    const x = of.get(p);
    if (!x || count.get(x.key)! < x.least) return p;
    let name = names.get(x.key);
    if (name === undefined) { name = x.name; for (let n = 2; taken.has(name); n++) name = `${x.name} ${n}`; taken.add(name); names.set(x.key, name); }
    return { ...p, group: name };
  });
}
/** Longer ones are cut on the node. */
export const MAX_GROUP_NAME = 60;
