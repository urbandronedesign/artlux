// Loops of values (build.md §5), by the same rule as the evaluation: an Automata needs what it plays, FrameDelay needs nothing.
import { CHANNEL_NODE, givesSize, loopsIn, openPatch, realLoops } from '@artlux/ix-contracts';
import type { PinsOf, Project } from '@artlux/ix-contracts';
import { allStates, get, graphAt, sorted } from './core.ts';
import { pinsOfNode } from './pins.ts';

/** They need nothing of this image: a FrameDelay for numbers, a Feedback for pictures, and a Channel, which gives what the image before left in it. Every loop goes through one of them. */
const BREAKS = new Set(['artlux/framedelay@1', 'artlux/feedback-fx@1', CHANNEL_NODE]);
/** What to put into such a loop. */
export const breaker = (project: Project, path: string, ids: string[], pins: PinsOf): string => graphAt(project, path)!.wires.some(w => ids.includes(w.from[0]) && ids.includes(w.to[0]) && pinsOfNode(project, path, w.to[0], pins)?.in.find(p => p.name === w.to[1])?.kind === 'picture') ? 'a Feedback (it shows the picture before)' : 'a FrameDelay';
export { loopsIn as loops };

export function valueLoops(project: Project, path: string, pins: PinsOf): string[][] {
  const graph = graphAt(project, path);
  if (!graph) return [];
  const edges = new Map<string, string[]>(), known = new Map<string, ReturnType<typeof pinsOfNode>>();
  const edge = (a: string, b: string) => { const list = edges.get(a); if (list) list.push(b); else edges.set(a, [b]); };
  const of = (id: string, at = path) => { const k = `${at}/${id}`; if (!known.has(k)) known.set(k, pinsOfNode(project, at, id, pins)); return known.get(k); };
  const value = (at: string, w: { from: [string, string]; to: [string, string] }): boolean => { const out = of(w.from[0], at)?.out.find(p => p.name === w.from[1]), into = of(w.to[0], at)?.in.find(p => p.name === w.to[1]); return !!out && !!into && out.kind !== 'event' && into.kind !== 'event'; };
  for (const w of graph.wires) {
    if (value(path, w) && !BREAKS.has(get(graph.nodes, w.to[0])!.use) && !givesSize(get(graph.nodes, w.from[0])!.use, w.from[1])) edge(w.from[0], w.to[0]);
  }
  for (const id of sorted(graph.nodes)) {
    const machine = graph.nodes[id]!.machine;
    for (const s of machine ? allStates(machine) : []) if (s.play !== undefined && get(graph.nodes, s.play)) edge(s.play, id);
  }
  // A loop through a simple patch may be none between nodes: that one is taken apart.
  return loopsIn(sorted(graph.nodes), id => edges.get(id) ?? []).flatMap(g => (g.some(id => openPatch(project, path, id)) ? realLoops(project, path, g, value, use => BREAKS.has(use)) : [g]));
}
