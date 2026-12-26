// ForEach and Repeat on the canvas, without a page: which run one looks at, a wire that crosses edges, and the marks of an edge. Pure.
import { canSplit, COUNT, INDEX, KEY, REGION_NAMES } from '@artlux/ix-contracts';
import type { Edit, Id, Part, Pin, PinKind, PinRef, PinsOf, Project, Value } from '@artlux/ix-contracts';
import { lanesIn } from '@artlux/ix-graph';
import { applyEdits, pinsOfNode, regionOf } from '@artlux/ix-project';
import { freePin, graphAt, own, pinName, resolve, runOf } from './model.ts';
import type { LiveFrame } from './values.ts';

/** Which run of each frame one looks at, by the way to it. Only of this window: not in the project, and not to undo. `id`: with a Key one stays with the item when the order changes. */
export type Looked = Map<string, { id: number; at: number }>;
export const wayOf = (trail: readonly Id[]): string => JSON.stringify(trail);
/** The runs of a frame now, in their order. Undefined: it does not play. */
export function runsAt(f: LiveFrame | null, trail: Id[], looked: Looked): readonly number[] | undefined {
  const run = runIn(f, trail.slice(0, -1), looked);
  return run === undefined ? undefined : lanesIn(f!.values)?.frames.get(`${run}/${trail.at(-1)}`);
}
export function seenAt(ids: readonly number[], was: { id: number; at: number } | undefined): number { const i = was ? ids.indexOf(was.id) : 0; return i >= 0 ? i : Math.min(was!.at, ids.length - 1); }
/** The run that a way shows: of the visit, and from the first frame on the one that is looked at. */
export function runIn(f: LiveFrame | null, trail: Id[], looked: Looked): number | undefined {
  const all = f && lanesIn(f.values);
  if (!all?.frames.size) return runOf(f?.visit, trail);
  for (let i = 0; i < trail.length; i++) {
    let run = runOf(f!.visit, trail.slice(0, i));
    if (run === undefined) return undefined;
    if (!all.frames.has(`${run}/${trail[i]}`)) continue;
    for (; i < trail.length; i++) { const ids = all.frames.get(`${run}/${trail[i]}`); if (!ids?.length) return undefined; run = ids[seenAt(ids, looked.get(wayOf(trail.slice(0, i + 1))))]; }
    return run;
  }
  return runOf(f!.visit, trail);
}

/** Turns the frames so that one looks at this run, and at the runs it is in. False: it is not there any more. */
export function lookAtRun(f: LiveFrame | null, run: number, looked: Looked): boolean {
  const all = f && lanesIn(f.values), way: Id[] = [], turns: [number, { id: number; at: number }][] = [];
  if (!all?.lanes.has(run)) return false;
  for (let id = run; all.lanes.has(id);) {
    const at = [...all.frames].find(([, ids]) => ids.includes(id));
    if (!at) return false;
    way.unshift(at[0].slice(at[0].indexOf('/') + 1)); turns.push([way.length, { id, at: at[1].indexOf(id) }]); id = Number(at[0].slice(0, at[0].indexOf('/')));
    if (!all.lanes.has(id)) for (let r = f!.visit.runs[id]; r && r.parent !== null; r = f!.visit.runs[r.parent]) way.unshift(r.node!);
  }
  for (const [n, x] of turns) looked.set(wayOf(way.slice(0, way.length + 1 - n)), x);
  return true;
}

/** How many of the last nodes of this way are frames: they are drawn open, in the graph around them. */
export function framesAtEnd(p: Project, trail: Id[]): number { let n = 0; while (n < trail.length && regionOf(p, resolve(p, { at: 'graph', trail: trail.slice(0, trail.length - n) }).path)) n++; return n; }
/** Drawn inside this place: the place itself, or a frame that is open in it. */
export function drawnIn(p: Project, place: Id[], trail: Id[], folds?: Record<string, boolean>): boolean {
  if (trail.length < place.length || place.some((id, i) => trail[i] !== id) || trail.length - place.length > framesAtEnd(p, trail)) return false;
  for (let i = place.length; i < trail.length; i++) if (own(folds, `${resolve(p, { at: 'graph', trail: trail.slice(0, i) }).path} ${trail[i]}`) === false) return false;
  return true;
}

/** Where a way is seen: without the frames at its end that are open there. */
export function placeOfWay(p: Project, trail: Id[], folds?: Record<string, boolean>): Id[] { let at = trail.slice(0, trail.length - framesAtEnd(p, trail)); while (!drawnIn(p, at, trail, folds)) at = trail.slice(0, at.length + 1); return at; }

/** A name for a new pin. The edge of a frame has some already. */
export const pinFor = (part: Part, list: readonly { name: string }[], name: string): string => freePin(part.region ? [...list, ...part.inputs, ...part.outputs, { name: INDEX }, { name: COUNT }, { name: KEY }] : list, name);
/** What one item of this list is, when it is seen. */
export function itemKind(v: Value | undefined): PinKind | undefined {
  const x = Array.isArray(v) ? v[0] : undefined;
  return typeof x === 'number' ? 'number' : typeof x === 'string' ? 'text' : typeof x === 'boolean' ? 'switch' : x && typeof x === 'object' && !Array.isArray(x) ? ('kind' in x ? (x.kind === 'ref' ? x.of : x.kind === 'transform' ? 'transform' : 'picture') : 'r' in x ? 'colour' : 'point') : undefined;
}
/** The input that a new wire makes on a frame: a list is cut up, everything else goes to all runs. */
export const inputFrom = (name: string, kind: PinKind, item?: PinKind): Pin => (kind === 'list' && item !== 'list' && canSplit(item ?? 'number') ? { name, kind: item ?? 'number', edge: 'split' } : { name, kind });

/** A pin somewhere in the open frames. */
export interface Spot { trail: Id[]; node: Id; pin: string }
/** A wire over one or several edges: a pin on each of them, and the wires between. `says`: what that does. */
export function crossWire(p: Project, from: Spot, to: Spot, pins: PinsOf): { edits: Edit[]; says: string } | { reason: string } {
  let same = 0; while (same < from.trail.length && same < to.trail.length && from.trail[same] === to.trail[same]) same++;
  const edits: Edit[] = [], says: string[] = [], path = (trail: Id[]) => resolve(p, { at: 'graph', trail }).path, changed = new Map<Id, Part>();
  const partNow = (use: string): Part => changed.get(use.slice(6)) ?? p.blocks[use.slice(6)]!, edgeOf = (use: string, side: 'in' | 'out') => Object.keys(graphAt(p, use)!.nodes).sort().find(id => graphAt(p, use)!.nodes[id]!.use === side);
  const spec = (s: Spot, side: 'in' | 'out') => pinsOfNode(p, path(s.trail), s.node, pins)?.[side].find(x => x.name === s.pin), out = spec(from, 'out'), into = spec(to, 'in');
  if (!out || !into) return { reason: 'A wire goes from an output to an input' };
  let at: PinRef = [from.node, from.pin], kind = out.kind;
  for (let n = from.trail.length; n > same; n--) {
    const trail = from.trail.slice(0, n), use = path(trail), part = partNow(use), edge = edgeOf(use, 'out');
    if (!edge) return { reason: 'This frame has no edge' };
    const had = graphAt(p, use)!.wires.find(w => w.to[0] === edge && w.from[0] === at[0] && w.from[1] === at[1])?.to[1], old = had === undefined ? undefined : part.outputs.find(x => x.name === had && !x.edge), name = old?.name ?? pinFor(part, part.outputs, pinName(at[1]));
    if (!old) { const next = { ...part, outputs: [...part.outputs, { name, kind }] }; changed.set(part.id, next); edits.push({ do: 'setPins', as: 'block', id: part.id, outputs: next.outputs }, { do: 'connect', graph: use, from: at, to: [edge, name] }); }
    says.push(kind === 'event' ? `Goes out of ${REGION_NAMES[part.region!.kind]} once, with a list of the runs that fired` : `Goes out of ${REGION_NAMES[part.region!.kind]} as a list of all runs`);
    at = [trail.at(-1)!, name]; if (kind !== 'event') kind = 'list';
  }
  for (let n = same + 1; n <= to.trail.length; n++) {
    const trail = to.trail.slice(0, n), around = path(trail.slice(0, -1)), use = path(trail), part = partNow(use), node = trail.at(-1)!, edge = edgeOf(use, 'in');
    if (!edge) return { reason: 'This frame has no edge' };
    // One item for each run where the pin wants one thing; where it takes a list, all of it.
    const pin = inputFrom('', kind, kind === 'list' && into.kind !== 'list' && !into.many ? into.kind : 'list'), had = graphAt(p, around)!.wires.filter(w => w.to[0] === node && w.from[0] === at[0] && w.from[1] === at[1]).map(w => part.inputs.find(x => x.name === w.to[1])).find(x => x && x.kind === pin.kind && x.edge === pin.edge);
    const name = had?.name ?? pinFor(part, part.inputs, pinName(n === to.trail.length ? to.pin : at[1]));
    if (!had) { const next = { ...part, inputs: [...part.inputs, { ...pin, name }] }; changed.set(part.id, next); edits.push({ do: 'setPins', as: 'block', id: part.id, inputs: next.inputs }, { do: 'connect', graph: around, from: at, to: [node, name] }); }
    says.push(pin.edge ? 'One item for each run' : 'The same for all runs');
    at = [edge, name]; kind = pin.kind;
  }
  edits.push({ do: 'connect', graph: path(to.trail), from: at, to: [to.node, to.pin] });
  const r = applyEdits(p, edits, pins);
  return r.ok ? { edits, says: says.at(-1) ?? '' } : { reason: r.reason };
}

export type Mark = 'split' | 'whole' | 'carry';
export const markOf = (p: Pin): Mark => p.edge ?? 'whole';
const SAYS: Record<Mark, string> = { split: 'one item for each run', whole: 'the same for all runs', carry: 'each round goes on with what the round before gave' };
/** What a click on the mark makes of it. ForEach has no order that means something, so only Repeat offers to carry. A carry stands on both edges, so its other half comes and goes with it. */
export function nextMark(part: Part, name: string): { to: Mark; edit: Edit; title: string } | null {
  const pin = part.inputs.find(p => p.name === name);
  if (!pin) return null;
  const now = markOf(pin), twin = part.outputs.find(p => p.name === name), carries = (part.region?.kind === 'repeat' || now === 'carry') && pin.kind !== 'event' && canSplit(pin.kind) && (!twin || twin.edge === 'carry' || twin.kind === pin.kind), order: Mark[] = [...(canSplit(pin.kind) ? ['split' as const] : []), 'whole', ...(carries ? ['carry' as const] : [])], to = order[(order.indexOf(now) + 1) % order.length]!;
  if (to === now) return null;
  const { edge: _, ...bare } = pin, { edge: _e, ...mate } = twin ?? { name, kind: pin.kind }, wired = part.graph.wires.some(w => w.to[1] === name && part.graph.nodes[w.to[0]]?.use === 'out');
  const outputs = to === 'carry' ? [...part.outputs.filter(p => p !== twin), { ...mate, edge: 'carry' as const }] : now === 'carry' ? (wired ? part.outputs.map(p => (p === twin ? mate : p)) : part.outputs.filter(p => p !== twin)) : undefined;
  return { to, title: `${pinName(name)}: ${SAYS[now]}. Click: ${SAYS[to]}`, edit: { do: 'setPins', as: 'block', id: part.id, inputs: part.inputs.map(p => (p === pin ? (to === 'whole' ? bare : { ...bare, edge: to }) : p)), ...(outputs && { outputs }) } };
}
