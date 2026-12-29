// What arrives together at one input arrives from the top of the canvas down: layers lie over each other in that order, lamps stand in a strip in it. A patch puts several nodes at one place, so it can turn it.
// One check for Ctrl+G and for the parts that an assistant makes.
import { libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { Edit, Graph, GraphNode, Id, Part, Pin, PinRef, PinsOf, Project } from '@artlux/ix-contracts';
import { applyEdits } from './apply.ts';
import { copies } from './copies.ts';
import { graphAt } from './core.ts';
import { pinsOfNode } from './pins.ts';

const text = (r: PinRef) => JSON.stringify(r);
/**
 * `made`: the edits of `extractBlock` for these nodes. They come back with the pins in the order of the canvas, and with the patch, and the place in it where values come in, at the height at which
 * nothing changes places. `turned`: the nodes at which it changes all the same, for something else stands between those in the patch; then the edits are the best of them.
 */
export function keepOrder(project: Project, path: string, nodes: readonly Id[], made: readonly Edit[], pins: PinsOf = libraryPins): { edits: Edit[]; turned: Id[] } {
  const edits = structuredClone(made) as Edit[], g = graphAt(project, path)!, part = edits.find((e): e is Extract<Edit, { do: 'addPart' }> => e.do === 'addPart')!.part as Part, use = `block:${part.id}`, place = edits.find((e): e is Extract<Edit, { do: 'addNode' }> => e.do === 'addNode' && e.graph === path && e.node.use === use)!, me = place.id;
  copies.add(part); // What it is made of was there before: it is judged as a copy, not as something new.
  const inner = new Map(part.graph.wires.filter(w => part.graph.nodes[w.to[0]]?.use === 'out').map(w => [w.to[1], w.from])), outer = new Map(edits.flatMap(e => (e.do === 'connect' && e.graph === path && e.to[0] === me ? [[e.to[1], e.from] as const] : [])));
  const names = (p: Project, at: string) => { const known = new Map<Id, string[]>(); return (k: Id): string[] => { let l = known.get(k); if (!l) known.set(k, l = pinsOfNode(p, at, k, pins)?.out.map(x => x.name) ?? []); return l; }; }, before = names(project, path);
  const row = (l: Pin[], from: Map<string, PinRef>): void => {
    const rank = new Map(l.map(x => { const q = from.get(x.name), n = q && g.nodes[q[0]]; return [x, n ? [n.at[1], n.at[0], q[0], before(q[0]).indexOf(q[1])] as const : [Infinity, 0, '', 0] as const]; }));
    l.sort((x, y) => { const a = rank.get(x)!, b = rank.get(y)!; for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1; return 0; });
  };
  row(part.inputs, outer); row(part.outputs, inner);
  const has = new Set(nodes), times = new Map<string, number>(); for (const w of g.wires) times.set(text(w.to), (times.get(text(w.to)) ?? 0) + 1);
  const many = [...times].filter(([, n]) => n > 1).map(([k]) => JSON.parse(k) as [Id, string]).filter(([k, x]) => pinsOfNode(project, path, k, pins)?.in.find(y => y.name === x)?.many).map(to => ({ to, was: wiresInto(g, to, before).filter(q => before(q[0]).includes(q[1])).map(text).join() }));
  if (!many.length) return { edits, turned: [] };
  const turned = (p: Project): Id[] => { const at = [names(p, path), names(p, use)] as const, q = [graphAt(p, path)!, graphAt(p, use)!] as const, i = (inside: boolean) => (inside ? 1 : 0); return [...new Set(many.filter(({ to, was }) => { const inside = has.has(to[0]), h: Graph = q[i(inside)]; return wiresInto(h, to, at[i(inside)]).map(x => text((inside ? h.nodes[x[0]]?.use === 'in' && outer.get(x[1]) : x[0] === me && inner.get(x[1])) || x)).join() !== was; }).map(x => x.to[0]))]; };
  const now = (): Id[] | null => { const r = applyEdits(project, edits, pins); return r.ok ? turned(r.project) : null; };
  let bad = now() ?? []; if (!bad.length) return { edits, turned: bad };
  const ys = [...new Set(nodes.map(k => g.nodes[k]!.at[1]))].sort((a, b) => a - b), tries = [...ys, ys[0]! - 8, ys.at(-1)! + 8];
  const fit = (n: GraphNode, mine: (k: Id) => boolean): void => { const [x, y] = n.at; let best = y, least = bad.filter(mine).length; for (const t of tries) { if (!least) break; n.at = [x, t]; const l = now()?.filter(mine).length ?? Infinity; if (l < least) { best = t; least = l; } } n.at = [x, best]; };
  const enter = Object.values(part.graph.nodes).find(n => n.use === 'in'); if (enter) fit(enter, k => has.has(k)); fit(place.node, k => !has.has(k)); bad = now() ?? bad;
  return { edits, turned: bad };
}
