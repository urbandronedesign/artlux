// The frames ForEach and Repeat, as edits: around chosen nodes, over the edge in and out, and the frame taken away (plans/artlux-interactive/regions.md).
// What may stand inside is said here once, for the edits, the check and the canvas.
import { canSplit, libraryPins, REGION_EDGE, REGION_HEAD, REGION_NAMES, regionBad } from '@artlux/ix-contracts';
import type { Edit, GraphNode, GraphPath, Id, InputValue, Pin, PinRef, PinsOf, PinSpec, Project, RegionKind } from '@artlux/ix-contracts';
import { allStates, get, graphAt, holds, nodeName, sorted, takes } from './core.ts';
import { applyEdits } from './apply.ts';
import { extractBlock, fresh } from './clip.ts';
import { copies } from './copies.ts';
import { valueLoops } from './loops.ts';
import { regionOf } from './region-of.ts';
import { pinsOfNode } from './pins.ts';
import { movedRefs } from './state-refs.ts';

/** A place on the canvas around the frame, as one inside it, and back. */
export const toInside = (frame: readonly [number, number], at: readonly [number, number]): [number, number] => [at[0] - frame[0] - REGION_EDGE, at[1] - frame[1] - REGION_HEAD];
export const toOutside = (frame: readonly [number, number], at: readonly [number, number]): [number, number] => [at[0] + frame[0] + REGION_EDGE, at[1] + frame[1] + REGION_HEAD];

/** ForEach around the chosen nodes: they stay where they are seen. A list that goes to a pin of one value is cut up. `lost`: wires out of it that no longer fit, for now a list comes out. */
export function wrapNodes(project: Project, graphPath: GraphPath, ids: Id[], newId: Id, name: string, kind: RegionKind, pins: PinsOf = libraryPins): { edits: Edit[]; lost: string[] } | { reason: string } {
  const lost: string[] = [], edits = extractBlock(project, graphPath, ids, newId, name, pins, { kind, lost });
  return Array.isArray(edits) ? { edits, lost } : edits;
}

interface W { from: PinRef; to: PinRef }
const key = (r: PinRef) => JSON.stringify(r);
/**
 * Nodes go over the edge of a frame, and all their wires with them: what came from outside becomes a pin, what is now all on one side loses its pin.
 * They start again: their memory was that of another run. `by`: how far they are moved, on top of staying where they are seen.
 */
export function moveAcross(project: Project, graphPath: GraphPath, frame: Id, nodeIds: Id[], to: 'in' | 'out', by: [number, number] = [0, 0], pins: PinsOf = libraryPins, dissolve = false): { edits: Edit[]; ids: Record<Id, Id>; lost: string[] } | { reason: string } {
  const outer = graphAt(project, graphPath), node = get(outer?.nodes, frame), part = node && regionOf(project, node.use);
  if (!outer || !node || !part) return { reason: 'There is no frame here' };
  const inPath = `block:${part.id}`, inner = part.graph, kind = REGION_NAMES[part.region!.kind], source = to === 'in' ? outer : inner, from = to === 'in' ? graphPath : inPath, goal = to === 'in' ? inPath : graphPath;
  const ids = [...new Set(nodeIds)].sort(), moving = new Set(ids), title = (id: Id) => nodeName(project, source.nodes[id]!, id);
  if (moving.has(frame) && to === 'in') return { reason: `"${title(frame)}" cannot stand inside itself` };
  if (!ids.length && !dissolve) return { reason: 'Nothing is chosen' };
  for (const id of ids) {
    const n = get(source.nodes, id);
    if (!n) return { reason: `There is no node "${id}"` };
    if (n.use === 'in' || n.use === 'out') return { reason: `"${title(id)}" is the edge of the frame and stays there` };
    if (to === 'in') for (const m of Object.keys(source.nodes)) if (source.nodes[m]!.machine && allStates(source.nodes[m]!.machine!).some(s => s.play === id)) return { reason: `"${title(id)}" is played by a state of "${title(m)}": it cannot go into ${kind}` };
  }
  const inId = sorted(inner.nodes).find(id => inner.nodes[id]!.use === 'in'), outId = sorted(inner.nodes).find(id => inner.nodes[id]!.use === 'out');
  const specIn = (path: GraphPath, id: Id, pin: string) => pinsOfNode(project, path, id, pins)?.in.find(p => p.name === pin), specOut = (path: GraphPath, id: Id, pin: string) => pinsOfNode(project, path, id, pins)?.out.find(p => p.name === pin);

  // New ids where they go, so that nothing there is touched.
  const taken = new Set(Object.keys(graphAt(project, goal)!.nodes)), map: Record<Id, Id> = {};
  for (const id of ids) map[id] = fresh(taken, id);
  const there = (r: PinRef): PinRef => [map[r[0]]!, r[1]];
  const inputs: Pin[] = [...part.inputs], outputs: Pin[] = [...part.outputs], freed = { in: new Set<string>(), out: new Set<string>() };
  const outerNew: W[] = [], innerNew: W[] = [], values: Edit[] = [], lost: string[] = [];
  const freeName = (list: Pin[], wanted: string): string => {
    const free = (s: string) => ![...list, ...(list === inputs ? part.inputs : part.outputs)].some(p => p.name === s) && !regionBad({ ...part, inputs: list === inputs ? [{ name: s, kind: 'number' }] : [], outputs: list === outputs ? [{ name: s, kind: 'number' }] : [] }) && s !== 'finished' && s !== 'State';
    let name = wanted;
    for (let n = 2; !free(name); n++) name = `${wanted} ${n}`;
    return name;
  };
  const madeIn = new Map<string, string>(), madeOut = new Map<string, string>();
  /** The input of the frame that brings `src` to a pin like `into`; made when there is none. */
  const inputFor = (src: PinRef, spec: PinSpec, into: PinSpec, wanted: string, known: boolean): string => {
    const split = spec.kind === 'list' && into.kind !== 'list' && !into.many && canSplit(into.kind), as = split ? into.kind : spec.kind, k = JSON.stringify([src, split, as]), had = madeIn.get(k);
    if (had !== undefined) return had;
    const old = known ? outer.wires.find(w => w.to[0] === frame && w.from[0] === src[0] && w.from[1] === src[1] && part.inputs.some(p => p.name === w.to[1] && (split ? p.edge === 'split' && p.kind === as : !p.edge && p.kind === as)))?.to[1] : undefined;
    const name = old ?? freeName(inputs, wanted);
    if (old === undefined) inputs.push({ name, kind: as, ...(split && { edge: 'split' as const }) });
    madeIn.set(k, name);
    outerNew.push({ from: src, to: [frame, name] });
    return name;
  };
  const outputFor = (src: PinRef, spec: PinSpec, wanted: string, known: boolean): string => {
    const k = key(src), had = madeOut.get(k);
    if (had !== undefined) return had;
    const old = known ? inner.wires.find(w => w.to[0] === outId && w.from[0] === src[0] && w.from[1] === src[1] && part.outputs.some(p => p.name === w.to[1] && !p.edge))?.to[1] : undefined;
    const name = old ?? freeName(outputs, wanted);
    if (old === undefined) { outputs.push({ name, kind: spec.kind }); innerNew.push({ from: src, to: [outId!, name] }); }
    madeOut.set(k, name);
    return name;
  };
  const say = (a: string, b: string) => lost.push(`"${a}" to "${b}"`);
  if (!inId || !outId) return { reason: `The edge of "${part.name}" is broken: it has no ${inId ? 'Out' : 'In'}` };

  if (to === 'in') {
    for (const w of outer.wires) {
      const a = moving.has(w.from[0]), b = moving.has(w.to[0]);
      if (a && b) innerNew.push({ from: there(w.from), to: there(w.to) });
      else if (b && w.from[0] === frame) {
        // What came out of the frame is met inside, before the edge.
        const src = inner.wires.filter(x => x.to[0] === outId && x.to[1] === w.from[1]);
        if (src.length) for (const x of src) innerNew.push({ from: x.from, to: there(w.to) }); else say(title(frame), title(w.to[0]));
        if (!outer.wires.some(x => x.from[0] === frame && x.from[1] === w.from[1] && !moving.has(x.to[0]))) freed.out.add(w.from[1]);
      } else if (a && w.to[0] === frame) {
        for (const x of inner.wires) if (x.from[0] === inId && x.from[1] === w.to[1]) innerNew.push({ from: there(w.from), to: x.to });
        if (part.inputs.some(p => p.name === w.to[1]) && !outer.wires.some(x => x.to[0] === frame && x.to[1] === w.to[1] && !moving.has(x.from[0]))) freed.in.add(w.to[1]);
      } else if (b) {
        const out = specOut(graphPath, ...w.from), into = specIn(graphPath, ...w.to);
        if (out && into) innerNew.push({ from: [inId, inputFor(w.from, out, into, w.to[1], true)], to: there(w.to) });
      } else if (a) {
        const out = specOut(graphPath, ...w.from);
        if (out) outerNew.push({ from: [frame, outputFor(there(w.from), out, w.from[1], false)], to: w.to });
      }
    }
  } else {
    const feeds = (pin: string) => outer.wires.filter(w => w.to[0] === frame && w.to[1] === pin), after = (pin: string) => outer.wires.filter(w => w.from[0] === frame && w.from[1] === pin);
    for (const w of inner.wires) {
      const a = moving.has(w.from[0]), b = moving.has(w.to[0]);
      if (a && b) outerNew.push({ from: there(w.from), to: there(w.to) });
      else if (b && w.from[0] === inId) {
        const src = feeds(w.from[1]), pin = part.inputs.find(p => p.name === w.from[1]), said = get(node.in, w.from[1]), value: InputValue | undefined = said ?? (pin?.value !== undefined ? { value: pin.value } : undefined), into = specIn(inPath, ...w.to);
        for (const x of src) outerNew.push({ from: x.from, to: there(w.to) });
        // With no wire it had a value there: it keeps it.
        if (!src.length && value && into && ('channel' in value || ('states' in value ? into.kind === 'switch' : holds(into, value.value)))) values.push({ do: 'setInput', graph: graphPath, id: map[w.to[0]]!, name: w.to[1], input: value });
        else if (!src.length && !value && !pin) say(w.from[1], title(w.to[0]));
        if (pin && !inner.wires.some(x => x.from[0] === inId && x.from[1] === w.from[1] && !moving.has(x.to[0]))) freed.in.add(w.from[1]);
      } else if (a && w.to[0] === outId) {
        for (const x of after(w.to[1])) outerNew.push({ from: there(w.from), to: x.to });
        if (!inner.wires.some(x => x.to[0] === outId && x.to[1] === w.to[1] && !moving.has(x.from[0]))) freed.out.add(w.to[1]);
      } else if (b) {
        const out = specOut(inPath, ...w.from);
        if (out) outerNew.push({ from: [frame, outputFor(w.from, out, w.from[1], true)], to: there(w.to) });
      } else if (a) {
        const out = specOut(inPath, ...w.from), into = specIn(inPath, ...w.to);
        if (out && into) innerNew.push({ from: [inId, inputFor(there(w.from), out, into, w.to[1], false)], to: w.to });
      }
    }
  }
  // A pin that something new took up stays; one of two marks of a carry never goes alone.
  for (const side of ['in', 'out'] as const) for (const p of [...freed[side]]) if ((side === 'in' ? [...madeIn.values()] : [...madeOut.values()]).includes(p) || (side === 'in' ? part.inputs : part.outputs).find(x => x.name === p)?.edge === 'carry') freed[side].delete(p);

  const place = to === 'in' ? (n: GraphNode) => toInside(node.at, n.at) : (n: GraphNode) => toOutside(node.at, n.at);
  const all = inputs.length > part.inputs.length || outputs.length > part.outputs.length ? [{ do: 'setPins', as: 'block', id: part.id, ...(inputs.length > part.inputs.length && { inputs: [...inputs] }), ...(outputs.length > part.outputs.length && { outputs: [...outputs] }) } as Edit] : [];
  const nodes = ids.map(id => { const n = source.nodes[id]!, at = place(n), next: GraphNode = { ...n, at: [Math.round(at[0] + by[0]), Math.round(at[1] + by[1])] }; copies.add(next); return { id, next }; });
  // Blocks before the Automata that plays them, and after it when they go.
  const last = (x: typeof nodes[number]) => Number(!!x.next.machine), adds = [...nodes].sort((a, b) => last(a) - last(b)), goes = [...nodes].sort((a, b) => last(b) - last(a));
  const base: Edit[] = [...all, ...goes.map(({ id }): Edit => ({ do: 'removeNode', graph: from, id })), ...adds.map(({ id, next }): Edit => ({ do: 'addNode', graph: goal, id: map[id]!, node: next })), ...values];
  const left = { inputs: inputs.filter(p => !freed.in.has(p.name)), outputs: outputs.filter(p => !freed.out.has(p.name)) };
  const tail: Edit[] = dissolve ? [{ do: 'removeNode', graph: graphPath, id: frame }] : freed.in.size || freed.out.size ? [{ do: 'setPins', as: 'block', id: part.id, ...(freed.in.size && { inputs: left.inputs }), ...(freed.out.size && { outputs: left.outputs }) }] : [];

  // Wires that no longer fit are left off and told, each by itself: one of them must not refuse the whole move.
  const first = applyEdits(project, base, pins);
  if (!first.ok) return { reason: first.reason };
  const joined: Edit[] = [], done = new Set<string>();
  for (const [path, list] of [[inPath, innerNew], [graphPath, outerNew]] as const) for (const w of list) {
    if (dissolve && (path === inPath || w.from[0] === frame || w.to[0] === frame)) continue;
    const out = pinsOfNode(first.project, path, w.from[0], pins)?.out.find(p => p.name === w.from[1]), into = pinsOfNode(first.project, path, w.to[0], pins)?.in.find(p => p.name === w.to[1]), k = JSON.stringify(into?.kind === 'event' || into?.many ? [path, w.from, w.to] : [path, w.to]);
    if (done.has(k)) continue;
    const g = graphAt(first.project, path)!, name = (id: Id) => (get(g.nodes, id) ? nodeName(first.project, g.nodes[id]!, id) : id);
    if (!out || !into || !takes(into, out.kind)) { say(name(w.from[0]), name(w.to[0])); continue; }
    done.add(k);
    if (!g.wires.some(x => key(x.from) === key(w.from) && key(x.to) === key(w.to))) joined.push({ do: 'connect', graph: path, from: w.from, to: w.to });
  }
  const edits = [...base, ...joined, ...tail]; let tried = applyEdits(project, edits, pins);
  if (!tried.ok) return { reason: tried.reason };
  const follow = movedRefs(tried.project, from, goal, new Map(Object.entries(map)));
  if (follow.length) { edits.push(...follow); tried = applyEdits(project, edits, pins); if (!tried.ok) return { reason: tried.reason }; }
  const loop = newLoop(project, tried.project, [graphPath, ...(dissolve ? [] : [inPath])], pins);
  return loop ? { reason: loop } : { edits, ids: map, lost: [...new Set(lost)] };
}
/** The frame goes, and what was in it stays where it is seen. */
export function dissolve(project: Project, graphPath: GraphPath, frame: Id, pins: PinsOf = libraryPins): { edits: Edit[]; ids: Record<Id, Id>; lost: string[] } | { reason: string } {
  const node = get(graphAt(project, graphPath)?.nodes, frame), part = node && regionOf(project, node.use);
  return part ? moveAcross(project, graphPath, frame, sorted(part.graph.nodes).filter(id => !['in', 'out'].includes(part.graph.nodes[id]!.use)), 'out', [0, 0], pins, true) : { reason: 'There is no frame here' };
}
/** A frame counts as one node, so moving can close a loop that was not there. */
function newLoop(was: Project, is: Project, paths: GraphPath[], pins: PinsOf): string | null {
  for (const path of paths) {
    const old = new Set(valueLoops(was, path, pins).map(l => l.join()));
    const bad = valueLoops(is, path, pins).find(l => !old.has(l.join()));
    if (bad) return `Then these would feed each other in a loop: ${bad.map(id => `"${nodeName(is, graphAt(is, path)!.nodes[id]!, id)}"`).join(', ')}`;
  }
  return null;
}

