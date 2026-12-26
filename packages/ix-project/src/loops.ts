// Loops of values (build.md §5), by the same rule as the evaluation: an Automata needs what it plays, FrameDelay needs nothing.
import { CHANNEL_NODE, givesSize } from '@artlux/ix-contracts';
import type { PinsOf, Project } from '@artlux/ix-contracts';
import { allStates, get, graphAt, sorted } from './core.ts';
import { pinsOfNode } from './pins.ts';

/** They need nothing of this image: a FrameDelay for numbers, a Feedback for pictures, and a Channel, which gives what the image before left in it. Every loop goes through one of them. */
const BREAKS = new Set(['artlux/framedelay@1', 'artlux/feedback-fx@1', CHANNEL_NODE]);
/** What to put into such a loop. */
export const breaker = (project: Project, path: string, ids: string[], pins: PinsOf): string => graphAt(project, path)!.wires.some(w => ids.includes(w.from[0]) && ids.includes(w.to[0]) && pinsOfNode(project, path, w.to[0], pins)?.in.find(p => p.name === w.to[1])?.kind === 'picture') ? 'a Feedback (it shows the picture before)' : 'a FrameDelay';
/** Strongly connected groups with a loop, each sorted. */
export function loops(ids: string[], next: (id: string) => string[]): string[][] {
  const index = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], open = new Set<string>(), out: string[][] = [];
  // No recursion: a long chain of nodes must not overflow.
  for (const start of ids) {
    if (index.has(start)) continue;
    const work: { id: string; rest: string[] }[] = [];
    const enter = (id: string) => { index.set(id, index.size); low.set(id, index.get(id)!); stack.push(id); open.add(id); work.push({ id, rest: [...next(id)] }); };
    enter(start);
    while (work.length) {
      const top = work.at(-1)!, to = top.rest.pop();
      if (to !== undefined) {
        if (!index.has(to)) enter(to);
        else if (open.has(to)) low.set(top.id, Math.min(low.get(top.id)!, index.get(to)!));
        continue;
      }
      work.pop();
      const under = work.at(-1);
      if (under) low.set(under.id, Math.min(low.get(under.id)!, low.get(top.id)!));
      if (low.get(top.id) === index.get(top.id)) {
        const group = stack.splice(stack.lastIndexOf(top.id));
        for (const id of group) open.delete(id);
        if (group.length > 1 || next(top.id).includes(top.id)) out.push(group.sort());
      }
    }
  }
  return out;
}

export function valueLoops(project: Project, path: string, pins: PinsOf): string[][] {
  const graph = graphAt(project, path);
  if (!graph) return [];
  const edges = new Map<string, string[]>(), known = new Map<string, ReturnType<typeof pinsOfNode>>();
  const edge = (a: string, b: string) => { const list = edges.get(a); if (list) list.push(b); else edges.set(a, [b]); };
  const of = (id: string) => { if (!known.has(id)) known.set(id, pinsOfNode(project, path, id, pins)); return known.get(id); };
  for (const w of graph.wires) {
    const out = of(w.from[0])?.out.find(p => p.name === w.from[1]), into = of(w.to[0])?.in.find(p => p.name === w.to[1]);
    if (out && into && out.kind !== 'event' && into.kind !== 'event' && !BREAKS.has(get(graph.nodes, w.to[0])!.use) && !givesSize(get(graph.nodes, w.from[0])!.use, w.from[1])) edge(w.from[0], w.to[0]);
  }
  for (const id of sorted(graph.nodes)) {
    const machine = graph.nodes[id]!.machine;
    for (const s of machine ? allStates(machine) : []) if (s.play !== undefined && get(graph.nodes, s.play)) edge(s.play, id);
  }
  return loops(sorted(graph.nodes), id => edges.get(id) ?? []);
}
