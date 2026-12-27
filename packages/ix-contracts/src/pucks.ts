// Which pucks a project has. There is no setting for it: a project that never names Puck 3 has two, as all did before there was a third.
import type { Project } from './document.ts';
import { PUCKS } from './values.ts';
import type { PuckId } from './values.ts';

const known = new WeakMap<Project, readonly PuckId[]>(), TWO: readonly PuckId[] = [1, 2];
/** Puck 3 is there as soon as something is made for it: a puck UI, a node *Puck* that looks at it, or a value that is read from it. */
export function pucksOf(p: Project): readonly PuckId[] {
  let l = known.get(p);
  if (!l) {
    const graphs = [p.root, ...Object.values(p.blocks), ...Object.values(p.pucks)].map(x => ('graph' in x ? x.graph : x));
    const third = graphs.some(g => Object.values(g.nodes).some(n => n.puck === 3 || n.use === 'artlux/puck@1' && n.set?.Which === '3' || Object.values(n.in ?? {}).some(v => 'channel' in v && v.puck === 3)));
    known.set(p, l = third ? PUCKS : TWO);
  }
  return l;
}
