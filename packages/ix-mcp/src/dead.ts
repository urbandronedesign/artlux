// A wire to a pin that is not there does nothing, and nobody sees it: a piece ran for weeks with a boat that never went out, for "Below" is no output of Threshold.
// So an assistant cannot leave one behind, and one that is there already is said at every look, with the wire that was meant.
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, PinSpec, Project, Wire } from '@artlux/ix-contracts';
import { graphAt, graphs, nodeName, pinsOfNode, takes } from '@artlux/ix-project';
import { id, json, nearest, only, pin, quote, some } from './text.ts';

export interface Dead { path: string; wire: Wire; /** Which end has no pin. */ side: 'out' | 'in' }
const kept = new WeakMap<Project, Dead[]>(), key = (d: Dead) => JSON.stringify([d.path, d.wire.from, d.wire.to]);
/** A node that nothing can describe has an error of its own, and its wires are not judged; so is a wire to a node that is gone. */
export function deadWires(p: Project): Dead[] {
  const had = kept.get(p); if (had) return had;
  const out: Dead[] = [];
  for (const { path, graph } of graphs(p)) {
    const known = new Map<string, ReturnType<typeof pinsOfNode>>(), pins = (k: string) => { if (!known.has(k)) known.set(k, Object.hasOwn(graph.nodes, k) ? pinsOfNode(p, path, k, libraryPins) : null); return known.get(k); };
    for (const wire of graph.wires) { const a = pins(wire.from[0]), b = pins(wire.to[0]); if (a && !a.out.some(x => x.name === wire.from[1])) out.push({ path, wire, side: 'out' }); else if (b && !b.in.some(x => x.name === wire.to[1])) out.push({ path, wire, side: 'in' }); }
  }
  kept.set(p, out); return out;
}
export const newlyDead = (was: Project, is: Project): Dead[] => { const had = new Set(deadWires(was).map(key)); return deadWires(is).filter(d => !had.has(key(d))); };

/** Words for the other half of a switch. */
const OTHER = /^(is )?(not|no|un|in|below|under|less|off|out|outside|away|hidden|closed|empty|released|inactive|asleep|false|else|otherwise|smaller|lower|absent|nobody|opposite|inverse|inverted)(?![a-z])/i;
const spec = (p: Project, path: string, [n, name]: readonly [string, string], side: 'in' | 'out') => pinsOfNode(p, path, n, libraryPins)?.[side].find(x => x.name === name);
const wire = (path: string, from: string, to: string) => json({ do: 'connect', ...(path !== 'root' && { graph: path }), from, to });
/** The nearest right wires, ready to send. `at`: the piece in which both nodes stand. */
export function nearestRight(p: Project, d: Pick<Dead, 'path' | 'side'> & { wire: { from: readonly [string, string]; to: readonly [string, string] } }): string {
  const { path, side } = d, { from, to } = d.wire, end = side === 'out' ? from : to, have = pinsOfNode(p, path, end[0], libraryPins)?.[side] ?? [], far = spec(p, path, side === 'out' ? to : from, side === 'out' ? 'in' : 'out');
  const fit = have.filter(x => !far || (side === 'out' ? takes(far, x.kind) : takes(x, far.kind))), full = (x: PinSpec) => wire(path, (side === 'out' ? [end[0], x.name] : from).join('.'), (side === 'in' ? [end[0], x.name] : to).join('.'));
  const near = nearest(end[1], fit.map(x => ({ id: x.name }))), best = fit.find(x => x.name === near?.id) ?? (fit.length === 1 ? fit[0] : undefined), on = side === 'out' && far && ['switch', 'number'].includes(far.kind) ? fit.find(x => x.kind === 'switch') : undefined;
  // "Below" of a node that has only Above: what is meant is the opposite, and a near name would be the wrong half.
  if (on && OTHER.test(end[1])) { const no = `${end[0]}_not`; return `${pin(on.name)} is there, and its opposite is a NOT behind it: ${json({ do: 'addNode', ...(path !== 'root' && { graph: path }), id: no, use: 'artlux/not@1' })}, ${wire(path, `${end[0]}.${on.name}`, `${no}.Input`)}, ${wire(path, `${no}.Output`, to.join('.'))}`; }
  return `${best ? `The nearest: ${full(best)}. ` : ''}${side === 'out' ? 'Outputs' : 'Inputs'} there${fit.length ? ' that fit' : ''}: ${some((fit.length ? fit : have).map(x => pin(x.name)), 12)}`;
}
export function deadLine(p: Project, d: Dead): string {
  const { path, wire: { from, to }, side } = d, g = graphAt(p, path)!, end = side === 'out' ? from : to;
  return `${path === 'root' ? '' : `${path}: `}${id(from[0])}.${pin(from[1])} > ${id(to[0])}.${pin(to[1])}: ${quote(nodeName(p, g.nodes[end[0]]!, end[0]), 60)} has no ${side === 'out' ? 'output' : 'input'} ${quote(end[1], 60)}. ${nearestRight(p, d)}`;
}
/** Said first, wherever the piece is shown. */
export function deadLines(p: Project, max = 6, /** Those that went dead since are said by `undead`. */ was = p): string[] {
  const fresh = new Set(was === p ? [] : newlyDead(was, p)), l = deadWires(p).filter(d => !fresh.has(d)); if (!l.length) return [];
  return [`DEAD WIRES: ${l.length} lead to a pin that is not there, so they do nothing. Repair them (disconnect the old one, connect the right one), or tell the author:`, ...l.slice(0, max).map(d => `- ${deadLine(p, d)}.`), ...(l.length > max ? [`- and ${l.length - max} more: tool check`] : [])];
}
/** Was this wire in the piece already? Then it is the author's: a pin may go for a moment (another output of a Screen, a slice, an input of own code) and its wire works again when it comes back. */
const there = (was: Project) => (d: Dead): boolean => !!graphAt(was, d.path)?.wires.some(w => String(w.from) === String(d.wire.from) && String(w.to) === String(d.wire.to));
/** Only what is new in this change, for the door of a script: that is refused. */
export const addedDead = (was: Project, is: Project): Dead[] => newlyDead(was, is).filter(d => !there(was)(d));
/** What a call would leave dead: put right where only capitals or spaces were wrong. Else a wire that the call itself brought is left out, and one that was there before stays; both are said. */
export function undead(was: Project, is: Project, done: readonly Edit[] = []): { edits: Edit[]; said: string[] } {
  const edits: Edit[] = [], out: string[] = [], stay: string[] = [], gone: string[] = [], old = there(was);
  // Own code with other pins: the app itself takes off the wires of a pin that is gone, also when only a capital is other.
  for (const e of new Map(done.flatMap(e => (e.do === 'setSetting' && (e.name === 'Pins' || e.name === 'Code') ? [[`${e.graph} ${e.id}`, e] as const] : []))).values()) {
    const now = graphAt(is, e.graph), cut = new Set(done.flatMap(x => (x.do === 'disconnect' && x.graph === e.graph ? [`${x.from} > ${x.to}`] : [])));
    for (const w of now ? graphAt(was, e.graph)?.wires ?? [] : []) {
      const side = w.to[0] === e.id ? 'in' as const : w.from[0] === e.id ? 'out' as const : null, end = side === 'in' ? w.to : w.from, name = `${w.from} > ${w.to}`;
      if (!side || cut.has(name) || !now!.nodes[w.from[0]] || !now!.nodes[w.to[0]] || !spec(was, e.graph, end, side) || now!.wires.some(x => `${x.from} > ${x.to}` === name)) continue;
      const have = pinsOfNode(is, e.graph, end[0], libraryPins)?.[side] ?? [], to = only(end[1], have.map(x => ({ id: x.name }))), [from, into] = side === 'in' ? [w.from, [end[0], to ?? ''] as Wire['to']] : [[end[0], to ?? ''] as Wire['from'], w.to], x = spec(is, e.graph, from, 'out'), y = spec(is, e.graph, into, 'in');
      if (to !== undefined && x && y && takes(y, x.kind) && (y.many || !now!.wires.some(z => String(z.to) === String(into)))) edits.push({ do: 'connect', graph: e.graph, from, to: into });
      else gone.push(`- ${e.graph === 'root' ? '' : `${e.graph}: `}${id(w.from[0])}.${pin(w.from[1])} > ${id(w.to[0])}.${pin(w.to[1])}. ${nearestRight(is, { path: e.graph, side, wire: w })}`);
    }
  }
  for (const d of newlyDead(was, is)) {
    const { from, to } = d.wire, right = (r: Wire['from'], side: 'in' | 'out'): Wire['from'] => [r[0], only(r[1], (pinsOfNode(is, d.path, r[0], libraryPins)?.[side] ?? []).map(x => ({ id: x.name }))) ?? r[1]], a = right(from, 'out'), b = right(to, 'in'), x = spec(is, d.path, a, 'out'), y = spec(is, d.path, b, 'in'), fits = !!x && !!y && takes(y, x.kind);
    if (!fits && old(d)) { stay.push(`- ${deadLine(is, d)}.`); continue; }
    edits.push({ do: 'disconnect', graph: d.path, from, to });
    if (fits) edits.push({ do: 'connect', graph: d.path, from: a, to: b }); else out.push(`- ${deadLine(is, d)}.`);
  }
  const some12 = (l: string[]) => [...l.slice(0, 12), ...(l.length > 12 ? [`- and ${l.length - 12} more`] : [])];
  return { edits, said: [
    ...(gone.length ? [`GONE WITH THEIR PIN: the new code has other inputs or outputs, so ${gone.length === 1 ? 'this wire was' : `these ${gone.length} wires were`} taken off. Connect ${gone.length === 1 ? 'it' : 'them'} to the new name, or give the pin its old name and connect again:`, ...some12(gone)] : []),
    ...(out.length ? [`NOT WIRED: ${out.length === 1 ? 'this wire of yours leads' : `these ${out.length} wires of yours lead`} to a pin that is not there, and ${out.length === 1 ? 'was' : 'were'} left out. All the rest is in. Send the right ${out.length === 1 ? 'one' : 'ones'} now:`, ...some12(out)] : []),
    ...(stay.length ? [`NOW WITHOUT A PIN: ${stay.length === 1 ? 'a wire that was there before leads' : `${stay.length} wires that were there before lead`} nowhere since this change, for the pin is gone. Nothing was taken away: ${stay.length === 1 ? 'it works' : 'they work'} again when the pin comes back. If it stays gone, disconnect the old wire and connect the right one:`, ...some12(stay)] : []),
  ] };
}
