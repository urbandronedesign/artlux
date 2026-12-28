// What comes and goes with a state: a puck UI (`states` of its node), and every switch input (`{ states }`). One place that knows how such a link is read, told, and moved along.
import type { Edit, GraphNode, GraphPath, Id, InputValue, Machine, Project, State, StateRef } from '@artlux/ix-contracts';
import { get, graphAt, graphs, machines, nodeName, sorted, splitUse } from './core.ts';

/** Without `graph` it is one of the graph in which the node stands: so a part that is copied, renamed or kept asks its own states. */
export const homeOf = (ref: StateRef, path: GraphPath): GraphPath => ref.graph ?? path;
/** The same link, as it is written in the graph `path`. */
export const written = (ref: StateRef, graph: GraphPath, path: GraphPath): StateRef => { const { graph: _, ...rest } = ref; return graph === path ? rest : { graph, ...rest }; };
/** What it means, whoever says it: to compare, and for a list. */
export const stateKey = (ref: StateRef, path: GraphPath): string => [homeOf(ref, path), ref.node, ...(ref.inside ?? []), ref.state].join('/');

export function stateAt(p: Project, ref: StateRef, path: GraphPath): State | undefined {
  let m: Machine | undefined = get(graphAt(p, homeOf(ref, path))?.nodes, ref.node)?.machine;
  for (const s of ref.inside ?? []) m = get(m?.states, s)?.inside;
  return get(m?.states, ref.state);
}
/** `Scenes: Quiz`, and with its block when it stands in one: `House, Logic: Open`. */
export function stateName(p: Project, ref: StateRef, path: GraphPath): string {
  const home = homeOf(ref, path), [kind, part] = splitUse(home), node = get(graphAt(p, home)?.nodes, ref.node); let m = node?.machine;
  const names = [...(ref.inside ?? []), ref.state].map(id => { const s = get(m?.states, id); m = s?.inside; return s?.name ?? `${id} (gone)`; });
  return `${home === path || home === 'root' ? '' : `${get(kind === 'puck' ? p.pucks : p.blocks, part)?.name ?? part}, `}${node ? nodeName(p, node, ref.node) : ref.node}: ${names.join(' / ')}`;
}
/** All that a node in `path` may follow: the first page, its own graph, then the blocks. Never the inside of another puck UI: it is there for one puck only. */
export function statesFor(p: Project, path: GraphPath): StateRef[] {
  const rank = (g: string) => (g === 'root' ? 0 : g === path ? 1 : 2);
  return graphs(p).filter(g => g.path === path || g.kind !== 'puck').sort((a, b) => rank(a.path) - rank(b.path)).flatMap(g => sorted(g.graph.nodes).flatMap(node => { const m = g.graph.nodes[node]!.machine; return m ? machines(m).flatMap(({ machine, chain }) => Object.keys(machine.states).map((state): StateRef => written({ node, ...(chain.length && { inside: chain }), state }, g.path, path))) : []; }));
}
export const refsOf = (n: GraphNode): StateRef[] => [...(n.states ?? []), ...Object.values(n.in ?? {}).flatMap(v => ('states' in v ? v.states : []))];
/** The states of a graph that play this block. */
export const playersOf = (nodes: Record<Id, GraphNode>, block: Id): StateRef[] => sorted(nodes).flatMap(node => { const m = nodes[node]!.machine; return m ? machines(m).flatMap(({ machine, chain }) => sorted(machine.states).filter(s => machine.states[s]!.play === block).map((state): StateRef => ({ node, ...(chain.length && { inside: chain }), state }))) : []; });

/** The same node with other links; null takes one away. With none left the input has its own value again, and a puck UI is always there. */
export function withRefs(n: GraphNode, f: (r: StateRef) => StateRef | null): GraphNode {
  if (!refsOf(n).length) return n;
  const all = (l: StateRef[]) => l.map(f).filter(r => r !== null), { states, in: inputs, ...rest } = n, kept = states && all(states);
  const into = inputs && Object.fromEntries(Object.entries(inputs).flatMap(([k, v]): [string, InputValue][] => { if (!('states' in v)) return [[k, v]]; const l = all(v.states); return l.length ? [[k, { states: l }]] : []; }));
  return { ...rest, ...(kept?.length && { states: kept }), ...(into && Object.keys(into).length && { in: into }) };
}
/** Everywhere in the project, as edits. `f` gets the link, and the graph and the node that say it. */
export function refEdits(p: Project, f: (r: StateRef, path: GraphPath, id: Id) => StateRef | null): Edit[] {
  return graphs(p).flatMap(({ path, graph }) => sorted(graph.nodes).flatMap((id): Edit[] => {
    const was = graph.nodes[id]!, is = withRefs(was, r => f(r, path, id)), same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    return [...(same(was.states, is.states) ? [] : [{ do: 'setPuck', graph: path, id, puck: was.puck ?? null, states: is.states ?? null } as Edit]),
      ...Object.keys(was.in ?? {}).flatMap((name): Edit[] => { const a = was.in![name]!, b = get(is.in, name) ?? null; return !('states' in a) || same(a, b) ? [] : [{ do: 'setInput', graph: path, id, name, input: b }]; })];
  }));
}
/** Nodes went from one graph into another, with these new names: whoever asked for one of their states asks there now. `came`: a link without a graph that one of them says was meant for the old graph. */
export const movedRefs = (p: Project, from: GraphPath, to: GraphPath, ids: ReadonlyMap<Id, Id>): Edit[] => {
  const came = new Set(ids.values());
  return refEdits(p, (r, path, id) => { const home = r.graph ?? (path === to && came.has(id) ? from : path); return home === from && ids.has(r.node) ? written({ ...r, node: ids.get(r.node)! }, to, path) : written(r, home, path); });
};
