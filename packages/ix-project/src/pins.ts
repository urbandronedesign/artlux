// What pins a node has, wherever they come from: the library, a part, the edge of a part, or the arrows of an Automata.
// One function, so the canvas, the edits and the check can never disagree.
import type { Graph, GraphNode, Pins, PinsOf, PinSpec, Project } from '@artlux/ix-contracts';
import { CHANNEL_NODE, channelPins, partPins, regionPins, roomPins } from '@artlux/ix-contracts';
import { allStates, get, graphAt, playedBlockPart, splitUse, words } from './core.ts';

const event = (name: string): PinSpec => ({ name, kind: 'event' });

/** The union of what the played blocks give. `clashes`: names two of them give with different kinds. */
export function playedOutputs(project: Project, graph: Graph, node: GraphNode): { out: PinSpec[]; clashes: string[] } {
  const parts = new Map(allStates(node.machine!).flatMap(s => { const p = playedBlockPart(project, graph, s); return p ? [[p.id, p] as const] : []; }));
  const out = new Map<string, PinSpec>(), clashes = new Set<string>();
  for (const id of [...parts.keys()].sort()) {
    for (const pin of partPins(`block:${id}`, 'out', parts.get(id)!.outputs)) {
      // The `finished` of a played block never leaves the Automata.
      if (pin.name === 'finished' || pin.name === 'State') continue;
      const had = out.get(pin.name);
      // Of many blocks, by the alphabet: their groups would lie apart.
      if (!had) { const { group: _, ...own } = pin; out.set(pin.name, own); }
      else if (had.kind !== pin.kind) clashes.add(pin.name);
    }
  }
  return { out: [...out.keys()].sort().map(k => out.get(k)!), clashes: [...clashes].sort() };
}

/** Null when nothing can say: an unknown node, a part that is not there, In or Out outside a part. */
export function pinsOfNode(project: Project, graphPath: string, id: string, pins: PinsOf): Pins | null {
  const graph = graphAt(project, graphPath), node = graph && get(graph.nodes, id);
  if (!graph || !node) return null;
  if (node.use === 'in' || node.use === 'out') {
    const [owner, ownerId] = splitUse(graphPath);
    const part = owner === 'block' ? get(project.blocks, ownerId) : owner === 'puck' ? get(project.pucks, ownerId) : undefined;
    if (!part) return null;
    if (part.region) { const own = regionPins(part as typeof part & { region: object }, 'inside', node.use); return node.use === 'in' ? { in: [], out: own } : { in: own, out: [] }; }
    return node.use === 'in' ? { in: [], out: [...partPins(graphPath, 'in', part.inputs), event('start')] } : { in: partPins(graphPath, 'out', part.outputs), out: [] };
  }
  const [kind, partId] = splitUse(node.use);
  if (kind === 'block' || kind === 'puck') {
    const part = get(kind === 'block' ? project.blocks : project.pucks, partId);
    if (!part) return null;
    if (kind === 'block' && part.region) return { in: regionPins(part as typeof part & { region: object }, 'outside', 'in'), out: regionPins(part as typeof part & { region: object }, 'outside', 'out') };
    const out = partPins(node.use, 'out', part.outputs);
    // A puck UI of every puck gives one item for each puck here (build.md §5).
    return { in: partPins(node.use, 'in', part.inputs), out: kind === 'puck' && node.puck === undefined ? out.map(p => (p.kind === 'event' ? p : { name: p.name, kind: 'list' })) : out };
  }
  if (node.use === 'automata') {
    if (!node.machine) return null;
    return { in: words(node.machine).map(event), out: [...playedOutputs(project, graph, node).out, event('finished'), { name: 'State', kind: 'text' }] };
  }
  const found = pins(node.use, { ...node.set });
  if (found && node.use === CHANNEL_NODE) return channelPins(project.channels, node.set);
  const own = found && roomPins(node.use, project.room.outputs, node.set);
  return own ? { ...found, in: own.in } : found;
}
