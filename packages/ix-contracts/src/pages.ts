// Which page of a puck UI a name means. One rule: for PuckPage, and for whoever wires a logic to a menu.
import type { Graph, Machine } from './document.ts';

const states = (m: Machine): string[] => Object.values(m.states).flatMap(s => [s.name, ...(s.inside ? states(s.inside) : [])]);
const known = new WeakMap<Graph, Set<string>>();   // a graph is never changed in place, and a page is asked for at every image
/** The pages of a puck UI: those where something stands, and the states of its own Automata, for a page may be empty on purpose. */
export function pageNames(graph: Graph): ReadonlySet<string> {
  let all = known.get(graph);
  if (!all) known.set(graph, all = new Set(Object.values(graph.nodes).flatMap(n => [n.set?.['On Page'], ...(n.machine ? states(n.machine) : [])]).filter((x): x is string => typeof x === 'string' && x !== '')));
  return all;
}
/** The page of exactly this name, else of the name without the number at its end: a second Film makes the state "Film 2", and it has the page "Film". */
export function pageNamed(graph: Graph, name: string): string | undefined {
  const all = pageNames(graph);
  for (let at = name; at !== '';) {
    if (all.has(at)) return at;
    const less = at.replace(/\d+$/, '').trimEnd();
    if (less === at) return undefined;
    at = less;
  }
  return undefined;
}
