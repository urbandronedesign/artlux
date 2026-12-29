// Many wires between the same two nodes, drawn as one: where at least one end is a group that is closed. Only the drawing: the graph has the single wires. Pure.
import type { Graph, Id, PinRef, Wire } from '@artlux/ix-contracts';
import { socket, wireId, wirePath } from './geometry.ts';
import type { NodeBox, XY } from './geometry.ts';

type Ends = Pick<Wire, 'from' | 'to'>;
/** `id`: as that of a wire, with the other wires after its two ends, so `wiresOf` reads both. */
export interface Cable { id: string; wires: Ends[]; /** The closed groups at its ends. One that has none lets the cable part into its wires there. */ from: string | null; to: string | null }
export const cableId = (l: readonly Ends[]): string => JSON.stringify([l[0]!.from, l[0]!.to, ...l.slice(1).map(w => [w.from, w.to])]);
/** The wires that an id names: one, or all those of a cable. */
export function wiresOf(id: string): { from: PinRef; to: PinRef }[] { const [from, to, ...more] = JSON.parse(id) as [PinRef, PinRef, ...[PinRef, PinRef][]]; return [{ from, to }, ...more.map(([from, to]) => ({ from, to }))]; }

const closed = (b: NodeBox | undefined, side: 'in' | 'out', pin: string): string | null => b?.rows.find(r => r.closed && r.side === side && r.pin.name === pin)?.pin.group ?? null;
/** By the id of each wire that is in one. */
export function cablesOf(graph: Graph, lay: ReadonlyMap<Id, NodeBox>): Map<string, Cable> {
  const by = new Map<string, Omit<Cable, 'id'>>(), out = new Map<string, Cable>();
  // Most graphs have no group: then nothing is asked of any wire.
  const some = new Set([...lay.values()].filter(b => b.rows.some(r => r.closed)).map(b => b.id));
  if (some.size) for (const w of graph.wires) {
    if (!some.has(w.from[0]) && !some.has(w.to[0])) continue;
    const from = closed(lay.get(w.from[0]), 'out', w.from[1]), to = closed(lay.get(w.to[0]), 'in', w.to[1]);
    if (from === null && to === null) continue;
    const k = JSON.stringify([w.from[0], from, w.to[0], to]), c = by.get(k); if (c) c.wires.push(w); else by.set(k, { wires: [w], from, to });
  }
  for (const c of by.values()) if (c.wires.length > 1) { const cable = { ...c, id: cableId(c.wires) }; for (const w of c.wires) out.set(wireId(w), cable); }
  return out;
}

/** How long the single wires are where a cable parts. */
const PART = 32;
export interface Way { id: string; d: string; is: 'wire' | 'cable' | 'end'; wires: Ends[]; /** Of a cable: the name to write at its start, and where. */ name?: { text: string; at: XY; long: number } }
const end = (b: NodeBox | undefined, side: 'in' | 'out', pin: string): XY | null => (b ? socket(b, side, pin) ?? [b.x + (side === 'out' ? b.w : 0), b.y + 12] : null);
export const wireEnd = end;
const curve = (a: XY, b: XY): string => { const m = +((a[0] + b[0]) / 2).toFixed(1); return `M${a}C${m},${a[1]} ${m},${b[1]} ${b}`; };
/** Every line to draw: one for a wire, one for a cable, and the short ends of a cable at a node without that group. `box`: where a node is now, also in the hand. */
export function waysOf(wires: readonly Ends[], cables: ReadonlyMap<string, Cable>, box: (id: Id) => NodeBox | undefined): Way[] {
  const out: Way[] = [], done = new Set<Cable>();
  for (const w of wires) {
    const id = wireId(w), c = cables.get(id);
    if (!c) { const a = end(box(w.from[0]), 'out', w.from[1]), b = end(box(w.to[0]), 'in', w.to[1]); if (a && b) out.push({ id, d: wirePath(a, b), is: 'wire', wires: [w] }); continue; }
    if (done.has(c)) continue;
    done.add(c);
    const ends = c.wires.flatMap(w => { const a = end(box(w.from[0]), 'out', w.from[1]), b = end(box(w.to[0]), 'in', w.to[1]); return a && b ? [{ w, a, b }] : []; });
    if (!ends.length) continue;
    // Short, when the two nodes stand close together.
    let { a, b } = ends[0]!; const gap = b[0] - a[0], part = gap > 0 ? Math.min(PART, gap * 0.45) : PART, mid = (l: XY[]) => Math.round(l.reduce((s, p) => s + p[1], 0) / l.length);
    if (c.from === null) a = [a[0] + part, mid(ends.map(e => e.a))];
    if (c.to === null) b = [b[0] - part, mid(ends.map(e => e.b))];
    out.push({ id: c.id, d: wirePath(a, b), is: 'cable', wires: c.wires, name: { text: c.from ?? c.to!, at: a, long: Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])) } });
    for (const e of ends) if (c.from === null) out.push({ id: wireId(e.w), d: curve(e.a, a), is: 'end', wires: [e.w] }); else if (c.to === null) out.push({ id: wireId(e.w), d: curve(b, e.b), is: 'end', wires: [e.w] });
  }
  return out;
}
/** Those that are still there, in the order of the graph. */
export function wiresIn(g: Graph | undefined, id: string): Wire[] { const ids = new Set(wiresOf(id).map(wireId)); return g?.wires.filter(w => ids.has(wireId(w))) ?? []; }
