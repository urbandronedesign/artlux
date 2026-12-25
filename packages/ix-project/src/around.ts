// Which graphs only ever run around a puck: there, "this puck" means something.
import type { Project } from '@artlux/ix-contracts';
import { graphs, splitUse } from './core.ts';

/** A graph runs around a puck when it is a puck UI, or a block used only in such graphs. */
export function aroundPucks(p: Project): Set<string> {
  const users = new Map<string, string[]>(), all = graphs(p);
  for (const { path, graph } of all) for (const n of Object.values(graph.nodes)) if (splitUse(n.use)[0] === 'block') users.set(n.use, [...(users.get(n.use) ?? []), path]);
  const found = new Set(all.filter(g => g.kind === 'puck').map(g => g.path));
  // Add blocks until nothing changes: a loop of parts has no way to a puck and stays out.
  for (let more = true; more;) {
    more = false;
    for (const [path, by] of users) if (!found.has(path) && by.every(u => found.has(u))) { found.add(path); more = true; }
  }
  return found;
}
