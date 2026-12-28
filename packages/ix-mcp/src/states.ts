// "While this state": how a model writes a state ("scenes/quiz", or its name), and how it reads one.
import type { GraphPath, Project, StateRef } from '@artlux/ix-contracts';
import { graphAt, stateKey, stateName, statesFor } from '@artlux/ix-project';
import { only } from './text.ts';

/** As `look` writes it: "logic/quiz" of this graph, "root/logic/quiz" from elsewhere. */
export const stateWord = (r: StateRef, path: GraphPath): string => (r.graph === undefined || r.graph === path ? '' : `${r.graph}/`) + [r.node, ...(r.inside ?? []), r.state].join('/');
/** One state or a list, as text or in full. What nobody knows is cut at its slashes: then the edit is refused with that name in it. */
export function asStates(p: Project, given: unknown, path: GraphPath): unknown {
  const known = statesFor(p, path), names = known.flatMap(r => [...new Set([stateWord(r, path), stateKey(r, path), [r.node, ...(r.inside ?? []), r.state].join('/'), stateName(p, r, path), stateName(p, r, path).replace(/^.*?: /, '')])].map(name => ({ id: stateKey(r, path), name })));
  const one = (v: unknown): unknown => {
    if (typeof v !== 'string') return v;
    const said = v.trim(), hit = only(said, names), at = hit === undefined ? undefined : known.find(r => stateKey(r, path) === hit); if (at) return at;
    // Made in the same list of edits, perhaps: it is not in the project yet.
    const m = /^(root|(?:block|puck):[\w-]+)\/(.+)$/.exec(said), l = (m ? m[2]! : said).split('/'), node = l[0]!, home = m ? m[1]! : graphAt(p, path)?.nodes[node] ? path : 'root', inside = l.slice(1, -1);
    return { ...(home !== path && { graph: home }), node, ...(inside.length && { inside }), state: l.at(-1)! };
  };
  return Array.isArray(given) ? given.map(one) : [one(given)];
}
