// A simple patch only tidies the canvas: its nodes count as if they stood on the page around it, so two patches may feed each
// other when no real loop goes through their nodes. One answer for the runtime (ix-graph) and for every loop check (ix-project).
import { AWAKE } from './document.ts';
import type { Graph, Machine, Project, Wire } from './document.ts';
import type { Id } from './values.ts';
import { givesSize } from './draw.ts';

const partOf = (p: Project, use: string) => (use.startsWith('block:') && Object.hasOwn(p.blocks, use.slice(6)) ? p.blocks[use.slice(6)] : undefined);
const states = (m: Machine): { play?: Id }[] => Object.values(m.states).flatMap(s => [s, ...(s.inside ? states(s.inside) : [])]);
const played = (g: Graph, id: Id): boolean => Object.values(g.nodes).some(n => n.machine && states(n.machine).some(s => s.play === id));

/** Stays one thing: a region, a switch `Awake`, and what holds logic, a puck UI or a Feedback of its own (on a ring of pictures a Feedback is one picture late, for all copies of a patch).
 *  Only its own: what it holds of this kind is a node of its own, on the page as in the patch. */
function simple(p: Project, use: string): boolean {
  const part = partOf(p, use);
  return !!part && !part.region && !part.inputs.some(x => x.name === AWAKE) && Object.values(part.graph.nodes).every(n => !n.machine && n.use !== 'automata' && !n.use.startsWith('puck:') && n.use !== 'artlux/feedback-fx@1');
}

/** Does this graph stand inside a frame that runs many times? There a patch is worked out as one. */
function inRegion(p: Project, path: string): boolean {
  const inside = new Set(Object.values(p.blocks).filter(b => b.region).map(b => `block:${b.id}`));
  for (const use of inside) for (const n of Object.values(partOf(p, use)?.graph.nodes ?? {})) if (n.use.startsWith('block:')) inside.add(n.use);
  return inside.has(path);
}

const graphOf = (p: Project, path: string): Graph | undefined => (path === 'root' ? p.root : path.startsWith('puck:') ? (Object.hasOwn(p.pucks, path.slice(5)) ? p.pucks[path.slice(5)]!.graph : undefined) : partOf(p, path)?.graph);

/** May the inside of this node be worked out as if it stood on the page `path`? If in doubt: no. */
export function openPatch(project: Project, path: string, id: Id): boolean {
  const g = graphOf(project, path), n = g && Object.hasOwn(g.nodes, id) ? g.nodes[id]! : undefined;
  return !!n && n.use.startsWith('block:') && !played(g!, id) && !inRegion(project, path) && simple(project, n.use);
}

/** Strongly connected groups with a loop, each sorted. */
export function loopsIn(ids: readonly string[], next: (id: string) => string[]): string[][] {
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

/**
 * `group`: nodes of the page `path` that feed each other while each patch counts as one node. What of it is a loop when the open
 * patches are taken apart, pin by pin: each loop as the nodes of the page it goes through. `value`: does this wire carry a value
 * (an event never waits)? `breaks`: does a node of this kind give before it has looked?
 */
export function realLoops(project: Project, path: string, group: readonly Id[], value: (path: string, wire: Wire) => boolean, breaks: (use: string) => boolean): Id[][] {
  const edges = new Map<string, string[]>(), all = new Set<string>(), mine = new Set(group);
  const edge = (a: string, b: string) => { all.add(a); all.add(b); const l = edges.get(a); if (l) l.push(b); else edges.set(a, [b]); };
  /** `outer`: what stands for the pins of *In* and *Out* of a patch that is taken apart. */
  const walk = (at: string, prefix: string, only: ReadonlySet<Id> | null, outer: string | null, around: readonly string[]): void => {
    const g = graphOf(project, at)!, opened = new Map<Id, boolean>();
    const is = (id: Id) => { let v = opened.get(id); if (v === undefined) opened.set(id, v = openPatch(project, at, id) && !around.includes(g.nodes[id]!.use)); return v; };   // a block that holds itself is a fault of its own
    const end = (id: Id, pin: string, side: 'from' | 'to'): string => (outer !== null && g.nodes[id]!.use === (side === 'from' ? 'in' : 'out') ? `${outer}${side === 'from' ? '#' : '~'}${pin}` : is(id) ? `${prefix}${id}${side === 'from' ? '~' : '#'}${pin}` : `${prefix}${id}`);
    for (const w of g.wires) {
      const a = g.nodes[w.from[0]], b = g.nodes[w.to[0]];
      if (a && b && (!only || only.has(w.from[0]) && only.has(w.to[0])) && !breaks(b.use) && !givesSize(a.use, w.from[1]) && value(at, w)) edge(end(w.from[0], w.from[1], 'from'), end(w.to[0], w.to[1], 'to'));
    }
    for (const [id, n] of Object.entries(g.nodes)) {
      if (only && !only.has(id)) continue;
      // An Automata needs what it plays.
      if (n.machine) for (const s of states(n.machine)) if (s.play !== undefined && only?.has(s.play)) edge(`${prefix}${s.play}`, `${prefix}${id}`);
      if (is(id)) walk(n.use, `${prefix}${id}/`, null, `${prefix}${id}`, [...around, n.use]);
    }
  };
  walk(path, '', mine, null, [path]);
  const found = loopsIn([...all].sort(), v => edges.get(v) ?? []).map(l => [...new Set(l.map(v => v.split(/[/#~]/)[0]!))].sort());
  return [...new Map(found.map(l => [l.join(), l])).values()];
}
