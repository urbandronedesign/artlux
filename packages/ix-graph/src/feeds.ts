// The live senders that the receivers of a project ask for, named as `FrameIn.feeds` names them. The graph never opens one: whoever plays does, and says which give pictures.
import type { Graph, Project } from '@artlux/ix-contracts';

const FROM: Readonly<Record<string, string>> = { 'artlux/ndi-receiver@1': 'ndi', 'artlux/spout-receiver@1': 'spout' };

/** Of the root and of all that stands in it, blocks and puck UIs too; a part that nothing uses does not count. `wired`: only those whose *Running* leads somewhere, so no sender is opened for nothing. */
export function feedsOf(p: Project, wired = false): string[] {
  const out = new Set<string>(), graphs = new Set<Graph>([p.root]);
  // A set that grows while it is walked: each part once.
  for (const g of graphs) for (const [id, n] of Object.entries(g.nodes)) {
    const [kind, name] = [n.use.slice(0, n.use.indexOf(':')), n.use.slice(n.use.indexOf(':') + 1)], parts = kind === 'block' ? p.blocks : kind === 'puck' ? p.pucks : undefined;
    if (parts && Object.hasOwn(parts, name)) graphs.add((parts as Record<string, { graph: Graph }>)[name]!.graph);
    const from = FROM[n.use], source = typeof n.set?.Source === 'string' ? n.set.Source.trim() : '';
    if (from && source && (!wired || g.wires.some(w => w.from[0] === id && w.from[1] === 'Running'))) out.add(`${from}/${source}`);
  }
  return [...out];
}
