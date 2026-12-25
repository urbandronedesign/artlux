// What somebody means by "a node of my own": a block that was made here, a *ThreeJS* or a *Shader* with code.
import { codeScene, libraryPins } from '@artlux/ix-contracts';
import type { Graph, GraphNode, Id, Project } from '@artlux/ix-contracts';

export interface Own { kind: 'block' | 'three' | 'shader'; name: string; code: string; inputs: { name: string; kind: string }[]; outputs: { name: string; kind: string }[]; /** Where it stands. */ uses: { graph: Graph; id: Id; node: GraphNode }[] }
export const graphsOf = (p: Project): Graph[] => [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(b => b.graph)];
export function ownNodes(p: Project): Own[] {
  const out: Own[] = [], uses = (use: string) => graphsOf(p).flatMap(graph => Object.entries(graph.nodes).flatMap(([id, node]) => (node.use === use ? [{ graph, id, node }] : [])));
  for (const b of Object.values(p.blocks)) if (!b.from) out.push({ kind: 'block', name: b.name, code: '', inputs: b.inputs.map(({ name, kind }) => ({ name, kind })), outputs: b.outputs.map(({ name, kind }) => ({ name, kind })), uses: uses(`block:${b.id}`) });
  for (const [use, kind] of [['artlux/three@1', 'three'], ['artlux/shader@1', 'shader'], ['artlux/shader-material@1', 'shader']] as const) for (const u of uses(use)) {
    const code = use === 'artlux/three@1' ? codeScene(u.node.set).code : String(u.node.set?.Code ?? ''); if (!code.trim()) continue;
    const same = out.find(o => o.kind === kind && o.code === code && u.node.set?.Pins === o.uses[0]?.node.set?.Pins); if (same) { same.uses.push(u); continue; }
    const pins = libraryPins(use, u.node.set ?? {}); out.push({ kind, name: u.node.name ?? u.id, code, inputs: (pins?.in ?? []).map(({ name, kind }) => ({ name, kind })), outputs: (pins?.out ?? []).map(({ name, kind }) => ({ name, kind })), uses: [u] });
  }
  return out;
}
/** Something arrives on it: a wire, or a channel. */
export const fed = (u: Own['uses'][number], pin: string): boolean => u.graph.wires.some(w => w.to[0] === u.id && w.to[1] === pin) || 'channel' in (u.node.in?.[pin] ?? {});
export const used = (u: Own['uses'][number], pin?: string): boolean => u.graph.wires.some(w => w.from[0] === u.id && (pin === undefined || w.from[1] === pin));
