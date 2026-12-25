// Blocks and states inside each other, counted together from the project or from a puck UI: a block is one level,
// states inside a state are one more, and what a state plays is one deeper than the level of that state.
import type { Machine, Problem, Project } from '@artlux/ix-contracts';
import { get, graphAt, nodeName, sorted, splitUse } from './core.ts';

type Say = (text: string, where: Pick<Problem, 'part' | 'node' | 'state'>) => void;

/** `skip`: parts in a ring. Only what FIRST goes past `max` is named. No recursion: parts may form a long chain. */
export function checkDepth(p: Project, skip: Set<string>, max: number, say: Say) {
  const deepest = new Map<string, number>(), queue: string[] = [];
  const reach = (path: string, level: number) => {
    // Past max + 1 nothing new is learnt.
    const at = Math.min(level, max + 1);
    if (skip.has(path) || at <= (deepest.get(path) ?? -1)) return;
    deepest.set(path, at);
    queue.push(path);
  };
  reach('root', 0);
  for (const id of sorted(p.pucks)) reach(`puck:${id}`, 0);
  // The queue grows while it is walked; a graph comes back only when found deeper.
  for (const path of queue) {
    const graph = graphAt(p, path), base = deepest.get(path)!;
    if (!graph || base > max) continue;
    const played = new Map<string, number>();
    for (const id of sorted(graph.nodes)) {
      const node = graph.nodes[id]!;
      const todo: [Machine, number][] = node.machine ? [[node.machine, base]] : [];
      while (todo.length) {
        const [m, level] = todo.pop()!;
        for (const sid of sorted(m.states)) {
          const s = m.states[sid]!;
          if (s.play !== undefined) played.set(s.play, Math.max(level, played.get(s.play) ?? 0));
          if (!s.inside) continue;
          if (level + 1 <= max) todo.push([s.inside, level + 1]);
          else say(`The states inside "${s.name}" of "${nodeName(p, node, id)}" are more than ${max} blocks and states deep`, { part: path, node: id, state: sid });
        }
      }
    }
    for (const id of sorted(graph.nodes)) {
      const node = graph.nodes[id]!, [kind, part] = splitUse(node.use);
      if ((kind !== 'block' && kind !== 'puck') || !get(kind === 'block' ? p.blocks : p.pucks, part)) continue;
      const level = (played.get(id) ?? base) + 1;
      if (level > max && !skip.has(node.use)) say(`"${nodeName(p, node, id)}" is more than ${max} blocks and states deep`, { part: path, node: id });
      else reach(node.use, level);
    }
  }
}
